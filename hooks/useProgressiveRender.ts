'use client'

import { useState, useEffect, useRef } from 'react'

interface Options {
  rootMargin?: string
  /** Keep whole pages open across filter changes when false. */
  resetOnTotalChange?: boolean
}

/**
 * Progressively reveals items as the user scrolls toward a sentinel element. The observer is renewed after each step,
 * so a sentinel still in view (a tall screen, a short step) keeps revealing instead of waiting for a scroll.
 */
export function useProgressiveRender(total: number, step = 8, { rootMargin = '200px', resetOnTotalChange = true }: Options = {}) {
  const [visible, setVisible] = useState(step)
  const sentinelRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (resetOnTotalChange) setVisible(step)
  }, [total, step, resetOnTotalChange])

  useEffect(() => {
    const el = sentinelRef.current
    if (!el || visible >= total) return
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setVisible(prev => resetOnTotalChange ? Math.min(prev + step, total) : prev + step)
        }
      },
      { rootMargin },
    )
    observer.observe(el)
    return () => observer.disconnect()
  }, [total, step, visible, rootMargin, resetOnTotalChange])

  return { visible, sentinelRef }
}
