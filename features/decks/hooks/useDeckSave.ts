'use client'

import { useEffect, useState } from 'react'
import { useSession } from 'next-auth/react'
import { useLocale, useTranslations } from 'next-intl'
import { getGuestCopy, guestHeaders, guestPinProblem } from '@/features/account'
import { DECK_DRAFTS_KEY, autosaveKey, isDeckDraft, loadDeckDraftSlots, type DeckDraft } from '@/features/notes'
import { useAutosaveDraft } from '@/features/notes/hooks/useAutosaveDraft'
import { deleteTempSlot, saveTempSlot, type TempSlot } from '@/lib/drafts/temp-slots'
import { useRouter } from '@/lib/i18n/navigation'
import type { SupportedLang } from '@/lib/i18n/types'
import { pendingNoteUploads, noteUploadInProgressMessage } from '@/lib/notes/images'
import { showError, showSuccess } from '@/lib/ui/toast'
import type { Sinner } from '@/lib/types'
import { buildDeckSaveRows, type EditMode } from '../lib/deck-builder-model'
import type { useDeckBuilderModel, useDeckBuilderState } from './useDeckBuilder'

interface Options {
  sinners: Sinner[]
  editMode?: EditMode
  state: ReturnType<typeof useDeckBuilderState>
  model: ReturnType<typeof useDeckBuilderModel>
}

export function useDeckSave({ sinners, editMode, state, model }: Options) {
  const { title, description, contentType, deckSlots, egoSlots, formationOrder, gacksungSlots, upties, skillDistribution } = state
  const { identityCount, effectiveMainKeywords, draftState, applyDraft } = model
  const locale = useLocale()
  const builderT = useTranslations('decks.builder')
  const tTempSaves = useTranslations('planner.tempSaves')
  const router = useRouter()
  const [saving, setSaving] = useState(false)
  const [pin, setPin] = useState('')
  // undefined: the author did not touch the series picker, so the deck's series stays as it is
  const [seriesChoice, setSeriesChoice] = useState<string | null | undefined>(undefined)
  const { status: authStatus } = useSession()
  const [draftSlots, setDraftSlots] = useState<TempSlot<DeckDraft>[]>([])

  useEffect(() => {
    setDraftSlots(loadDeckDraftSlots())
  }, [])

  const autosave = useAutosaveDraft({
    storageKey: autosaveKey('deck', editMode?.deckId), state: draftState, isState: isDeckDraft, ready: true, apply: applyDraft,
    savedAt: editMode?.updatedAt ? Date.parse(editMode.updatedAt) : null,
  })

  // A new guest deck takes a password, asked for when the browser's key is gone.
  const needsPin = authStatus === 'unauthenticated' && !editMode

  const handleSave = async () => {
    if (pendingNoteUploads.size) { showError(noteUploadInProgressMessage(locale)); return }
    if (!title.trim() || identityCount < 12 || !contentType) return
    const pinProblem = needsPin ? guestPinProblem(pin, locale) : null
    if (pinProblem) { showError(pinProblem); return }
    setSaving(true)
    const { identitySlots, egoRows } = buildDeckSaveRows({ sinners, deckSlots, gacksungSlots, upties, formationOrder, skillDistribution, egoSlots })
    const url = editMode ? `/api/decks/${editMode.deckId}` : '/api/decks'
    const method = editMode ? 'PATCH' : 'POST'
    const signedIn = authStatus === 'authenticated'
    try {
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json', ...guestHeaders(signedIn) },
        body: JSON.stringify({
          title, description, tags: editMode?.tags ?? [], main_keywords: effectiveMainKeywords, content_type: contentType,
          identitySlots, egoSlots: egoRows,
          ...(needsPin ? { pin } : {}),
          ...(seriesChoice !== undefined ? { series_id: seriesChoice } : {}),
        }),
      })
      if (res.ok) {
        if (!signedIn) showSuccess(editMode ? getGuestCopy(locale).updated : getGuestCopy(locale).posted)
        autosave.clear()
        router.push(editMode ? `/decks/${editMode.deckId}` : '/decks', { locale: locale as SupportedLang })
      } else {
        const data = await res.json().catch(() => null)
        const fallback = editMode ? builderT('errors.updateFailed') : builderT('errors.saveFailed')
        // A server fault says nothing a visitor can act on; the translated line does.
        showError(res.status >= 500 ? fallback : data?.error ?? fallback)
      }
    } catch {
      showError(editMode ? builderT('errors.updateFailed') : builderT('errors.saveFailed'))
    } finally {
      setSaving(false)
    }
  }

  const handleSaveDraft = (slot: TempSlot<DeckDraft>) => {
    if (pendingNoteUploads.size) { showError(noteUploadInProgressMessage(locale)); return }
    const draft: DeckDraft = { ...draftState, savedAt: Date.now() }
    const slots = saveTempSlot(DECK_DRAFTS_KEY, slot.slotNumber, draft, title.trim() || tTempSaves('untitledDeck'), isDeckDraft)
    if (!slots) { showError(tTempSaves('saveFailed')); return }
    setDraftSlots(slots)
    showSuccess(tTempSaves(slot.draft ? 'overwritten' : 'savedToSlot', { slot: slot.slotNumber }))
  }

  const handleLoadDraft = (slot: TempSlot<DeckDraft>) => {
    if (slot.draft && applyDraft(slot.draft.state)) showSuccess(tTempSaves('loadedFromSlot', { slot: slot.slotNumber }))
  }

  const handleDeleteDraft = (slot: TempSlot<DeckDraft>) => {
    setDraftSlots(deleteTempSlot(DECK_DRAFTS_KEY, slot.slotNumber, isDeckDraft))
    showSuccess(tTempSaves('deletedFromSlot', { slot: slot.slotNumber }))
  }

  return {
    authStatus, pin, setPin, setSeriesChoice, saving, handleSave,
    autosave, draftSlots, handleSaveDraft, handleLoadDraft, handleDeleteDraft,
  }
}
