import { act, createElement, useLayoutEffect } from 'react'
import type { Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { useProgressiveRender } from '@/hooks/useProgressiveRender'

let root: Root
let visible: number
let advance: () => void
let margin: string | undefined
const disconnect = vi.fn()

beforeEach(async () => {
  const doc = Object.assign(new EventTarget(), {
    oninput: null,
    createElement: () => ({ style: {}, setAttribute() {} }),
  })
  vi.stubGlobal('window', globalThis)
  vi.stubGlobal('document', doc)
  vi.stubGlobal('HTMLIFrameElement', class {})
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal('IntersectionObserver', class {
    constructor(read: (entries: { isIntersecting: boolean }[]) => void, options: IntersectionObserverInit) {
      margin = options.rootMargin
      advance = () => read([{ isIntersecting: true }])
    }
    observe() {}
    disconnect = disconnect
  })
  const { createRoot } = await import('react-dom/client')
  const container = Object.assign(new EventTarget(), { nodeType: 1, ownerDocument: doc, tagName: 'DIV' })
  root = createRoot(container as unknown as Element)
  disconnect.mockClear()
})

afterEach(async () => {
  await act(async () => root.unmount())
  vi.unstubAllGlobals()
})

type Props = { total: number; options?: Parameters<typeof useProgressiveRender>[2] }

function Probe({ total, options }: Props) {
  const page = useProgressiveRender(total, 36, options)
  visible = page.visible
  useLayoutEffect(() => { page.sentinelRef.current = document.createElement('div') }, [page.sentinelRef])
  return null
}

async function render(props: Props) {
  await act(async () => root.render(createElement(Probe, props)))
}

it('defaults to a 200px threshold, caps the last page and restarts when the result count changes', async () => {
  await render({ total: 48 })
  expect(visible).toBe(36)
  expect(margin).toBe('200px')
  await act(async () => advance())
  expect(visible).toBe(48)
  expect(disconnect).toHaveBeenCalled()
  await render({ total: 96 })
  expect(visible).toBe(36)
})

it('lets the identity grid keep whole pages open when filters narrow and widen again', async () => {
  const options = { rootMargin: '400px 0px', resetOnTotalChange: false }
  await render({ total: 48, options })
  expect(margin).toBe('400px 0px')
  await act(async () => advance())
  expect(visible).toBe(72)
  await render({ total: 5, options })
  await render({ total: 100, options })
  expect(visible).toBe(72)
})
