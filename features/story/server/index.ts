import 'server-only'
import { cacheLife, cacheTag } from 'next/cache'
import { STORAGE_BASE } from '@/lib/constants/game'
import { CACHE_TAGS } from '@/lib/constants/cache-tags'
import { storyAssetUrl, type StoryIndexEntry, type StorySubchapter } from '../lib/map'

export { pickText, type StoryIndexEntry } from '../lib/map'

/** The story map export (Limbus Assets pipeline/story_map.py) in Storage; NEXT_PUBLIC_STORY_MAP_BASE points a dev server at a local copy. */
export const STORY_MAP_BASE = process.env.NEXT_PUBLIC_STORY_MAP_BASE || `${STORAGE_BASE}/story-map`
export const STORY_MAP_PAGE_BASE = storyAssetUrl(STORY_MAP_BASE)

async function read<T>(path: string): Promise<T | null> {
  const res = await fetch(`${STORY_MAP_BASE}/${path}`)
  return res.ok ? res.json() as Promise<T> : null
}

export async function getStoryIndex(): Promise<StoryIndexEntry[]> {
  'use cache'
  cacheLife('max')
  cacheTag(CACHE_TAGS.gameData)
  return ((await read<StoryIndexEntry[]>('index.json')) ?? []).filter(e => !isCollab(e))
}

/** The collab 선의의 순례 (LC-PC, 9120/9121) is left out (USER 2026-11-09): the game keeps its data but no longer ships
 * its map, dungeon floor or pictures (the client looks up StageMap_9120 and finds nothing). */
const isCollab = (e: { number: string }) => !/^\d+(\.\d+)?$/.test(e.number)

export async function getStorySubchapter(id: number): Promise<StorySubchapter | null> {
  'use cache'
  cacheLife('max')
  cacheTag(CACHE_TAGS.gameData)
  const sub = await read<StorySubchapter>(`sub/${id}.json`)
  return sub && !isCollab(sub) ? sub : null
}
