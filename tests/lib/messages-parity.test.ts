import { describe, expect, it } from 'vitest'
import en from '@/messages/en.json'
import ja from '@/messages/ja.json'
import ko from '@/messages/ko.json'

type Messages = { [key: string]: unknown }

const keysOf = (messages: Messages, prefix = ''): string[] =>
  Object.entries(messages).flatMap(([key, value]) => (value && typeof value === 'object' ? keysOf(value as Messages, `${prefix}${key}.`) : [`${prefix}${key}`]))

/** Keys of `from` that `other` does not have. */
const missingKeys = (from: Messages, other: Messages) => {
  const present = new Set(keysOf(other))
  return keysOf(from).filter(key => !present.has(key))
}

describe('ko/en/ja message keys match', () => {
  it('names a key that one language lacks', () => {
    expect(missingKeys({ planner: { title: 'a', guide: { step: 'b' } } }, { planner: { title: 'a', guide: {} } })).toEqual(['planner.guide.step'])
  })

  const languages: Record<string, Messages> = { ko, en, ja }
  it.each([
    ['ko', 'en'], ['ko', 'ja'], ['en', 'ko'], ['en', 'ja'], ['ja', 'ko'], ['ja', 'en'],
  ])('every %s key exists in %s', (from, other) => {
    expect(missingKeys(languages[from], languages[other])).toEqual([])
  })
})
