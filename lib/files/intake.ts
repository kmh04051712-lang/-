import { explainDiff } from '@/lib/ai/diff'
import { extractExpressions } from '@/lib/ai/extract'
import type { GeminiOptions } from '@/lib/ai/gemini'
import { AiError, type AiErrorKind } from '@/lib/ai/errors'
import { explainUsage } from '@/lib/ai/usage'
import { readTranscript } from '@/lib/ai/transcribe'
import { canInclude, includeDialogue, sentencesToInclude } from '@/lib/domain/cuts'
import {
  addTranscript,
  countCopyrightBlock,
  dropUnread,
  markFailed,
  MAX_COPYRIGHT_BLOCKS,
  partReadRange,
  skipSilence,
  skipsOpening,
} from '@/lib/domain/parts'
import {
  addExtraction,
  addMoreExpressions,
  choose,
  currentBatch,
  linkMet,
  partSentences,
  quizSentences,
  textMaterial,
  wordsInText,
} from '@/lib/domain/picking'
import {
  acceptReview,
  answerReview,
  currentPassage,
  reviewPassages,
  reviewSentence,
  savedDiff,
  startReview,
  withReviewDiff,
} from '@/lib/domain/review'
import { acceptAnswer, answerStory, canCompare, solvedStory, startStories, withDiffNote, type StoryInput } from '@/lib/domain/story'
import { FILE_VERSION } from '@/lib/domain/types'
import type {
  DateString,
  DialogueCut,
  MaterialFile,
  MaterialSentence,
  PickChoice,
  SettingsFile,
  UsageNote,
  WordStatus,
} from '@/lib/domain/types'
import { renameSpeaker } from '@/lib/domain/speakers'
import { batchOf, changeStatus, withoutUsage, withUsage } from '@/lib/domain/words'
import { allSentences, type ReadRange } from '@/lib/domain/transcript'
import { parseVideoId } from '@/lib/domain/youtube'
import { firstReadRange, heardSentences, skipsTooMuch, videoMaterial, type VideoInput } from '@/lib/domain/video'
import { materialFileName, titleFromText } from '@/lib/files/names'
import type { Notebook } from '@/lib/files/notebook'
import type { NotebookStore } from '@/lib/files/store'
import { parseTime } from '@/lib/time'

export const findMaterial = (notebook: Notebook, fileName: string | null): MaterialFile | undefined =>
  notebook.materials.find((item) => item.fileName === fileName)?.material

function need(notebook: Notebook, fileName: string): MaterialFile {
  const material = findMaterial(notebook, fileName)
  if (!material) throw new Error(`${fileName}을 찾을 수 없어요.`)
  return material
}

/** 새 자료를 저장하고 파일 이름을 돌려준다. */
async function saveNew(store: NotebookStore, material: MaterialFile): Promise<string> {
  const { addedAt: date, title } = material.source
  let fileName = ''
  await store.update(({ materials, broken }) => {
    const existing = [...materials.map((item) => item.fileName), ...broken.map(({ path }) => path.split('/').at(-1) ?? '')]
    fileName = materialFileName(date, title, existing)
    return { material: { fileName, material } }
  })
  return fileName
}

/** 글을 문장으로 나눠 바로 저장한다. AI를 부르기 전이다 (I4). */
export function saveText(store: NotebookStore, text: string, date: DateString): Promise<string> {
  const material = textMaterial(text, '', date)
  const title = titleFromText(material.sentences[0].text)
  return saveNew(store, { ...material, source: { ...material.source, title } })
}

async function listen(store: NotebookStore, videoId: string, read: ReadRange, options: GeminiOptions) {
  const { settings } = store.notebook
  if (!settings) throw new Error('설정을 읽지 못했어요.')
  const transcript = await readTranscript({ model: settings.model, videoId, ...read }, options)
  if (skipsTooMuch(allSentences(transcript).map(({ time }) => time))) {
    throw new AiError('skipped', '받아쓴 문장 사이가 너무 많이 비어 있어요.')
  }
  return transcript
}

