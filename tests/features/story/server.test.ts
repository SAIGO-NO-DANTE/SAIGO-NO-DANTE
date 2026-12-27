import { afterEach, expect, it, vi } from 'vitest'

vi.mock('next/cache', () => ({ cacheLife: vi.fn(), cacheTag: vi.fn() }))

afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
  vi.resetModules()
})

it('requests the export from the local server and gives browsers a same-site path', async () => {
  vi.stubEnv('NEXT_PUBLIC_STORY_MAP_BASE', 'http://127.0.0.1:8080/maps')
  const { getStoryIndex, STORY_MAP_PAGE_BASE } = await import('@/features/story/server')
  const entries = [{ number: '1' }, { number: '6.5' }, { number: 'LC-PC' }]
  const fetchMap = vi.fn(async () => Response.json(entries))
  vi.stubGlobal('fetch', fetchMap)

  expect(STORY_MAP_PAGE_BASE).toBe('/maps')
  expect(await getStoryIndex()).toEqual(entries.slice(0, 2))
  expect(fetchMap).toHaveBeenCalledWith('http://127.0.0.1:8080/maps/index.json')
})

it('keeps remote asset URLs and skips chapters missing their map data', async () => {
  vi.stubEnv('NEXT_PUBLIC_STORY_MAP_BASE', 'https://assets.example.test/maps')
  const { getStoryIndex, getStorySubchapter, STORY_MAP_PAGE_BASE } = await import('@/features/story/server')
  vi.stubGlobal('fetch', async (url: string) => {
    if (url.endsWith('/sub/1.json')) return Response.json({ id: 1, number: '1' })
    if (url.endsWith('/sub/9120.json')) return Response.json({ id: 9120, number: 'LC-PC' })
    return new Response(null, { status: 404 })
  })

  expect(STORY_MAP_PAGE_BASE).toBe('https://assets.example.test/maps')
  expect(await getStoryIndex()).toEqual([])
  expect(await getStorySubchapter(1)).toEqual({ id: 1, number: '1' })
  expect(await getStorySubchapter(9120)).toBeNull()
  expect(await getStorySubchapter(2)).toBeNull()
})

it('uses the selected language, then Korean and English, keeping intentionally empty labels', async () => {
  const { pickText } = await import('@/features/story/server')
  expect(pickText({ ja: '', ko: '하나' }, 'ja')).toBe('')
  expect(pickText({ ko: '하나', en: 'One' }, 'ja')).toBe('하나')
  expect(pickText({ en: 'One' }, 'ja')).toBe('One')
  expect(pickText(null, 'ko')).toBe('')
})
