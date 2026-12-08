import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react'
import { RELAYOUT_THRESHOLD } from '../model/layout.ts'
import { PREFIX } from '../storage/localStorage.ts'

export type Route = { name: 'library' } | { name: 'chords' } | { name: 'account' } | { name: 'song'; id: string } | { name: 'edit'; id: string }

export function parseHash(hash: string): Route {
  if (hash === '#/chords') return { name: 'chords' }
  if (hash === '#/account' || hash === '#/sync') return { name: 'account' }
  const m = /^#\/song\/([^/]+)(\/edit)?$/.exec(hash)
  if (!m) return { name: 'library' }
  const id = decodeURIComponent(m[1])
  return m[2] ? { name: 'edit', id } : { name: 'song', id }
}

export function hrefFor(r: Route): string {
  if (r.name === 'library') return '#/'
  if (r.name === 'chords') return '#/chords'
  if (r.name === 'account') return '#/account'
  const base = `#/song/${encodeURIComponent(r.id)}`
  return r.name === 'edit' ? base + '/edit' : base
}

/** The current hash route. Links are plain `<a href>`s, so back and forward work. */
export function useRoute(): [Route, (r: Route) => void] {
  const [route, setRoute] = useState(() => parseHash(location.hash))
  useEffect(() => {
    const on = () => {
      setRoute(parseHash(location.hash))
      window.scrollTo(0, 0)
    }
    window.addEventListener('hashchange', on)
    return () => window.removeEventListener('hashchange', on)
  }, [])
  const go = useCallback((r: Route) => {
    location.hash = hrefFor(r)
  }, [])
  return [route, go]
}

/**
 * The content width of an element, updated only when it changes by more than ~30px,
 * so bar rows do not reflow on every pixel of a resize.
 */
export function useContainerWidth(ref: RefObject<HTMLElement | null>, fallback = 760): number {
  const [width, setWidth] = useState(fallback)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const measure = () => {
      const w = el.clientWidth - parseFloat(getComputedStyle(el).paddingLeft) - parseFloat(getComputedStyle(el).paddingRight)
      setWidth((prev) => (Math.abs(w - prev) > RELAYOUT_THRESHOLD || prev === fallback ? w : prev))
    }
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [ref, fallback])
  return width
}

/** Width in px of one character of the tab font, measured once per mount. */
export function useCharWidth(): number {
  const [w] = useState(measureCharWidth)
  return w
}

function measureCharWidth(): number {
  if (typeof document === 'undefined') return 8.3
  const probe = document.createElement('pre')
  probe.className = 'tab-probe'
  probe.textContent = '0'.repeat(100)
  document.body.appendChild(probe)
  const measured = probe.getBoundingClientRect().width / 100
  probe.remove()
  return measured > 0 ? measured : 8.3
}

/** A short status message that clears itself. */
export function useToast(): [string, (msg: string) => void] {
  const [msg, setMsg] = useState('')
  const timer = useRef<number | undefined>(undefined)
  const show = useCallback((m: string) => {
    setMsg(m)
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setMsg(''), 3000)
  }, [])
  useEffect(() => () => window.clearTimeout(timer.current), [])
  return [msg, show]
}

const TAB_OPEN_KEY = PREFIX + 'tab-open'

/** Whether the song view shows tablature. A device preference, never saved with songs. */
export function useTabOpen(): [boolean, () => void] {
  const [open, setOpen] = useState(() => {
    try {
      return localStorage.getItem(TAB_OPEN_KEY) !== '0'
    } catch {
      return true
    }
  })
  const toggle = useCallback(() => {
    const next = !open
    setOpen(next)
    try {
      if (next) localStorage.removeItem(TAB_OPEN_KEY)
      else localStorage.setItem(TAB_OPEN_KEY, '0')
    } catch {
      // No storage: the choice lasts for this visit only.
    }
  }, [open])
  return [open, toggle]
}
