'use client'

import { useEffect, useRef, useState } from 'react'
import { useReducedMotion } from 'motion/react'
import { parseAsString, useQueryState } from 'nuqs'
import type { PlannerTab } from '@/lib/planner/types'

// 한 페이지 스크롤. 각 구역은 plan-<key> 앵커로 이동하고 ?tab= 링크는 해당 구역으로 스크롤한다. summary 키는 맨 위 플랜 소개(제목·설명)다.
export const TABS: { key: PlannerTab; labelKey: string }[] = [
  { key: 'summary', labelKey: 'tabs.summary' },
  { key: 'deck', labelKey: 'tabs.deck' },
  { key: 'blessing', labelKey: 'tabs.blessing' },
  { key: 'gift', labelKey: 'tabs.gift' },
  { key: 'floor', labelKey: 'tabs.floor' },
]
// 최종 기프트는 층별 계획 구역 안에 있다: 목차에만 따로 두고 그 자리(plan-final)로 이동한다.
export type NavKey = PlannerTab | 'final'
export const NAV: { key: NavKey; labelKey: string }[] = [...TABS, { key: 'final', labelKey: 'tabs.final' }]

type NavLayout = 'rail' | 'bar'

function isPlannerTab(value: string): value is PlannerTab {
  return TABS.some(tab => tab.key === value)
}

export function usePlannerNavigation() {
  const [tabParam, setTabParam] = useQueryState('tab', parseAsString.withDefault('summary'))
  const [currentSection, setCurrentSection] = useState<NavKey>(isPlannerTab(tabParam) ? tabParam : 'summary')
  const shouldReduceMotion = useReducedMotion()
  const [navLayout, setNavLayout] = useState<NavLayout>('rail')

  // 무거운 아래쪽 구역은 화면에 가까워지거나 목차로 이동할 때 처음 그린다(첫 화면에 이미지 수천 장을 한꺼번에 그리던 문제)
  const initialIndex = Math.max(1, TABS.findIndex(tab => tab.key === tabParam))
  const [mountedCount, setMountedCount] = useState(initialIndex + 1)

  useEffect(() => {
    if (mountedCount >= TABS.length) return
    const next = document.getElementById(`plan-${TABS[mountedCount].key}`)
    if (!next) return
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) setMountedCount(count => Math.max(count, mountedCount + 1))
    }, { rootMargin: '0px 0px 1200px 0px' })
    observer.observe(next)
    return () => observer.disconnect()
  }, [mountedCount])

  // 처음 ?tab= 으로 들어오면 해당 구역으로 이동
  useEffect(() => {
    if (isPlannerTab(tabParam) && tabParam !== 'summary') requestAnimationFrame(() => document.getElementById(`plan-${tabParam}`)?.scrollIntoView({ block: 'start' }))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // 화면 위쪽에 걸친 구역을 목차에 표시
  useEffect(() => {
    const observer = new IntersectionObserver(entries => {
      const hit = entries.filter(entry => entry.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0]
      if (hit) setCurrentSection(hit.target.id.slice(5) as PlannerTab)
    }, { rootMargin: '-25% 0px -65% 0px' })
    TABS.forEach(tab => { const el = document.getElementById(`plan-${tab.key}`); if (el) observer.observe(el) })
    return () => observer.disconnect()
  }, [])

  // 좁은 화면의 가로 목차에서 현재 항목이 보이도록 목차만 가로로 스크롤한다
  const sectionNavRef = useRef<HTMLOListElement>(null)
  useEffect(() => {
    const list = sectionNavRef.current
    const link = list?.querySelector<HTMLElement>('[aria-current]')
    if (!list || !link) return
    const left = link.offsetLeft - list.offsetLeft
    if (left < list.scrollLeft || left + link.offsetWidth > list.scrollLeft + list.clientWidth) list.scrollTo({ left: Math.max(0, left - 16) })
  }, [currentSection, navLayout])

  // 최종 기프트 구역의 윗변이 레일의 실제 아랫변(+0.75rem)에 닿는 순간 가로 막대로, 그 선보다 3rem 넘게 내려가면 레일로 돌아간다.
  // 스크롤마다 두 위치를 직접 재고 data-layout을 바로 바꿔 CSS가 같은 프레임에 반응한다(레일은 즉시 숨고 막대만 페이드).
  // 사이트 메뉴가 숨거나 나타나면 레일이 300ms 동안 움직이므로 마지막 스크롤 뒤 0.4초 동안 매 프레임 다시 잰다.
  const layoutRef = useRef<HTMLDivElement>(null)
  const railRef = useRef<HTMLOListElement>(null)
  const floorMounted = mountedCount >= TABS.length
  useEffect(() => {
    const wrapper = layoutRef.current
    const rail = railRef.current
    const start = document.querySelector('[data-final-gifts-start]')
    if (!wrapper || !rail || !start) return
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16
    const check = () => {
      const railBox = rail.getBoundingClientRect()
      if (!railBox.height) return // 좁은 화면: 레일 없음
      const top = start.getBoundingClientRect().top
      const line = railBox.bottom + 0.75 * rem
      const current = wrapper.dataset.layout as NavLayout
      const next: NavLayout = top <= line ? 'bar' : top > line + 3 * rem ? 'rail' : current
      if (next === current) return
      wrapper.dataset.layout = next
      setNavLayout(next)
    }
    let frame = 0
    let until = 0
    const tick = () => { check(); frame = performance.now() < until ? requestAnimationFrame(tick) : 0 }
    const onScroll = () => {
      check()
      until = performance.now() + 400
      if (!frame) frame = requestAnimationFrame(tick)
    }
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onScroll)
    return () => { cancelAnimationFrame(frame); window.removeEventListener('scroll', onScroll); window.removeEventListener('resize', onScroll) }
  }, [floorMounted])

  // 최종 기프트가 화면 위쪽 띠에 들어오면 목차에 표시하고, 위로 벗어나면 층별 계획으로 되돌린다
  useEffect(() => {
    const final = document.getElementById('plan-final')
    if (!final) return
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) setCurrentSection('final')
      else if (entry.boundingClientRect.top > 0) setCurrentSection(current => current === 'final' ? 'floor' : current)
    }, { rootMargin: '-25% 0px -65% 0px' })
    observer.observe(final)
    return () => observer.disconnect()
  }, [floorMounted])

  const goToSection = (key: NavKey) => {
    const index = key === 'final' ? TABS.length - 1 : TABS.findIndex(tab => tab.key === key)
    const needsMount = index >= mountedCount
    if (needsMount) setMountedCount(index + 1)
    // 새로 그린 구역의 높이가 잡힌 뒤에 이동한다
    requestAnimationFrame(() => requestAnimationFrame(() => {
      document.getElementById(`plan-${key}`)?.scrollIntoView({ behavior: shouldReduceMotion || needsMount ? 'auto' : 'smooth', block: 'start' })
    }))
    setCurrentSection(key)
    void setTabParam(key === 'summary' ? null : key === 'final' ? 'floor' : key, { history: 'replace' })
  }

  return { currentSection, goToSection, layoutRef, mountedCount, navLayout, railRef, sectionNavRef }
}
