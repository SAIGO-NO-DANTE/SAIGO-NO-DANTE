import type { createClient } from '@/lib/supabase/server'

type Client = Awaited<ReturnType<typeof createClient>>
type PlanRow = Record<string, unknown>
type SkillRow = {
  identity_id: string | null
  skill_type: string | null
  atk_type?: string | null
}

function isCombatType(value: unknown): value is 'slash' | 'pierce' | 'blunt' {
  return value === 'slash' || value === 'pierce' || value === 'blunt'
}

function activeIdentity(slot: unknown) {
  if (!slot || typeof slot !== 'object') return null
  if (!('identity_id' in slot) || typeof slot.identity_id !== 'string') return null
  const active = 'slot_order' in slot && typeof slot.slot_order === 'number' && slot.slot_order < 99
  return active ? slot.identity_id : null
}

async function readSkills(db: Client, ids: string[]): Promise<SkillRow[]> {
  const skills = db.schema('limbus').from('skills')
  const result = await skills.select('identity_id, skill_type, atk_type')
    .in('identity_id', ids).eq('uptie_level', 4)
  if (!result.error) return result.data ?? []
  if (!result.error.message.includes('atk_type')) throw result.error

  // Before the attack type column existed, skill_type carried the combat type.
  const fallback = await db.schema('limbus').from('skills')
    .select('identity_id, skill_type').in('identity_id', ids).eq('uptie_level', 4)
  if (fallback.error) throw fallback.error
  return fallback.data ?? []
}

export async function withFormationSkills(db: Client, plans: PlanRow[]) {
  const identities = new Set<string>()
  for (const plan of plans) {
    if (!Array.isArray(plan.deck)) continue
    for (const slot of plan.deck) {
      const id = activeIdentity(slot)
      if (id) identities.add(id)
    }
  }
  if (!identities.size) return plans

  const attacks = new Map<string, Set<string>>()
  for (const skill of await readSkills(db, [...identities])) {
    const type = skill.atk_type ?? skill.skill_type
    if (!skill.identity_id || !isCombatType(type)) continue
    const types = attacks.get(skill.identity_id) ?? new Set<string>()
    types.add(type)
    attacks.set(skill.identity_id, types)
  }
  if (!attacks.size) return plans

  return plans.map(plan => {
    if (!Array.isArray(plan.deck)) return plan
    const deck = plan.deck.map(slot => {
      const id = activeIdentity(slot)
      if (!id) return slot
      const types = attacks.get(id)
      if (!types) return slot
      const saved = Array.isArray(slot.skill_types) ? slot.skill_types.filter(isCombatType) : []
      return { ...slot, skill_types: [...new Set([...saved, ...types])] }
    })
    return { ...plan, deck }
  })
}
