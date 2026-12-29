export type MemeLevel = 'none' | 'mild' | 'spicy'

export const MEME_LEVELS: { value: MemeLevel; label: string; hint: string }[] = [
  { value: 'none', label: '맹물', hint: '붕어 표정만' },
  { value: 'mild', label: '순한맛', hint: '유행 안 타는 문구' },
  { value: 'spicy', label: '매운맛', hint: '요즘 밈까지' },
]

interface MemeEntry {
  spicy: string
  mild?: string
}

const COPY = {
  reading: {
    spicy: '나 왜 이 순간이 영원할 것 같지?',
    mild: '뻐끔뻐끔 읽는 중',
  },
  cutEnd: {
    spicy: '대화가 잘려졌어',
    mild: '대화가 중간에 잘렸어요',
  },
  cutStart: { spicy: '꼬리부터 잘려졌어' },
  cutEndOpen: { spicy: '끝이 안 보여' },
  cutLong: { spicy: '이 붕어 좀 김' },
  cutNothingLeft: { spicy: '붕어가 없는데요?' },
  rateLimited: {
    spicy: '어차피 오늘 쉬려고 했음',
    mild: '오늘은 여기까지',
  },
  noInvite: { spicy: '초대장이 없대요' },
  rejected: { spicy: '구글이 고개를 저었어요' },
  offline: { spicy: '와이파이가 가출했어요' },
  halfDone: { spicy: '반은 성공함. 오히려 좋아' },
  pickFooter: {
    spicy: '난 여기서 배우기를 누르는 선택을 해버려',
    mild: '배울 것만 골라 주세요',
  },
  correct: {
    spicy: '실력이라는 게 숨긴다고 숨겨지는 것도 아니고',
    mild: '비늘 하나 추가!',
  },
  formOnly: { spicy: '붕어는 맞는데 옷이 달라요' },
  differs: {
    spicy: '이번 L은 붕어가 가져가요',
    mild: '원문은 이렇게 말했어요',
  },
  diffNote: { spicy: '오히려 좋아. 이건 안 까먹음' },
  returned: {
    spicy: '단어장에서 누가 돌아왔~게',
    mild: '우리 만난 적 있어요',
  },
  allKnown: {
    spicy: '아는 것만 나옴. 자랑은 아님',
    mild: '이미 다 아는 표현이에요',
  },
  starving: { spicy: '먹을 게 없어서 마름' },
  resumed: { spicy: '3초 지났는데 기억함' },
  emptyTank: { spicy: '어항이 비었어요' },
  brokenFile: { spicy: '파일이 저보다 먼저 까먹었어요' },
  reopen: { spicy: '여기 어디... 아 맞다, 표현노트!' },
  unsupported: { spicy: '이 어항에서는 숨을 못 쉬어요' },
} as const satisfies Record<string, MemeEntry>

export type MemeKey = keyof typeof COPY

export function getMeme(key: MemeKey, level: MemeLevel): string | null {
  if (level === 'none') return null
  const entry: MemeEntry = COPY[key]
  if (level === 'mild') return entry.mild ?? entry.spicy
  return entry.spicy
}

export function getPickButtonLabel(level: MemeLevel): { main: string; sub?: string } {
  if (level === 'spicy') return { main: '딸깍', sub: '(표현 뽑기)' }
  return { main: '표현 뽑기' }
}
