import { REVIEW_FILE, STUDY_RECORD, TEXT_MATERIAL, VIDEO_FIELDS, VOCAB_WORD } from '@/lib/domain/types.examples'
import type { MaterialFile, ReviewFile, SettingsFile, StudyLogFile, VocabFile } from '@/lib/domain/types'
import { toJson } from '@/lib/files/format'
import { materialFileName, materialPath, REVIEW, SETTINGS, STUDY_LOG, VOCAB } from '@/lib/files/names'

/** 영상 자료. 표현을 고르다 멈춘 상태다. */
const VIDEO_MATERIAL: MaterialFile = {
  version: 1,
  source: {
    kind: 'video',
    title: '카페 인터뷰: "진짜?"',
    addedAt: '2026-12-29',
    url: 'https://www.youtube.com/watch?v=zIwLWfaAg-8',
  },
  ...VIDEO_FIELDS,
  sentences: [
    { id: 1, text: 'It turned out her cousin lived nearby.', ko: '알고 보니 사촌이 근처에 살고 있었다.', clear: true, time: '4:12' },
    { id: 2, text: 'We ended up laughing about it.', ko: '우리는 결국 그 일로 웃었다.', clear: true, time: '4:20' },
  ],
  expressions: [
    {
      id: 'x1',
      part: '1',
      text: 'turn out',
      kind: 'phrasal',
      meaning: '알고 보니 ~이다',
      sentence: 1,
      parts: ['turned out'],
      forms: ['turn out', 'turns out', 'turned out', 'turning out'],
      formNote: '지난 일이라 -ed가 붙어요.',
      reason: '몰랐던 사실이 드러났다는 말이다.',
    },
    {
      id: 'x2',
      part: '1',
      text: 'end up',
      kind: 'phrasal',
      meaning: '결국 ~하게 되다',
      sentence: 2,
      parts: ['ended up'],
      forms: ['end up', 'ends up', 'ended up', 'ending up'],
      formNote: '지난 일이라 -ed가 붙어요.',
      reason: '예상하지 못한 결말을 말한다.',
    },
  ],
  batches: [{ part: '1', items: ['x1', 'x2'], choices: { x1: 'known' } }],
  stories: [],
}

const textFile = materialFileName(TEXT_MATERIAL.source.addedAt, TEXT_MATERIAL.source.title, [])
const videoFile = materialFileName(VIDEO_MATERIAL.source.addedAt, VIDEO_MATERIAL.source.title, [])

const settings: SettingsFile = { version: 1, level: 'B1', model: 'gemini-3.5-flash-lite', memeLevel: 'spicy' }
const vocab: VocabFile = {
  version: 1,
  words: [
    {
      ...VOCAB_WORD,
      sentences: VOCAB_WORD.sentences.map((sentence) => ({ ...sentence, source: { file: textFile, sentence: 2 } })),
    },
  ],
}
const studyLog: StudyLogFile = { version: 1, records: [STUDY_RECORD] }
const review: ReviewFile = REVIEW_FILE

export const BROKEN_EXAMPLE = materialPath('2026-12-27_출근길 대화.json')

/** 저장 시험에 쓰는 파일. 마지막 하나는 일부러 깨뜨린 것이다. */
export const EXAMPLE_FILES: { path: string; text: string }[] = [
  { path: SETTINGS, text: toJson(settings) },
  { path: VOCAB, text: toJson(vocab) },
  { path: STUDY_LOG, text: toJson(studyLog) },
  { path: REVIEW, text: toJson(review) },
  { path: materialPath(textFile), text: toJson(TEXT_MATERIAL) },
  { path: materialPath(videoFile), text: toJson(VIDEO_MATERIAL) },
  { path: BROKEN_EXAMPLE, text: '{ "version": 1, "source": { "kind": "text", ' },
]
