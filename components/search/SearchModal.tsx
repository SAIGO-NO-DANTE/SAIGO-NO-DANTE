'use client'

import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import Image from 'next/image'
import { useLocale, useTranslations } from 'next-intl'
import { History, Search, X } from 'lucide-react'
import { useRouter } from '@/lib/i18n/navigation'
import BaseModal from '@/components/ui/BaseModal'
import { ResultRow, ResultTile } from './SearchResult'
import Skeleton, { SkeletonPage } from '@/components/ui/Skeleton'
import { localeHref } from '@/components/layout/nav-shared'
import { SINNER_SLUGS } from '@/lib/constants/game'
import { getSinnerLogoUrl } from '@/lib/utils/images'
import { readHistory, remember } from '@/lib/discovery/history'
import { committedQuery, groupHits } from '@/lib/search/global-search'
import { search, type Hit, type SearchType } from '@/lib/search/engine'
import { useSearchIndex } from '@/hooks/useSearchIndex'
import styles from './SearchModal.module.css'

const TYPE_ORDER: SearchType[] = ['sinner', 'identity', 'ego', 'egoGift', 'keyword', 'themePack', 'event', 'page']
// 전체 탭에서 종류마다 보여 줄 수: 그림 칸은 PC 한 줄(모바일 두 줄), 줄 목록은 4개
const TILE_TYPES = new Set<SearchType>(['identity', 'ego', 'egoGift', 'themePack'])
const groupLimit = (type: SearchType) => (TILE_TYPES.has(type) ? 6 : 4)
const PAGE = 60

type Tab = 'all' | SearchType
type Row = { kind: 'hit'; hit: Hit } | { kind: 'recent'; query: string } | { kind: 'sinner'; slug: string }

interface Props {
  open: boolean
  onClose: () => void
}

