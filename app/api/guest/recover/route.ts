import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { guestKeyFrom, guestKeyHash, guestPinHash } from '@/features/account/server'
import { isGuestPin } from '@/features/account'
import { checkRequestRateLimit, rateLimitResponse } from '@/lib/server/rate-limit'
import { writeAuditLog } from '@/lib/server/audit'
import { isUuid } from '@/lib/utils/uuid'

const refuse = (code: string, status: number) => NextResponse.json({ code }, { status })
/** What limbus.guest_pin_recover answers when it does not hand the post over. */
const REFUSALS: Record<string, [code: string, status: number]> = { wrong: ['wrong_pin', 403], locked: ['pin_locked', 429], none: ['no_pin', 404] }
const AUDIT_TARGET = { deck: 'deck', plan: 'planner' } as const

/**
 * POST /api/guest/recover — a guest whose browser lost the key that wrote a post proves the post is theirs with its
 * password; the post then belongs to the key of this request.
 * Body: { kind: 'deck' | 'plan', id, pin }.
 * Refusals carry a code: wrong_pin, pin_locked (five wrong tries, 24 hours), no_pin.
 */
export async function POST(request: Request) {
  const key = guestKeyFrom(request)
  if (!key) return refuse('invalid_request', 400)
  // By address: a first line only (kept per server instance). The tries of a post are counted in the database.
  const limit = checkRequestRateLimit(request, { bucket: 'report', scope: 'guest:recover' })
  if (!limit.allowed) return rateLimitResponse(limit)
  const body = await request.json().catch(() => null) as { kind?: unknown; id?: unknown; pin?: unknown } | null
  const { kind, id: target, pin } = body ?? {}
  if ((kind !== 'deck' && kind !== 'plan') || typeof target !== 'string' || !isUuid(target) || typeof pin !== 'string' || !isGuestPin(pin)) {
    return refuse('invalid_request', 400)
  }

  try {
    const db = createAdminClient().schema('limbus')
    // Hashed as the database writes ids (lower case): an address typed in capitals names the same post.
    const id = target.toLowerCase()
    const keyHash = guestKeyHash(key)
    const { data, error } = await db.rpc('guest_pin_recover', { p_kind: kind, p_id: id, p_pin_hash: guestPinHash(kind, id, pin), p_key_hash: keyHash })
    if (error) throw error
    if (data !== 'ok') { const [code, status] = REFUSALS[data as string] ?? REFUSALS.none; return refuse(code, status) }
    // Who took it: the tag this key's posts are shown with.
    await writeAuditLog({ actorId: null, action: 'guest_recover', targetType: AUDIT_TARGET[kind], targetId: id, details: { tag: keyHash.slice(0, 4) } })
    return NextResponse.json({ ok: true })
  } catch (error) {
    console.error('guest recover', error)
    return NextResponse.json({ error: '불러오지 못했습니다.' }, { status: 500 })
  }
}
