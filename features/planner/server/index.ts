import { parseCsvParam } from '@/features/decks'
import { boardRange, getParam, matchesMode, parseBoardPage, parseFormationCount, parseModeParam } from '@/lib/api/board-params'
import { normalizePlannerListKeywords, planMatchesDifficulty, storedDifficultiesFor, stripPlanForList, type PlanSummary } from '@/lib/planner/strip-plan-for-list'
import { withPostAuthors } from '@/lib/server/post-authors'
import { createAdminClient } from '@/lib/supabase/admin'
import type { createClient } from '@/lib/supabase/server'
import { planFormationCount } from '../lib/plan-formation-count'
import { withFormationSkills } from './formation-skills'

type Client = Awaited<ReturnType<typeof createClient>>
type PlanQuery = Extract<ReturnType<typeof parsePlanListQuery>, { value: unknown }>['value']

const PLANNER_LIST_SELECT = 'id, title, description, difficulty, deck, egos, floor_plan, gift_inventory, tags, lang, vote_count, view_count, comment_count, created_at, user_id, guest_tag, profiles:user_id(username, avatar_url)'

export function parsePlanListQuery(params: URLSearchParams) {
  const page = parseBoardPage(params)
  if ('error' in page) return page
  const identityMode = parseModeParam(getParam(params, 'identity_mode', 'im'), 'identity_mode')
  if ('error' in identityMode) return identityMode
  const keywordMode = parseModeParam(getParam(params, 'keyword_tag_mode', 'ktm'), 'keyword_tag_mode')
  if ('error' in keywordMode) return keywordMode
  const formationCount = parseFormationCount(params)
  if ('error' in formationCount) return formationCount

  const user = params.get('userId')
  if (user !== null && user !== 'me') return { error: 'userId must be me' }

  const difficulty = params.get('difficulty')
  const identities = parseCsvParam(getParam(params, 'identity_ids', 'ids'))
  const keywords = normalizePlannerListKeywords(parseCsvParam(getParam(params, 'keyword_tags', 'kt')))
  // A normal floor may be part of a plan stored as hard. Its difficulty has to be checked after reading the floors.
  const hasAdvancedFilters = identities.length > 0 || keywords.length > 0 || formationCount.value !== null || difficulty === 'normal'
  return {
    value: {
      ...page.value,
      difficulty,
      tag: params.get('tag'),
      own: user === 'me',
      voted: params.get('votedBy') === 'me',
      identities,
      keywords,
      identityMode: identityMode.value,
      keywordMode: keywordMode.value,
      formationCount: formationCount.value,
      hasAdvancedFilters,
    },
  }
}

function matchesPlan(plan: PlanSummary, filters: PlanQuery) {
  const { difficulty, formationCount, identities, keywords, identityMode, keywordMode } = filters
  if (difficulty && !planMatchesDifficulty(plan.difficulty, plan.difficulty_summary, difficulty)) return false
  if (formationCount !== null && planFormationCount(plan.deck) !== formationCount) return false

  // Identity search includes the bench. Only active slots contribute combat keywords.
  if (identities.length) {
    const ids = new Set<string>()
    for (const slot of plan.deck ?? []) {
      if (typeof slot.identity_id === 'string' && slot.identity_id) ids.add(slot.identity_id)
    }
    if (!matchesMode(identities, ids, identityMode)) return false
  }
  if (!keywords.length) return true
  const available = normalizePlannerListKeywords([...(plan.filter_keywords ?? []), ...(plan.selected_keywords ?? [])])
  return matchesMode(keywords, new Set(available), keywordMode)
}

export async function loadPlanList(db: Client, filters: PlanQuery, userId: string | null) {
  const { lang, sort, tag, difficulty, offset, limit } = filters

  let votedPlanIds: string[] | null = null
  if (filters.voted && userId) {
    const { data, error } = await createAdminClient().schema('limbus')
      .from('md_plan_votes').select('plan_id').eq('user_id', userId)
    if (error) throw error
    votedPlanIds = (data ?? []).map(vote => vote.plan_id)
    if (!votedPlanIds.length) return { plans: [], total: 0 }
  }

  let query = db.schema('limbus').from('md_plans').select(PLANNER_LIST_SELECT, { count: 'exact' })
  if (filters.own && userId) query = query.eq('user_id', userId)
  if (votedPlanIds) query = query.in('id', votedPlanIds)
  if (difficulty) query = query.in('difficulty', storedDifficultiesFor(difficulty))
  if (tag) query = query.contains('tags', [tag])
  if (lang !== 'all') query = query.eq('lang', lang)
  if (sort === 'popular') query = query.order('vote_count', { ascending: false })
  const { data, count, error } = await query.order('created_at', { ascending: false }).range(...boardRange(filters))
  if (error) throw error

  const rows = await withPostAuthors(data ?? [])
  const enriched = await withFormationSkills(db, rows)
  const plans = enriched.map(stripPlanForList)
  if (!filters.hasAdvancedFilters) return { plans, total: count }

  const matches = plans.filter(plan => matchesPlan(plan, filters))
  return { plans: matches.slice(offset, offset + limit), total: matches.length }
}
