import { notePlainText } from '@/lib/notes/blocks'
import { parseCsvParam } from '../lib/filter-params'
import { parseSearchQuery, type ParsedSearch } from '@/lib/search/board-query'
import { THEME_KEYWORDS, normalizeThemeKeyword } from '@/lib/constants/keywords'
import {
  DECK_MAIN_KEYWORDS,
  computeDeckMainKeywordsFromSlots,
} from '@/lib/decks/keyword-rules'
import type { SupportedLang } from '@/lib/i18n/types'
import { getParam, matchesMode, parseBoundedIntegerFilter, parseFormationCount, parseModeParam, type FilterMode } from '@/lib/api/board-params'

const PINNED_DECK_KEYWORD_SET = new Set<string>(DECK_MAIN_KEYWORDS)
const THEME_KEYWORD_SET = new Set<string>(THEME_KEYWORDS)

type ProfileRow = { username?: string | null }
type DeckIdentityRow = {
  slot_order: number | null
  identities: {
    id?: string | null
    sinner_id?: string | null
    folder_name?: string | null
    game_id?: string | null
    keywords?: string[] | null
    skill_keyword_list?: string[] | null
    skills?: Array<{
      atk_type?: string | null
      skill_type?: string | null
    }> | null
    name_kr?: string | null
  } | null
}
type DeckEgoRow = {
  ego_id?: string | null
  grade?: string | null
}
export type DeckListRow = {
  id: string
  user_id?: string | null
  title: string
  description: string | null
  tags: string[] | null
  main_keywords?: string[] | null
  content_type?: string | null
  lang?: SupportedLang | null
  vote_count: number
  view_count: number
  comment_count?: number | null
  created_at: string
  profiles?: ProfileRow | ProfileRow[] | null
  deck_identities?: DeckIdentityRow[] | null
  deck_egos?: DeckEgoRow[] | null
}
type AdvancedDeckFilters = {
  q: string
  parsedSearch: ParsedSearch
  searchTermsLower: string[]
  contentType: string | null
  tags: string[]
  mainKeywords: string[]
  mainKeywordMode: FilterMode
  keywordTags: string[]
  keywordTagMode: FilterMode
  formationCount: number | null
  minInfoScore: number | null
  identityIds: string[]
  identityMode: FilterMode
}
type DeckFilterIndex = {
  mainKeywords: Set<string>
  keywordTags: Set<string>
  identityIds: Set<string>
  formationCount: number
  infoScore: number
}

export function parseAdvancedDeckFilters(searchParams: URLSearchParams): { value: AdvancedDeckFilters; hasAdvancedFilters: boolean } | { error: string } {
  const mainKeywordModeResult = parseModeParam(getParam(searchParams, 'main_keyword_mode', 'km'), 'main_keyword_mode')
  if ('error' in mainKeywordModeResult) return mainKeywordModeResult

  const keywordTagModeResult = parseModeParam(getParam(searchParams, 'keyword_tag_mode', 'ktm'), 'keyword_tag_mode')
  if ('error' in keywordTagModeResult) return keywordTagModeResult

  const identityModeResult = parseModeParam(getParam(searchParams, 'identity_mode', 'im'), 'identity_mode')
  if ('error' in identityModeResult) return identityModeResult

  const formationCountResult = parseFormationCount(searchParams)
  if ('error' in formationCountResult) return formationCountResult

  const minInfoScoreResult = parseBoundedIntegerFilter(getParam(searchParams, 'min_info_score', 'score'), 'min_info_score', 3)
  if ('error' in minInfoScoreResult) return minInfoScoreResult

  const q = searchParams.get('q')?.trim() ?? ''
  const parsedSearch = parseSearchQuery(q)
  const value = {
    q,
    parsedSearch,
    searchTermsLower: parsedSearch.terms.map(term => term.toLowerCase()),
    contentType: getParam(searchParams, 'content_type', 'ct')?.trim() || null,
    tags: parseCsvParam(searchParams.get('tags')),
    mainKeywords: parseCsvParam(getParam(searchParams, 'main_keywords', 'kw')),
    mainKeywordMode: mainKeywordModeResult.value,
    keywordTags: parseCsvParam(getParam(searchParams, 'keyword_tags', 'kt')),
    keywordTagMode: keywordTagModeResult.value,
    formationCount: formationCountResult.value,
    minInfoScore: minInfoScoreResult.value,
    identityIds: parseCsvParam(getParam(searchParams, 'identity_ids', 'ids')),
    identityMode: identityModeResult.value,
  }

  return {
    value,
    hasAdvancedFilters: Boolean(
      value.q ||
      value.contentType ||
      value.tags.length > 0 ||
      value.mainKeywords.length > 0 ||
      value.keywordTags.length > 0 ||
      value.formationCount !== null ||
      value.minInfoScore !== null ||
      value.identityIds.length > 0
    ),
  }
}

