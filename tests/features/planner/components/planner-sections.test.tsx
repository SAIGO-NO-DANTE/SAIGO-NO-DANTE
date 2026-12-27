import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it, vi } from 'vitest'
import PlannerSections from '@/features/planner/components/PlannerSections'
import { createInitialState } from '@/lib/planner/types'

const route = vi.hoisted(() => ({ tab: 'summary' }))
vi.mock('nuqs', () => ({
  useQueryState: () => [route.tab, vi.fn()],
  parseAsString: { withDefault: () => null },
}))
vi.mock('next-intl', () => ({ useTranslations: () => (key: string) => key }))

function render(tab: string) {
  route.tab = tab
  return renderToStaticMarkup(
    <PlannerSections
      state={createInitialState()}
      sectionContent={{
        summary: 'plan intro', deck: 'deck editor', blessing: 'blessing editor', gift: 'gift editor', floor: 'floor editor',
      }}
    />,
  )
}

it('renders the intro and deck first and reserves the remaining anchors', () => {
  const html = render('summary')
  expect(html).toContain('plan intro')
  expect(html).toContain('deck editor')
  expect(html).not.toContain('blessing editor')
  expect(html).toContain('id="plan-floor"')
  expect(html).toContain('href="#plan-final"')
})

it('mounts the sections up to a deep link and marks the destination in both navigation lists', () => {
  const html = render('gift')
  expect(html).toContain('blessing editor')
  expect(html).toContain('gift editor')
  expect(html).not.toContain('floor editor')
  expect(html.match(/href="#plan-gift" aria-current="location"/g)).toHaveLength(2)
})
