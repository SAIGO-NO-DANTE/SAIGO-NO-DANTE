'use client'

import { useHtmlFlag } from '@/hooks/useHtmlFlag'
import { useTurnedTouchScroll } from './useTurnedTouchScroll'

export function useStoryScreen() {
  useHtmlFlag('with-story')
  useTurnedTouchScroll()
}
