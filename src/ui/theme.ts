import { useCallback, useState } from 'react'
import { PREFIX } from '../storage/localStorage.ts'

/** Colour theme: follow the system, or force light or dark. A device preference, never saved with songs. */
export type Theme = 'auto' | 'light' | 'dark'

export const THEME_KEY = PREFIX + 'theme'
export const THEMES: readonly Theme[] = ['auto', 'light', 'dark']
export const THEME_LABEL: Record<Theme, string> = { auto: 'Auto', light: 'Light', dark: 'Dark' }

export function readTheme(get: (k: string) => string | null): Theme {
  const v = get(THEME_KEY)
  return v === 'light' || v === 'dark' ? v : 'auto'
}

export function nextTheme(t: Theme): Theme {
  return THEMES[(THEMES.indexOf(t) + 1) % THEMES.length]
}

/** Set `data-theme` on <html>; with 'auto' the attribute is removed and the CSS follows the system. */
export function applyTheme(t: Theme, root: HTMLElement = document.documentElement): void {
  if (t === 'auto') root.removeAttribute('data-theme')
  else root.setAttribute('data-theme', t)
}

function safeGet(k: string): string | null {
  try {
    return localStorage.getItem(k)
  } catch {
    return null
  }
}

/** The current theme and a setter that applies and remembers it on this device. */
export function useTheme(): [Theme, (t: Theme) => void] {
  const [theme, setThemeState] = useState<Theme>(() => readTheme(safeGet))
  const setTheme = useCallback((t: Theme) => {
    setThemeState(t)
    applyTheme(t)
    try {
      if (t === 'auto') localStorage.removeItem(THEME_KEY)
      else localStorage.setItem(THEME_KEY, t)
    } catch {
      // No storage: the choice lasts for this visit only.
    }
  }, [])
  return [theme, setTheme]
}
