import { describe, expect, it, vi } from 'vitest'
import { addBatch, currentBatch, metExpressions, remainingItems } from '@/lib/domain/picking'
import { VOCAB_WORD } from '@/lib/domain/types.examples'
import type { VocabFile } from '@/lib/domain/types'
import { FakeDirectory } from '@/lib/files/fake-folder'
import { NotebookFolder } from '@/lib/files/folder'
import { parseMaterial, parseVocab, toJson } from '@/lib/files/format'
import { extractInto, findMaterial, includeInto, savePick, saveText, saveVideo } from '@/lib/files/intake'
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

describe('영상 넣기', () => {
  const VIDEO = { videoId: 'jNQXAC9IVRw', from: 180, to: 780 }
  const NAME = '2026-12-29_막차 이야기.json'
  const sentence = (time: string, text: string, clear = true) => ({ time, text, clear })
  const answer = (value: unknown) =>
    vi.fn(async (_url: unknown, _init?: RequestInit) => {
      const events = [
        { event_type: 'step.delta', delta: { type: 'text', text: JSON.stringify(value) } },
        { event_type: 'interaction.completed', interaction: { status: 'completed' } },
      ]
      return new Response(events.map((event) => `data: ${JSON.stringify(event)}\n\n`).join(''))
    })
  const heard = {
    dialogues: [
      {
        topic: '막차 이야기',
        sentences: [
          sentence('3:01', "We'll figure something out."),
          sentence('3:05', 'It turned out fine.', false),
          sentence('3:09', 'We ended up laughing.'),
        ],
      },
    ],
  }

  it('받아쓴 즉시 저장하고, 뒤에서 실패하면 표현 뽑기만 다시 한다', async () => {
    const { disk, store } = await start()
    expect(await saveVideo(store, VIDEO, DAY, options(answer(heard)))).toBe(NAME)
    const saved = parseMaterial(disk.directories.get('자료')!.files.get(NAME)!.text)
    expect(saved).toMatchObject({
      ok: true,
      value: { source: { title: '막차 이야기', url: 'https://www.youtube.com/watch?v=jNQXAC9IVRw' }, parts: [{ status: 'transcribed' }] },
    })
    await expect(extractInto(store, NAME, DAY, options(async () => new Response(null, { status: 401 })))).rejects.toMatchObject({ kind: 'key' })

    const again = gemini()
    await extractInto(store, NAME, DAY, options(again))
    expect(again).toHaveBeenCalledTimes(1)
    expect(String(again.mock.calls[0][1]?.body)).not.toContain('"type":"video"')
    // 잘 안 들린 두 번째 문장에서는 뽑지 않는다 (X3).
    const material = findMaterial(store.notebook, NAME)!
    expect(material.expressions.map(({ text }) => text)).toEqual(['figure out', 'end up'])

    await savePick(store, NAME, 'x1', 'learn', DAY)
    expect(store.notebook.vocab.words[0].sentences[0].source).toEqual({ file: NAME, sentence: 1, time: '3:01' })
  })

  it.each([
    ['말소리 없음', { dialogues: [] }, 'silent'],
    ['형식이 다름', { dialogues: [{ topic: 't', sentences: [{ time: '?', text: 'a', clear: true }] }] }, 'format'],
    ['중간을 건너뜀', { dialogues: [{ topic: 't', sentences: [sentence('3:01', 'A.'), sentence('12:50', 'B.')] }] }, 'skipped'],
    ['시간이 엉뚱함', { dialogues: [{ topic: 't', sentences: [sentence('59:00', 'A.')] }] }, 'format'],
  ])('%s이면 저장하지 않는다', async (_, value, kind) => {
    const { disk, store } = await start()
    await expect(saveVideo(store, VIDEO, DAY, options(answer(value)))).rejects.toMatchObject({ kind })
    expect(disk.directories.has('자료')).toBe(false)
  })
})

