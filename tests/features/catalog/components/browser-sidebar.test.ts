import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const read = (file: string) => readFileSync(resolve(__dirname, '../../../..', file), 'utf8')

const browser = read('features/catalog/components/CatalogBrowser.tsx')

describe('the identity and E.G.O browsers', () => {
  it('keep the filter sidebar beside the grid', () => {
    expect(browser).toContain('<FilterSidebar')
    for (const file of ['app/[lang]/sinners/identities/_components/IdentityBrowserClient.tsx', 'app/[lang]/sinners/ego/_components/EGOBrowserClient.tsx']) {
      expect(read(file), file).toContain('<CatalogBrowser')
    }
  })

  it('fill the grid with small cards', () => {
    expect(browser).toContain('grid-cols-[repeat(auto-fill,minmax(7.5rem,1fr))]')
    expect(browser).toContain('grid-cols-[repeat(auto-fill,minmax(8rem,1fr))]')
  })

  it('light a chosen sinner in its own colour', () => {
    expect(read('features/catalog/components/SinnerFilter.tsx')).toContain('accent: sinnerColor(s.id)')
    expect(read('features/catalog/components/FilterToggleGroup.module.css')).toMatch(/\.item\[aria-pressed='true'\] \{ border-color: var\(--accent, var\(--gold\)\)/)
  })
})
