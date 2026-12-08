import { createContext, useContext } from 'react'
import type { BarreOverrides } from '../theory/barres.ts'

/** The user's barre choices, so every chord diagram draws the same barres. Empty means automatic barres only. */
export const BarresContext = createContext<BarreOverrides>({})

export const useBarreOverrides = (): BarreOverrides => useContext(BarresContext)
