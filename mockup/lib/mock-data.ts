export const TODAY = '2026-12-29'
export const FOLDER_NAME = '문서/표현노트'
export const STORY_TITLE = '막차를 놓친 날'

export const STORY_TEXT = `We missed the last train, and nobody had a car. "Don't worry," she said. "We'll figure something out." Ten minutes later, she had found us a ride. It turned out her cousin lived nearby. We ended up laughing about it the whole way home.`

export function countSentences(text: string): number {
  const ends = text.match(/[.!?]["”]?(?=\s|$)/g)?.length ?? 0
  const tags = text.match(/\b(?:said|asked|replied)\.(?=\s|$)/g)?.length ?? 0
  return Math.max(0, ends - tags)
}

export type PickChoice = 'learn' | 'known'

export interface Expression {
  id: number
  phrase: string
  kind: '관용구' | '구동사'
  meaning: string
  time: string
  sentence: string
  highlights: string[]
  translation: string
  initial?: PickChoice
}

export const EXPRESSIONS: Expression[] = [
  {
    id: 1,
    phrase: 'miss the last train',
    kind: '관용구',
    meaning: '막차를 놓치다',
    time: '4:02',
    sentence: 'We missed the last train, and nobody had a car.',
    highlights: ['missed the last train'],
    translation: '우리는 막차를 놓쳤고, 차가 있는 사람도 없었다.',
    initial: 'known',
  },
  {
    id: 2,
    phrase: 'figure out',
    kind: '구동사',
    meaning: '방법을 찾아내다',
    time: '4:05',
    sentence: "We'll figure something out.",
    highlights: ['figure', 'out'],
    translation: '어떻게든 방법을 찾을 거야.',
    initial: 'learn',
  },
  {
    id: 3,
    phrase: 'find someone a ride',
    kind: '관용구',
    meaning: '탈 차를 구해 주다',
    time: '4:09',
    sentence: 'Ten minutes later, she had found us a ride.',
    highlights: ['found us a ride'],
    translation: '10분 뒤 그녀는 우리가 탈 차를 구해 왔다.',
    initial: 'known',
  },
  {
    id: 4,
    phrase: 'turn out',
    kind: '구동사',
    meaning: '알고 보니 ~이다',
    time: '4:12',
    sentence: 'It turned out her cousin lived nearby.',
    highlights: ['turned out'],
    translation: '알고 보니 그녀의 사촌이 근처에 살고 있었다.',
  },
  {
    id: 5,
    phrase: 'end up',
    kind: '구동사',
    meaning: '결국 ~하게 되다',
    time: '4:20',
    sentence: 'We ended up laughing about it the whole way home.',
    highlights: ['ended up'],
    translation: '우리는 결국 집에 가는 내내 그 일로 웃었다.',
    initial: 'learn',
  },
  {
    id: 6,
    phrase: 'run into',
    kind: '구동사',
    meaning: '우연히 마주치다',
    time: '5:10',
    sentence: 'I ran into an old friend at the station.',
    highlights: ['ran into'],
    translation: '역에서 옛 친구를 우연히 마주쳤다.',
    initial: 'learn',
  },
  {
    id: 7,
    phrase: 'calm down',
    kind: '구동사',
    meaning: '진정하다',
    time: '6:02',
    sentence: 'It took me a while to calm down.',
    highlights: ['calm down'],
    translation: '진정하는 데 시간이 좀 걸렸다.',
    initial: 'learn',
  },
  {
    id: 8,
    phrase: 'give it a shot',
    kind: '관용구',
    meaning: '한번 해 보다',
    time: '7:31',
    sentence: 'I had never driven a van, but I gave it a shot.',
    highlights: ['gave it a shot'],
    translation: '승합차를 몰아 본 적은 없었지만 한번 해 봤다.',
  },
  {
    id: 9,
    phrase: 'look forward to',
    kind: '구동사',
    meaning: '~을 기대하다',
    time: '8:45',
    sentence: 'I was looking forward to a quiet weekend.',
    highlights: ['looking forward to'],
    translation: '조용한 주말을 기대하고 있었다.',
  },
  {
    id: 10,
    phrase: 'in no time',
    kind: '관용구',
    meaning: '순식간에',
    time: '10:20',
    sentence: 'We were home in no time.',
    highlights: ['in no time'],
    translation: '우리는 순식간에 집에 도착했다.',
  },
]

export const INITIAL_PICKS: Record<number, PickChoice | undefined> = Object.fromEntries(
  EXPRESSIONS.map((e) => [e.id, e.initial]),
)

export const PART_TABS = [
  { value: 'part-1', label: '부분 1', disabled: false },
  { value: 'part-2-1', label: '2-1', disabled: false },
  { value: 'part-2-2', label: '2-2 . . .', disabled: true },
]

export type PassageSegment = string | { blank: number }

export const PASSAGE: PassageSegment[] = [
  'We missed the last train, and nobody had a car. "Don\'t worry," she said. "We\'ll ',
  { blank: 0 },
  ' something ',
  { blank: 1 },
  '." Ten minutes later, she had found us a ride. It ',
  { blank: 2 },
  ' her cousin lived nearby. We ',
  { blank: 3 },
  ' laughing about it the whole way home.',
]

export interface BlankHint {
  meaning: string
  firstLetter: string
}

export const BLANK_HINTS: BlankHint[] = [
  { meaning: '방법을 찾아내다', firstLetter: 'f' },
  { meaning: '방법을 찾아내다', firstLetter: 'o' },
  { meaning: '알고 보니 ~이다', firstLetter: 't' },
  { meaning: '결국 ~하게 되다', firstLetter: 'e' },
]

export type GradeStatus = 'correct' | 'form' | 'differs'

export interface ExpressionKey {
  id: string
  label: string
  blankIds: number[]
  answer: string
  forms: string[]
  formNote?: string
  why?: string
}

export const GRADED_EXPRESSIONS: ExpressionKey[] = [
  {
    id: 'figure-out',
    label: 'figure out',
    blankIds: [0, 1],
    answer: 'figure out',
    forms: ['figures out', 'figured out', 'figuring out'],
    formNote: '문장에 맞는 모양이 달라요',
    why: '막차를 놓쳐 방법이 없는 상황에서 어떻게든 해결책을 찾겠다는 말이다.',
  },
  {
    id: 'turn-out',
    label: 'turn out',
    blankIds: [2],
    answer: 'turned out',
    forms: ['turn out', 'turns out', 'turning out'],
    formNote: '지난 일이라 -ed가 붙어요',
  },
  {
    id: 'end-up',
    label: 'end up',
    blankIds: [3],
    answer: 'ended up',
    forms: ['end up', 'ends up', 'ending up'],
    formNote: '지난 일이라 -ed가 붙어요',
  },
]

export const PRESET_ANSWERS = ['figure', 'out', 'turn out', 'finished']

export const PASSAGE_TRANSLATION =
  '우리는 막차를 놓쳤고, 차가 있는 사람도 없었다. "걱정 마." 그녀가 말했다. "어떻게든 방법을 찾을 거야." 10분 뒤 그녀는 우리가 탈 차를 구해 왔다. 알고 보니 그녀의 사촌이 근처에 살고 있었다. 우리는 결국 집에 가는 내내 그 일로 웃었다.'

export const DIFF_EXAMPLE = {
  mine: { before: 'We ', changed: 'finished', after: ' laughing about it ...', gloss: '웃는 것을 다 끝냈다' },
  original: {
    before: 'We ',
    changed: 'ended up',
    after: ' laughing about it ...',
    gloss: '(그럴 줄 몰랐는데) 결국 웃게 됐다',
  },
  explanation:
    '문법은 맞지만 이야기가 달라져요. 막차를 놓친 나쁜 상황이 웃는 결말로 바뀌었다는 느낌은 end up에만 있어요.',
}

export const REVIEW_BATCH_SIZE = 10
export const REVIEW_DUE_TOTAL = 13
export const NEXT_REVIEW = { date: '2026-12-30', count: 2 }

export const GRADE_SUMMARY = { correct: 5, form: 1, differs: 1 }

export interface ReturnedWord {
  id: string
  phrase: string
  note: string
  meaning: string
  now?: { sentence: string; highlight: string; translation: string }
  before?: { sentence: string; highlight: string; translation: string }
  defaultOpen: boolean
}

export const RETURNED_WORDS: ReturnedWord[] = [
  {
    id: 'give-up',
    phrase: 'give up',
    note: '전에 "원문과 다름"이었어요',
    meaning: '포기하다',
    now: {
      sentence: 'I almost gave up on finding a taxi.',
      highlight: 'gave up',
      translation: '택시 찾는 걸 거의 포기했다.',
    },
    before: {
      sentence: 'She never gave up on the garden.',
      highlight: 'gave up',
      translation: '그녀는 그 정원을 끝까지 포기하지 않았다.',
    },
    defaultOpen: true,
  },
  {
    id: 'show-up',
    phrase: 'show up',
    note: '배우는 중',
    meaning: '나타나다, 도착하다',
    now: {
      sentence: 'The taxi finally showed up at midnight.',
      highlight: 'showed up',
      translation: '택시는 자정이 되어서야 마침내 나타났다.',
    },
    defaultOpen: false,
  },
]

export interface PartCardData {
  id: string
  title: string
  range?: string
  topic?: string
  statusFish?: 'done' | 'picking'
  statusText?: string
  counts?: string
  saved?: string
  waiting?: boolean
}

export const READING_PARTS: PartCardData[] = [
  {
    id: 'p1',
    title: '부분 1',
    range: '3:00-11:48',
    topic: '막차를 놓친 날',
    statusFish: 'done',
    statusText: '끝',
    counts: '문장 96개, 잘 안 들린 문장 4개',
  },
  {
    id: 'p2-1',
    title: '부분 2-1',
    range: '11:48-21:40',
    topic: '새 직장 이야기',
    statusFish: 'picking',
    statusText: '표현 고르는 중',
    counts: '문장 108개, 잘 안 들린 문장 7개',
    saved: '문장은 저장됨',
  },
  { id: 'p2-2', title: '부분 2-2', waiting: true },
]

export interface FileRow {
  date: string
  title: string
  kind: '영상' | '글'
  progress: { scales: number; total: number; eye: 'o' | '^'; label: string }
  target: 'pick' | 'done'
}

export const FILE_ROWS: FileRow[] = [
  {
    date: '2026-12-29',
    title: '카페 인터뷰',
    kind: '영상',
    progress: { scales: 4, total: 10, eye: 'o', label: '4/10 고름' },
    target: 'pick',
  },
  {
    date: '2026-12-28',
    title: '막차를 놓친 날',
    kind: '영상',
    progress: { scales: 3, total: 3, eye: '^', label: '부분 1/3 끝' },
    target: 'pick',
  },
  {
    date: '2026-12-28',
    title: '옆집 고양이 일기',
    kind: '글',
    progress: { scales: 3, total: 3, eye: '^', label: '끝' },
    target: 'done',
  },
]

export const BROKEN_FILE = {
  name: '2026-12-27_출근길 대화.json',
  message: 'JSON 형식이 깨져서 읽을 수 없어요. 파일은 건드리지 않았어요.',
}

export type VocabState = 'learning' | 'known'

export interface VocabItem {
  id: string
  phrase: string
  meaning: string
  state: VocabState
  learnedAt: string
  sentence: string
  highlights: string[]
  translation: string
  source?: { title: string; time: string }
}

export const VOCAB: VocabItem[] = [
  {
    id: 'v1',
    phrase: 'figure out',
    meaning: '방법을 찾아내다',
    state: 'learning',
    learnedAt: '2026-12-28',
    sentence: "We'll figure something out.",
    highlights: ['figure', 'out'],
    translation: '어떻게든 방법을 찾을 거야.',
    source: { title: '막차를 놓친 날', time: '4:05' },
  },
  {
    id: 'v2',
    phrase: 'figure out',
    meaning: '이해하다',
    state: 'known',
    learnedAt: '-',
    sentence: 'I finally figured out what he meant.',
    highlights: ['figured out'],
    translation: '그가 한 말이 무슨 뜻인지 마침내 이해했다.',
  },
  {
    id: 'v3',
    phrase: 'end up',
    meaning: '결국 ~하게 되다',
    state: 'learning',
    learnedAt: '2026-12-28',
    sentence: 'We ended up laughing about it the whole way home.',
    highlights: ['ended up'],
    translation: '우리는 결국 집에 가는 내내 그 일로 웃었다.',
    source: { title: '막차를 놓친 날', time: '4:20' },
  },
]

export const SAMPLE_VIDEO_URL = 'https://www.youtube.com/watch?v=abc123xyz00'
export const CUT_END_BAR = { start: '12:41', cut: '13:00', end: '13:25', startSec: 12 * 60 + 41, cutSec: 13 * 60, endSec: 13 * 60 + 25 }
