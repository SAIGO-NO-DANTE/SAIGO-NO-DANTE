'use client'

import { useState, useEffect, useCallback, useRef } from 'react'
import type { FormEvent } from 'react'
import { Link } from '@/lib/i18n/navigation'
import { useSession } from 'next-auth/react'
import { useTranslations } from 'next-intl'
import { Send } from 'lucide-react'
import { showError } from '@/lib/ui/toast'
import CommentThread, { CommentReplyForm, type ThreadItem } from '@/components/ui/CommentThread'

type Comment = {
  id: string
  content: string
  created_at: string
  user_id: string
  parent_id: string | null
  profiles: { username: string | null; avatar_url: string | null } | null
}

interface Props {
  planId: string
  headingId?: string
}

export default function PlanComments({ planId, headingId }: Props) {
  const t = useTranslations('decks.comments')
  const tDetail = useTranslations('planner.detail')
  const tGrid = useTranslations('decks.grid')
  const { data: session } = useSession()
  const [comments, setComments] = useState<Comment[]>([])
  const [commentsLoading, setCommentsLoading] = useState(true)
  const [commentText, setCommentText] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [replyTo, setReplyTo] = useState<{ id: string; username: string } | null>(null)
  const [replyText, setReplyText] = useState('')

  // 가장 마지막에 보낸 요청의 응답만 쓴다(늦게 온 다른 플랜·이전 요청의 응답은 버린다)
  const latestRequest = useRef(0)
  const fetchComments = useCallback(async () => {
    const requestId = ++latestRequest.current
    setCommentsLoading(true)
    try {
      const res = await fetch(`/api/planner/${planId}/comments`)
      if (!res.ok) throw new Error('comments fetch failed')
      const json = await res.json()
      if (latestRequest.current === requestId) setComments(json.comments ?? [])
    } catch {
      if (latestRequest.current === requestId) showError(tDetail('commentsLoadFailed'))
    } finally {
      if (latestRequest.current === requestId) setCommentsLoading(false)
    }
  }, [planId, tDetail])

  useEffect(() => {
    fetchComments()
    return () => { latestRequest.current++ }
  }, [fetchComments])

  const post = async (content: string, parentId: string | null) => {
    if (!session) { showError(t('loginRequired')); return false }
    if (!content.trim()) return false
    setSubmitting(true)
    try {
      const res = await fetch(`/api/planner/${planId}/comments`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(parentId ? { content: content.trim(), parent_id: parentId } : { content: content.trim() }),
      })
      if (!res.ok) { showError(parentId ? t('replyFailed') : t('createFailed')); return false }
      fetchComments()
      return true
    } catch {
      showError(parentId ? t('replyFailed') : t('createFailed'))
      return false
    } finally {
      setSubmitting(false)
    }
  }
  const handleCommentSubmit = async () => { if (await post(commentText, null)) setCommentText('') }
  const handleReplySubmit = async () => { if (replyTo && await post(replyText, replyTo.id)) { setReplyText(''); setReplyTo(null) } }

  const onSubmit = (event: FormEvent) => {
    event.preventDefault()
    handleCommentSubmit()
  }

  const items: ThreadItem[] = comments.map(c => ({ ...c, name: c.profiles?.username ?? t('anonymous'), avatar: c.profiles?.avatar_url ?? null }))

  return (
    <div>
      <h2 id={headingId} className="mb-5 flex items-baseline gap-2.5 font-[family-name:var(--font-heading)] text-[1.375rem] leading-snug text-[var(--text-primary)] sm:text-[1.5rem]">
        {t('title')}
        <span className="font-[family-name:var(--font-body)] text-[1rem] tabular-nums text-[#9c8b73]">{comments.length}</span>
      </h2>

      {session ? (
        <form onSubmit={onSubmit} className="max-w-[52rem]">
          <textarea
            value={commentText}
            onChange={e => setCommentText(e.target.value)}
            aria-label={tDetail('commentPlaceholder')}
            placeholder={tDetail('commentPlaceholder')}
            maxLength={500}
            rows={3}
            className="block w-full resize-y rounded-md border border-[#2e2417] bg-[#17120c] px-3.5 py-3 text-[0.9375rem] leading-relaxed text-[var(--text-primary)] placeholder:text-[var(--text-muted)] transition-colors focus:border-[var(--gold)] focus:outline-none"
            onKeyDown={e => {
              if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
                e.preventDefault()
                handleCommentSubmit()
              }
            }}
          />
          <div className="mt-2 flex items-center justify-between gap-3">
            <span className="text-[0.8125rem] tabular-nums text-[var(--text-muted)]">{commentText.length}/500</span>
            <button
              type="submit"
              disabled={submitting || !commentText.trim()}
              className="inline-flex min-h-11 items-center gap-2 rounded border border-[var(--gold-dim)] bg-[#2a1f0c] px-4 text-[0.9375rem] font-semibold text-[var(--gold-light)] transition-colors hover:border-[var(--gold)] hover:bg-[#35270e] disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Send className="h-4 w-4" aria-hidden="true" />
              {submitting ? t('submitting') : t('submit')}
            </button>
          </div>
        </form>
      ) : (
        <p className="border-l-2 border-[#2e2417] py-1 pl-3 text-[0.9375rem]">
          <Link href="/login" className="text-[var(--gold-light)] underline-offset-4 hover:underline">{t('loginRequired')}</Link>
        </p>
      )}

      {commentsLoading ? (
        <p className="mt-6 text-[0.9375rem] text-[var(--text-muted)]" role="status">{tGrid('loadingMore')}</p>
      ) : items.length === 0 ? (
        <p className="mt-6 text-[0.9375rem] text-[var(--text-muted)]">{t('empty')}</p>
      ) : (
        <CommentThread
          items={items}
          canReply={Boolean(session)}
          replyingTo={replyTo?.id ?? null}
          onReply={item => { setReplyTo(replyTo?.id === item.id ? null : { id: item.id, username: item.name }); setReplyText('') }}
          replyForm={replyTo && (
            <CommentReplyForm targetName={replyTo.username} value={replyText} onChange={setReplyText} onSubmit={handleReplySubmit} onCancel={() => setReplyTo(null)} submitting={submitting} />
          )}
        />
      )}
    </div>
  )
}
