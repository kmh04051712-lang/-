import { describe, expect, it, vi } from 'vitest'
import { addBatch, currentBatch, metExpressions, remainingItems } from '@/lib/domain/picking'
import { VOCAB_WORD } from '@/lib/domain/types.examples'
import type { VocabFile } from '@/lib/domain/types'
import { FakeDirectory } from '@/lib/files/fake-folder'
import { NotebookFolder } from '@/lib/files/folder'
import { parseMaterial, parseVocab, toJson } from '@/lib/files/format'
import { extractInto, findMaterial, savePick, saveText } from '@/lib/files/intake'
import { readNotebook } from '@/lib/files/notebook'
import { NotebookStore } from '@/lib/files/store'

const DAY = '2026-12-29'
const TEXT = "We'll figure something out. It turned out fine. We ended up laughing."
const FILE = "2026-12-29_We'll figure somethi.json"

async function start(vocab?: VocabFile) {
  const disk = new FakeDirectory()
  disk.edit('설정.json', toJson({ version: 1, level: 'B1', model: 'm', memeLevel: 'spicy' } as never))
  if (vocab) disk.edit('단어장.json', toJson(vocab))
  const folder = new NotebookFolder(disk.handle)
  const store = new NotebookStore(folder, await readNotebook(folder), () => {})
  const onDisk = async () => {
    const read = parseMaterial(disk.directories.get('자료')!.files.get(FILE)!.text)
    const words = disk.files.has('단어장.json') ? parseVocab(disk.files.get('단어장.json')!.text) : null
    if (!read.ok || (words && !words.ok)) throw new Error('파일이 깨짐')
    return { material: read.value, words: words?.ok ? words.value.words : [] }
  }
  return { disk, store, onDisk }
}

const expression = (sentence: number, text: string, parts: string[], wordId = '') => ({
  sentence, text, kind: 'phrasal', parts, forms: [text, parts.join(' ')],
  meaning: `${text}의 뜻`, reason: '이유다.', formNote: '형태예요.', wordId,
})
const ALL = [
  expression(1, 'figure out', ['figure', 'out']),
  expression(2, 'turn out', ['turned out']),
  expression(3, 'end up', ['ended up']),
]

function gemini(expressions: unknown[] = ALL) {
  return vi.fn(async (_url: unknown, _init?: RequestInit) => {
    const text = JSON.stringify({ translations: [1, 2, 3].map((id) => ({ id, ko: `해석 ${id}` })), expressions })
    const events = [
      { event_type: 'step.delta', delta: { type: 'text', text } },
      { event_type: 'interaction.completed', interaction: { status: 'completed' } },
    ]
    return new Response(events.map((event) => `data: ${JSON.stringify(event)}\n\n`).join(''))
  })
}
const options = (fetchImpl: unknown) => ({ apiKey: 'k', fetchImpl: fetchImpl as typeof fetch, retryDelays: [] })

describe('글 넣기', () => {
  it('AI를 부르기 전에 저장하고, 실패해도 문장이 남아 다시 할 수 있다', async () => {
    const { store, onDisk } = await start()
    expect(await saveText(store, TEXT, DAY)).toBe(FILE)

    const failing = vi.fn(async () => {
      expect((await onDisk()).material.sentences).toHaveLength(3)
      return new Response('{"error":{"code":"quota_exceeded"}}', { status: 429 })
    })
    await expect(extractInto(store, FILE, DAY, options(failing))).rejects.toMatchObject({ kind: 'quota' })
    expect(failing).toHaveBeenCalledTimes(1)
    expect((await onDisk()).material.parts[0].status).toBe('transcribed')

    const fetchImpl = gemini()
    await extractInto(store, FILE, DAY, options(fetchImpl))
    const { material } = await onDisk()
    expect(fetchImpl).toHaveBeenCalledTimes(1)
    expect(material.parts[0].status).toBe('done')
    expect(material.sentences.every(({ ko }) => ko)).toBe(true)
    expect(currentBatch(material)?.items).toEqual(['x1', 'x2', 'x3'])
    // 이미 끝난 부분은 다시 부르지 않는다.
    await extractInto(store, FILE, DAY, options(fetchImpl))
    expect(fetchImpl).toHaveBeenCalledTimes(1)
  })

  it('같은 글을 또 넣으면 -2로 저장한다', async () => {
    const { store } = await start()
    await saveText(store, TEXT, DAY)
    expect(await saveText(store, TEXT, DAY)).toBe(FILE.replace('.json', '-2.json'))
  })
})

