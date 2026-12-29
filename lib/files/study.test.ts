import { describe, expect, it, vi } from 'vitest'
import { addBatch, linkMet } from '@/lib/domain/picking'
import { stopPoint } from '@/lib/domain/progress'
import type { MaterialExpression, MaterialFile, VocabFile } from '@/lib/domain/types'
import { returnedWords } from '@/lib/domain/words'
import { FakeDirectory } from '@/lib/files/fake-folder'
import { NotebookFolder } from '@/lib/files/folder'
import { parseMaterial, toJson } from '@/lib/files/format'
import { addUsage, explainAnswer, findMaterial, saveAnswers, savePick, saveStatus, saveStories } from '@/lib/files/intake'
import { readNotebook } from '@/lib/files/notebook'
import { NotebookStore } from '@/lib/files/store'

const DAY = '2026-12-30'
const FILE = '2026-12-30_t.json'

/** 문장마다 표현이 하나인 글. wordIds에 있는 것은 전에 배운 표현이다. */
function material(count: number, wordIds: Record<string, string> = {}): MaterialFile {
  const numbers = Array.from({ length: count }, (_, index) => index + 1)
  const expressions: MaterialExpression[] = numbers.map((n) => ({
    id: `x${n}`, part: '1', text: `word${n}`, kind: 'word', meaning: `뜻${n}`, sentence: n * 6, parts: [`word${n}`],
    forms: [`word${n}`], formNote: '형태예요.', reason: '이유다.', ...(wordIds[`x${n}`] ? { wordId: wordIds[`x${n}`] } : {}),
  }))
  return addBatch(
    {
      version: 1, source: { kind: 'text', title: 't', addedAt: DAY }, parts: [{ no: '1', status: 'done' }],
      sentences: Array.from({ length: count * 6 + 2 }, (_, i) => ({ id: i + 1, text: `Here is word${(i + 1) / 6}.`, ko: `해석 ${i + 1}`, clear: true })),
      expressions, batches: [], stories: [],
    },
    '1',
  )
}

async function start(saved: MaterialFile, vocab?: VocabFile) {
  const disk = new FakeDirectory()
  disk.edit('설정.json', toJson({ version: 1, level: 'B1', model: 'm', memeLevel: 'spicy' } as never))
  if (vocab) disk.edit('단어장.json', toJson(vocab))
  ;(await disk.getDirectoryHandle('자료', { create: true })).edit(FILE, toJson(saved))
  const folder = new NotebookFolder(disk.handle)
  const store = new NotebookStore(folder, await readNotebook(folder), () => {})
  return { store, disk, now: () => findMaterial(store.notebook, FILE)! }
}

const gemini = (note: unknown) => answering({ note })
const answering = (answer: unknown) =>
  vi.fn(async (_url: unknown, _init?: RequestInit) => {
    const events = [
      { event_type: 'step.delta', delta: { type: 'text', text: JSON.stringify(answer) } },
      { event_type: 'interaction.completed', interaction: { status: 'completed' } },
    ]
    return new Response(events.map((event) => `data: ${JSON.stringify(event)}\n\n`).join(''))
  })
const options = (fetchImpl: unknown) => ({ apiKey: 'k', fetchImpl: fetchImpl as typeof fetch, retryDelays: [] })

describe('차이 보기 (W5)', () => {
  async function solved() {
    const all = await start(material(3))
    for (const id of ['x1', 'x2', 'x3']) await savePick(all.store, FILE, id, 'learn', DAY)
    await saveStories(all.store, FILE, '1')
    await saveAnswers(all.store, FILE, 'x1', { inputs: { x1: ['other'] }, hinted: [] }, DAY)
    await saveAnswers(all.store, FILE, 'x2', { inputs: { x2: ['word2'] }, hinted: [] }, DAY)
    await saveAnswers(all.store, FILE, 'x3', { inputs: {}, hinted: [] }, DAY)
    return all
  }

  it('한 번만 묻고 자료 파일에 저장한다 (D5)', async () => {
    const { store, disk } = await solved()
    const fetchImpl = gemini(' 느낌이 달라요. ')
    await explainAnswer(store, FILE, 'x1', options(fetchImpl))
    await explainAnswer(store, FILE, 'x1', options(fetchImpl))
    expect(fetchImpl).toHaveBeenCalledTimes(1)
    const body = JSON.parse(String(fetchImpl.mock.calls[0][1]?.body))
    expect(body).toMatchObject({ model: 'm', store: false })
    expect(JSON.parse(body.input[1].text)).toMatchObject({ answer: 'other', original: ['word1'], sentence: 'Here is word1.', withAnswer: 'Here is other.' })
    const read = parseMaterial(disk.directories.get('자료')!.files.get(FILE)!.text)
    expect(read.ok && read.value.stories[0].answers).toEqual({
      'word1-1': { input: 'other', result: 'different', diffNote: '느낌이 달라요.' },
    })
  })

  it('맞은 답, 비운 칸, 아직 풀지 않은 것은 묻지 않는다 (D28)', async () => {
    const { store } = await solved()
    const fetchImpl = gemini('설명')
    for (const id of ['x2', 'x3', 'x9']) await explainAnswer(store, FILE, id, options(fetchImpl))
    expect(fetchImpl).not.toHaveBeenCalled()
  })

  it('실패하면 아무것도 바뀌지 않는다', async () => {
    const { store, now } = await solved()
    const before = now()
    await expect(explainAnswer(store, FILE, 'x1', options(gemini('')))).rejects.toMatchObject({ kind: 'format' })
    const quota = vi.fn(async () => new Response('{"error":{"code":"quota_exceeded"}}', { status: 429 }))
    await expect(explainAnswer(store, FILE, 'x1', options(quota))).rejects.toMatchObject({ kind: 'quota' })
    expect(now()).toEqual(before)
  })
})

