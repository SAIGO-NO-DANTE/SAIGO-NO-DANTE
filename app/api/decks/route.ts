import { notePreviewText } from '@/lib/notes/blocks'
import { authorColumns, authorRateKey, guestPinOf, recordGuestAuthorship, resolveAuthor } from '@/features/account/server'
import { NextRequest, NextResponse, after } from 'next/server'
import { pushForPost } from '@/lib/push/send'
import { revalidatePath, revalidateTag } from 'next/cache'
import { saveSeriesChoice } from '@/features/community/server'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { insertDeckIdentities, normalizeUptie } from '@/features/decks'
import { CACHE_TAGS } from '@/lib/constants/cache-tags'
import { postLanguage } from '@/lib/api/board-params'
import { checkRequestRateLimit, rateLimitResponse } from '@/lib/server/rate-limit'
import { writeAuditLog } from '@/lib/server/audit'
import { parseDeckMainKeywordsInput } from '@/lib/decks/keyword-rules'
import { loadDeckList } from '@/features/decks/server'

export async function GET(request: NextRequest) {
  try {
    const db = await createClient()
    const result = await loadDeckList(db, new URL(request.url).searchParams)
    if ('error' in result) return NextResponse.json({ error: result.error }, { status: 400 })

    // A list card only needs the first line of the note. Only anonymous responses are shared at the CDN.
    const body = result.decks.map(deck => deck.description ? { ...deck, description: notePreviewText(deck.description) } : deck)
    const signedIn = request.cookies.getAll().some(cookie => cookie.name.includes('session-token'))
    if (signedIn) return NextResponse.json(body)
    return NextResponse.json(body, { headers: { 'Cache-Control': 'public, max-age=0, s-maxage=30, stale-while-revalidate=120' } })
  } catch (err: unknown) {
    console.error('[decks] list:', err)
    return NextResponse.json({ error: '요청을 처리하지 못했습니다. 다시 시도해주세요.' }, { status: 500 })
  }
}

/** Undoes a deck whose later writes failed; the answer stays the caller's, a failed undo is only logged (the deck is left half-written). */
async function rollbackDeck(admin: ReturnType<typeof createAdminClient>, deckId: string) {
  const { error } = await admin.schema('limbus').from('decks').delete().eq('id', deckId)
  if (error) console.error('[decks] rollback failed', deckId, error)
}

