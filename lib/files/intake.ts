import { extractExpressions } from '@/lib/ai/extract'
import type { GeminiOptions } from '@/lib/ai/gemini'
import { AiError } from '@/lib/ai/errors'
import { readTranscript } from '@/lib/ai/transcribe'
import { addExtraction, choose, linkMet, textMaterial, wordsInText } from '@/lib/domain/picking'
import type { DateString, MaterialFile, PickChoice } from '@/lib/domain/types'
import { allSentences } from '@/lib/domain/transcript'
import { skipsTooMuch, videoMaterial, type VideoInput } from '@/lib/domain/video'
import { materialFileName, titleFromText } from '@/lib/files/names'
import type { Notebook } from '@/lib/files/notebook'
import type { NotebookStore } from '@/lib/files/store'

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

/** 영상을 받아쓰고 바로 저장한다. AI 요청 1번. 그 뒤에 실패해도 영상을 다시 읽지 않는다 (I4). */
export async function saveVideo(
  store: NotebookStore,
  input: VideoInput,
  date: DateString,
  options: GeminiOptions,
): Promise<string> {
  const { settings } = store.notebook
  if (!settings) throw new Error('설정을 읽지 못했어요.')
  const transcript = await readTranscript({ model: settings.model, ...input }, options)
  if (skipsTooMuch(allSentences(transcript).map(({ time }) => time))) {
    throw new AiError('skipped', '받아쓴 문장 사이가 너무 많이 비어 있어요.')
  }
  const material = videoMaterial(input, transcript, date)
  if (!material) throw new AiError('format', '문장의 시간이 고른 구간과 맞지 않아요.')
  return saveNew(store, material)
}

/** 받아 둔 문장에서 표현을 뽑아 저장한다. AI 요청 1번 (X1). */
export async function extractInto(
  store: NotebookStore,
  fileName: string,
  date: DateString,
  options: GeminiOptions,
): Promise<void> {
  const { settings, vocab } = store.notebook
  if (!settings) throw new Error('설정을 읽지 못했어요.')
  const { sentences, parts } = need(store.notebook, fileName)
  const part = parts.find(({ status }) => status === 'transcribed')
  if (!part) return

  const known = wordsInText(vocab, sentences)
  const extraction = await extractExpressions({ model: settings.model, level: settings.level, sentences, known }, options)
  await store.update((notebook) => {
    const material = addExtraction(need(notebook, fileName), part.no, extraction)
    const linked = extraction.expressions.some(({ wordId }) => wordId)
    return {
      material: { fileName, material },
      ...(linked ? { vocab: linkMet(notebook.vocab, fileName, material, date) } : {}),
    }
  })
}

/** 고른 결과를 단어장과 자료 파일에 저장한다 (W1). */
export const savePick = (store: NotebookStore, fileName: string, id: string, choice: PickChoice, date: DateString) =>
  store.update((notebook) => {
    const next = choose({ vocab: notebook.vocab, material: need(notebook, fileName) }, fileName, id, choice, date)
    return { vocab: next.vocab, material: { fileName, material: next.material } }
  })
