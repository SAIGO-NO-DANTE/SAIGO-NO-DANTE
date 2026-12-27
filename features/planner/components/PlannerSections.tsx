'use client'

import type { ReactNode } from 'react'
import { useTranslations } from 'next-intl'
import type { PlannerState, PlannerTab } from '@/lib/planner/types'
import { NAV, TABS, usePlannerNavigation, type NavKey } from '../hooks/usePlannerNavigation'

interface Props {
  state: PlannerState
  sectionContent: Record<PlannerTab, ReactNode>
}

export default function PlannerSections({ state, sectionContent }: Props) {
  const tPlanner = useTranslations('planner')
  const { currentSection, goToSection, layoutRef, mountedCount, navLayout, railRef, sectionNavRef } = usePlannerNavigation()
  const plannedFloors = state.floorPlan.filter(floor => floor.theme_id).length
  const sectionStatus: Partial<Record<NavKey, string>> = {
    deck: `${state.identitySlots.filter(slot => slot.slot_order < 99).length}/12`,
    gift: state.giftInventory.length ? String(state.giftInventory.length) : undefined,
    floor: plannedFloors ? `${plannedFloors}/${state.floorPlan.length}` : undefined,
    summary: state.title.trim() ? '✓' : undefined,
  }
  const renderNavLink = (tab: typeof NAV[number], variant: 'rail' | 'bar') => {
    const status = sectionStatus[tab.key]
    return (
      <a
        href={`#plan-${tab.key}`}
        aria-current={currentSection === tab.key ? 'location' : undefined}
        onClick={event => { event.preventDefault(); goToSection(tab.key) }}
        className={variant === 'bar'
          ? '-mb-px inline-flex min-h-12 items-center gap-1.5 whitespace-nowrap border-b-2 border-transparent px-3 text-[0.9375rem] text-[#a8977d] transition-colors hover:text-[var(--text-primary)] focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--gold-light)] motion-reduce:transition-none aria-[current]:border-[var(--gold)] aria-[current]:font-semibold aria-[current]:text-[var(--text-primary)] [li:first-child>&]:pl-0'
          : '-ml-px flex min-h-11 items-center justify-between gap-2 border-l-2 border-transparent pl-3 pr-1 text-[0.9375rem] text-[#a8977d] transition-colors hover:text-[var(--text-primary)] focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--gold-light)] motion-reduce:transition-none aria-[current]:border-[var(--gold)] aria-[current]:font-semibold aria-[current]:text-[var(--text-primary)]'}
      >
        {tPlanner(tab.labelKey)}
        {status && <span className="font-normal tabular-nums text-[var(--text-muted)]">{status}</span>}
      </a>
    )
  }
  const navFade = 'lg:transition-[opacity,transform,visibility] lg:duration-[250ms] lg:ease-[cubic-bezier(0.4,0,0.2,1)] motion-reduce:lg:transition-none'
  // 레이아웃은 data-layout(스크롤 처리기가 바로 바꾼다)에 반응하는 CSS로만 정한다. 레일은 숨을 때 전환 없이 즉시 사라져 최종 기프트와 겹칠 틈이 없다.
  const barHidden = 'lg:group-data-[layout=rail]/planner:invisible lg:group-data-[layout=rail]/planner:-translate-y-2 lg:group-data-[layout=rail]/planner:opacity-0'
  const railHidden = 'lg:group-data-[layout=bar]/planner:invisible lg:group-data-[layout=bar]/planner:-translate-x-3 lg:group-data-[layout=bar]/planner:opacity-0 lg:group-data-[layout=bar]/planner:duration-0'

  return (
    <div ref={layoutRef} data-layout={navLayout} className="group/planner [--planner-bar-h:3rem] [--planner-rail-w:0rem] lg:[--planner-rail-w:13.5rem] lg:data-[layout=rail]:[--planner-bar-h:0rem]">
      <nav aria-label={tPlanner('sectionNav')} className="sticky-under-nav z-40 -mx-3 border-b border-[#5a4526] bg-[var(--bg-deep)] px-3 md:-mx-6 md:px-6 lg:mx-0 lg:h-0 lg:border-0 lg:bg-transparent lg:px-0">
        <div className={`lg:absolute lg:-inset-x-6 lg:top-0 lg:border-b lg:border-[#5a4526] lg:bg-[var(--bg-deep)] lg:px-6 ${navFade} ${barHidden}`}>
          <ol ref={sectionNavRef} className="flex gap-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {NAV.map(tab => <li key={tab.key} className="shrink-0">{renderNavLink(tab, 'bar')}</li>)}
          </ol>
        </div>
        <ol ref={railRef} className={`hidden lg:absolute lg:left-0 lg:top-7 lg:block lg:w-44 lg:border-l lg:border-[#2e2417] ${navFade} ${railHidden}`}>
          {NAV.map(tab => <li key={tab.key}>{renderNavLink(tab, 'rail')}</li>)}
        </ol>
      </nav>

      <div className="min-w-0 lg:pl-[var(--planner-rail-w)]">
        {TABS.map((tab, index) => (
          <section
            key={tab.key}
            id={`plan-${tab.key}`}
            aria-labelledby={`plan-${tab.key}-title`}
            className="scroll-mt-[6rem]"
            style={{ paddingTop: index ? '2.5rem' : '1.75rem', paddingBottom: '1rem', borderTop: index ? '1px solid #2e2417' : undefined, marginTop: index ? '1.5rem' : undefined }}
          >
            <h2 id={`plan-${tab.key}-title`} className="mb-4 flex items-baseline gap-3" style={{ fontFamily: 'var(--font-heading)', fontSize: '1.375rem', color: 'var(--text-primary)' }}>
              {tPlanner(tab.labelKey)}
              {tab.key === 'summary' && <span style={{ fontFamily: 'var(--font-body)', fontSize: '0.8125rem', color: '#9c8b73' }}>{tPlanner('summaryHint')}</span>}
            </h2>
            {index < mountedCount ? sectionContent[tab.key] : <div aria-hidden="true" style={{ minHeight: '40rem' }} />}
          </section>
        ))}
      </div>
    </div>
  )
}
