import { SUPPORTED_LANGS, type SupportedLang } from '@/lib/i18n/types'

const DEFAULT_PAGE_SIZE = 20
const MAX_PAGE_SIZE = 50
const ADVANCED_FILTER_CANDIDATE_LIMIT = 1000

export type FilterMode = 'or' | 'and'

type BoardPage = {
  lang: SupportedLang | 'all'
  limit: number
  offset: number
  sort: string
}

function isBoardLanguage(value: unknown): value is SupportedLang {
  return SUPPORTED_LANGS.some(lang => lang.value === value)
}

export function postLanguage(...values: unknown[]): SupportedLang {
  return values.find(isBoardLanguage) ?? 'ko'
}

export function parseBoardPage(params: URLSearchParams): { value: BoardPage } | { error: string } {
  const lang = params.get('lang') ?? 'all'
  if (lang !== 'all' && !isBoardLanguage(lang)) return { error: 'lang must be one of ko, en, ja, all' }

  const rawLimit = params.get('limit') ?? String(DEFAULT_PAGE_SIZE)
  const limit = Number(rawLimit)
  if (!/^\d+$/.test(rawLimit) || !Number.isSafeInteger(limit) || limit < 1) {
    return { error: 'limit must be a positive integer' }
  }

  const rawOffset = params.get('offset') ?? '0'
  const offset = Number(rawOffset)
  if (!/^\d+$/.test(rawOffset) || !Number.isSafeInteger(offset)) {
    return { error: 'offset must be a non-negative integer' }
  }

  return { value: { lang, limit: Math.min(limit, MAX_PAGE_SIZE), offset, sort: params.get('sort') || 'latest' } }
}

// Advanced filters run on the server after fetching candidates. Only ordinary lists page in Postgres.
export function boardRange({ offset, limit, hasAdvancedFilters }: BoardPage & { hasAdvancedFilters: boolean }): [number, number] {
  if (hasAdvancedFilters) return [0, ADVANCED_FILTER_CANDIDATE_LIMIT - 1]
  return [offset, offset + limit - 1]
}

export function getParam(params: URLSearchParams, name: string, alias: string) {
  return params.get(name) ?? params.get(alias)
}

export function parseModeParam(value: string | null, name: string): { value: FilterMode } | { error: string } {
  if (!value || value === 'or') return { value: 'or' }
  if (value === 'and') return { value }
  return { error: `${name} must be one of or, and` }
}

export function parseBoundedIntegerFilter(
  value: string | null,
  name: string,
  max: number,
): { value: number | null } | { error: string } {
  if (!value) return { value: null }
  const parsed = Number(value)
  if (!/^\d+$/.test(value) || !Number.isSafeInteger(parsed) || parsed < 1 || parsed > max) {
    return { error: `${name} must be an integer from 1 to ${max}` }
  }
  return { value: parsed }
}

export function parseFormationCount(params: URLSearchParams) {
  return parseBoundedIntegerFilter(getParam(params, 'formation_count', 'fc'), 'formation_count', 12)
}

export function matchesMode(required: string[], available: Set<string>, mode: FilterMode) {
  if (!required.length) return true
  return mode === 'and'
    ? required.every(item => available.has(item))
    : required.some(item => available.has(item))
}
