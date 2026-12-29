'use client'

import { createContext, useContext, useMemo, useState, type ReactNode } from 'react'
import { getMeme, getPickButtonLabel, type MemeKey, type MemeLevel } from '@/mockup/lib/meme-copy'

interface MemeContextValue {
  level: MemeLevel
  setLevel: (level: MemeLevel) => void
  meme: (key: MemeKey) => string | null
  pickLabel: { main: string; sub?: string }
}

const MemeContext = createContext<MemeContextValue | null>(null)

export function MemeProvider({ children }: { children: ReactNode }) {
  const [level, setLevel] = useState<MemeLevel>('spicy')

  const value = useMemo<MemeContextValue>(
    () => ({
      level,
      setLevel,
      meme: (key) => getMeme(key, level),
      pickLabel: getPickButtonLabel(level),
    }),
    [level],
  )

  return <MemeContext.Provider value={value}>{children}</MemeContext.Provider>
}

export function useMeme(): MemeContextValue {
  const value = useContext(MemeContext)
  if (!value) throw new Error('useMeme must be used inside MemeProvider')
  return value
}
