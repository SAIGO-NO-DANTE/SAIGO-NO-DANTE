'use client'

import type { Sinner } from '@/lib/types'
import type { EGOBrowserItem } from '@/lib/types/browser'
import { useEGOBrowserFilters } from '@/features/catalog/hooks/useBrowserFilters'
import CatalogBrowser from '@/features/catalog/components/CatalogBrowser'
import GradeFilter from '@/features/catalog/components/GradeFilter'
import SinFilter from '@/features/catalog/components/SinFilter'
import EGOBrowserCard from '@/features/catalog/components/EGOBrowserCard'

type Props = {
  egos: EGOBrowserItem[]
  sinners: Sinner[]
}

export default function EGOBrowserClient({ egos, sinners }: Props) {
  const browser = useEGOBrowserFilters(egos)
  const { filters, toggle } = browser

  return (
    <CatalogBrowser
      kind="ego" sinners={sinners} all={egos} browser={browser}
      renderCard={(ego, preload) => <EGOBrowserCard ego={ego} preload={preload} />}
    >
      <div style={{ borderTop: '1px solid #2e2417' }} />
      <GradeFilter selected={filters.grades} onToggle={v => toggle('grades', v)} />
      <div style={{ borderTop: '1px solid #2e2417' }} />
      <SinFilter selected={filters.sins} onToggle={v => toggle('sins', v)} />
    </CatalogBrowser>
  )
}
