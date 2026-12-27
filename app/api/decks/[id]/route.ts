import { NextRequest, NextResponse } from 'next/server'
import { revalidateTag } from 'next/cache'
import { revalidatePostSeries, saveSeriesChoice, withPostAuthors } from '@/features/community/server'
import { authorRateKey, ownsPost, resolveAuthor } from '@/features/account/server'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { writeAuditLog } from '@/lib/server/audit'
import { CACHE_TAGS } from '@/lib/constants/cache-tags'
import { checkRequestRateLimit, rateLimitResponse } from '@/lib/server/rate-limit'
import { parseDeckMainKeywordsInput } from '@/lib/decks/keyword-rules'
import { encodeTeamCode, type TeamCodeSinner } from '@/lib/decks/team-code'
import { normalizeUptie } from '@/features/decks'
import { fetchEgoAttackSkillsByEgoId, type EgoAttackSkill } from '@/features/decks/server'
import { isNoRow } from '@/lib/supabase/no-row'


// The detail page already has the deck from its first view: `?part=viewer` sends only what that lacks.
const VIEWER_COLUMNS = `
  id, user_id, vote_count, view_count,
  deck_identities(slot_order, identities(id, sinner_id, game_id)),
  deck_egos(grade, ego:ego_id(id, sinner_id, grade, game_id))
`