/**
 * 저작권을 이유로 막는 것은 그때그때 달라서, 3번 막힐 때까지는 알리지 않고 바로 다시 읽는다 (D26).
 * 여기서 나가는 copyright 오류는 늘 3번 막힌 것이다.
 */
async function pastBlocks<T>(read: () => Promise<T>, before = 0, onBlock?: () => Promise<unknown>): Promise<T> {
  for (let blocks = before; ; ) {
    try {
      return await read()
    } catch (error) {
      if (!(error instanceof AiError) || error.kind !== 'copyright') throw error
      blocks += 1
      await onBlock?.()
      if (blocks >= MAX_COPYRIGHT_BLOCKS) throw error
    }
  }
}

const wrongTimes = () => new AiError('format', '문장의 시간이 고른 구간과 맞지 않아요.')

/** 영상의 첫 부분을 받아쓰고 바로 저장한다. AI 요청 1번(저작권으로 막히면 3번까지). 그 뒤에 실패해도 영상을 다시 읽지 않는다 (I4). */
export async function saveVideo(
  store: NotebookStore,
  input: VideoInput,
  date: DateString,
  options: GeminiOptions,
): Promise<string> {
  const transcript = await pastBlocks(() => listen(store, input.videoId, firstReadRange(input), options))
  const material = videoMaterial(input, transcript, date)
  if (!material) throw wrongTimes()
  if (quizSentences(material).length === 0) {
    const beyond = material.sentences.every(({ time }) => (parseTime(time ?? '') ?? 0) < input.from)
    throw beyond
      ? new AiError('range', '고른 구간에 말이 없어요.')
      : new AiError('nothingLeft', '끊긴 대화를 빼니 남는 문장이 없어요.')
  }
  return saveNew(store, material)
}

async function extractFrom(
  { notebook }: NotebookStore,
  sentences: MaterialSentence[],
  options: GeminiOptions,
  askSpeakers = false,
) {
  const { settings, vocab } = notebook
  if (!settings) throw new Error('설정을 읽지 못했어요.')
  const known = wordsInText(vocab, sentences)
  try {
    return await extractExpressions({ model: settings.model, level: settings.level, sentences, known, askSpeakers }, options)
  } catch (error) {
    // 저작권 안내는 영상을 받아쓸 때만 맞는 말이다.
    if (error instanceof AiError && error.kind === 'copyright') throw new AiError('blocked', error.detail)
    throw error
  }
}

/** 받아 둔 문장에서 한 부분의 표현을 뽑아 저장한다. AI 요청 1번 (X1). 부분을 안 주면 처음 남은 부분이다. */
export async function extractInto(
  store: NotebookStore,
  fileName: string,
  date: DateString,
  options: GeminiOptions,
  no?: string,
): Promise<void> {
  const saved = need(store.notebook, fileName)
  const part = saved.parts.find((item) => item.status === 'transcribed' && (no === undefined || item.no === no))
  if (!part) return

  const extraction = await extractFrom(
    store,
    partSentences(saved, part.no).filter(({ skip }) => !skip),
    options,
    saved.source.kind === 'text',
  )
  await store.update((notebook) => {
    const material = addExtraction(need(notebook, fileName), part.no, extraction)
    const linked = extraction.expressions.some(({ wordId }) => wordId)
    return {
      material: { fileName, material },
      ...(linked ? { vocab: linkMet(notebook.vocab, fileName, material, date) } : {}),
    }
  })
}

