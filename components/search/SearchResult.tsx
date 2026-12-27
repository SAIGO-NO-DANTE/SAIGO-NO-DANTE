import Image from 'next/image'
import { useTranslations } from 'next-intl'
import { Brain, Compass, CornerDownLeft, Gift, Layers, ScrollText, Swords, Tags, User, type LucideIcon } from 'lucide-react'
import KeywordIcon from '@/components/ui/KeywordIcon'
import GiftArtwork from '@/components/ui/GiftArtwork'
import { RARITY_ICON_MAP } from '@/lib/constants/game'
import { getEgoGradeBannerUrl, getSinnerLogoUrl } from '@/lib/utils/images'
import { markParts } from '@/lib/search/global-search'
import type { Hit, IndexEntry, Reason, SearchType } from '@/lib/search/engine'
import styles from './SearchModal.module.css'

const EGO_GRADES = new Set(['ZAYIN', 'TETH', 'HE', 'WAW', 'ALEPH'])
const TYPE_ICON: Record<SearchType, LucideIcon> = { sinner: User, identity: Swords, ego: Brain, egoGift: Gift, keyword: Tags, themePack: Layers, event: ScrollText, page: Compass }

/** 근거 글자를 형광펜으로 칠한다 */
function Marked({ text, ranges }: { text: string; ranges: [number, number][] }) {
  return <>{markParts(text, ranges).map((p, i) => p.marked ? <mark key={i} className={styles.mark}>{p.text}</mark> : p.text)}</>
}

const giftKeyword = (entry: IndexEntry) => entry.context?.find(c => c.field === 'keyword')?.text ?? null

function Thumb({ entry, large = false }: { entry: IndexEntry; large?: boolean }) {
  const Icon = TYPE_ICON[entry.type]
  const px = large ? 288 : 48
  if (entry.type === 'egoGift') return <span className={`${styles.thumb} ${styles.thumbGift}`}>
    <GiftArtwork gift={{ grade: entry.grade, keyword: giftKeyword(entry), image_url: entry.icon, name: entry.label }} displayName={entry.label} sizes={`${px}px`} />
  </span>
  if (entry.type === 'keyword' && entry.icon) return <span className={`${styles.thumb} ${styles.thumbKeyword}`}>
    <KeywordIcon src={entry.icon} alt="" width={px} height={px} unoptimized />
  </span>
  if (!entry.icon) return <span className={`${styles.thumb} ${styles.thumbIcon}`}><Icon aria-hidden="true" /></span>
  return <span className={`${styles.thumb} ${styles[`thumb_${entry.type}`] ?? ''}`}>
    <Image src={entry.icon} alt="" width={px} height={px} sizes={`${px}px`} />
  </span>
}

/** 부제(수감자, 기프트 키워드…). 근거가 부제와 같은 글이면 부제에 바로 칠한다 */
function Meta({ entry, ranges = [] }: { entry: IndexEntry; ranges?: [number, number][] }) {
  return <span className={styles.meta}>
    {entry.sinner && <Image src={getSinnerLogoUrl(entry.sinner)} alt="" width={16} height={16} unoptimized className={styles.metaLogo} />}
    {entry.sublabel && <span className={styles.metaText}><Marked text={entry.sublabel} ranges={ranges} /></span>}
  </span>
}

function Badge({ entry }: { entry: IndexEntry }) {
  if (entry.rarity && RARITY_ICON_MAP[entry.rarity]) return <Image src={RARITY_ICON_MAP[entry.rarity]} alt={`${entry.rarity}`} width={20} height={20} unoptimized className={styles.badge} />
  if (entry.type === 'ego' && entry.grade && EGO_GRADES.has(entry.grade)) return <Image src={getEgoGradeBannerUrl(entry.grade)} alt={entry.grade} width={36} height={16} unoptimized className={styles.badge} />
  return null
}

/** 표시 이름에 맞은 글자는 이름 위에, 다른 칸(영어 이름, 수감자, 키워드…)에 맞았으면 그 칸 이름과 글을 아래 줄에 칠해 보여 준다 */
function Reasons({ reasons, sublabel }: { reasons: Reason[]; sublabel?: string }) {
  const t = useTranslations('globalSearch')
  const others = reasons.filter(r => r.field !== 'label' && r.text !== sublabel)
  if (others.length === 0) return null
  return <>{others.map((r, i) => <span key={i} className={styles.reason}>
    <span className={styles.reasonField}>{t(`reasons.${r.field}`)}</span>
    <span className={styles.reasonText}><Marked text={r.text} ranges={r.ranges} /></span>
  </span>)}</>
}

const labelRanges = (hit: Hit) => hit.reasons.filter(r => r.field === 'label').flatMap(r => r.ranges)
const sublabelRanges = (hit: Hit) => hit.reasons.filter(r => r.field !== 'label' && r.text === hit.entry.sublabel).flatMap(r => r.ranges)

type ResultProps = {
  hit: Hit
  id: string
  active: boolean
  onChoose: () => void
  onHover: () => void
}

export function ResultRow({ hit, id, active, onChoose, onHover }: ResultProps) {
  const { entry } = hit
  return <div id={id} data-row={id} role="option" aria-selected={active} data-active={active}
    className={styles.row} onClick={onChoose} onMouseMove={onHover}>
    <Thumb entry={entry} />
    <span className={styles.main}>
      <span className={styles.title}>
        <span className={styles.titleText}><Marked text={entry.label} ranges={labelRanges(hit)} /></span>
        <Badge entry={entry} />
      </span>
      <Meta entry={entry} ranges={sublabelRanges(hit)} />
      <Reasons reasons={hit.reasons} sublabel={entry.sublabel} />
    </span>
    {active && <CornerDownLeft size={15} aria-hidden="true" className={styles.enter} />}
  </div>
}

export function ResultTile({ hit, id, active, onChoose, onHover }: ResultProps) {
  const { entry } = hit
  return <div id={id} data-row={id} role="option" aria-selected={active} data-active={active} className={styles.tile} onClick={onChoose} onMouseMove={onHover}>
    <span className={`${styles.tileArt} ${entry.type === 'themePack' ? styles.tileTall : ''}`}><Thumb entry={entry} large /></span>
    <span className={styles.tileTitle}><Marked text={entry.label} ranges={labelRanges(hit)} /></span>
    <span className={styles.tileMeta}><Meta entry={entry} ranges={sublabelRanges(hit)} /><Badge entry={entry} /></span>
    <Reasons reasons={hit.reasons} sublabel={entry.sublabel} />
  </div>
}