function getProfileUsername(deck: DeckListRow) {
  const profile = Array.isArray(deck.profiles) ? deck.profiles[0] : deck.profiles
  return profile?.username ?? ''
}

function getIdentityKeywords(identity: NonNullable<DeckIdentityRow['identities']>) {
  return identity.skill_keyword_list && identity.skill_keyword_list.length > 0
    ? identity.skill_keyword_list
    : (identity.keywords ?? [])
}

function buildDeckFilterIndex(deck: DeckListRow): DeckFilterIndex {
  const keywordTags = new Set<string>()
  const identityIds = new Set<string>()
  let formationCount = 0

  for (const slot of deck.deck_identities ?? []) {
    const identity = slot.identities
    if (identity?.id) identityIds.add(identity.id)
    if ((slot.slot_order ?? 99) === 99 || !identity) continue
    formationCount++

    for (const rawKeyword of getIdentityKeywords(identity)) {
      const keyword = rawKeyword.trim()
      if (!keyword) continue
      keywordTags.add(keyword)

      const normalized = normalizeThemeKeyword(keyword)
      if (THEME_KEYWORD_SET.has(normalized)) keywordTags.add(normalized)
    }
  }

  const persistedMainKeywords = (deck.main_keywords ?? [])
    .map(keyword => normalizeThemeKeyword(keyword.trim()))
    .filter(keyword => PINNED_DECK_KEYWORD_SET.has(keyword))
  const mainKeywords = new Set(
    persistedMainKeywords.length > 0
      ? persistedMainKeywords
      : computeDeckMainKeywordsFromSlots(deck.deck_identities ?? [])
  )

  for (const rawTag of deck.tags ?? []) {
    const normalized = normalizeThemeKeyword(rawTag.trim())
    if (PINNED_DECK_KEYWORD_SET.has(normalized)) mainKeywords.add(normalized)
  }

  const hasFormationOrder = formationCount > 0
  const hasNonDefaultEgo = (deck.deck_egos ?? []).some(ego => {
    const grade = typeof ego.grade === 'string' ? ego.grade.trim().toUpperCase() : ''
    return grade !== '' && grade !== 'ZAYIN' && grade !== 'BASIC' && grade !== '기본'
  })
  const hasDescription = notePlainText(deck.description ?? '').length >= 20

  return {
    mainKeywords,
    keywordTags,
    identityIds,
    formationCount,
    infoScore: Number(hasFormationOrder) + Number(hasNonDefaultEgo) + Number(hasDescription),
  }
}

function deckMatchesSearch(deck: DeckListRow, filters: AdvancedDeckFilters) {
  if (filters.searchTermsLower.length === 0) return true
  const searchText = [
    deck.title,
    notePlainText(deck.description ?? ''),
    getProfileUsername(deck),
    ...(deck.tags ?? []),
  ].join('\n').toLowerCase()

  return filters.parsedSearch.mode === 'and'
    ? filters.searchTermsLower.every(term => searchText.includes(term))
    : filters.searchTermsLower.some(term => searchText.includes(term))
}

export function needsDeckFilterIndex(filters: AdvancedDeckFilters) {
  return filters.mainKeywords.length > 0 ||
    filters.keywordTags.length > 0 ||
    filters.formationCount !== null ||
    filters.minInfoScore !== null ||
    filters.identityIds.length > 0
}

export function deckMatchesAdvancedFilters(deck: DeckListRow, filters: AdvancedDeckFilters) {
  if (filters.contentType && deck.content_type !== filters.contentType) return false
  if (filters.tags.length > 0 && !filters.tags.some(tag => (deck.tags ?? []).includes(tag))) return false
  if (!deckMatchesSearch(deck, filters)) return false

  if (!needsDeckFilterIndex(filters)) return true

  const index = buildDeckFilterIndex(deck)
  if (!matchesMode(filters.mainKeywords, index.mainKeywords, filters.mainKeywordMode)) return false
  if (!matchesMode(filters.keywordTags, index.keywordTags, filters.keywordTagMode)) return false
  if (filters.formationCount !== null && index.formationCount !== filters.formationCount) return false
  if (filters.minInfoScore !== null && index.infoScore < filters.minInfoScore) return false
  if (!matchesMode(filters.identityIds, index.identityIds, filters.identityMode)) return false

  return true
}
