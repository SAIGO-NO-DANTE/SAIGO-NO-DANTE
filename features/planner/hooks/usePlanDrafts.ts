'use client'

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import { autosaveKey } from '@/features/notes'
import { useAutosaveDraft } from '@/features/notes/hooks/useAutosaveDraft'
import { pendingNoteUploads, noteUploadInProgressMessage } from '@/lib/notes/images'
import { createInitialState, type EgoData, type IdentityData, type PlannerAction, type PlannerState } from '@/lib/planner/types'
import { showError, showSuccess } from '@/lib/ui/toast'
import {
  clearDraftFromLocal, decodePlan, decodedPlanToEditorState, deletePlannerTempSlot, isPlannerState,
  loadDraftFromLocal, loadPlannerTempSlots, savePlannerTempSlot, snapshotPlannerState, type PlannerTempSlot,
} from '../lib/encoder'
import { withLcbIdentitySlots } from '../lib/lcb'

interface Options {
  state: PlannerState
  identities: IdentityData[]
  egos: EgoData[]
  dispatch: (action: PlannerAction) => void
}

export function usePlanDrafts({ state, identities, egos, dispatch }: Options) {
  const locale = useLocale()
  const tTempSaves = useTranslations('planner.tempSaves')
  const [editId, setEditId] = useState<string | null>(null)
  const [autosaveEnabled, setAutosaveEnabled] = useState(false)
  const [tempSlots, setTempSlots] = useState<PlannerTempSlot[]>([])

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const eid = params.get('edit')
    if (eid) setEditId(eid)
    setAutosaveEnabled(!(params.get('plan') ?? params.get('p')))
    setTempSlots(loadPlannerTempSlots())
  }, [])

  const applyDraft = (draft: PlannerState) => {
    dispatch({ type: 'LOAD_PLAN', state: { ...draft, identitySlots: withLcbIdentitySlots(identities, draft.identitySlots) } })
  }

  // 임시 저장 슬롯과 별개로, 편집 중인 내용을 자동으로 보관한다(새 플랜은 하나, 수정 중인 플랜은 id마다).
  const autosaveState = useMemo(() => snapshotPlannerState(state), [state])
  const autosave = useAutosaveDraft({
    storageKey: autosaveKey('plan', editId), state: autosaveState, isState: isPlannerState, ready: autosaveEnabled,
    apply: applyDraft,
  })

  const handleSaveTempSlot = (slot: PlannerTempSlot) => {
    if (pendingNoteUploads.size) { showError(noteUploadInProgressMessage(locale)); return }
    const slots = savePlannerTempSlot(slot.slotNumber, state, tTempSaves('untitled'))
    if (!slots) { showError(tTempSaves('saveFailed')); return }
    setTempSlots(slots)
    showSuccess(tTempSaves(slot.draft ? 'overwritten' : 'savedToSlot', { slot: slot.slotNumber }))
  }

  const handleLoadTempSlot = (slot: PlannerTempSlot) => {
    const draft = slot.draft
    if (!draft) return
    applyDraft(draft.state)
    showSuccess(tTempSaves('loadedFromSlot', { slot: slot.slotNumber }))
  }

  const handleDeleteTempSlot = (slot: PlannerTempSlot) => {
    setTempSlots(deletePlannerTempSlot(slot.slotNumber))
    showSuccess(tTempSaves('deletedFromSlot', { slot: slot.slotNumber }))
  }

  // URL 파라미터 또는 1회성 handoff 복원. 자동 localStorage persist는 사용하지 않는다.
  // 화면을 그리기 전에 적용해 LCB 기본 배치가 늦게 끼어들지 않게 한다.
  // handoff는 한 번만 읽어 ref에 둔다: 효과가 다시 돌아도(StrictMode, identities 갱신) 같은 플랜을 다시 적용하고 빈 플랜으로 덮지 않는다.
  const handoffRef = useRef<ReturnType<typeof loadDraftFromLocal> | undefined>(undefined)
  useLayoutEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const planCode = params.get('plan') ?? params.get('p')
    if (planCode) {
      decodePlan(planCode)
        .then(plan => dispatch({ type: 'LOAD_PLAN', state: decodedPlanToEditorState(plan, identities, egos) }))
        .catch(() => { /* Invalid links leave the current plan in place. */ })
      return
    }

    if (handoffRef.current === undefined) {
      handoffRef.current = loadDraftFromLocal()
      clearDraftFromLocal()
    }
    const handoff = handoffRef.current
    if (handoff) {
      // 수감자가 빠진 옛 플랜도 LCB 인격으로 채워 빈 칸이 없게 한다
      dispatch({ type: 'LOAD_PLAN', state: { ...handoff, identitySlots: withLcbIdentitySlots(identities, handoff.identitySlots ?? []) } })
      return
    }

    dispatch({ type: 'LOAD_PLAN', state: { ...createInitialState('hard'), identitySlots: withLcbIdentitySlots(identities) } })
  }, [dispatch, egos, identities])

  return { editId, autosave, tempSlots, handleSaveTempSlot, handleLoadTempSlot, handleDeleteTempSlot }
}
