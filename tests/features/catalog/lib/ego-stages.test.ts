import { describe, expect, it } from 'vitest'
import type { EGO } from '@/lib/types'
import { egoPassivesAtStage } from '@/features/catalog/lib/ego-stages'

const passive = (over: Record<string, unknown>) => ({ game_passive_id: 2010211, name: 'n', min_stage: 1, max_stage: 5, description: '', ...over })

describe('egoPassivesAtStage', () => {
  it('lists the passives of the stage one by one', () => {
    const ego = { game_id: '20102', stage_passives: [
      passive({ game_passive_id: 2010211, description: '가', max_stage: 4 }),
      passive({ game_passive_id: 2010212, description: '나', min_stage: 5 }),
    ] } as unknown as EGO
    expect(egoPassivesAtStage(ego, 3).map(p => p.description)).toEqual(['가'])
    expect(egoPassivesAtStage(ego, 5).map(p => p.description)).toEqual(['나'])
  })

  it('puts the passives of the E.G.O itself before one it shares with others (a synergy passive)', () => {
    const ego = { game_id: '20102', stage_passives: [
      passive({ game_passive_id: 50003, name: '4번째 성냥불', min_stage: 5 }),
      passive({ game_passive_id: 2010212, name: '불티', min_stage: 5 }),
    ] } as unknown as EGO
    expect(egoPassivesAtStage(ego, 5).map(p => p.name)).toEqual(['불티', '4번째 성냥불'])
  })

  it('shows the one joined passive of an E.G.O that has no rows by stage', () => {
    const ego = { passive_name: '이름', passive_content: '글', passive_name_en: 'Name', passive_content_en: 'Text' } as unknown as EGO
    expect(egoPassivesAtStage(ego, 4)).toMatchObject([{ name: '이름', description: '글', name_en: 'Name', description_en: 'Text' }])
    expect(egoPassivesAtStage({ passive_name: null } as unknown as EGO, 4)).toEqual([])
  })
})
