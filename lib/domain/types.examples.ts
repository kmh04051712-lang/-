// PRD 9장과 기획서의 JSON 예시를 그대로 옮긴 것. 타입이 문서와 어긋나면 타입 검사가 실패한다.
import type { DialogueCut, MaterialFile, MaterialPart, ReviewFile, StudyRecord, TimeRange, VocabWord } from './types'

export const TEXT_MATERIAL = {
  version: 1,
  source: { kind: 'text', title: '막차를 놓친 날', addedAt: '2026-12-28' },
  parts: [{ no: '1', status: 'done' }],
  sentences: [
    {
      id: 1,
      text: 'We missed the last train, and nobody had a car.',
      ko: '우리는 막차를 놓쳤고, 차가 있는 사람도 없었다.',
      clear: true,
    },
    {
      id: 2,
      text: '"Don\'t worry," she said. "We\'ll figure something out."',
      ko: '"걱정 마." 그녀가 말했다. "어떻게든 방법을 찾을 거야."',
      clear: true,
    },
    {
      id: 3,
      text: 'Ten minutes later, she had found us a ride.',
      ko: '10분 뒤 그녀는 우리가 탈 차를 구해 왔다.',
      clear: true,
    },
  ],
  expressions: [
    {
      id: 'x1',
      part: '1',
      wordId: 'figure-out-1',
      text: 'figure out',
      kind: 'phrasal',
      meaning: '방법을 찾아내다',
      sentence: 2,
      parts: ['figure', 'out'],
      koParts: ['방법을 찾을 거야'],
      forms: ['figure out', 'figures out', 'figured out', 'figuring out'],
      formNote: 'will 뒤라서 동사의 기본형을 써요.',
      reason: '막차를 놓쳐 방법이 없는 상황에서 어떻게든 해결책을 찾겠다는 말이다.',
    },
  ],
  batches: [{ part: '1', items: ['x1'], choices: { x1: 'learn' } }],
  stories: [
    {
      sentences: [1, 2, 3],
      blanks: ['figure-out-1'],
      answers: { 'figure-out-1': { input: 'figured out', result: 'form' } },
      done: true,
    },
  ],
} satisfies MaterialFile

export const VIDEO_FIELDS = {
  range: { from: '3:00', to: '13:00' },
  read: { from: '2:00', to: '14:00' },
  parts: [{ no: '1', from: '3:00', to: '13:00', topic: '막차를 놓친 날', splitBy: 'range', status: 'done' }],
  cuts: [
    {
      side: 'end',
      start: '12:41',
      startKnown: true,
      end: '13:25',
      endKnown: true,
      excluded: { from: '12:41', to: '13:00' },
      summary: '막차를 놓친 뒤 집에 갈 방법을 의논하는 부분',
    },
  ],
} satisfies { range: TimeRange; read: TimeRange; parts: MaterialPart[]; cuts: DialogueCut[] }

export const VOCAB_WORD = {
  wordId: 'figure-out-1',
  text: 'figure out',
  meaning: '방법을 찾아내다',
  status: 'learning',
  learnedAt: '2026-12-28',
  forms: ['figure out', 'figures out', 'figured out', 'figuring out'],
  sentences: [
    {
      text: "We'll figure something out.",
      ko: '어떻게든 방법을 찾을 거야.',
      seenAt: '2026-12-28',
      parts: ['figure', 'out'],
      koParts: ['방법을 찾을 거야'],
      reason: '막차를 놓쳐 방법이 없는 상황에서 어떻게든 해결책을 찾겠다는 말이다.',
      formNote: 'will 뒤라서 동사의 기본형을 써요.',
      diffs: [
        { input: 'work out', note: '뜻은 비슷하지만 figure out은 방법을 생각해 낸다는 느낌이 더 강하다.' },
      ],
    },
  ],
  review: { interval: 3, due: '2027-01-01' },
} satisfies VocabWord

export const STUDY_RECORD = {
  date: '2026-12-29',
  wordId: 'figure-out-1',
  quiz: 'review',
  result: 'correct',
  hint: false,
} satisfies StudyRecord

export const REVIEW_FILE = {
  version: 1,
  startedAt: '2026-12-29',
  items: ['figure-out-1', 'turn-out-1'],
  answers: { 'figure-out-1': { input: 'figure out', result: 'correct', hint: false } },
  done: false,
} satisfies ReviewFile
