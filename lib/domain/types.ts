// DB에 저장하는 JSON 파일의 형식. 기준은 docs/04-prd.md 9장이다.
// D21 표시는 문서의 예시에 이름이나 값이 없어 여기서 정한 것이다.


export const FILE_VERSION = 1

/** "2026-12-29" */
export type DateString = string
/** "12:41". 원본 영상 기준 */
export type TimeString = string

export const LEVELS = ['A2', 'B1', 'B2', 'C1'] as const
export type Level = (typeof LEVELS)[number]
/** 단어, 구동사, 관용구 (D21) */
export type ExpressionKind = 'word' | 'phrasal' | 'idiom'
export type PickChoice = 'learn' | 'known'
export type AnswerResult = 'correct' | 'form' | 'different'
/** transcribed: 받아쓰기는 끝났고 표현 뽑기가 남음 (D16) */
export type PartStatus = 'waiting' | 'transcribed' | 'done' | 'failed'

export interface TimeRange {
  from: TimeString
  to: TimeString
}

// 자료/날짜_제목.json

export interface MaterialSource {
  kind: 'text' | 'video'
  title: string
  addedAt: DateString
  /** 영상만 (D21) */
  url?: string
}

/** 앞 부분을 읽을 때 함께 받아쓴, 이 부분의 첫 문장들 (D25) */
export interface CarriedSentence {
  text: string
  speaker?: string
  time: TimeString
  clear: boolean
}

export interface MaterialPart extends Partial<TimeRange> {
  /** "1", "2-1" */
  no: string
  topic?: string
  /** range: 내가 정한 구간. topic: 주제 경계, sentence: 긴 주제의 문장 끝 (D21) */
  splitBy?: 'range' | 'topic' | 'sentence'
  status: PartStatus
  /** 아직 읽지 않은 부분만. 이음매에서 문장이 빠지거나 겹치지 않게 맞추는 데 쓴다 (D25). */
  carried?: CarriedSentence[]
  /** 구글이 저작권을 이유로 막은 횟수. 받아쓰고 나면 없다 (D26). */
  copyrightBlocks?: number
}

export interface DialogueCut {
  side: 'start' | 'end'
  start?: TimeString
  startKnown: boolean
  end?: TimeString
  endKnown: boolean
  excluded: TimeRange
  summary: string
}

export interface MaterialSentence {
  id: number
  /** MaterialPart.no. 부분이 하나면 없다 (D25). */
  part?: string
  text: string
  /** 말한 사람의 이름. 모르면 A, B, C이고, 지문이면 없다 (D32). */
  speaker?: string
  /** 해석은 표현을 뽑을 때 생기므로 그전에는 없다 (I4, X1). */
  ko?: string
  /** 잘 들렸고 끊기지 않았는지. false면 표현을 뽑지 않는다 (X3). */
  clear: boolean
  /** 퀴즈에서 빼는 이유. outside: 내가 정한 구간 밖, cut: 끊긴 대화. 없으면 퀴즈에 쓴다 (D24). */
  skip?: 'outside' | 'cut'
  /** 영상만 (D21) */
  time?: TimeString
}

/** "왜 이 표현?"의 자세한 설명 (D30) */
export interface UsageNote {
  /** 사전에 없는 느낌 */
  feeling: string
  /** 자주 쓰는 상황과 그 예문 */
  when: string
  example: string
  exampleKo?: string
  /** 대신 쓰기 쉬운 말과 고르는 법 */
  compare?: { word: string; note: string }
  /** 함께 쓰는 말. 없으면 처음 방식으로 만든 짧은 설명이라 새로 만들 수 있다. */
  partners?: { en: string; ko: string }[]
  /** 어색한 예문, 그 이유, 자연스러운 문장. 따로 다시 확인해 확실한 것만 있다. */
  awkward?: { text: string; note: string; better: string }
  /** 이 문장에서 쓰인 이유 */
  here: string
}

export interface MaterialExpression {
  /** 표현 번호가 붙기 전에 후보를 가리키는 임시 번호. "x12" */
  id: string
  part: string
  /** "배우기"나 "이미 알아요"를 누를 때 붙는다. 배우는 중인 표현을 다시 만났으면 뽑을 때 붙는다 (D22). "figure-out-1" */
  wordId?: string
  text: string
  kind: ExpressionKind
  meaning: string
  /** MaterialSentence.id */
  sentence: number
  /** 문장에 나온 모양 그대로의 빈칸. 떨어진 구동사는 둘 */
  parts: string[]
  /** 해석에서 이 표현에 해당하는 부분. 전에 뽑았거나 해석에서 찾지 못했으면 없다 (D39). */
  koParts?: string[]
  /** 기본형을 포함한 활용형 (D1, D15) */
  forms: string[]
  /** "형태만 확인"에 보여줄 한 줄 (D18) */
  formNote: string
  reason: string
  /** 이야기를 풀기 시작할 때 만든다. 아직 없으면 reason을 보여준다 (D30). */
  usage?: UsageNote
}

export interface PickBatch {
  part: string
  /** MaterialExpression.id */
  items: string[]
  /** 아직 고르지 않은 표현은 없다. */
  choices: Record<string, PickChoice>
  /** 이 묶음의 이야기에서 함께 푸는, 다시 만난 표현. 고르지 않으므로 items에 넣지 않는다 (D22). */
  met?: string[]
}