export async function POST(request: NextRequest) {
  try {
    const admin = createAdminClient()
    const resolved = await resolveAuthor(request, admin)
    if ('response' in resolved) return resolved.response
    const { author } = resolved
    const userId = author.kind === 'user' ? author.userId : null

    const rateLimit = checkRequestRateLimit(request, {
      bucket: 'create',
      scope: author.kind === 'guest' ? 'decks:create:guest' : 'decks:create',
      authenticatedKey: authorRateKey(author),
    })
    if (!rateLimit.allowed) return rateLimitResponse(rateLimit)

    const body = await request.json().catch(() => null)
    if (body === null) return NextResponse.json({ error: '요청 형식이 올바르지 않습니다.' }, { status: 400 })
    const { title, description, tags, identitySlots, egoSlots, content_type } = body
    // A guest's password for the deck; screens from before it existed send none.
    const pin = author.kind === 'guest' ? guestPinOf(body?.pin) : null
    if (pin === false) return NextResponse.json({ error: '비밀번호는 숫자 4~6자리입니다.' }, { status: 400 })
    const mainKeywordsResult = parseDeckMainKeywordsInput(body?.main_keywords)
    if ('error' in mainKeywordsResult) {
      return NextResponse.json({ error: mainKeywordsResult.error }, { status: 400 })
    }
    const lang = postLanguage(body?.lang, body?.locale)
    // identitySlots: [{ identity_id, gacksung, slot_order }]
    // egoSlots: [{ ego_id, grade }]

    if (!title?.trim()) {
      return NextResponse.json({ error: '제목을 입력해주세요.' }, { status: 400 })
    }

    const { data: deck, error: deckError } = await admin
      .schema('limbus')
      .from('decks')
      .insert({
        ...authorColumns(author),
        title,
        description,
        tags: tags || [],
        main_keywords: mainKeywordsResult.value,
        content_type: content_type || '없음',
        lang,
      })
      .select()
      .single()

    if (deckError) {
      console.error('[decks] database error', deckError)
      return NextResponse.json({ error: '요청을 처리하지 못했습니다. 다시 시도해주세요.' }, { status: 500 })
    }

    if (identitySlots?.length > 0) {
      const rows = identitySlots.map((slot: { identity_id: string; gacksung: boolean; slot_order: number; s1_count?: number; s2_count?: number; s3_count?: number; uptie?: number }) => ({
        deck_id: deck.id,
        identity_id: slot.identity_id,
        slot_order: slot.slot_order,
        gacksung: normalizeUptie(slot.uptie) >= 3,
        s1_count: slot.s1_count ?? 3,
        s2_count: slot.s2_count ?? 2,
        s3_count: slot.s3_count ?? 1,
        uptie: normalizeUptie(slot.uptie),
      }))
      const { error: identityInsertError } = await insertDeckIdentities<(typeof rows)[number]>(next => admin.schema('limbus').from('deck_identities').insert(next), rows)
      if (identityInsertError) {
        // Rollback: delete the parent deck
        await rollbackDeck(admin, deck.id)
        console.error('[decks] database error', identityInsertError)
        return NextResponse.json({ error: '요청을 처리하지 못했습니다. 다시 시도해주세요.' }, { status: 500 })
      }
    }

    if (egoSlots?.length > 0) {
      const rows = egoSlots.map((slot: { ego_id: string; grade: string }) => ({
        deck_id: deck.id,
        ego_id: slot.ego_id,
        grade: slot.grade,
      }))
      const { error: egoInsertError } = await admin.schema('limbus').from('deck_egos').insert(rows)
      if (egoInsertError) {
        // Rollback: delete the parent deck (cascades to deck_identities)
        await rollbackDeck(admin, deck.id)
        console.error('[decks] database error', egoInsertError)
        return NextResponse.json({ error: '요청을 처리하지 못했습니다. 다시 시도해주세요.' }, { status: 500 })
      }
    }

    // Guests earn no activity points; their key is recorded instead (points follow when the deck moves to an account).
    const { error: activityError } = userId
      ? await admin.schema('limbus').rpc('community_record_deck', { p_deck_id: deck.id, p_user_id: userId })
      : { error: await recordGuestAuthorship(admin, author, 'deck', deck.id, pin) }
    if (activityError) {
      await rollbackDeck(admin, deck.id)
      return NextResponse.json({ error: '덱을 저장하지 못했습니다. 다시 시도해주세요.' }, { status: 500 })
    }

    const seriesError = await saveSeriesChoice(admin, { kind: 'deck', postId: deck.id, userId, body })
    if (seriesError) return seriesError

    await writeAuditLog({
      actorId: userId,
      action: 'deck_create',
      targetType: 'deck',
      targetId: deck.id,
      details: {
        contentType: deck.content_type,
        tagCount: Array.isArray(deck.tags) ? deck.tags.length : 0,
        mainKeywordCount: mainKeywordsResult.value.length,
        identityCount: Array.isArray(identitySlots) ? identitySlots.length : 0,
        egoCount: Array.isArray(egoSlots) ? egoSlots.length : 0,
      },
    })

    // The board pages hold no list (the client loads it), so only the new deck's own page is revalidated here.
    for (const locale of ['ko', 'en', 'ja'] as const) revalidatePath(`/${locale}/decks/${deck.id}`)
    revalidateTag(CACHE_TAGS.deck(deck.id), 'max')
    revalidateTag(CACHE_TAGS.decksList, 'max')
    if (userId) after(() => pushForPost('deck', deck.id))
    return NextResponse.json(deck, { status: 201 })
  } catch (err: unknown) {
    console.error('[decks] unexpected failure', err)
    return NextResponse.json({ error: '요청을 처리하지 못했습니다. 다시 시도해주세요.' }, { status: 500 })
  }
}
