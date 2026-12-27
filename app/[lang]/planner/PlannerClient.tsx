'use client'

import BackLink from '@/components/navigation/BackLink'
import { pendingNoteUploads, noteUploadInProgressMessage } from '@/lib/notes/images'

import { memo, useMemo, useState } from 'react'
import dynamic from 'next/dynamic'
import { GiftDetailContext } from '@/features/mirror-dungeon/components/GiftCard'
import { useReducedMotion } from 'motion/react'
import * as m from 'motion/react-m'
import { Link, useRouter } from '@/lib/i18n/navigation'
import { useSession } from 'next-auth/react'
import { useLocale, useTranslations } from 'next-intl'
import { ArrowLeft, Copy, Upload, Check, Play } from 'lucide-react'
import type { PlannerState, PlannerTab, ThemeData, GiftData, RecipeData, IdentityData, SinnerData, PassiveData, SkillSummary, EgoData } from '@/lib/planner/types'
import { buildGiftMap } from '@/lib/planner/fusion'
import { deriveFinalGifts, encodePlan, finalEnhanceAction, savePlanForRun, withLcbIdentitySlots, type Observation } from '@/features/planner'
import { usePlanDrafts } from '@/features/planner/hooks/usePlanDrafts'
import { enrichIdentitySlotsForGiftConditions } from '@/lib/planner/gift-condition-status'
import { usePlannerStore } from '@/features/planner/hooks/usePlannerStore'
import { showSuccess, showError } from '@/lib/ui/toast'
import { guestHeaders, getGuestCopy, guestPinProblem } from '@/features/account'
import GuestPinInput from '@/features/account/components/GuestPinInput'
import PlannerSections from '@/features/planner/components/PlannerSections'
import DeckTab from '@/features/planner/components/DeckTab'
import FloorTab from '@/features/planner/components/FloorTab'
import PlanIntroEditor from '@/features/planner/components/PlanIntroEditor'
import BlessingTab from '@/features/planner/components/BlessingTab'
import GiftPlanTab from '@/features/planner/components/GiftPlanTab'
import TempSaveMenu from '@/components/ui/TempSaveMenu'
import AutosaveRestoreModal from '@/components/ui/AutosaveRestoreModal'
import SeriesPicker from '@/features/community/components/SeriesPicker'
import { workbenchReveal } from '@/lib/ui/animations'

const PlannerGiftModal = dynamic(() => import('@/features/planner/components/PlannerGiftModal'), { ssr: false })

interface Props {
  themes: ThemeData[]
  gifts: GiftData[]
  recipes: RecipeData[]
  identities: IdentityData[]
  sinners: SinnerData[]
  passives: PassiveData[]
  skills: SkillSummary[]
  egos: EgoData[]
  observation: Observation
}

// 무거운 구역은 자기가 읽는 상태가 바뀔 때만 다시 그린다(인격 순서를 바꿔도 층별 계획까지 다시 그리던 지연)
type SectionProps = { state: PlannerState }
const sameKeys = (keys: (keyof PlannerState)[]) => (prev: SectionProps, next: SectionProps) =>
  keys.every(key => prev.state[key] === next.state[key]) &&
  Object.keys(next).every(prop => prop === 'state' || (prev as Record<string, unknown>)[prop] === (next as Record<string, unknown>)[prop])
const DeckSection = memo(DeckTab, sameKeys(['egoSlots', 'identitySlots', 'mainKeywords', 'mainKeywordsManual', 'difficulty']))
// 가호는 blessing_ 항목만 읽는다: 최종 기프트를 눌러도 다시 그리지 않는다
const blessingKey = (state: PlannerState) => state.giftInventory.filter(id => id.startsWith('blessing_')).join()
const BlessingSection = memo(BlessingTab, (prev: SectionProps, next: SectionProps) =>
  blessingKey(prev.state) === blessingKey(next.state) && sameKeys([])(prev, next))
