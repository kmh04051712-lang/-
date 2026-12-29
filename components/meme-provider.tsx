'use client'

import { createContext, useContext, useMemo, type ReactNode } from 'react'
import { useNotebook } from '@/components/notebook-provider'
import { getMeme, getPickButtonLabel, type MemeKey, type MemeLevel } from '@/lib/meme-copy'

interface MemeContextValue {
  level: MemeLevel
  meme: (key: MemeKey) => string | null
  pickLabel: { main: string; sub?: string }
}

const MemeContext = createContext<MemeContextValue | null>(null)

/** 밈 농도는 설정 파일에서 읽는다 (S6). 폴더를 열기 전에는 매운맛이다 (D11). */
export function MemeProvider({ children }: { children: ReactNode }) {
  const level = useNotebook().opened?.notebook.settings?.memeLevel ?? 'spicy'

  const value = useMemo<MemeContextValue>(
    () => ({
      level,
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