/** 부분 하나를 받아써 저장한다. AI 요청 1번(저작권으로 막히면 3번까지). 앞뒤 부분은 바꾸지 않는다 (V2). */
export async function readPart(store: NotebookStore, fileName: string, no: string, options: GeminiOptions): Promise<void> {
  const save = (change: (material: MaterialFile) => MaterialFile) =>
    store.update((notebook) => ({ material: { fileName, material: change(need(notebook, fileName)) } }))
  const saved = need(store.notebook, fileName)
  const videoId = parseVideoId(saved.source.url ?? '')
  if (!videoId) throw new AiError('video', '자료에 유튜브 주소가 없어요.')
  const read = partReadRange(saved, no)
  const blocks = saved.parts.find((part) => part.no === no)?.copyrightBlocks ?? 0
  if (blocks >= MAX_COPYRIGHT_BLOCKS) throw new AiError('copyright', '저작권을 이유로 거듭 막힌 부분이에요.')

  let heard
  try {
    const transcript = await pastBlocks(
      () => listen(store, videoId, read, options),
      blocks,
      () => save((now) => countCopyrightBlock(now, no)),
    )
    heard = heardSentences(transcript, read)
  } catch (error) {
    if (error instanceof AiError && saved.parts.some((part) => part.no === no && part.status === 'waiting')) {
      // 영상이 내가 정한 끝보다 짧으면 여기까지가 전부다.
      if (error.kind === 'range') return save(dropUnread)
      if (error.kind === 'silent') return save((now) => skipSilence(now, no))
    }
    throw error
  }
  if (!heard) throw wrongTimes()
  const sentences = heard
  if (skipsOpening(saved, no, sentences)) throw new AiError('skipped', '부분의 앞머리를 건너뛰었어요.')
  await save((now) => addTranscript(now, no, sentences))
}

/** 이 부분에만 생긴 실패. 다음 부분은 될 수 있다. 나머지 실패는 다른 부분도 안 되므로 멈춘다. */
const ONLY_THIS_PART: AiErrorKind[] = ['copyright', 'blocked', 'format', 'truncated', 'skipped']

export interface PartEvents {
  /** 이 부분의 일을 시작한다. */
  onPart?: (no: string) => void
  onFailure?: (no: string, error: AiError) => void
}

/**
 * 남은 부분을 하나씩 처리한다 (V2). 표현 뽑기가 남은 부분을 먼저 해, 끝난 부분부터 공부하게 한다.
 * 끝난 부분은 다시 부르지 않으므로, 닫았다 열어도 이것만 다시 부르면 이어진다 (V3).
 */
export async function processParts(
  store: NotebookStore,
  fileName: string,
  date: DateString,
  options: GeminiOptions,
  { onPart, onFailure }: PartEvents = {},
): Promise<void> {
  const failed = new Set<string>()
  const reread = new Set<string>()
  for (;;) {
    const { parts } = need(store.notebook, fileName)
    const part =
      parts.find(({ no, status }) => status === 'transcribed' && !failed.has(no)) ??
      parts.find(({ status }) => status === 'waiting')
    if (!part) return
    onPart?.(part.no)
    try {
      if (part.status === 'transcribed') await extractInto(store, fileName, date, options, part.no)
      else await readPart(store, fileName, part.no, options)
    } catch (error) {
      if (parts.length === 1 || !(error instanceof AiError) || !ONLY_THIS_PART.includes(error.kind)) throw error
      // 건너뛰는 것은 그때그때 달라서, 한 번은 바로 다시 읽어 본다 (D25).
      if (part.status === 'waiting' && error.kind === 'skipped' && !reread.has(part.no)) {
        reread.add(part.no)
        continue
      }
      if (part.status === 'transcribed') failed.add(part.no)
      else {
        await store.update((notebook) => ({
          material: { fileName, material: markFailed(need(notebook, fileName), part.no) },
        }))
      }
      onFailure?.(part.no, error)
    }
  }
}