describe('끊긴 대화', () => {
  const VIDEO = { videoId: 'jNQXAC9IVRw', from: 180, to: 780 }
  const NAME = '2026-12-29_막차 이야기.json'
  const say = (time: string, text: string) => ({ time, text, clear: true })
  const heard = {
    dialogues: [
      { topic: '막차 이야기', sentences: [...Array(20)].map((_, i) => say(`${3 + Math.floor(i / 2)}:${i % 2 ? '35' : '05'}`, 'It turned out fine.')) },
      { topic: '집에 갈 방법', sentences: [say('12:45', "We'll figure something out."), say('13:10', 'We ended up laughing.')] },
      { topic: '다음 날', sentences: [say('13:20', 'We gave up.')] },
    ],
  }
  /** 받은 요청을 적어 두고 차례로 답한다. */
  const answers = (...values: unknown[]) =>
    vi.fn(async (_url: unknown, _init?: RequestInit) => {
      const events = [
        { event_type: 'step.delta', delta: { type: 'text', text: JSON.stringify(values.shift()) } },
        { event_type: 'interaction.completed', interaction: { status: 'completed' } },
      ]
      return new Response(events.map((event) => `data: ${JSON.stringify(event)}\n\n`).join(''))
    })
  const asked = (call: unknown[]) => {
    const { input } = JSON.parse(String((call[1] as RequestInit).body))
    return input[0].type === 'video' ? input[0].processing : JSON.parse(input[1].text).sentences.map(({ id }: { id: number }) => id)
  }
  const ko = (...ids: number[]) => ids.map((id) => ({ id, ko: `해석 ${id}` }))
  const first = Array.from({ length: 20 }, (_, i) => i + 1)

  async function cutVideo() {
    const { store } = await start()
    const fetchImpl = answers(
      heard,
      // 뺀 문장(21)의 표현을 답해도 받지 않는다.
      { translations: ko(...first), expressions: [expression(1, 'turn out', ['turned out']), expression(21, 'figure out', ['figure', 'out'])] },
      { translations: ko(21, 22), expressions: [expression(21, 'figure out', ['figure', 'out']), expression(22, 'end up', ['ended up'])] },
    )
    await saveVideo(store, VIDEO, DAY, options(fetchImpl))
    await extractInto(store, NAME, DAY, options(fetchImpl))
    return { store, fetchImpl, now: () => findMaterial(store.notebook, NAME)! }
  }

  it('앞뒤 1분씩 더 읽고, 뺀 문장은 AI에 보내지도 퀴즈에 넣지도 않는다', async () => {
    const { fetchImpl, now } = await cutVideo()
    expect(asked(fetchImpl.mock.calls[0])).toMatchObject({ start_offset: '120s', end_offset: '840s' })
    expect(asked(fetchImpl.mock.calls[1])).toEqual(first)
    expect(now().expressions.map(({ text }) => text)).toEqual(['turn out'])
    expect(now().cuts).toMatchObject([{ side: 'end', start: '12:45', end: '13:12', excluded: { from: '12:45', to: '13:00' } }])
    expect(now().read).toEqual({ from: '2:00', to: '14:00' })
  })

  it('포함하기는 그 대화만 요청 1번으로 더하고, 고른 것을 지킨다', async () => {
    const { store, fetchImpl, now } = await cutVideo()
    await savePick(store, NAME, 'x1', 'learn', DAY)
    await includeInto(store, NAME, 'end', DAY, options(fetchImpl))
    expect(fetchImpl).toHaveBeenCalledTimes(3)
    expect(asked(fetchImpl.mock.calls[2])).toEqual([21, 22])
    expect(now()).toMatchObject({ range: { from: '3:00', to: '13:12' }, cuts: [], batches: [{ items: ['x1'], choices: { x1: 'learn' } }] })
    expect(remainingItems(now(), '1')).toEqual(['x2', 'x3'])
    expect(now().sentences.at(-1)?.skip).toBe('outside')
    // 이미 포함했으면 다시 부르지 않는다.
    await includeInto(store, NAME, 'end', DAY, options(fetchImpl))
    expect(fetchImpl).toHaveBeenCalledTimes(3)
  })

  it('고르기 전에 포함하면 처음 10개에 함께 나온다', async () => {
    const { store, fetchImpl, now } = await cutVideo()
    await includeInto(store, NAME, 'end', DAY, options(fetchImpl))
    expect(currentBatch(now())?.items).toEqual(['x1', 'x2', 'x3'])
  })

  it('포함하기가 실패하면 아무것도 바뀌지 않는다', async () => {
    const { store, now } = await cutVideo()
    const before = now()
    await expect(includeInto(store, NAME, 'end', DAY, options(async () => new Response(null, { status: 401 })))).rejects.toMatchObject({ kind: 'key' })
    expect(now()).toEqual(before)
  })

  it('빼고 남는 것이 없거나 구간에 말이 없으면 표현을 뽑지 않고 알린다', async () => {
    const { store } = await start()
    const long = { dialogues: [{ topic: 't', sentences: ['2:01', '2:31', '3:01', '3:31', '4:01', '4:31', '5:01', '5:28'].map((time) => say(time, 'We left.')) }] }
    await expect(saveVideo(store, { ...VIDEO, to: 270 }, DAY, options(answers(long)))).rejects.toMatchObject({ kind: 'nothingLeft' })
    const early = { dialogues: [{ topic: 't', sentences: [say('2:10', 'We left.')] }] }
    await expect(saveVideo(store, VIDEO, DAY, options(answers(early)))).rejects.toMatchObject({ kind: 'range' })
    expect(store.notebook.materials).toEqual([])
  })
})
