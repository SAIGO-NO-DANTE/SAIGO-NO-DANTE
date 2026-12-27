import { boardRange, parseBoardPage } from '@/lib/api/board-params'
import { withPostAuthors } from '@/lib/server/post-authors'
import type { createClient } from '@/lib/supabase/server'
import { isUuid } from '@/lib/utils/uuid'
import { deckMatchesAdvancedFilters, needsDeckFilterIndex, parseAdvancedDeckFilters, type DeckListRow } from './deck-list-filters'

type Client = Awaited<ReturnType<typeof createClient>>
type DeckList = { decks: DeckListRow[] } | { error: string }

const DECK_LIST_FILTER_BASE_SELECT = `
        id, user_id, title, description, tags, main_keywords, content_type, lang, vote_count, view_count, comment_count, created_at,
        guest_tag, profiles!decks_user_id_fkey(username)
      `
const DECK_LIST_FILTER_SELECT_WITH_SKILL_KEYWORDS = `
        id, user_id, title, description, tags, main_keywords, content_type, lang, vote_count, view_count, comment_count, created_at,
        guest_tag, profiles!decks_user_id_fkey(username),
        deck_identities(slot_order, identities(id, keywords, skill_keyword_list, skills(atk_type, skill_type))),
        deck_egos(grade)
      `
const DECK_LIST_FILTER_SELECT_LEGACY = `
        id, user_id, title, description, tags, content_type, lang, vote_count, view_count, comment_count, created_at,
        guest_tag, profiles!decks_user_id_fkey(username),
        deck_identities(slot_order, identities(id, keywords)),
        deck_egos(grade)
      `
const DECK_LIST_SELECT_WITH_SKILL_KEYWORDS = `
        id, user_id, title, description, tags, main_keywords, content_type, lang, vote_count, view_count, comment_count, created_at,
        guest_tag, profiles!decks_user_id_fkey(username),
        deck_identities(slot_order, gacksung, s1_count, s2_count, s3_count, identities(id, sinner_id, folder_name, game_id, keywords, skill_keyword_list, name_kr)),
        deck_egos(ego_id, grade)
      `
const DECK_LIST_SELECT_LEGACY = `
        id, user_id, title, description, tags, content_type, lang, vote_count, view_count, comment_count, created_at,
        guest_tag, profiles!decks_user_id_fkey(username),
        deck_identities(slot_order, gacksung, s1_count, s2_count, s3_count, identities(id, sinner_id, folder_name, game_id, keywords, name_kr)),
        deck_egos(ego_id, grade)
      `

function isMissingDeckKeywordColumnError(error: { message?: string } | null) {
  return Boolean(
    error?.message?.includes('skill_keyword_list') ||
    error?.message?.includes('main_keywords')
  )
}

async function decksWithIdentity(db: Client, identityId: string) {
  const { data, error } = await db.schema('limbus').from('deck_identities')
    .select('deck_id').eq('identity_id', identityId)
  if (error) throw error
  return [...new Set((data ?? []).map(row => row.deck_id))]
}

export async function loadDeckList(db: Client, params: URLSearchParams): Promise<DeckList> {
  const page = parseBoardPage(params)
  if ('error' in page) return page
  const filters = parseAdvancedDeckFilters(params)
  if ('error' in filters) return filters

  const identityId = params.get('identity_id')
  if (identityId && !isUuid(identityId)) return { error: 'identity_id가 올바르지 않습니다.' }
  const deckIds = identityId ? await decksWithIdentity(db, identityId) : null
  if (deckIds?.length === 0) return { decks: [] }

  const { lang, sort, offset, limit } = page.value
  const { hasAdvancedFilters, value: advanced } = filters

  function query(columns: string) {
    let rows = db.schema('limbus').from('decks').select<string, DeckListRow>(columns)
    if (sort === 'popular') rows = rows.order('vote_count', { ascending: false })
    rows = rows.order('created_at', { ascending: false }).order('id', { ascending: false })
    if (deckIds) rows = rows.in('id', deckIds)
    if (lang !== 'all') rows = rows.eq('lang', lang)
    return rows
  }

  const range = boardRange({ ...page.value, hasAdvancedFilters })
  const needsIndex = hasAdvancedFilters && needsDeckFilterIndex(advanced)
  let columns = DECK_LIST_SELECT_WITH_SKILL_KEYWORDS
  if (hasAdvancedFilters) columns = needsIndex ? DECK_LIST_FILTER_SELECT_WITH_SKILL_KEYWORDS : DECK_LIST_FILTER_BASE_SELECT
  let result = await query(columns).range(...range)
  if (isMissingDeckKeywordColumnError(result.error)) {
    const legacy = needsIndex ? DECK_LIST_FILTER_SELECT_LEGACY : DECK_LIST_SELECT_LEGACY
    result = await query(legacy).range(...range)
  }
  if (result.error) throw result.error

  const candidates = result.data ?? []
  if (!hasAdvancedFilters) return { decks: await withPostAuthors(candidates) }

  // Only a text search needs author names for every candidate. Otherwise fetch them for the final page.
  const searchesAuthors = advanced.searchTermsLower.length > 0
  const rows = searchesAuthors ? await withPostAuthors(candidates) : candidates
  const matches = rows.filter(deck => deckMatchesAdvancedFilters(deck, advanced)).slice(offset, offset + limit)
  if (!matches.length) return { decks: [] }

  const ids = matches.map(deck => deck.id)
  let full = await query(DECK_LIST_SELECT_WITH_SKILL_KEYWORDS).in('id', ids)
  if (isMissingDeckKeywordColumnError(full.error)) full = await query(DECK_LIST_SELECT_LEGACY).in('id', ids)
  if (full.error) throw full.error

  const cards = full.data ?? []
  const byId = new Map(cards.map(card => [card.id, card]))
  const decks: DeckListRow[] = []
  for (const match of matches) {
    const card = byId.get(match.id)
    if (!card) continue
    if (searchesAuthors) decks.push({ ...card, profiles: match.profiles ?? card.profiles })
    else decks.push(card)
  }
  return { decks: searchesAuthors ? decks : await withPostAuthors(decks) }
}