/** 끊긴 대화도 퀴즈에 넣는다. 이미 받아쓴 문장이라 AI 요청은 1번이다 (V6). 실패하면 아무것도 바뀌지 않는다. */
export async function includeInto(
  store: NotebookStore,
  fileName: string,
  side: DialogueCut['side'],
  date: DateString,
  options: GeminiOptions,
): Promise<void> {
  const saved = need(store.notebook, fileName)
  const cut = saved.cuts?.find((item) => item.side === side)
  if (!cut || !canInclude(cut)) return
  const ids = new Set(sentencesToInclude(saved, cut))
  const extraction = await extractFrom(
    store,
    saved.sentences.filter(({ id }) => ids.has(id)),
    options,
  )
  await store.update((notebook) => {
    const wider = includeDialogue(need(notebook, fileName), cut)
    const part = side === 'start' ? wider.parts[0] : wider.parts[wider.parts.length - 1]
    const material = addMoreExpressions(wider, part.no, extraction)
    return { material: { fileName, material }, vocab: linkMet(notebook.vocab, fileName, material, date) }
  })
}

/** 고른 결과를 단어장과 자료 파일에 저장한다 (W1). */
export const savePick = (store: NotebookStore, fileName: string, id: string, choice: PickChoice, date: DateString) =>
  store.update((notebook) => {
    const next = choose({ vocab: notebook.vocab, material: need(notebook, fileName) }, fileName, id, choice, date)
    return { vocab: next.vocab, material: { fileName, material: next.material } }
  })

/** 다 고른 묶음의 대목을 만들어 저장한다. AI를 부르지 않는다 (W2). */
export const saveStories = (store: NotebookStore, fileName: string, part: string) =>
  store.update((notebook) => {
    const material = need(notebook, fileName)
    const batch = currentBatch(material, part)
    return batch ? { material: { fileName, material: startStories(material, batch) } } : {}
  })

/** 대목 하나의 답을 채점해 저장한다 (W3). first는 그 대목의 첫 표현이다. */
export const saveAnswers = (store: NotebookStore, fileName: string, first: string, input: StoryInput, date: DateString) =>
  store.update((notebook) => {
    const { vocab, studyLog } = notebook
    const next = answerStory({ vocab, studyLog, material: need(notebook, fileName) }, first, input, date)
    return { vocab: next.vocab, studyLog: next.studyLog, material: { fileName, material: next.material } }
  })

/**
 * "원문과 다름"인 답과 원문의 차이를 물어 자료 파일에 저장한다. AI 요청 1번 (W5).
 * 저장한 설명이 있으면 부르지 않는다 (D5). id는 MaterialExpression.id다.
 */
export async function explainAnswer(
  store: NotebookStore,
  fileName: string,
  id: string,
  options: GeminiOptions,
): Promise<void> {
  const { settings } = store.notebook
  if (!settings) throw new Error('설정을 읽지 못했어요.')
  const material = need(store.notebook, fileName)
  const item = material.expressions.find((other) => other.id === id)
  const sentence = material.sentences.find((other) => other.id === item?.sentence)
  const answer = solvedStory(material, id)?.answer
  if (!item || !sentence || !answer || answer.diffNote || !canCompare(answer)) return

  const { text, meaning, parts } = item
  const note = await explainDiff(
    { model: settings.model, text, meaning, parts, sentence: sentence.text, ko: sentence.ko ?? '', answer: answer.input },
    options,
  )
  await store.update((notebook) => ({
    material: { fileName, material: withDiffNote(need(notebook, fileName), id, note) },
  }))
}

/** 단어장에서 상태를 바꾼다 (F2). */
export const saveStatus = (store: NotebookStore, wordId: string, status: WordStatus, date: DateString) =>
  store.update(({ vocab }) => ({ vocab: changeStatus(vocab, wordId, status, date) }))

/**
 * 이 표현이 든 묶음에서 아직 없는 "왜 이 표현?"의 자세한 설명을 만들어 저장한다. AI 요청 2번 (D30).
 * 실패해도 이야기는 그대로 풀 수 있다. id는 MaterialExpression.id다.
 */
