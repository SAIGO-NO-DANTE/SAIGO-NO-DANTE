import { NextRequest, NextResponse, after } from 'next/server'
import { pushForPost } from '@/lib/push/send'
import { revalidateTag } from 'next/cache'
import { saveSeriesChoice } from '@/features/community/server'
import { authorColumns, authorRateKey, guestPinOf, recordGuestAuthorship, resolveAuthor } from '@/features/account/server'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { toJson } from '@/lib/supabase/json'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { findOrCreateSupabaseUser } from '@/lib/supabase/find-or-create-user'
import { storedPlanDifficulty } from '@/lib/planner/strip-plan-for-list'
import { loadPlanList, parsePlanListQuery } from '@/features/planner/server'
import { postLanguage } from '@/lib/api/board-params'
import { normalizeFloorPlanDifficulty, normalizePlanDifficulty } from '@/lib/planner/floor-difficulty'
import { CACHE_TAGS } from '@/lib/constants/cache-tags'
import { checkRequestRateLimit, rateLimitResponse } from '@/lib/server/rate-limit'
import { writeAuditLog } from '@/lib/server/audit'

export async function GET(req: NextRequest) {
  try {
    const db = await createClient()
    const parsed = parsePlanListQuery(new URL(req.url).searchParams)
    if ('error' in parsed) return NextResponse.json({ error: parsed.error }, { status: 400 })

    const filters = parsed.value
    let userId: string | null = null
    if (filters.own || filters.voted) {
      const session = await getServerSession(authOptions)
      if (!session?.user?.email) return NextResponse.json({ error: '로그인이 필요합니다' }, { status: 401 })
      userId = await findOrCreateSupabaseUser(createAdminClient(), session.user.email, session.user.name, session.user.image)
    }

    return NextResponse.json(await loadPlanList(db, filters, userId))
  } catch (err) {
    console.error('[planner] list:', err)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

// POST /api/planner — 플랜 생성
export async function POST(req: NextRequest) {
  try {
    const admin = createAdminClient()
    const resolved = await resolveAuthor(req, admin)
    if ('response' in resolved) return resolved.response
    const { author } = resolved
    const userId = author.kind === 'user' ? author.userId : null

    const rateLimit = checkRequestRateLimit(req, {
      bucket: 'create',
      scope: author.kind === 'guest' ? 'planner:create:guest' : 'planner:create',
      authenticatedKey: authorRateKey(author),
    })
    if (!rateLimit.allowed) return rateLimitResponse(rateLimit)

    const body = await req.json().catch(() => null)
    if (body === null) return NextResponse.json({ error: '요청 형식이 올바르지 않습니다.' }, { status: 400 })
    const { title, description, difficulty, deck, egos, floor_plan, gift_inventory, tags } = body
    // A guest's password for the plan; screens from before it existed send none.
    const pin = author.kind === 'guest' ? guestPinOf(body?.pin) : null
    if (pin === false) return NextResponse.json({ error: '비밀번호는 숫자 4~6자리입니다.' }, { status: 400 })
    const normalizedFloorPlan = normalizeFloorPlanDifficulty(floor_plan ?? [], normalizePlanDifficulty(difficulty)).floorPlan
    const planDifficulty = storedPlanDifficulty(normalizedFloorPlan, normalizePlanDifficulty(difficulty))
    const lang = postLanguage(body?.lang, body?.locale)

    if (!title?.trim()) return NextResponse.json({ error: '제목을 입력하세요' }, { status: 400 })

    const { data, error } = await admin
      .schema('limbus')
      .from('md_plans')
      .insert({
        ...authorColumns(author),
        title: title.trim(),
        description: description?.trim() ?? '',
        difficulty: planDifficulty,
        deck: deck ?? [],
        egos: egos ?? [],
        floor_plan: toJson(normalizedFloorPlan),
        gift_inventory: toJson(gift_inventory ?? []),
        tags: tags ?? [],
        lang,
      })
      .select('id')
      .single()

    if (error) {
      console.error('[planner] create:', error.message)
      return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
    }

    const { error: activityError } = userId
      ? await admin.schema('limbus').rpc('community_record_plan', { p_plan_id: data.id, p_user_id: userId })
      : { error: await recordGuestAuthorship(admin, author, 'plan', data.id, pin) }
    if (activityError) {
      // The answer stays the same; a delete that fails leaves a plan without its activity record, so it is logged.
      const { error: rollbackError } = await admin.schema('limbus').from('md_plans').delete().eq('id', data.id)
      if (rollbackError) console.error('[planner] rollback failed:', data.id, rollbackError.message)
      return NextResponse.json({ error: '플랜을 저장하지 못했습니다. 다시 시도해주세요.' }, { status: 500 })
    }

    const seriesError = await saveSeriesChoice(admin, { kind: 'plan', postId: data.id, userId, body })
    if (seriesError) return seriesError

    await writeAuditLog({
      actorId: userId,
      action: 'planner_create',
      targetType: 'planner',
      targetId: data.id,
      details: {
        difficulty: planDifficulty,
        lang,
        tagCount: Array.isArray(tags) ? tags.length : 0,
        deckCount: Array.isArray(deck) ? deck.length : 0,
        egoCount: Array.isArray(egos) ? egos.length : 0,
      },
    })

    revalidateTag(CACHE_TAGS.plansList, 'max')
    if (userId) after(() => pushForPost('plan', data.id))
    return NextResponse.json({ id: data.id }, { status: 201 })
  } catch {
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