// ── GET ────────────────────────────────────────────────────────────────────
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
  const { id } = await params
  const viewerOnly = request.nextUrl.searchParams.get('part') === 'viewer'
  const supabase = await createClient()

  const [deckRes, sinnersRes] = await Promise.all([
    viewerOnly
      ? supabase.schema('limbus').from('decks').select(VIEWER_COLUMNS).eq('id', id).single()
      : supabase
        .schema('limbus')
        .from('decks')
        .select(`
          id, user_id, title, description, tags, main_keywords, content_type, vote_count, view_count, comment_count, created_at,
          guest_tag, profiles!decks_user_id_fkey(username),
          deck_identities(
            slot_order, gacksung, uptie, s1_count, s2_count, s3_count,
            identities(
              id, sinner_id, folder_name, game_id, keywords, name_kr, tier, rarity,
              hp, speed_min, speed_max, def_level, slash_res, pierce_res, blunt_res,
              skills(id, name, skill_type, atk_type, sin_affinity, coins, base_power, coin_power, coin_list, skill_order, image_id, variant_order, atk_weight, offense_level, description, uptie_level),
              passives(name, passive_type, sin_affinity, sin_count, sin_requirements, active_cond, description, passive_order, uptie_level)
            )
          ),
          deck_egos(
            grade,
            ego:ego_id(id, name_kr, grade, sin_affinity, sinner_id, folder_name, image_url, cost, game_id)
          )
        `)
        .eq('id', id)
        .single(),
    supabase.schema('limbus').from('sinners').select('id, order_num').order('order_num'),
  ])

  if (deckRes.error) {
    console.error('[deck detail] deck read failed', deckRes.error)
    return NextResponse.json({ error: '덱을 찾을 수 없습니다.' }, { status: 404 })
  }
  const [deck] = viewerOnly ? [deckRes.data] : await withPostAuthors([deckRes.data])
  const sinners = sinnersRes.data ?? []

  type SlotIdentity = { id: string; sinner_id: string; game_id: string | null } | null

  // ── 덱 코드 계산을 위한 데이터 수집 ─────────────────────────────────────

  const sinnerIds = [
    ...new Set(
      deck.deck_identities
        .map(di => (di.identities as SlotIdentity)?.sinner_id)
        .filter((x): x is string => Boolean(x))
    ),
  ]

  type DeckEgoRow = { grade: string; ego: { id: string; sinner_id: string; grade: string; name_kr: string | null; sin_affinity: string | null; folder_name: string | null; image_url: string | null; cost: number[] | null; game_id: string | null; ego_skills?: EgoAttackSkill[] | null } | null }
  const deckEgoRows = (deck.deck_egos ?? []) as DeckEgoRow[]
  const egoSinnerIds = [
    ...new Set(deckEgoRows.map(r => r.ego?.sinner_id).filter((x): x is string => Boolean(x))),
  ]
  const allSinnerIds = [...new Set([...sinnerIds, ...egoSinnerIds])]
  const selectedEgoIds = [
    ...new Set(deckEgoRows.map(r => r.ego?.id).filter((x): x is string => Boolean(x))),
  ]

  const [egoRes, egoSkillsByEgoId] = await Promise.all([
    allSinnerIds.length > 0
      ? supabase.schema('limbus').from('ego').select('id, sinner_id, grade, name_kr, sin_affinity, image_url, game_id').in('sinner_id', allSinnerIds).order('game_id')
      : Promise.resolve({ data: [] }),
    viewerOnly ? new Map<string, EgoAttackSkill[]>() : fetchEgoAttackSkillsByEgoId(supabase, selectedEgoIds),
  ])

  // 인격 슬롯 맵
  const deckSlots: Record<string, { id: string; sinner_id: string; game_id: string | null } | undefined> = {}
  const formationEntries: { sinnerId: string; order: number }[] = []
  for (const di of deck.deck_identities) {
    const id_ = di.identities as SlotIdentity
    if (!id_?.sinner_id) continue
    deckSlots[id_.sinner_id] = id_
    if (di.slot_order !== 99) formationEntries.push({ sinnerId: id_.sinner_id, order: di.slot_order! + 1 })
  }
  formationEntries.sort((a, b) => a.order - b.order)

  // 에고 슬롯 맵: sinnerId → grade → EGO game_id
  const egoSlots: Record<string, Record<string, { id: string; sinner_id: string; grade: string; game_id: string | null }>> = {}
  for (const row of deckEgoRows) {
    const ego = row.ego
    if (!ego?.sinner_id) continue
    ;(egoSlots[ego.sinner_id] ??= {})[row.grade] = {
      id: ego.id,
      sinner_id: ego.sinner_id,
      grade: row.grade,
      game_id: ego.game_id,
    }
  }

  const deckCode = encodeTeamCode({
    sinners: sinners as TeamCodeSinner[],
    deckSlots,
    egoSlots,
    formationOrder: formationEntries.map(entry => entry.sinnerId),
  })

  // 소유권 + 관리자 확인 (로그인한 경우만)
  let isOwner = false
  let isAdmin = false
  try {
    const session = await getServerSession(authOptions)
    if (session?.user?.email) {
      const adminClient = createAdminClient()
      const { data: { user: deckOwner } } = await adminClient.auth.admin.getUserById(deck.user_id!)
      isOwner = deckOwner?.email === session.user.email
      isAdmin = session.user.isAdmin === true
    }
  } catch { /* not authenticated */ }

  // 노트 렌더링용: 덱 내 수감자의 전체 에고 목록
  const allSinnerEgos = (egoRes.data ?? []).map(e => ({
    sinner_id: e.sinner_id, name_kr: e.name_kr, grade: e.grade,
    sin_affinity: (e as Record<string, unknown>).sin_affinity as string | null,
    image_url: (e as Record<string, unknown>).image_url as string | null,
  }))

  if (viewerOnly) {
    return NextResponse.json({ deck_code: deckCode, is_owner: isOwner, is_admin: isAdmin, all_sinner_egos: allSinnerEgos, vote_count: deck.vote_count, view_count: deck.view_count })
  }

  const deckEgosWithSkills = deckEgoRows.map(row => ({
    ...row,
    ego: row.ego ? { ...row.ego, ego_skills: egoSkillsByEgoId.get(row.ego.id) ?? [] } : null,
  }))

  return NextResponse.json({ ...deck, deck_egos: deckEgosWithSkills, deck_code: deckCode, is_owner: isOwner, is_admin: isAdmin, all_sinner_egos: allSinnerEgos })
  } catch (err: unknown) {
    console.error('[deck detail] unexpected failure', err)
    return NextResponse.json({ error: '덱 정보를 불러오지 못했습니다.' }, { status: 500 })
  }
}

