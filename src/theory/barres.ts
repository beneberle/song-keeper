import { formatFrets, type Shape } from './tuning.ts'

/**
 * A barre: one finger pressing several strings at the same fret.
 * `from` and `to` are string indexes, lowest string first (0 = low E on guitar), inclusive.
 */
export interface Barre {
  fret: number
  from: number
  to: number
}

/**
 * Barres the user chose for a fret pattern, keyed by `patternKey` (e.g. `x 3 5 5 5 3`).
 * A barre is a fingering of the fret pattern, so it applies to that pattern in every chord that uses it.
 * Patterns not listed use `autoBarres`. An empty list means "no barre".
 */
export type BarreOverrides = Record<string, Barre[]>

export const patternKey = (shape: Shape): string => formatFrets(shape)

const sameBarre = (a: Barre, b: Barre) => a.fret === b.fret && a.from === b.from && a.to === b.to
const byPosition = (a: Barre, b: Barre) => a.fret - b.fret || a.from - b.from || a.to - b.to

/** Sort barres and drop repeats, so equal sets compare equal. */
export const normalizeBarres = (barres: readonly Barre[]): Barre[] =>
  [...barres].sort(byPosition).filter((b, i, all) => i === 0 || !sameBarre(b, all[i - 1]))

export const sameBarres = (a: readonly Barre[], b: readonly Barre[]): boolean => {
  const x = normalizeBarres(a)
  const y = normalizeBarres(b)
  return x.length === y.length && x.every((v, i) => sameBarre(v, y[i]))
}

/**
 * A barre fits a shape when both end strings are at its fret and every string between
 * is fretted at that fret or higher (none open or muted).
 */
export function fitsShape(b: Barre, shape: Shape): boolean {
  if (b.fret < 1 || b.from < 0 || b.to >= shape.length || b.from >= b.to) return false
  if (shape[b.from] !== b.fret || shape[b.to] !== b.fret) return false
  for (let i = b.from; i <= b.to; i++) if (shape[i] < b.fret) return false
  return true
}

/** Every barre the shape allows, at any fret, by fret then string. */
export function barreCandidates(shape: Shape): Barre[] {
  const out: Barre[] = []
  for (let from = 0; from < shape.length; from++)
    for (let to = from + 1; to < shape.length; to++) {
      const b = { fret: shape[from], from, to }
      if (fitsShape(b, shape)) out.push(b)
    }
  return out.sort(byPosition)
}

/**
 * The barre a player would most likely use: at the lowest fretted fret, across the widest span,
 * and only when it is needed, i.e. more than four strings are fretted. `x 0 2 2 2 0` and
 * `x x 0 2 3 2` get no barre; `1 3 3 2 1 1` and `x 3 5 5 5 3` do. Other barres are the user's choice.
 */
export function autoBarres(shape: Shape): Barre[] {
  const fretted = shape.filter((f) => f > 0)
  if (fretted.length < 2) return []
  const low = Math.min(...fretted)
  const widest = barreCandidates(shape)
    .filter((b) => b.fret === low)
    .sort((a, b) => b.to - b.from - (a.to - a.from))[0]
  return widest && fretted.length > 4 ? [widest] : []
}

/** The barres to draw: the user's choice for this pattern if any, else the automatic one. Invalid ones are dropped. */
export function barresFor(overrides: BarreOverrides, shape: Shape): Barre[] {
  const chosen = overrides[patternKey(shape)]
  return chosen ? chosen.filter((b) => fitsShape(b, shape)) : autoBarres(shape)
}

/** Choose the barres for a pattern. A choice equal to the automatic one is stored as no override. */
export function setBarres(overrides: BarreOverrides, shape: Shape, barres: readonly Barre[]): BarreOverrides {
  const key = patternKey(shape)
  const rest = { ...overrides }
  const clean = normalizeBarres(barres.filter((b) => fitsShape(b, shape)))
  if (sameBarres(clean, autoBarres(shape))) delete rest[key]
  else rest[key] = clean
  return rest
}

/** Turn one barre on or off for a pattern. */
export function toggleBarre(overrides: BarreOverrides, shape: Shape, b: Barre): BarreOverrides {
  const cur = barresFor(overrides, shape)
  const next = cur.some((c) => sameBarre(c, b)) ? cur.filter((c) => !sameBarre(c, b)) : [...cur, b]
  return setBarres(overrides, shape, next)
}