describe('왜 이 표현? (D30)', () => {
  const row = (n: number, change = {}) => ({
    id: `x${n}`, feeling: '느낌이에요.', when: '이럴 때 써요.', example: `A word${n}.`, here: '여기서는 그래요.',
    awkward: `Bad word${n}.`, nativeAccepts: 'no', awkwardNote: '이래서요.', better: 'Good.', ...change,
  })
  async function solving() {
    const all = await start(material(4))
    for (const [id, choice] of [['x1', 'learn'], ['x2', 'learn'], ['x3', 'learn'], ['x4', 'known']] as const) {
      await savePick(all.store, FILE, id, choice, DAY)
    }
    await saveStories(all.store, FILE, '1')
    return all
  }

  /** 첫 요청에는 설명을, 다음 요청에는 문장마다의 판단을 답한다. */
  const explaining = (rows: unknown[], verdicts: string[]) => {
    const make = answering({ items: rows })
    const check = answering({ items: verdicts.map((verdict, n) => ({ n, use: '', verdict })) })
    return vi.fn((url: string, init?: RequestInit) => (String(init?.body).includes('copy editor') ? check : make)(url, init))
  }

  it('배우는 표현만 한 번에 묻고, 자료와 단어장에 저장한다', async () => {
    const { store, disk, now } = await solving()
    const fetchImpl = explaining(
      [row(1), row(2, { nativeAccepts: 'yes' }), row(3, { example: 'No such expression.' }), row(9)],
      ['odd'],
    )
    await addUsage(store, FILE, 'x1', options(fetchImpl))
    const asked = JSON.parse(JSON.parse(String(fetchImpl.mock.calls[0][1]?.body)).input[1].text).items
    expect(asked.map(({ id }: { id: string }) => id)).toEqual(['x1', 'x2', 'x3'])
    const usage = now().expressions.map((item) => item.usage)
    expect(usage[0]?.awkward).toEqual({ text: 'Bad word1.', note: '이래서요.', better: 'Good.' })
    // 원어민이 쓸 만하다고 한 예는 버리고, 예문에 표현이 없으면 설명을 쓰지 않는다.
    expect(usage[1]).toMatchObject({ feeling: '느낌이에요.' })
    expect(usage[1]).not.toHaveProperty('awkward')
    expect(usage[2]).toBeUndefined()
    expect(store.notebook.vocab.words.map(({ sentences }) => Boolean(sentences[0].usage))).toEqual([true, true, false, false])
    expect(parseMaterial(disk.directories.get('자료')!.files.get(FILE)!.text).ok).toBe(true)

    // 다시 물으면 빠진 것만 묻고, 다 있으면 부르지 않는다.
    await addUsage(store, FILE, 'x2', options(answering({ items: [row(3)] })))
    await addUsage(store, FILE, 'x2', options(fetchImpl))
    expect(fetchImpl).toHaveBeenCalledTimes(2)
  })

  it('다시 물어 확실하지 않은 어색한 예는 빼고, 문장만 보낸다', async () => {
    const { store, now } = await solving()
    const fetchImpl = explaining([row(1), row(2), row(3)], ['odd', 'unsure', 'fine'])
    await addUsage(store, FILE, 'x1', options(fetchImpl))
    expect(now().expressions.map((item) => Boolean(item.usage?.awkward))).toEqual([true, false, false, false])
    expect(now().expressions[1].usage).toMatchObject({ feeling: '느낌이에요.' })
    expect(String(fetchImpl.mock.calls[1][1]?.body)).not.toContain('이래서요')
  })

  it('다시 묻지 못하면 어색한 예만 빼고 저장한다', async () => {
    const { store, now } = await solving()
    await addUsage(store, FILE, 'x1', options(explaining([row(1)], [])))
    expect(now().expressions[0].usage).toMatchObject({ feeling: '느낌이에요.' })
    expect(now().expressions[0].usage).not.toHaveProperty('awkward')
  })

  it('실패해도 이야기는 그대로 풀 수 있다', async () => {
    const { store, now } = await solving()
    const before = now()
    await expect(addUsage(store, FILE, 'x1', options(answering({ items: [] })))).rejects.toMatchObject({ kind: 'format' })
    expect(now()).toEqual(before)
    await saveAnswers(store, FILE, 'x1', { inputs: { x1: ['word1'] }, hinted: [] }, DAY)
    expect(now().stories[0].done).toBe(true)
  })
})

