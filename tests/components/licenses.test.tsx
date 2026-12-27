import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it, vi } from 'vitest'

vi.mock('next-intl/server', async () => {
  const { createTranslator } = await import('next-intl')
  const catalogs: Record<string, unknown> = {
    ko: (await import('@/messages/ko.json')).default,
    en: (await import('@/messages/en.json')).default,
    ja: (await import('@/messages/ja.json')).default,
  }
  return {
    getTranslations: async ({ locale, namespace }: { locale: string; namespace?: string }) =>
      createTranslator({ locale, messages: catalogs[locale] as never, namespace: namespace as never }),
  }
})
vi.mock('next/cache', () => ({ cacheLife: () => {} }))

it('the footer links the licenses page, labelled in the page language', async () => {
  const { default: Footer } = await import('@/components/layout/Footer')
  const labels: Record<string, string> = { ko: '라이선스', en: 'Licenses', ja: 'ライセンス' }
  for (const lang of ['ko', 'en', 'ja']) {
    const html = renderToStaticMarkup(await Footer({ lang }))
    expect(html).toMatch(new RegExp(`<a [^>]*href="/${lang}/licenses"[^>]*>${labels[lang]}</a>`))
  }
})

it('the licenses page names each font and the Spine runtime with its holder and license, linked to the license text', async () => {
  const { LICENSES } = await import('@/lib/legal/licenses')
  const { default: LicensesPage } = await import('@/app/[lang]/licenses/page')
  const names = LICENSES.flatMap(group => group.items.map(item => item.name))
  for (const name of ['Pretendard', 'M PLUS 1p', 'Corporate Logo', 'Noto Sans Mono', 'Paperlogy', 'Bebas Kai', 'Mikodacs', 'KOTRA Bold', 'S-Core Dream', 'Excelsior Sans', 'Perfect DOS VGA 437', 'Spine Runtimes']) expect(names).toContain(name)
  for (const item of LICENSES.flatMap(group => group.items)) {
    expect(item.holder).toBeTruthy()
    // A license text the site serves itself is really there.
    if (item.url.startsWith('/')) expect(existsSync(join(process.cwd(), 'public', item.url))).toBe(true)
  }
  for (const lang of ['ko', 'en', 'ja']) {
    const html = renderToStaticMarkup(await LicensesPage({ params: Promise.resolve({ lang }) }))
    expect(html).toContain('Esoteric Software LLC')
    expect(html).toContain('href="/licenses/spine-runtimes.txt"')
    expect(html).toContain('SIL Open Font License 1.1')
    // The distributors' own terms are named in the page language, never as a raw key.
    expect(html).not.toMatch(/>(kogl1|scoreFont|dafontFree|authorFree)</)
  }
  const ko = renderToStaticMarkup(await LicensesPage({ params: Promise.resolve({ lang: 'ko' }) }))
  expect(ko).toContain('공공누리 제1유형(출처표시)')
  expect(ko).toContain('에스코어 글꼴 라이선스')
})

it('the licenses page says the game assets belong to Project Moon, in every language', async () => {
  const { default: LicensesPage } = await import('@/app/[lang]/licenses/page')
  for (const [lang, word] of [['ko', '스킬 애니메이션'], ['en', 'skill animations'], ['ja', 'スキルアニメーション']]) {
    const html = renderToStaticMarkup(await LicensesPage({ params: Promise.resolve({ lang }) }))
    expect(html).toContain(word)
    expect(html).toContain('Project Moon')
  }
})
