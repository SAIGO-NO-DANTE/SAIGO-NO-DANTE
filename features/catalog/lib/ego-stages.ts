import type { EGO, EGOSkill } from '@/lib/types'

export function egoStages(skills: EGOSkill[]): number[] {
  return [...new Set(skills.map(skill => skill.construeLevel))]
    .filter(level => Number.isInteger(level) && level >= 1 && level <= 5)
    .sort((a, b) => a - b)
}

export function egoSkillsAtStage(skills: EGOSkill[], level: number): EGOSkill[] {
  const groups = new Map<string, EGOSkill[]>()
  for (const skill of skills) {
    const key = String(skill.gameSkillId ?? skill.name)
    const group = groups.get(key) ?? []
    group.push(skill)
    groups.set(key, group)
  }
  return [...groups.values()].flatMap(group => {
    const eligible = group.filter(skill => skill.construeLevel <= level)
      .sort((a, b) => b.construeLevel - a.construeLevel)
    return eligible[0] ? [eligible[0]] : []
  })
}

/**
 * The passives of one stage, one entry each: those of the E.G.O itself first (their number starts with its own), then one it
 * shares with other E.G.O (a synergy passive). An E.G.O without rows by stage shows its one joined passive.
 */
export function egoPassivesAtStage(ego: EGO, stage: number): NonNullable<EGO['stage_passives']> {
  if (!ego.stage_passives) {
    return ego.passive_name ? [{
      game_passive_id: 0, min_stage: 1, max_stage: 5,
      name: ego.passive_name, name_en: ego.passive_name_en, name_jp: ego.passive_name_jp,
      description: ego.passive_content ?? '', description_en: ego.passive_content_en, description_jp: ego.passive_content_jp,
    }] : []
  }
  const shared = (id: number) => Number(!String(id).startsWith(String(ego.game_id)))
  return ego.stage_passives
    .filter(passive => stage >= passive.min_stage && stage <= passive.max_stage)
    .sort((a, b) => shared(a.game_passive_id) - shared(b.game_passive_id) || a.game_passive_id - b.game_passive_id)
}
