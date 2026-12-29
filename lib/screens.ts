import type { PickChoice } from '@/lib/mock-data'

export type ScreenId =
  | '0-1'
  | '0-2'
  | '0-3'
  | '1-1'
  | '1-2'
  | '1-3'
  | '1-4'
  | '1-5'
  | '1-6'
  | '2-1'
  | '2-2'
  | '2-3'
  | '2-4'
  | '2-5'
  | '2-6'
  | '2-6a'
  | '3-1'
  | '3-1e'
  | '3-2'
  | '4-1'
  | '4-2'
  | '4-3'
  | '4-4'
  | '4-5'

export interface ScreenProps {
  go: (screen: ScreenId) => void
  openSettings: () => void
}

export type Picks = Record<number, PickChoice | undefined>

export function navGroup(screen: ScreenId): 'input' | 'story' | 'files' | 'review' | 'start' {
  if (screen.startsWith('1')) return 'input'
  if (screen.startsWith('2')) return 'story'
  if (screen.startsWith('3')) return 'files'
  if (screen.startsWith('4')) return 'review'
  return 'start'
}