// ── DELETE ──────────────────────────────────────────────────────────────────
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params
    const admin = createAdminClient()
    const resolved = await resolveAuthor(request, admin)
    if ('response' in resolved) return resolved.response
    const { author } = resolved
    const userId = author.kind === 'user' ? author.userId : null

    // 소유권 확인
    const { data: deck, error: deckError } = await admin
      .schema('limbus')
      .from('decks')
      .select('id, user_id')
      .eq('id', id)
      .single()

    // A read that failed is not a deck that is gone: only "no row" answers 404.
    if (deckError && !isNoRow(deckError)) {
      console.error('[deck delete] ownership read failed', deckError)
      return NextResponse.json({ error: '덱을 삭제하지 못했습니다. 다시 시도해주세요.' }, { status: 500 })
    }
    if (!deck) {
      return NextResponse.json({ error: '덱을 찾을 수 없습니다.' }, { status: 404 })
    }
    if (!(await ownsPost(admin, author, 'deck', deck))) {
      return NextResponse.json({ error: '삭제 권한이 없습니다.' }, { status: 403 })
    }

    await revalidatePostSeries(admin, 'deck', id)
    // CASCADE로 deck_identities, deck_votes 자동 삭제
    const { error } = await admin
      .schema('limbus')
      .from('decks')
      .delete()
      .eq('id', id)

    if (error) {
      console.error('[deck delete] failed', error)
      return NextResponse.json({ error: '덱을 삭제하지 못했습니다. 다시 시도해주세요.' }, { status: 500 })
    }

    await writeAuditLog({ actorId: userId, action: 'deck_delete', targetType: 'deck', targetId: id })

    revalidateTag(CACHE_TAGS.deck(id), 'max')
    revalidateTag(CACHE_TAGS.decksList, 'max')
    return NextResponse.json({ ok: true })
  } catch (err: unknown) {
    console.error('[deck delete] unexpected failure', err)
    return NextResponse.json({ error: '덱을 삭제하지 못했습니다. 다시 시도해주세요.' }, { status: 500 })
  }
}

// ── PATCH ─────────────────────────────────────────────────────────────────
const MAX_TITLE_LENGTH = 200
const MAX_IDENTITY_SLOTS = 12
const MAX_EGO_SLOTS = 60
const MAX_TAGS = 30
const MAX_TAG_LENGTH = 100

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null

