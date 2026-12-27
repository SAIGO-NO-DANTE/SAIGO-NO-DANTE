import { NextRequest } from 'next/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fakeDb, type Query, type Reply } from '../../helpers/fake-db'
import { GET as decks } from '@/app/api/decks/route'
import { GET as plans } from '@/app/api/planner/route'

let reply: (query: Query) => Reply | undefined
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => fakeDb(query => reply(query)) }))
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: () => fakeDb(query => reply(query)) }))
vi.mock('next-auth', () => ({ getServerSession: async () => null }))
vi.mock('@/lib/auth', () => ({ authOptions: {} }))
vi.mock('@/lib/push/send', () => ({ pushForPost: async () => {} }))

const request = (query: string) => new NextRequest(`http://localhost/api/board?${query}`)

beforeEach(() => {
  reply = () => ({ data: [], count: 0 })
})

describe.each([{ name: 'decks', get: decks }, { name: 'planner', get: plans }])('$name list query', ({ get }) => {
  it.each([
    ['lang=fr&limit=0', 'lang must be one of ko, en, ja, all'],
    ['limit=0', 'limit must be a positive integer'],
    ['offset=9007199254740992', 'offset must be a non-negative integer'],
    ['im=not', 'identity_mode must be one of or, and'],
    ['ktm=not', 'keyword_tag_mode must be one of or, and'],
    ['fc=13', 'formation_count must be an integer from 1 to 12'],
  ])('rejects %s', async (query, error) => {
    const response = await get(request(query))
    expect(response.status).toBe(400)
    expect(await response.json()).toEqual({ error })
  })

  it('prefers explicit names to aliases, including empty values', async () => {
    const response = await get(request('identity_mode=and&im=bad&formation_count=&fc=13'))
    expect(response.status).toBe(200)
  })

  it('keeps query failures distinct from empty pages and hides database details', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    try {
      reply = () => ({ error: { message: 'internal table error' } })
      const response = await get(request(''))
      expect(response.status).toBe(500)
      expect((await response.json()).error).not.toContain('internal table error')
    } finally {
      log.mockRestore()
    }
  })
})

it('only caches anonymous deck lists at the CDN', async () => {
  const guest = await decks(request(''))
  expect(guest.headers.get('cache-control')).toBe('public, max-age=0, s-maxage=30, stale-while-revalidate=120')
  const signedIn = request('')
  signedIn.cookies.set('next-auth.session-token', 'test')
  expect((await decks(signedIn)).headers.has('cache-control')).toBe(false)
})

it('returns hydrated deck cards in candidate order and falls back when keyword columns are absent', async () => {
  const cards = ['first', 'second', 'other'].map(id => ({
    id, title: id, deck_identities: [{ slot_order: 1, identities: { id: id === 'other' ? 'y' : 'x' } }],
  }))
  reply = ({ table, payload }) => {
    if (table !== 'decks') return { data: [] }
    const { columns } = payload as { columns: string }
    if (columns.includes('main_keywords')) return { error: { message: 'column main_keywords missing' } }
    if (columns.includes('gacksung')) return { data: [...cards].reverse().map(card => ({ ...card, description: 'full' })) }
    return { data: cards }
  }
  const response = await decks(request('fc=1&ids=x'))
  expect(await response.json()).toMatchObject([{ id: 'first', description: 'full' }, { id: 'second', description: 'full' }])
})

it('filters by active skill types and benched identity before slicing the plan page', async () => {
  const rows = ['first', 'second', 'other'].map(id => ({
    id, deck: [{ slot_order: 1, identity_id: id }, { slot_order: 99, identity_id: 'bench' }],
  }))
  reply = ({ table, payload }) => {
    if (table === 'md_plans') return { data: rows, count: rows.length }
    if (table !== 'skills') return { data: [] }
    const { columns } = payload as { columns: string }
    if (columns.includes('atk_type')) return { error: { message: 'column atk_type missing' } }
    return { data: ['first', 'second', 'bench'].map(identity_id => ({ identity_id, skill_type: 'slash' })) }
  }
  const response = await plans(request('kt=slash&ids=bench&offset=1&limit=1'))
  expect(await response.json()).toMatchObject({ plans: [{ id: 'second', filter_keywords: ['참격'] }], total: 2 })
})

it('requires a session to list personal plans', async () => {
  for (const query of ['userId=me', 'votedBy=me']) {
    expect((await plans(request(query))).status).toBe(401)
  }
})
