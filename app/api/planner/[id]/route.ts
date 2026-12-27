import { NextRequest, NextResponse } from 'next/server'
import { revalidateTag } from 'next/cache'
import { revalidatePostSeries, saveSeriesChoice } from '@/features/community/server'
import { ownsPost, resolveAuthor } from '@/features/account/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { CACHE_TAGS } from '@/lib/constants/cache-tags'
import { writeAuditLog } from '@/lib/server/audit'
import { normalizeFloorPlanDifficulty, normalizePlanDifficulty } from '@/lib/planner/floor-difficulty'
import { storedPlanDifficulty } from '@/lib/planner/strip-plan-for-list'
import type { TablesUpdate } from '@/lib/supabase/database.types'


// GET /api/planner/[id] — 플랜 상세
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params
    const admin = createAdminClient()

    const { data, error } = await admin
      .schema('limbus')
      .from('md_plans')
      .select('*, profiles:user_id(username, avatar_url)')
      .eq('id', id)
      .single()

    if (error || !data) return NextResponse.json({ error: '플랜을 찾을 수 없습니다' }, { status: 404 })

    const normalizedFloorPlan = normalizeFloorPlanDifficulty(data.floor_plan, data.difficulty).floorPlan

    // 조회수 증가는 POST /api/planner/[id]/view 전용 엔드포인트로 분리됨
    return NextResponse.json({
      ...data,
      floor_plan: normalizedFloorPlan,
    })
  } catch {
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

// PATCH /api/planner/[id] — 플랜 수정
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params
    const admin = createAdminClient()
    const resolved = await resolveAuthor(req, admin)
    if ('response' in resolved) return resolved.response
    const { author } = resolved
    const userId = author.kind === 'user' ? author.userId : null

    const { data: plan, error: planError } = await admin
      .schema('limbus')
      .from('md_plans')
      .select('id, user_id, difficulty, floor_plan')
      .eq('id', id)
      .single()
    if (planError) {
      console.error('[planner/[id]]', planError.message)
      return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
    }
    if (!plan || !(await ownsPost(admin, author, 'plan', plan))) return NextResponse.json({ error: '권한이 없습니다' }, { status: 403 })

    const body = await req.json().catch(() => null)
    if (body === null) return NextResponse.json({ error: '요청 형식이 올바르지 않습니다.' }, { status: 400 })
    const allowed = ['title', 'description', 'difficulty', 'deck', 'egos', 'floor_plan', 'gift_inventory', 'tags']
    const updates: Record<string, unknown> = { updated_at: new Date().toISOString() }
    for (const key of allowed) {
      if (key in body) updates[key] = body[key]
    }

    if ('difficulty' in body) {
      updates.difficulty = normalizePlanDifficulty(body.difficulty, normalizePlanDifficulty(plan.difficulty))
    }

    if ('floor_plan' in body || 'difficulty' in body) {
      const planDifficulty = 'difficulty' in updates ? updates.difficulty : plan.difficulty
      updates.floor_plan = normalizeFloorPlanDifficulty(
        'floor_plan' in body ? body.floor_plan : plan.floor_plan,
        planDifficulty,
      ).floorPlan
      updates.difficulty = storedPlanDifficulty(updates.floor_plan, normalizePlanDifficulty(planDifficulty))
    }

    const { error } = await admin.schema('limbus').from('md_plans').update(updates as TablesUpdate<'md_plans'>).eq('id', id)
    if (error) {
      console.error('[planner/[id]]', error.message)
      return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
    }

    const seriesError = await saveSeriesChoice(admin, { kind: 'plan', postId: id, userId, body })
    if (seriesError) return seriesError

    await writeAuditLog({
      actorId: userId,
      action: 'planner_update',
      targetType: 'planner',
      targetId: id,
      details: {
        fields: Object.keys(updates).filter(field => field !== 'updated_at'),
      },
    })

    revalidateTag(CACHE_TAGS.plan(id), 'max')
    revalidateTag(CACHE_TAGS.plansList, 'max')
    return NextResponse.json({ ok: true })
  } catch {
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

// DELETE /api/planner/[id] — 플랜 삭제
export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params
    const admin = createAdminClient()
    const resolved = await resolveAuthor(req, admin)
    if ('response' in resolved) return resolved.response
    const { author } = resolved
    const userId = author.kind === 'user' ? author.userId : null

    const { data: plan, error: planError } = await admin.schema('limbus').from('md_plans').select('id, user_id').eq('id', id).single()
    if (planError) {
      console.error('[planner/[id]]', planError.message)
      return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
    }
    if (!plan || !(await ownsPost(admin, author, 'plan', plan))) return NextResponse.json({ error: '권한이 없습니다' }, { status: 403 })

    await revalidatePostSeries(admin, 'plan', id)
    const { error } = await admin.schema('limbus').from('md_plans').delete().eq('id', id)
    if (error) {
      console.error('[planner/[id]]', error.message)
      return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
    }

    await writeAuditLog({
      actorId: userId,
      action: 'planner_delete',
      targetType: 'planner',
      targetId: id,
    })

    revalidateTag(CACHE_TAGS.plan(id), 'max')
    revalidateTag(CACHE_TAGS.plansList, 'max')
    return NextResponse.json({ ok: true })
  } catch {
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