const GiftSection = memo(GiftPlanTab, sameKeys(['giftInventory']))
const FloorSection = memo(FloorTab, sameKeys(['floorPlan', 'giftInventory', 'difficulty', 'identitySlots']))
const IntroSection = memo(PlanIntroEditor, sameKeys(['title', 'description', 'identitySlots']))
const SECTION_KEYS = ['difficulty', 'mainKeywords', 'mainKeywordsManual', 'identitySlots', 'egoSlots', 'floorPlan', 'giftInventory'] as const

export default function PlannerClient({ themes, gifts, recipes, identities, sinners, passives, skills, egos, observation }: Props) {
  const tPlanner = useTranslations('planner')
  const tTempSaves = useTranslations('planner.tempSaves')
  const locale = useLocale()
  const state = usePlannerStore()
  const { dispatch } = state
  const shouldReduceMotion = useReducedMotion()

  // 제목·설명만 바뀐 입력은 구역들에 전달하지 않는다(한 글자마다 전체 플래너가 다시 그려지던 렉)
  const [sectionState, setSectionState] = useState<PlannerState>(state)
  if (sectionState !== state && SECTION_KEYS.some(key => sectionState[key] !== state[key])) setSectionState(state)

  const giftMap = useMemo(() => buildGiftMap(gifts), [gifts])
  // Holding any gift card in the planner opens that gift's detail here.
  const [detailGiftId, setDetailGiftId] = useState<string | number | null>(null)
  const detailGift = detailGiftId == null ? undefined : giftMap.get(Number(detailGiftId))
  // A gift the run ends with carries an enhancement: the detail window shows it and its keys set it.
  const detailFinal = detailGift && deriveFinalGifts(state.giftInventory, recipes, giftMap).gifts.find(entry => entry.id === detailGift.game_id)
  // 인격이 바뀔 때만 다시 만든다: 기프트·층 구역은 identitySlots가 같은 배열이면 다시 그리지 않는다
  const conditionSlots = useMemo(
    () => enrichIdentitySlotsForGiftConditions(sectionState.identitySlots, identities),
    [sectionState.identitySlots, identities],
  )
  const giftConditionState = useMemo<PlannerState>(() => ({
    ...sectionState,
    identitySlots: conditionSlots,
  }), [sectionState, conditionSlots])

  const [copied, setCopied] = useState(false)
  const handleCopyUrl = async () => {
    try {
      const encoded = await encodePlan(state)
      const url = new URL(window.location.href)
      url.search = ''
      url.searchParams.set('plan', encoded)
      navigator.clipboard.writeText(url.toString()).then(() => { setCopied(true); setTimeout(() => setCopied(false), 2000) })
    } catch { /* */ }
  }

  const router = useRouter()
  const session = useSession()
  const [uploading, setUploading] = useState(false)
  const [uploaded, setUploaded] = useState(false)
  const [pin, setPin] = useState('')
  // undefined: the author did not touch the series picker, so the plan's series stays as it is
  const [seriesChoice, setSeriesChoice] = useState<string | null | undefined>(undefined)
  const { editId, autosave, tempSlots, handleSaveTempSlot, handleLoadTempSlot, handleDeleteTempSlot } =
    usePlanDrafts({ state, identities, egos, dispatch })

  const handleUpload = async () => {
    if (pendingNoteUploads.size) { showError(noteUploadInProgressMessage(locale)); return }
    if (uploading || uploaded) return
    if (!state.title.trim()) { showError(tPlanner('actions.titleRequired')); return }
    // A new guest plan takes a password, asked for when the browser's key is gone.
    const needsPin = session.status === 'unauthenticated' && !editId
    const pinProblem = needsPin ? guestPinProblem(pin, locale) : null
    if (pinProblem) { showError(pinProblem); return }
    setUploading(true)
    try {
      const planBody = {
        title: state.title,
        description: state.description,
        difficulty: state.difficulty,
        deck: withLcbIdentitySlots(identities, state.identitySlots),
        egos: state.egoSlots,
        floor_plan: state.floorPlan,
        gift_inventory: state.giftInventory,
        tags: state.mainKeywords ?? [],
        ...(seriesChoice !== undefined ? { series_id: seriesChoice } : {}),
      }
      const url = editId ? `/api/planner/${editId}` : '/api/planner'
      const method = editId ? 'PATCH' : 'POST'
      const signedIn = session.status === 'authenticated'
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json', ...guestHeaders(signedIn) },
        body: JSON.stringify(needsPin ? { ...planBody, pin } : planBody),
      })
      if (res.ok) {
        const result = await res.json()
        setUploaded(true)
        autosave.clear()
        showSuccess(editId ? tPlanner('actions.updated') : signedIn ? tPlanner('actions.uploaded') : getGuestCopy(locale).posted)
        const targetId = editId ?? result.id
        if (targetId) {
          setTimeout(() => router.push(`/planner/community/${targetId}`), 800)
        }
      } else {
        const data = await res.json().catch(() => null)
        const fallback = editId ? tPlanner('actions.updateFailed') : tPlanner('actions.uploadFailed')
        // 서버 쪽 실패(5xx)의 고정 문구는 사용자에게 뜻이 없어서 화면 문구를 쓴다.
        showError(res.status >= 500 ? fallback : data?.error ?? fallback)
      }
    } catch { showError(tPlanner('actions.uploadError')) }
    finally { setUploading(false) }
  }

  const sectionContent: Record<PlannerTab, React.ReactNode> = {
    summary: <IntroSection state={state} dispatch={dispatch} themes={themes} gifts={gifts} giftMap={giftMap} sinners={sinners} />,
    deck: <DeckSection state={sectionState} dispatch={dispatch} identities={identities} sinners={sinners} themes={themes} gifts={gifts} giftMap={giftMap} passives={passives} skills={skills} egos={egos} />,
    blessing: <BlessingSection state={sectionState} dispatch={dispatch} />,
    gift: <GiftSection state={sectionState} dispatch={dispatch} gifts={gifts} giftMap={giftMap} observation={observation} />,
    floor: <FloorSection state={giftConditionState} dispatch={dispatch} themes={themes} gifts={gifts} recipes={recipes} giftMap={giftMap} />,
  }
  return (
    <GiftDetailContext.Provider value={setDetailGiftId}>
    <div className="min-h-[100dvh] pb-16" style={{ background: 'var(--bg-deep)' }}>
      <AutosaveRestoreModal savedAt={autosave.offer?.savedAt ?? null} onRestore={autosave.restore} onDiscard={autosave.discard} />
      <div className="max-w-[90rem] mx-auto px-3 md:px-6">
        {/* 헤더는 server-rendered page.tsx에서 렌더링 — 여기서는 액션 버튼만 */}
        <m.div
          className="relative z-[41] mb-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between"
          variants={shouldReduceMotion ? undefined : workbenchReveal}
          initial={shouldReduceMotion ? false : 'initial'}
          animate={shouldReduceMotion ? undefined : 'animate'}
        >
          <div>
            <BackLink href="/planner/community" className="inline-flex items-center gap-1 whitespace-nowrap transition-colors" style={{ color: '#9c8b73', fontSize: '0.875rem' }}>
              <ArrowLeft style={{ width: '0.75rem', height: '0.75rem' }} /> {tPlanner('community')}
            </BackLink>
          </div>
          {/* 휴대폰은 같은 폭 2열(한 버튼만 다음 줄에 남지 않게), 넓은 화면은 한 줄 */}
          <div className="grid min-w-0 grid-cols-2 gap-2 [&>button]:whitespace-nowrap [&>button]:min-h-10 [&>button]:justify-center [&>div>button]:min-h-10 [&>div>button]:w-full [&>div>button]:justify-center sm:flex sm:flex-wrap sm:items-center sm:justify-end sm:[&>button]:min-h-9 sm:[&>div>button]:w-auto">
            {<button
              onClick={() => { savePlanForRun({ ...giftConditionState, title: state.title, description: state.description }); window.location.href = '/planner/run?from-plan=1' }}
              style={{
                display: 'flex', alignItems: 'center', gap: '0.25rem', padding: '0.375rem 0.625rem',
                background: 'var(--gold)', borderRadius: '0.375rem', color: 'var(--bg-deep)',
                fontSize: '0.9375rem', fontWeight: 700, cursor: 'pointer', transition: 'all 0.2s',
              }}
            >
              <Play size={12} />
              {tPlanner('actions.triggerMode')}
            </button>}
            <button onClick={handleCopyUrl} style={{
              display: 'flex', alignItems: 'center', gap: '0.25rem', padding: '0.375rem 0.625rem',
              background: copied ? 'rgba(34,197,94,0.15)' : 'rgba(200,144,10,0.1)',
              border: `1px solid ${copied ? 'rgba(34,197,94,0.4)' : 'rgba(200,144,10,0.3)'}`,
              borderRadius: '0.375rem', color: copied ? '#4ade80' : 'var(--gold-light)',
              fontSize: '0.9375rem', fontWeight: 600, cursor: 'pointer', transition: 'all 0.2s',
            }}>
              {copied ? <Check size={12} /> : <Copy size={12} />}
              {copied ? tPlanner('actions.copied') : tPlanner('actions.copyUrl')}
            </button>
            <SeriesPicker kind="plan" postId={editId ?? undefined} onChange={setSeriesChoice} />
            <TempSaveMenu title={tTempSaves('menuLabel')} slots={tempSlots} onSave={handleSaveTempSlot} onLoad={handleLoadTempSlot} onDelete={handleDeleteTempSlot} />
            <button
              onClick={handleUpload}
              disabled={session.status === 'loading' || uploading || uploaded}
              style={{
                display: 'flex', alignItems: 'center', gap: '0.25rem', padding: '0.375rem 0.625rem',
                background: uploaded ? 'rgba(34,197,94,0.12)' : 'rgba(200,144,10,0.1)',
                border: `1px solid ${uploaded ? 'rgba(34,197,94,0.35)' : 'rgba(200,144,10,0.3)'}`,
                borderRadius: '0.375rem',
                color: uploaded ? '#4ade80' : 'var(--gold-light)',
                fontSize: '0.9375rem', cursor: session.status === 'loading' ? 'wait' : 'pointer',
                transition: 'all 0.2s',
              }}
              title={tPlanner('actions.uploadTitle')}
            >
              {uploaded ? <Check size={12} /> : <Upload size={12} />}
              {uploading
                ? (editId ? tPlanner('actions.updating') : tPlanner('actions.uploading'))
                : uploaded
                  ? (editId ? tPlanner('actions.updateComplete') : tPlanner('actions.uploadComplete'))
                  : (editId ? tPlanner('actions.update') : tPlanner('actions.upload'))}
            </button>
            {/* 로그인 확인 전에도 줄 자리를 잡아 둔다: 늦게 끼어들면 아래 편성판 전체가 한 줄 밀린다 */}
            {session.status !== 'authenticated' && (
              <div className="col-span-2 flex w-full flex-wrap items-center gap-x-4 gap-y-2 text-[0.8125rem] text-[var(--text-muted)] sm:justify-end" style={session.status === 'loading' ? { visibility: 'hidden' } : undefined}>
                <p>
                  {getGuestCopy(locale).saveHint}{' '}
                  <Link href="/guest" className="text-[var(--gold-light)] underline-offset-4 hover:underline">{getGuestCopy(locale).manage}</Link>
                </p>
                {!editId && (
                  <label className="flex items-center gap-2 font-semibold text-[#b9a47f]">
                    {getGuestCopy(locale).pin}
                    <GuestPinInput value={pin} onChange={setPin} locale={locale}
                      className="h-8 w-32 rounded-md border border-[rgba(200,144,10,0.3)] bg-[var(--bg-deep)] px-3 text-[0.875rem] text-[var(--text-primary)] outline-none focus-visible:border-[var(--gold-light)]" />
                  </label>
                )}
              </div>
            )}
          </div>
        </m.div>

        <PlannerSections state={state} sectionContent={sectionContent} />
      </div>
    </div>
    {detailGift && <PlannerGiftModal gift={detailGift} onClose={() => setDetailGiftId(null)} themes={themes} gifts={gifts}
      enhance={detailFinal?.level}
      onEnhance={detailFinal ? level => { const action = finalEnhanceAction(state.giftInventory, detailFinal, level); if (action) dispatch(action) } : undefined} />}
    </GiftDetailContext.Provider>
  )
}