export default function SearchModal({ open, onClose }: Props) {
  const router = useRouter()
  const locale = useLocale()
  const t = useTranslations('globalSearch')
  const rootT = useTranslations()
  const inputRef = useRef<HTMLInputElement>(null)
  const listRef = useRef<HTMLDivElement>(null)
  // rawQuery는 입력창 값, committed는 IME 조합이 끝난 검색어. 조합 중에는 검색하지 않는다
  const [rawQuery, setRawQuery] = useState('')
  const [committed, setCommitted] = useState('')
  const [tab, setTab] = useState<Tab>('all')
  const [activeIndex, setActiveIndex] = useState(0)
  const [visible, setVisible] = useState(PAGE)
  const [recent, setRecent] = useState<string[]>([])
  const { entries, failed, retry } = useSearchIndex(locale, open)

  const setText = (value: string) => { setRawQuery(value); setCommitted(value); setActiveIndex(0); setVisible(PAGE) }

  useEffect(() => {
    if (!open) return
    setText('')
    setTab('all')
    setRecent(readHistory().queries.slice(0, 5))
    const timer = setTimeout(() => inputRef.current?.focus(), 50)
    return () => clearTimeout(timer)
  }, [open])

  const typing = committed.trim()
  const hits = useMemo(() => (entries && typing ? search(entries, typing) : []), [entries, typing])
  const groups = useMemo(() => groupHits(hits, groupLimit), [hits])
  const counts = new Map(groups.map(group => [group.type, group.total]))
  const activeTab: Tab = tab !== 'all' && counts.has(tab) ? tab : 'all'
  const tabs: Tab[] = ['all', ...TYPE_ORDER.filter(type => counts.has(type))]
  const tabHits = useMemo(() => activeTab === 'all' ? [] : hits.filter(h => h.entry.type === activeTab).slice(0, visible), [hits, activeTab, visible])

  const rows: Row[] = typing
    ? (activeTab === 'all' ? groups.flatMap(g => g.hits) : tabHits).map(hit => ({ kind: 'hit' as const, hit }))
    : [...recent.map(query => ({ kind: 'recent' as const, query })), ...SINNER_SLUGS.map(slug => ({ kind: 'sinner' as const, slug }))]
  const rowIndex = new Map(rows.map((row, i) => [row.kind === 'hit' ? row.hit : row.kind === 'recent' ? row.query : row.slug, i]))
  const active = rows[Math.min(activeIndex, rows.length - 1)]

  const go = (href: string) => {
    if (typing) remember(typing)
    onClose()
    router.push(href)
  }
  const choose = (row: Row) => {
    if (row.kind === 'recent') { setText(row.query); inputRef.current?.focus(); return }
    go(row.kind === 'hit' ? row.hit.entry.href : `/sinners/${row.slug}`)
  }
  const pickTab = (next: Tab) => { setTab(next); setActiveIndex(0); setVisible(PAGE); listRef.current?.scrollTo({ top: 0 }) }

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.nativeEvent.isComposing || e.keyCode === 229) return
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      if (rows.length === 0) return
      const step = e.key === 'ArrowDown' ? 1 : -1
      setActiveIndex(i => (Math.min(i, rows.length - 1) + step + rows.length) % rows.length)
    } else if (e.key === 'Enter' && active) {
      e.preventDefault()
      choose(active)
    } else if (e.key === 'Tab' && typing && tabs.length > 1) {
      e.preventDefault()
      const at = tabs.indexOf(activeTab)
      pickTab(tabs[(at + (e.shiftKey ? -1 : 1) + tabs.length) % tabs.length])
    }
  }

  const rowId = (i: number) => `global-search-row-${i}`
  useEffect(() => {
    listRef.current?.querySelector(`[data-row="global-search-row-${activeIndex}"]`)?.scrollIntoView({ block: 'nearest' })
  }, [activeIndex])

  const props = (hit: Hit) => {
    const i = rowIndex.get(hit) ?? 0
    return { hit, id: rowId(i), active: i === activeIndex, onChoose: () => choose({ kind: 'hit', hit }), onHover: () => setActiveIndex(i) }
  }
  // 인격·E.G.O·기프트·테마팩은 그림 칸, 나머지는 줄 목록
  const renderHits = (list: Hit[]) => list.length > 0 && TILE_TYPES.has(list[0].entry.type)
    ? <div className={styles.tiles}>{list.map(hit => <ResultTile key={hit.entry.href} {...props(hit)} />)}</div>
    : list.map(hit => <ResultRow key={hit.entry.href} {...props(hit)} />)

  const loading = !!typing && !entries && !failed

  return (
    <BaseModal open={open} onClose={onClose} title={t('ariaLabel')} maxWidth="46rem" zIndex={100} padding="0.75rem">
      <div className={`popup-search ${styles.shell}`}>
        <div className={styles.bar}>
          <Search size={19} aria-hidden="true" className={styles.barIcon} />
          <input
            ref={inputRef}
            value={rawQuery}
            onChange={e => {
              const value = e.target.value
              setRawQuery(value)
              setCommitted(prev => committedQuery(prev, value, (e.nativeEvent as InputEvent).isComposing))
              setActiveIndex(0)
              setVisible(PAGE)
            }}
            onCompositionEnd={e => setCommitted(e.currentTarget.value)}
            onKeyDown={handleKeyDown}
            placeholder={t('placeholder')}
            role="combobox"
            aria-expanded={rows.length > 0}
            aria-controls="global-search-list"
            aria-activedescendant={active ? rowId(rows.indexOf(active)) : undefined}
            aria-autocomplete="list"
            autoComplete="off"
            spellCheck={false}
            enterKeyHint="search"
            className={styles.input}
          />
          {rawQuery && <button type="button" aria-label={t('clear')} onClick={() => { setText(''); inputRef.current?.focus() }} className={styles.iconButton}><X size={16} /></button>}
          <button type="button" onClick={onClose} className={styles.closeText}>{t('keyboard.close')}</button>
          <kbd className={`${styles.kbd} ${styles.escKey}`}>Esc</kbd>
        </div>

        {typing && tabs.length > 1 && (
          <div className={styles.tabs} role="tablist" aria-label={t('ariaLabel')}>
            {tabs.map(type => (
              <button key={type} type="button" role="tab" aria-selected={type === activeTab} className={styles.tab} onClick={() => { pickTab(type); inputRef.current?.focus() }}>
                {t(`types.${type}`)}
                <span className={styles.tabCount}>{type === 'all' ? hits.length : counts.get(type)}</span>
              </button>
            ))}
          </div>
        )}

        <div className={styles.body}>
          <div ref={listRef} id="global-search-list" role="listbox" aria-label={t('ariaLabel')} className={styles.list}
            onScroll={e => {
              const el = e.currentTarget
              if (activeTab !== 'all' && el.scrollTop + el.clientHeight > el.scrollHeight - 400) setVisible(n => n + PAGE)
            }}>
            {!typing && <>
              {recent.length > 0 && <section>
                <h3 className={styles.groupHead}>{t('recentTitle')}</h3>
                {recent.map(query => {
                  const i = rowIndex.get(query)!
                  return <div key={query} id={rowId(i)} data-row={rowId(i)} role="option" aria-selected={i === activeIndex} data-active={i === activeIndex}
                    className={`${styles.row} ${styles.recent}`} onClick={() => choose({ kind: 'recent', query })} onMouseMove={() => setActiveIndex(i)}>
                    <History size={16} aria-hidden="true" className={styles.recentIcon} />
                    <span className={styles.titleText}>{query}</span>
                  </div>
                })}
              </section>}
              <section>
                <h3 className={styles.groupHead}>{t('sinnersTitle')}</h3>
                <div className={styles.sinners}>
                  {SINNER_SLUGS.map(slug => {
                    const i = rowIndex.get(slug)!
                    return <a key={slug} id={rowId(i)} data-row={rowId(i)} role="option" aria-selected={i === activeIndex} data-active={i === activeIndex}
                      href={localeHref(locale, `/sinners/${slug}`)} className={styles.sinner}
                      onClick={e => { e.preventDefault(); choose({ kind: 'sinner', slug }) }} onMouseMove={() => setActiveIndex(i)}>
                      <Image src={getSinnerLogoUrl(slug)} alt="" width={40} height={40} unoptimized />
                      <span>{rootT(`sinner.${slug}`)}</span>
                    </a>
                  })}
                </div>
              </section>
            </>}

            {loading && <SkeletonPage className={styles.skeleton}>
              {[0, 1, 2, 3, 4, 5].map(n => <div key={n} className={styles.row}>
                <Skeleton className={styles.thumb} />
                <span className={styles.main}><Skeleton className="h-3.5" style={{ width: `${48 + (n % 3) * 14}%` }} /><Skeleton className="mt-1.5 h-3 w-1/4" /></span>
              </div>)}
            </SkeletonPage>}

            {typing && failed && <div className={styles.state} aria-live="polite">
              <p>{t('error')}</p>
              <button type="button" className={styles.retry} onClick={retry}>{t('retry')}</button>
            </div>}

            {typing && entries && hits.length === 0 && <p className={styles.state} aria-live="polite">{t('noResultsFor', { query: typing })}</p>}

            {typing && activeTab === 'all' && groups.map(group => (
              <section key={group.type}>
                <h3 className={styles.groupHead}>
                  <span>{t(`types.${group.type}`)}</span>
                  {group.total > group.hits.length && <button type="button" className={styles.more} onClick={() => { pickTab(group.type); inputRef.current?.focus() }}>{t('more', { count: group.total - group.hits.length })}</button>}
                </h3>
                {renderHits(group.hits)}
              </section>
            ))}

            {typing && activeTab !== 'all' && <section className={styles.tabSection}>{renderHits(tabHits)}</section>}
          </div>
        </div>

        <div className={styles.foot}>
          <span><kbd className={styles.kbd}>↑</kbd><kbd className={styles.kbd}>↓</kbd>{t('keyboard.move')}</span>
          <span><kbd className={styles.kbd}>Enter</kbd>{t('keyboard.select')}</span>
          <span><kbd className={styles.kbd}>Tab</kbd>{t('keyboard.type')}</span>
          <span><kbd className={styles.kbd}>Esc</kbd>{t('keyboard.close')}</span>
        </div>
      </div>
    </BaseModal>
  )
}
