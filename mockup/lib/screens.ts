import type { PickChoice } from '@/mockup/lib/mock-data'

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

export type PickerValue = Exclude<ScreenId, '2-6a'> | 'settings'

export interface ScreenProps {
  go: (screen: ScreenId) => void
  openSettings: () => void
}

export type Picks = Record<number, PickChoice | undefined>

export const PICKER_OPTIONS: { value: PickerValue; label: string }[] = [
  { value: '0-1', label: '0-1 처음 한 번' },
  { value: '0-2', label: '0-2 다시 열기' },
  { value: '0-3', label: '0-3 지원하지 않는 브라우저' },
  { value: '1-1', label: '1-1 문장' },
  { value: '1-2', label: '1-2 영상' },
  { value: '1-3', label: '1-3 읽는 중' },
  { value: '1-4', label: '1-4 끝에서 끊긴 대화' },
  { value: '1-5', label: '1-5 끊긴 대화의 다른 경우' },
  { value: '1-6', label: '1-6 요청 실패' },
  { value: '2-1', label: '2-1 단어 고르기' },
  { value: '2-2', label: '2-2 이야기 빈칸' },
  { value: '2-3', label: '2-3 채점' },
  { value: '2-4', label: '2-4 차이 보기' },
  { value: '2-5', label: '2-5 이야기 끝' },
  { value: '2-6', label: '2-6 비어 있거나 멈췄을 때' },
  { value: '3-1', label: '3-1 자료 목록' },
  { value: '3-1e', label: '3-1 자료가 없을 때' },
  { value: '3-2', label: '3-2 단어장' },
  { value: '4-1', label: '4-1 복습 시작' },
  { value: '4-2', label: '4-2 복습 빈칸과 채점' },
  { value: '4-3', label: '4-3 복습 끝' },
  { value: '4-4', label: '4-4 복습할 것이 없을 때' },
  { value: '4-5', label: '4-5 멈췄다 다시 열 때' },
  { value: 'settings', label: '설정 서랍' },
]

export function navGroup(screen: ScreenId): 'input' | 'story' | 'files' | 'review' | 'start' {
  if (screen.startsWith('1')) return 'input'
  if (screen.startsWith('2')) return 'story'
  if (screen.startsWith('3')) return 'files'
  if (screen.startsWith('4')) return 'review'
  return 'start'
}
