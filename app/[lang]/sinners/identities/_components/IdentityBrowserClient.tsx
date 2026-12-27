'use client'

import { useMemo } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import IntentLink from '@/components/ui/IntentLink'
import { getLocalizedName } from '@/lib/i18n/localize'
import type { SupportedLang } from '@/lib/i18n/types'
import type { Sinner } from '@/lib/types'
import type { IdentityBrowserItem } from '@/lib/types/browser'
import { useIdentityBrowserFilters } from '@/features/catalog/hooks/useBrowserFilters'
import CatalogBrowser from '@/features/catalog/components/CatalogBrowser'
import RarityFilter from '@/features/catalog/components/RarityFilter'
import SinFilter from '@/features/catalog/components/SinFilter'
import AtkTypeFilter from '@/features/catalog/components/AtkTypeFilter'
import FilterToggleGroup from '@/features/catalog/components/FilterToggleGroup'
import NumericFilter from '@/features/catalog/components/NumericFilter'
import IdentityCard from '@/features/catalog/components/IdentityCard'

type Props = {
  identities: IdentityBrowserItem[]
  sinners: Sinner[]
}

export default function IdentityBrowserClient({ identities, sinners }: Props) {
  const t = useTranslations('browser')
  const lang = useLocale() as SupportedLang
  const entries = useMemo(() => identities.map(identity => ({
    ...identity,
    keywords: identity.skill_keyword_list?.length ? identity.skill_keyword_list : identity.keywords ?? [],
  })), [identities])
  const browser = useIdentityBrowserFilters(entries)
  const { filters, toggle } = browser
  const availableWeights = useMemo(() => [...new Set(entries.flatMap(entry => entry.atk_weights))].sort((a, b) => a - b), [entries])
  const availableCoins = useMemo(() => [...new Set(entries.flatMap(entry => entry.coin_counts))].sort((a, b) => a - b), [entries])

  return (
    <CatalogBrowser
      kind="identity" sinners={sinners} all={entries} browser={browser}
      renderCard={(id, preload) => (
        <IntentLink
          href={`/sinners/${id.sinner_slug}/identities/${id.id}`}
          aria-label={getLocalizedName({ name_kr: id.name_kr || id.name, name_en: id.name_en, name_jp: id.name_jp }, lang)}
        >
          <IdentityCard identity={{ ...id, tier: 0 }} preload={preload} />
        </IntentLink>
      )}
    >
      <div style={{ borderTop: '1px solid #2e2417' }} />
      <RarityFilter
        selected={filters.rarities}
        onToggle={v => toggle('rarities', v)}
      />
      <div style={{ borderTop: '1px solid #2e2417' }} />
      <FilterToggleGroup
        sectionLabel={t('season')}
        items={[0,1,2,3,4,5,6,7].map(s => ({ value: s, label: s === 0 ? t('seasonBase') : `S${s}` }))}
        selected={filters.seasons}
        onToggle={(v: number) => toggle('seasons', v)}
        columns={4}
      />
      <div style={{ borderTop: '1px solid #2e2417' }} />
      <SinFilter
        selected={filters.sins}
        onToggle={v => toggle('sins', v)}
      />
      <div style={{ borderTop: '1px solid #2e2417' }} />
      <AtkTypeFilter
        selected={filters.atkTypes}
        onToggle={v => toggle('atkTypes', v)}
      />
      <div style={{ borderTop: '1px solid #2e2417' }} />
      <NumericFilter
        sectionLabel={t('weight')}
        values={availableWeights}
        selected={filters.atkWeights}
        onToggle={v => toggle('atkWeights', v)}
      />
      <div style={{ borderTop: '1px solid #2e2417' }} />
      <NumericFilter
        sectionLabel={t('coins')}
        values={availableCoins}
        selected={filters.coinCounts}
        onToggle={v => toggle('coinCounts', v)}
      />
    </CatalogBrowser>
  )
}