/** The first thing wrong with an update body's shape, or null. */
function patchBodyProblem(body: unknown): string | null {
  if (!isObject(body)) return '요청 형식이 올바르지 않습니다.'
  const { title, description, tags, identitySlots, egoSlots } = body
  if (typeof title !== 'string' || !title.trim()) return '제목을 입력해주세요.'
  if (title.length > MAX_TITLE_LENGTH) return `제목은 ${MAX_TITLE_LENGTH}자 이하여야 합니다.`
  if (description !== undefined && description !== null && typeof description !== 'string') return '설명 형식이 올바르지 않습니다.'
  if (tags !== undefined && (!Array.isArray(tags) || tags.length > MAX_TAGS || tags.some(tag => typeof tag !== 'string' || tag.length > MAX_TAG_LENGTH))) return '태그 형식이 올바르지 않습니다.'
  if (!Array.isArray(identitySlots) || identitySlots.length > MAX_IDENTITY_SLOTS || identitySlots.some(slot => !isObject(slot) || typeof slot.identity_id !== 'string')) return '인격 편성 형식이 올바르지 않습니다.'
  if (!Array.isArray(egoSlots) || egoSlots.length > MAX_EGO_SLOTS || egoSlots.some(slot => !isObject(slot) || typeof slot.ego_id !== 'string' || typeof slot.grade !== 'string')) return 'E.G.O 편성 형식이 올바르지 않습니다.'
  return null
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params
    const admin = createAdminClient()
    const resolved = await resolveAuthor(request, admin)
    if ('response' in resolved) return resolved.response
    const { author } = resolved
    const userId = author.kind === 'user' ? author.userId : null

    const rateLimit = checkRequestRateLimit(request, {
      bucket: 'write',
      scope: author.kind === 'guest' ? 'decks:update:guest' : 'decks:update',
      authenticatedKey: authorRateKey(author),
    })
    if (!rateLimit.allowed) return rateLimitResponse(rateLimit)

    const body = await request.json().catch(() => null)
    const problem = patchBodyProblem(body)
    if (problem) return NextResponse.json({ error: problem }, { status: 400 })
    const { title, description, tags, identitySlots, egoSlots, content_type } = body

    // 소유권 확인 (관리자는 소유자가 아니어도 수정 가능, 단 소유자 변경 불가)
    const { data: deck, error: deckError } = await admin
      .schema('limbus')
      .from('decks')
      .select('id, user_id, tags, main_keywords')
      .eq('id', id)
      .single()

    if (deckError && !isNoRow(deckError)) {
      console.error('[deck update] ownership read failed', deckError)
      return NextResponse.json({ error: '덱을 수정하지 못했습니다. 다시 시도해주세요.' }, { status: 500 })
    }
    if (!deck) {
      return NextResponse.json({ error: '덱을 찾을 수 없습니다.' }, { status: 404 })
    }
    const isOwner = await ownsPost(admin, author, 'deck', deck)
    const isAdmin = author.kind === 'user' && author.isAdmin
    if (!isOwner && !isAdmin) {
      return NextResponse.json({ error: '수정 권한이 없습니다.' }, { status: 403 })
    }

    const mainKeywordsResult = parseDeckMainKeywordsInput(
      Object.prototype.hasOwnProperty.call(body, 'main_keywords')
        ? body.main_keywords
        : deck.main_keywords
    )
    if ('error' in mainKeywordsResult) {
      return NextResponse.json({ error: mainKeywordsResult.error }, { status: 400 })
    }

    // 덱 칸과 인격·E.G.O 행을 DB 함수 하나(한 트랜잭션)로 바꾼다. 소유자는 변경하지 않고, 태그는 body에 있을 때만 바꾼다.
    const identityRows = identitySlots.map((slot: { identity_id: string; slot_order: number; s1_count?: number; s2_count?: number; s3_count?: number; uptie?: number }) => ({
      deck_id: id,
      identity_id: slot.identity_id,
      slot_order: slot.slot_order,
      gacksung: normalizeUptie(slot.uptie) >= 3,
      s1_count: slot.s1_count ?? 3,
      s2_count: slot.s2_count ?? 2,
      s3_count: slot.s3_count ?? 1,
      uptie: normalizeUptie(slot.uptie),
    }))
    const egoRows = egoSlots.map((slot: { ego_id: string; grade: string }) => ({
      deck_id: id,
      ego_id: slot.ego_id,
      grade: slot.grade,
    }))
    const { error: replaceError } = await admin.schema('limbus').rpc('replace_deck', {
      p_deck_id: id,
      p_patch: {
        title,
        description,
        ...(tags !== undefined ? { tags } : {}),
        main_keywords: mainKeywordsResult.value,
        content_type: content_type || '없음',
        content_edited_at: new Date().toISOString(),
      },
      p_identities: identityRows,
      p_egos: egoRows,
    })
    if (replaceError) {
      console.error('[deck update] replace_deck failed', replaceError)
      return NextResponse.json({ error: '덱을 수정하지 못했습니다. 다시 시도해주세요.' }, { status: 500 })
    }

    const seriesError = await saveSeriesChoice(admin, { kind: 'deck', postId: id, userId: isOwner ? userId : null, body })
    if (seriesError) return seriesError

    await writeAuditLog({
      actorId: userId,
      action: 'deck_update',
      targetType: 'deck',
      targetId: id,
      details: {
        contentType: content_type || '없음',
        tagCount: Array.isArray(tags) ? tags.length : (deck.tags?.length ?? 0),
        mainKeywordCount: mainKeywordsResult.value.length,
        identityCount: identitySlots.length,
        egoCount: egoSlots.length,
        isAdmin: !isOwner && isAdmin,
      },
    })

    revalidateTag(CACHE_TAGS.deck(id), 'max')
    revalidateTag(CACHE_TAGS.decksList, 'max')
    return NextResponse.json({ ok: true })
  } catch (err: unknown) {
    console.error('[deck update] unexpected failure', err)
    return NextResponse.json({ error: '덱을 수정하지 못했습니다. 다시 시도해주세요.' }, { status: 500 })
  }
}