describe('고르기', () => {
  async function picked(vocab?: VocabFile, expressions?: unknown[]) {
    const all = await start(vocab)
    await saveText(all.store, TEXT, DAY)
    await extractInto(all.store, FILE, DAY, options(gemini(expressions)))
    return all
  }

  it('배우기는 다음 날 복습으로, 이미 알아요는 복습 없이 저장한다', async () => {
    const { store, onDisk } = await picked()
    await savePick(store, FILE, 'x1', 'learn', DAY)
    await savePick(store, FILE, 'x2', 'known', DAY)
    const { words, material } = await onDisk()
    expect(words[0]).toMatchObject({
      wordId: 'figure-out-1', status: 'learning', learnedAt: DAY, review: { interval: 1, due: '2026-12-30' },
      sentences: [{ ko: '해석 1', parts: ['figure', 'out'], source: { file: FILE, sentence: 1 } }],
    })
    expect(words[1]).toMatchObject({ wordId: 'turn-out-1', status: 'known' })
    expect(words[1]).not.toHaveProperty('review')
    expect(material.batches[0].choices).toEqual({ x1: 'learn', x2: 'known' })
    expect(material.expressions[0].wordId).toBe('figure-out-1')
  })

  it('바꿔 눌러도 표현과 문장이 늘지 않는다', async () => {
    const { store, onDisk } = await picked()
    for (const choice of ['learn', 'known', 'learn', 'learn'] as const) await savePick(store, FILE, 'x1', choice, DAY)
    const { words } = await onDisk()
    expect(words).toHaveLength(1)
    expect(words[0].sentences).toHaveLength(1)
    expect(words[0].review).toEqual({ interval: 1, due: '2026-12-30' })
  })

  it('기다리지 않고 빨리 눌러도 모두 남는다', async () => {
    const { store, onDisk } = await picked()
    await Promise.all(['x1', 'x2', 'x3'].map((id) => savePick(store, FILE, id, 'learn', DAY)))
    const { words, material } = await onDisk()
    expect(words).toHaveLength(3)
    expect(Object.keys(material.batches[0].choices)).toHaveLength(3)
  })

  it('다른 곳에서 고친 단어장을 지키며 이어서 저장한다', async () => {
    const { disk, store, onDisk } = await picked()
    disk.edit('단어장.json', toJson({ version: 1, words: [VOCAB_WORD] } as never))
    await savePick(store, FILE, 'x1', 'learn', DAY)
    // 같은 표현의 다른 뜻이라 다음 번호가 붙는다.
    expect((await onDisk()).words.map(({ wordId }) => wordId)).toEqual(['figure-out-1', 'figure-out-2'])
  })

  it('자료를 못 썼으면 알리고, 다시 누르면 같은 표현에 이어진다', async () => {
    const { disk, store, onDisk } = await picked()
    disk.directories.get('자료')!.failAt = 'close'
    await expect(savePick(store, FILE, 'x1', 'learn', DAY)).rejects.toMatchObject({ name: 'QuotaExceededError' })
    expect((await onDisk()).material.batches[0].choices).toEqual({})
    await savePick(store, FILE, 'x1', 'learn', DAY)
    expect((await onDisk()).words).toHaveLength(1)
  })

  it('깨진 단어장은 덮어쓰지 않는다', async () => {
    const { disk, store } = await picked()
    disk.edit('단어장.json', '{깨짐')
    await expect(savePick(store, FILE, 'x1', 'learn', DAY)).rejects.toMatchObject({ name: 'BrokenFileError' })
    expect(disk.files.get('단어장.json')?.text).toBe('{깨짐')
  })

  it('배우는 중인 표현을 다시 만나면 새 문장만 잇고, 고를 것에는 세지 않는다', async () => {
    const vocab = { version: 1, words: [VOCAB_WORD] }
    const { store, onDisk } = await picked(vocab, [
      expression(1, 'figure out', ['figure', 'out'], 'figure-out-1'),
      ...ALL.slice(1),
    ])
    const { words, material } = await onDisk()
    expect(words[0].sentences).toHaveLength(2)
    expect(words[0].review).toEqual(VOCAB_WORD.review)
    expect(metExpressions(material).map(({ id }) => id)).toEqual(['x1'])
    expect(currentBatch(material)?.items).toEqual(['x2', 'x3'])
    expect(findMaterial(store.notebook, FILE)).toEqual(material)
  })

  it('10개씩 꺼내고 남은 것이 없으면 빈 묶음이다', async () => {
    const { store } = await picked()
    const base = findMaterial(store.notebook, FILE)!
    const many = {
      ...base,
      batches: [],
      expressions: Array.from({ length: 12 }, (_, i) => ({ ...base.expressions[0], id: `x${i + 1}` })),
    }
    const first = addBatch(many, '1')
    expect(first.batches[0].items).toHaveLength(10)
    expect(remainingItems(first, '1')).toEqual(['x11', 'x12'])
    expect(remainingItems(addBatch(first, '1'), '1')).toEqual([])
  })
})