describe('상태 바꾸기 (F2)', () => {
  it('이미 앎은 복습에서 빠지고, 되돌리면 그날부터 1일이다', async () => {
    const { store } = await start(material(1))
    await savePick(store, FILE, 'x1', 'learn', '2026-12-20')
    const word = () => store.notebook.vocab.words[0]
    await saveStatus(store, 'word1-1', 'learning', DAY)
    expect(word().learnedAt).toBe('2026-12-20')
    await saveStatus(store, 'word1-1', 'known', DAY)
    expect(word()).not.toHaveProperty('review')
    expect(word()).not.toHaveProperty('learnedAt')
    expect(word().sentences).toHaveLength(1)
    await saveStatus(store, 'word1-1', 'learning', DAY)
    expect(word()).toMatchObject({ status: 'learning', learnedAt: DAY, review: { interval: 1, due: '2026-12-31' } })
  })
})

it('다시 만난 표현: 전에 틀린 것이 맨 위이고, 전에 배운 문장이 함께 나온다 (W8)', async () => {
  const saved = material(3, { x1: 'a-1', x2: 'b-1' })
  const sentence = { text: 'Old.', ko: '옛 문장', seenAt: '2026-12-01', parts: ['Old'], reason: '', formNote: '', source: { file: 'old.json', sentence: 6 } }
  const vocab: VocabFile = {
    version: 1,
    words: ['a-1', 'b-1'].map((wordId) => ({ wordId, text: wordId, meaning: 'm', status: 'learning', forms: [], sentences: [sentence], review: { interval: 7, due: '2027-01-05' } })),
  }
  const linked = linkMet(vocab, FILE, saved, DAY)
  const log = { version: 1, records: [{ date: '2026-12-01', wordId: 'b-1', quiz: 'story' as const, result: 'different' as const, hint: false }] }
  const words = returnedWords(saved, FILE, '1', linked, log)
  expect(words.map(({ item, missed, before }) => [item.id, missed, before?.text])).toEqual([['x2', true, 'Old.'], ['x1', false, 'Old.']])

  // 이번에 푼 결과는 "전에"로 치지 않는다.
  const { store, now } = await start(saved, linked)
  await savePick(store, FILE, 'x3', 'known', DAY)
  await saveStories(store, FILE, '1')
  await saveAnswers(store, FILE, 'x1', { inputs: {}, hinted: [] }, DAY)
  const after = returnedWords(now(), FILE, '1', store.notebook.vocab, store.notebook.studyLog)
  expect(after.find(({ item }) => item.id === 'x1')?.missed).toBe(false)
})

it('멈춘 곳: 고르는 중, 이야기를 풀 차례, 대목, 끝 (W10)', async () => {
  const { store, now } = await start(material(2))
  expect(stopPoint(now())).toBeNull()
  await savePick(store, FILE, 'x1', 'learn', DAY)
  expect(stopPoint(now())).toEqual({ kind: 'pick', done: 1, next: 2 })
  await savePick(store, FILE, 'x2', 'learn', DAY)
  expect(stopPoint(now())).toEqual({ kind: 'ready' })
  await saveStories(store, FILE, '1')
  await saveAnswers(store, FILE, 'x1', { inputs: {}, hinted: [] }, DAY)
  expect(stopPoint(now())).toEqual({ kind: 'story', at: 2 })
  await saveAnswers(store, FILE, 'x2', { inputs: {}, hinted: [] }, DAY)
  expect(stopPoint(now())).toBeNull()
})
