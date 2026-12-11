import { useEffect } from 'react'

/**
 * Balanced columns on wide screens. In a multi-column grid where one column's content is much shorter than the
 * tallest, that column stops stretching and becomes sticky, so it travels with the reader instead of leaving an
 * empty strip beside a long list. A short column that is still taller than the screen sticks by its bottom edge
 * (top = viewport − its height), so none of it is ever cut off. Below 1280 px columns stack and nothing changes.
 */
const MIN_GAP = 160 // px of difference before a column is treated as "short"
const XL = 1280

function contentHeight(el: HTMLElement) {
  const kids = [...el.children] as HTMLElement[]
  if (!kids.length) return el.getBoundingClientRect().height
  const top = el.getBoundingClientRect().top
  return Math.max(...kids.map((k) => k.getBoundingClientRect().bottom)) - top
}

function reset(el: HTMLElement) {
  el.style.position = ''
  el.style.top = ''
  el.style.alignSelf = ''
  delete el.dataset.stick
}

function apply(main: HTMLElement) {
  main.querySelectorAll<HTMLElement>('[data-stick]').forEach(reset)
  if (innerWidth < XL) return
  const header = document.querySelector('header')?.getBoundingClientRect().height ?? 64
  const offset = Math.round(header + 16)
  main.querySelectorAll<HTMLElement>('.grid').forEach((g) => {
    const cs = getComputedStyle(g)
    const cols = cs.gridTemplateColumns.split(' ').filter(Boolean).length
    const kids = ([...g.children] as HTMLElement[]).filter((k) => getComputedStyle(k).display !== 'none')
    if (cols < 2 || kids.length !== cols || g.getBoundingClientRect().height < innerHeight * 0.5) return
    const hs = kids.map(contentHeight)
    const tallest = Math.max(...hs)
    kids.forEach((k, i) => {
      if (tallest - hs[i] < MIN_GAP) return
      k.style.alignSelf = 'start'
      k.style.position = 'sticky'
      const h = k.getBoundingClientRect().height
      k.style.top = `${Math.min(offset, Math.round(innerHeight - h - 16))}px`
      k.dataset.stick = '1'
    })
  })
}

export function useStickyColumns(routeKey: string) {
  useEffect(() => {
    const main = document.querySelector('main')
    if (!main) return
    let raf = 0
    let timer = 0
    const run = () => {
      cancelAnimationFrame(raf)
      clearTimeout(timer)
      // wait for the burst of renders (data arriving, charts sizing) to settle before measuring
      timer = window.setTimeout(() => { raf = requestAnimationFrame(() => apply(main)) }, 120)
    }
    const mo = new MutationObserver(run)
    mo.observe(main, { childList: true, subtree: true })
    addEventListener('resize', run)
    run()
    return () => {
      mo.disconnect()
      removeEventListener('resize', run)
      cancelAnimationFrame(raf)
      clearTimeout(timer)
    }
  }, [routeKey])
}