export async function addUsage(store: NotebookStore, fileName: string, id: string, options: GeminiOptions): Promise<void> {
  const { settings } = store.notebook
  if (!settings) throw new Error('설정을 읽지 못했어요.')
  const material = need(store.notebook, fileName)
  const batch = batchOf(material, id)
  const items = batch ? withoutUsage(material, batch) : []
  if (items.length === 0) return
  const save = (notes: Map<string, UsageNote>) =>
    store.update((notebook) => {
      const next = withUsage({ material: need(notebook, fileName), vocab: notebook.vocab }, fileName, notes)
      return { vocab: next.vocab, material: { fileName, material: next.material } }
    })
  // 설명부터 보여주고, 어색한 예는 확인이 끝나면 더한다.
  const notes = await explainUsage({ model: settings.model, items, sentences: material.sentences }, options, save)
  if (Array.from(notes.values()).some(({ awkward }) => awkward)) await save(notes)
}

/** 이야기를 보는 방식 */
export type StoryOptions = Pick<SettingsFile, 'wordBlanks' | 'showKo'>

/** 단어마다 빈칸을 둘지, 해석을 보일지 저장한다 (D29, D31). */
export const saveStoryOptions = (store: NotebookStore, change: StoryOptions) =>
  store.update(({ settings }) => (settings ? { settings: { ...settings, ...change } } : {}))

/** 화자의 이름을 고친다 (D32). sentence는 그 사람이 말한 문장의 번호다. */
export const saveSpeaker = (store: NotebookStore, fileName: string, sentence: number, name: string) =>
  store.update((notebook) => ({
    material: { fileName, material: renameSpeaker(need(notebook, fileName), sentence, name) },
  }))

/** 오타인 답을 정답으로 처리하거나 되돌린다 (D33). */
export const saveAccepted = (store: NotebookStore, fileName: string, id: string, accept: boolean) =>
  store.update((notebook) => {
    const next = acceptAnswer({ material: need(notebook, fileName), studyLog: notebook.studyLog }, id, accept)
    return { studyLog: next.studyLog, material: { fileName, material: next.material } }
  })

/** 복습 묶음을 시작하거나, 풀다 멈춘 묶음을 잇는다 (R2, R7). */
export const saveReviewStart = (store: NotebookStore, date: DateString) =>
  store.update((notebook) => {
    const review = startReview(notebook, FILE_VERSION, date)
    return review && review !== notebook.review ? { review } : {}
  })

/** 지금 복습 대목의 답을 채점해 저장한다. wordIds는 화면에 보인 표현이다 (R3, R4). */
export const saveReviewAnswers = (store: NotebookStore, wordIds: string[], input: StoryInput, date: DateString) =>
  store.update((notebook) => {
    const { review, vocab, materials } = notebook
    if (!review) return {}
    const items = currentPassage(reviewPassages(review, vocab, materials), review)?.items ?? []
    return answerReview({ ...notebook, review }, items.filter(({ id }) => wordIds.includes(id)), input, date)
  })

export const saveReviewAccepted = (store: NotebookStore, wordId: string, accept: boolean) =>
  store.update(({ review, vocab, studyLog }) => (review ? acceptReview({ review, vocab, studyLog }, wordId, accept) : {}))

/** 복습에서 쓴 답과 원문의 차이를 물어 단어장의 그 문장에 저장한다. AI 요청 1번 (D14). */
export async function explainReview(store: NotebookStore, wordId: string, options: GeminiOptions): Promise<void> {
  const { settings, review, vocab } = store.notebook
  if (!settings) throw new Error('설정을 읽지 못했어요.')
  const word = vocab.words.find((other) => other.wordId === wordId)
  const sentence = word && reviewSentence(word)
  const answer = review?.answers[wordId]
  if (!sentence || !answer || !canCompare(answer) || savedDiff(word, answer.input)) return
  const { text, meaning } = word
  const note = await explainDiff(
    { model: settings.model, text, meaning, parts: sentence.parts, sentence: sentence.text, ko: sentence.ko, answer: answer.input },
    options,
  )
  await store.update((notebook) => ({ vocab: withReviewDiff(notebook.vocab, wordId, answer.input, note) }))
}