export interface StoryAnswer {
  input: string
  result: AnswerResult
  /** "차이 보기" 설명 (D5, D21) */
  diffNote?: string
  /** 푼 날. 학습기록에서 이 답을 찾는 데 쓴다 (D33). */
  date?: DateString
  /** 오타여서 내가 정답으로 처리했다 (D33). */
  accepted?: boolean
  /** 힌트로 정답을 봤다. 결과는 늘 different다 (D39). */
  revealed?: boolean
}

export interface Story {
  /** MaterialSentence.id */
  sentences: number[]
  /** 표현 번호 */
  blanks: string[]
  /** blanks와 같은 순서의 MaterialExpression.id. 같은 표현이 다시 나와도 어느 문장의 빈칸인지 가린다 (D27). */
  items?: string[]
  /** 표현 번호마다 하나. 아직 풀지 않은 표현은 없다. */
  answers: Record<string, StoryAnswer>
  done: boolean
}

export interface MaterialFile {
  version: number
  source: MaterialSource
  /** 입력한 구간. 영상만 */
  range?: TimeRange
  /** 앞뒤를 더해 실제로 읽은 구간. 영상만 */
  read?: TimeRange
  parts: MaterialPart[]
  cuts?: DialogueCut[]
  sentences: MaterialSentence[]
  expressions: MaterialExpression[]
  batches: PickBatch[]
  stories: Story[]
}

// 단어장.json

export type WordStatus = 'learning' | 'known'
/** 복습 간격(일) */
export type ReviewInterval = 1 | 3 | 7 | 14 | 30

export interface WordSentence {
  text: string
  ko: string
  seenAt: DateString
  /** 자료 파일의 이름("2026-12-28_막차.json")과 그 안의 위치 (D21) */
  source?: { file: string; sentence: number; time?: TimeString }
  parts: string[]
  /** 자료와 같다 (D39). */
  koParts?: string[]
  reason: string
  formNote: string
  /** 자료와 같은 설명. 복습할 때 AI를 부르지 않는다 (D30). */
  usage?: UsageNote
  /** 복습에서 본 "차이 보기" (D14) */
  diffs?: { input: string; note: string }[]
}

export interface VocabWord {
  /** 뜻마다 하나. "figure-out-1" */
  wordId: string
  text: string
  /** 표현의 종류 (D21) */
  kind?: ExpressionKind
  meaning: string
  status: WordStatus
  /** "이미 앎"이면 없다. */
  learnedAt?: DateString
  forms: string[]
  /** 배운 순서. 자료 파일이 없으면 첫 문장으로 복습한다 (D17). */
  sentences: WordSentence[]
  /** "배우는 중"만 */
  review?: { interval: ReviewInterval; due: DateString }
}

/** 바깥 모양은 D21 */
export interface VocabFile {
  version: number
  words: VocabWord[]
}

// 학습기록.json

export interface StudyRecord {
  date: DateString
  wordId: string
  quiz: 'story' | 'review'
  result: AnswerResult
  hint: boolean
  /** 복습일이 되기 전에 미리 복습했다 (D36). */
  early?: boolean
}

/** 바깥 모양은 D21 */
export interface StudyLogFile {
  version: number
  records: StudyRecord[]
}

/** 파일에 적어 두는 모델. 실제로 쓰는 모델은 서버가 정한다 (D47). */
export const DEFAULT_MODEL = 'gemini-3.5-flash-lite'

// 설정.json

export interface SettingsFile {
  version: number
  /** level, model의 이름은 D21 */
  level: Level
  model: string
  /** 밈 농도. 이제 쓰지 않지만 전에 저장한 파일과 맞추려고 남긴다 (D43). */
  memeLevel: 'none' | 'mild' | 'spicy'
  /** 단어마다 빈칸을 둘지. 없으면 켜진 것이다 (D29). */
  wordBlanks?: boolean
  /** 푸는 동안 문장 밑에 해석을 보일지. 없으면 켜진 것이다 (D31). */
  showKo?: boolean
}

// 복습.json (D16)

export interface ReviewAnswer {
  input: string
  result: AnswerResult
  hint: boolean
  /** 푼 날. 오타를 정답으로 처리할 때 다음 복습일을 다시 센다 (D33). */
  date?: DateString
  accepted?: boolean
  /** 힌트로 정답을 봤다. 결과는 늘 different다 (D39). */
  revealed?: boolean
}

export interface ReviewFile {
  version: number
  startedAt: DateString
  items: string[]
  /** 묶음을 시작할 때의 간격. 다음 간격은 여기서 정한다 (D34). */
  intervals?: Record<string, ReviewInterval>
  /** 묶음을 시작할 때의 복습일. 미리 복습한 것인지 가린다 (D36). */
  dues?: Record<string, DateString>
  /** 묶음을 시작할 때 학습기록의 수. 이 뒤의 기록이 이 묶음의 것이다. */
  logFrom?: number
  /** items에 있지만 여기에 없는 표현이 남은 문제다. */
  answers: Record<string, ReviewAnswer>
  done: boolean
}
