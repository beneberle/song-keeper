import { describe, expect, it } from 'vitest'
import { nextTheme, readTheme, THEME_KEY } from './theme.ts'

describe('theme', () => {
  it('reads a saved choice and defaults to auto', () => {
    expect(readTheme(() => 'dark')).toBe('dark')
    expect(readTheme(() => 'light')).toBe('light')
    expect(readTheme(() => null)).toBe('auto')
    expect(readTheme(() => 'purple')).toBe('auto')
  })

  it('is stored outside the song and chord keys', () => {
    expect(THEME_KEY).toBe('pocket-songbook/theme')
  })

  it('cycles auto, light, dark', () => {
    expect(nextTheme('auto')).toBe('light')
    expect(nextTheme('light')).toBe('dark')
    expect(nextTheme('dark')).toBe('auto')
  })
})
