'use client'

import { useState, type ReactNode } from 'react'
import { useTranslations } from 'next-intl'
import { useReducedMotion } from 'motion/react'
import * as m from 'motion/react-m'
import SearchBox from '@/components/search/SearchBox'
import { useProgressiveRender } from '@/hooks/useProgressiveRender'
import { staggerContainer, workbenchReveal, workbenchStaggerItem } from '@/lib/ui/animations'
import { useRouter } from '@/lib/i18n/navigation'
import type { Sinner } from '@/lib/types'
import type { EGOBrowserItem, IdentityBrowserItem, SortOption } from '@/lib/types/browser'
import { useCatalogSearch } from '../hooks/useCatalogSearch'
import FilterSidebar from './FilterSidebar'
import { filterStyles } from './FilterToggleGroup'
import SinnerFilter from './SinnerFilter'
import KeywordFilter from './KeywordFilter'
import ActiveFilterChips from './ActiveFilterChips'
import BrowserHeader from './BrowserHeader'

const GRID_PAGE = 36
const PRELOADED_CARDS = 6

type Props<T> = {
  kind: 'identity' | 'ego'
  sinners: Sinner[]
  all: readonly T[]
  browser: {
    items: readonly T[]
    filters: { sinners: Set<string>; keywords: Set<string> }
    activeCount: number
    sort: SortOption
    setSort: (sort: SortOption) => void
    toggle: (key: 'sinners' | 'keywords', value: string) => void
    resetAll: () => void
  }
  children: ReactNode
  renderCard: (item: T, preload: boolean) => ReactNode
}

export default function CatalogBrowser<T extends IdentityBrowserItem | EGOBrowserItem>({
  kind, sinners, all, browser, children, renderCard,
}: Props<T>) {
  const t = useTranslations('browser')
  const tGlobal = useTranslations('globalSearch')
  const router = useRouter()
  const shouldReduceMotion = useReducedMotion()
  const [nameQuery, setNameQuery] = useState('')
  const { items, filters, activeCount, sort, setSort, toggle, resetAll } = browser
  const isIdentity = kind === 'identity'
  const { list: filtered, groups } = useCatalogSearch(
    kind, all, items, nameQuery, sort !== 'default',
    row => router.push(`/sinners/${row.sinner_slug}/${isIdentity ? 'identities' : 'ego'}/${row.id}`),
  )
  const reveal = {
    initial: shouldReduceMotion ? false : 'initial',
    animate: 'animate',
    variants: shouldReduceMotion ? undefined : workbenchReveal,
  } as const

  return (
    <div className="min-h-[100dvh] pt-[5.5rem] pb-16 px-4 md:px-6 max-w-7xl mx-auto">
      <m.div {...reveal}>
        <BrowserHeader
          title={isIdentity ? t('identitiesTitle') : t('egoTitle')}
          totalCount={all.length}
          filteredCount={filtered.length}
          sort={sort}
          onSortChange={setSort}
          sortOptions={[
            { value: 'default', label: t('sort.default') },
            { value: 'name', label: t('sort.name') },
            isIdentity ? { value: 'rarity', label: t('sort.rarity') } : { value: 'grade', label: t('sort.grade') },
          ]}
        />
      </m.div>
      <div className="flex gap-6">
        <m.div className="relative z-20 shrink-0" {...reveal}>
          <FilterSidebar
            activeCount={activeCount}
            // The suggestion menus extend over the cards, outside the scrolling filters.
            search={(
              <div className="flex flex-col gap-4">
                <div>
                  <div className={filterStyles.label}>{t('nameSearch')}</div>
                  <SearchBox value={nameQuery} onChange={setNameQuery} groups={groups} clearLabel={tGlobal('clear')}
                    label={isIdentity ? t('identityPlaceholder') : t('egoPlaceholder')} />
                </div>
                <KeywordFilter selected={filters.keywords} onToggle={v => toggle('keywords', v)} />
              </div>
            )}
          >
            <div style={{ borderTop: '1px solid #2e2417' }} />
            <SinnerFilter sinners={sinners} selected={filters.sinners} onToggle={v => toggle('sinners', v)} />
            {children}
            <ActiveFilterChips activeCount={activeCount} onReset={resetAll} />
          </FilterSidebar>
        </m.div>
        <CatalogGrid kind={kind} items={filtered} renderCard={renderCard} />
      </div>
    </div>
  )
}

type GridProps<T> = Pick<Props<T>, 'kind' | 'renderCard'> & { items: readonly T[] }

function CatalogGrid<T extends { id: string }>({ kind, items, renderCard }: GridProps<T>) {
  const t = useTranslations('browser')
  const shouldReduceMotion = useReducedMotion()
  const isIdentity = kind === 'identity'
  const { visible, sentinelRef } = useProgressiveRender(items.length, GRID_PAGE,
    isIdentity ? { rootMargin: '400px 0px', resetOnTotalChange: false } : undefined,
  )

  return (
    <div className="flex-1 min-w-0">
      {items.length === 0 ? (
        <m.div className="flex items-center justify-center py-20"
          initial={shouldReduceMotion ? false : 'initial'}
          animate="animate"
          variants={shouldReduceMotion ? undefined : workbenchReveal}
        >
          <p style={{ color: 'var(--text-muted)', fontSize: '0.875rem' }}>{isIdentity ? t('emptyIdentity') : t('emptyEgo')}</p>
        </m.div>
      ) : (
        <m.div
          role="list"
          className={isIdentity
            ? "grid grid-cols-[repeat(auto-fill,minmax(7.5rem,1fr))] gap-x-4 gap-y-5 pt-2 max-sm:grid-cols-3 max-sm:gap-x-3"
            : "grid grid-cols-[repeat(auto-fill,minmax(8rem,1fr))] gap-x-4 gap-y-5 pt-2 max-sm:grid-cols-2 [&>*]:mx-auto [&>*]:w-full [&>*]:max-w-[9.5rem]"}
          initial={shouldReduceMotion ? false : 'initial'}
          whileInView={shouldReduceMotion ? undefined : 'animate'}
          viewport={shouldReduceMotion ? undefined : { once: true, margin: '-48px' }}
          variants={shouldReduceMotion ? undefined : staggerContainer(0.025)}
        >
          {items.slice(0, visible).map((item, index) => (
            <m.div
              key={item.id}
              role="listitem"
              variants={shouldReduceMotion ? undefined : workbenchStaggerItem}
              whileHover={isIdentity || shouldReduceMotion ? undefined : { y: -2 }}
              whileTap={isIdentity || shouldReduceMotion ? undefined : { scale: 0.99 }}
              transition={isIdentity ? undefined : { type: 'spring', stiffness: 420, damping: 34, mass: 0.6 }}
            >
              {renderCard(item, index < PRELOADED_CARDS)}
            </m.div>
          ))}
        </m.div>
      )}
      {visible < items.length && <div ref={sentinelRef} aria-hidden="true" />}
    </div>
  )
}
