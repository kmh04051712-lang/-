import { describe, expect, it, vi } from 'vitest'
import { analyzedMinutes, hasUnfinished, joinCarried, sameSentence, splitPoint } from '@/lib/domain/parts'
import type { DialogueSentence } from '@/lib/domain/cuts'
import { currentBatch, partSentences } from '@/lib/domain/picking'
import type { MaterialFile } from '@/lib/domain/types'
import { FakeDirectory } from '@/lib/files/fake-folder'
import { NotebookFolder } from '@/lib/files/folder'
import { toJson } from '@/lib/files/format'
import { extractInto, findMaterial, processParts, readPart, saveVideo } from '@/lib/files/intake'
import { readNotebook } from '@/lib/files/notebook'
import { NotebookStore } from '@/lib/files/store'
import { formatTime, parseTime } from '@/lib/time'

const DAY = '2026-12-29'
const INPUT = { videoId: 'jNQXAC9IVRw', from: 180, to: 1680 }
const spell = (n: number) => String(n).split('').map((d) => 'abcdefghij'[Number(d)]).join('')

interface Line { time: number; text: string; opens: boolean }
/** every초마다 한 문장, talk초마다 새 대화인 영상 */
function video(length: number, every = 7, talk = 90, silent: [number, number] = [0, 0]): Line[] {
  const lines: Line[] = []
  let last = -1
  for (let time = 1, n = 0; time < length; time += every, n += 1) {
    if (time >= silent[0] && time < silent[1]) continue
    const group = Math.floor(time / talk)
    lines.push({ time, text: `Number ${spell(n)} met ${spell(n * 7 + 3)} and ${spell(n * 13 + 5)}${n % 5 ? '' : ' yesterday'}.`, opens: group !== last })
    last = group
  }
  return lines
}

/** 영상처럼 답하는 가짜 AI. 읽을 때마다 시간이 jitter초까지 어긋난다. */
function fakeAi(lines: Line[], { jitter = 0, length = Infinity, fail = (_n: number): Response | null => null, hear = (said: Line[], _n: number) => said } = {}) {
  let reads = 0
  const log: string[] = []
  const reply = (value: unknown) =>
    new Response(
      [
        { event_type: 'step.delta', delta: { type: 'text', text: JSON.stringify(value) } },
        { event_type: 'interaction.completed', interaction: { status: 'completed' } },
      ]
        .map((event) => `data: ${JSON.stringify(event)}\n\n`)
        .join(''),
    )
  const fetchImpl = vi.fn(async (_url: unknown, init?: RequestInit) => {
    const { input } = JSON.parse(String(init?.body))
    if (input[0].type !== 'video') {
      const { sentences } = JSON.parse(input[1].text)
      log.push(`text ${sentences.length}`)
      const [{ id }] = sentences
      return reply({
        translations: sentences.map((item: { id: number }) => ({ id: item.id, ko: '해석' })),
        expressions: [
          { sentence: id, text: 'meet', kind: 'word', parts: ['met'], forms: ['meet', 'met'], meaning: `뜻 ${id}`, reason: '이유다.', formNote: '형태예요.', wordId: '' },
        ],
      })
    }
    reads += 1
    const [from, to] = [input[0].processing.start_offset, input[0].processing.end_offset].map((v: string) => parseInt(v, 10))
    log.push(`video ${from}-${to}`)
    const failure = fail(reads)
    if (failure) return failure
    if (from >= length) return new Response('{"error":{"code":"invalid_request","message":"file or media data is empty"}}', { status: 400 })
    const shift = jitter ? ((reads * 7919) % (2 * jitter + 1)) - jitter : 0
    const said = hear(lines.filter(({ time }) => time >= from && time < to), reads)
    if (said.length === 0) return reply({ dialogues: [] })
    return reply({
      dialogues: [
        {
          topic: '큰 주제',
          sentences: said.map(({ time, text, opens }) => ({
            time: formatTime(Math.max(0, time + shift)), text, clear: true, opens: opens ? `대화 ${time}` : '',
          })),
        },
      ],
    })
  })
  return { fetchImpl, log }
}

async function open(disk = new FakeDirectory()) {
  if (!disk.files.has('설정.json')) disk.edit('설정.json', toJson({ version: 1, level: 'B1', model: 'm', memeLevel: 'spicy' } as never))
  const folder = new NotebookFolder(disk.handle)
  return { disk, store: new NotebookStore(folder, await readNotebook(folder), () => {}) }
}
const options = (ai: { fetchImpl: unknown }) => ({ apiKey: 'k', fetchImpl: ai.fetchImpl as typeof fetch, retryDelays: [] })

async function run(ai: ReturnType<typeof fakeAi>, input = INPUT) {
  const { store, disk } = await open()
  const name = await saveVideo(store, input, DAY, options(ai))
  const failures: string[] = []
  await processParts(store, name, DAY, options(ai), { onFailure: (no, { kind }) => failures.push(`${no} ${kind}`) })
  return { store, disk, name, failures, material: findMaterial(store.notebook, name)! }
}

const at = (time: string | undefined) => parseTime(time!)!
/** 읽은 범위의 모든 문장이 한 번씩, 순서대로 있는지 */
function expectWhole(material: MaterialFile, lines: Line[], from: number, to: number) {
  const texts = material.sentences.map(({ text }) => text)
  expect(new Set(texts).size).toBe(texts.length)
  const wanted = lines.filter(({ time }) => time >= from && time < to).map(({ text }) => text)
  expect(texts.filter((text) => wanted.includes(text))).toEqual(wanted)
  expect(new Set(material.sentences.map(({ id }) => id)).size).toBe(texts.length)
}
const oversize = (material: MaterialFile) => material.parts.filter(({ from, to }) => at(to) - at(from) > 600)

describe('긴 영상 나누기 (V1)', () => {
  it('대화가 바뀌는 곳에서 나누고, 끝난 부분에는 이웃 문장이 섞이지 않는다', async () => {
    const lines = video(2000)
    const ai = fakeAi(lines)
    const { material } = await run(ai)
    expect(material.parts.map(({ no, splitBy, status }) => [no, splitBy, status])).toEqual([
      ['1', 'topic', 'done'], ['2', 'topic', 'done'], ['3', 'range', 'done'],
    ])
    expect(oversize(material)).toEqual([])
    expectWhole(material, lines, 120, 1740)
    // 부분은 틈 없이 이어진다.
    material.parts.slice(1).forEach(({ from }, i) => expect(from).toBe(material.parts[i].to))
    for (const { no } of material.parts.slice(1)) {
      expect(lines.find(({ text }) => text === partSentences(material, no)[0].text)?.opens).toBe(true)
    }
    // 받아쓰기 3번, 표현 뽑기 3번. 첫 부분의 표현부터 뽑는다.
    expect(ai.log.map((item) => item.split(' ')[0])).toEqual(['video', 'text', 'video', 'text', 'video', 'text'])
    expect(material.cuts?.map(({ side }) => side)).toEqual(['end'])
  })

  it('10분이 넘는 대화는 문장 끝에서 나누고 1-1, 1-2로 적는다', async () => {
    const lines = video(2000, 7, 1300)
    const { material } = await run(fakeAi(lines), { ...INPUT, from: 0, to: 1600 })
    expect(material.parts.map(({ no, splitBy }) => [no, splitBy])).toEqual([
      ['1-1', 'sentence'], ['1-2', 'sentence'], ['1-3', 'range'],
    ])
    expect(oversize(material)).toEqual([])
    expectWhole(material, lines, 0, 1600)
  })

  it('읽을 때마다 시간이 어긋나도 빠지거나 겹치지 않는다', async () => {
    for (const every of [3, 5, 7, 11, 19]) {
      for (const talk of [40, 90, 333, 5000]) {
        for (const to of [785, 1390, 3780]) {
          const lines = video(4000, every, talk)
          const { material } = await run(fakeAi(lines, { jitter: 4 }), { ...INPUT, to })
          expectWhole(material, lines, 185, to - 5)
          expect(oversize(material)).toEqual([])
        }
      }
    }
  })

  it('영상이 정한 끝보다 짧으면 있는 데까지만 한다', async () => {
    const lines = video(1000)
    const { material, failures } = await run(fakeAi(lines, { length: 1000 }), { ...INPUT, from: 0, to: 3600 })
    expect(failures).toEqual([])
    expect(material.parts.every(({ status }) => status === 'done')).toBe(true)
    expectWhole(material, lines, 0, 1000)
  })

  it('말이 없는 구간은 부분으로 만들지 않고 넘어간다', async () => {
    const lines = video(3000, 7, 90, [700, 2000])
    const { material } = await run(fakeAi(lines), { ...INPUT, from: 0, to: 2900 })
    expectWhole(material, lines, 0, 2900)
    expect(oversize(material)).toEqual([])
  })
})

describe('부분마다 처리하기 (V2, V3)', () => {
  const safety = () => new Response('{"error":{"code":"safety"}}', { status: 400 })
  const blocked = () => new Response('{"error":{"code":"recitation","message":"blocked"}}', { status: 400 })

  it('가운데 부분만 실패하면 나머지는 끝내고, 그 부분만 다시 한다', async () => {
    const lines = video(3000)
    const ai = fakeAi(lines, { jitter: 2, fail: (n) => (n === 2 ? safety() : null) })
    const { store, name, failures, material } = await run(ai)
    expect(failures).toEqual(['2 blocked'])
    expect(material.parts.map(({ no, status }) => [no, status])).toEqual([['1', 'done'], ['2', 'failed'], ['3', 'done']])
    expect(hasUnfinished(material)).toBe(false)
    const others = [partSentences(material, '1'), partSentences(material, '3')]

    const before = ai.log.length
    await readPart(store, name, '2', options(ai))
    await processParts(store, name, DAY, options(ai))
    expect(ai.log.length - before).toBe(2)
    const fixed = findMaterial(store.notebook, name)!
    expect(fixed.parts.map(({ status }) => status)).toEqual(['done', 'done', 'done'])
    expect([partSentences(fixed, '1'), partSentences(fixed, '3')]).toEqual(others)
    expectWhole(fixed, lines, 180, 1680)
  })

  it('저작권으로 2번까지 막힌 것은 알리지 않고 다시 읽는다 (D26)', async () => {
    const lines = video(2000)
    const twice = (n: number) => (n === 2 || n === 3 ? blocked() : null)
    const { material, failures } = await run(fakeAi(lines, { fail: twice }))
    expect(failures).toEqual([])
    expectWhole(material, lines, 180, 1680)
  })

  it('저작권으로 3번 막히면 더 부르지 않고, 닫았다 열어도 그대로다 (D26)', async () => {
    const ai = fakeAi(video(3000), { fail: (n) => (n >= 2 && n <= 4 ? blocked() : null) })
    const { disk, name, material, failures } = await run(ai)
    expect(failures).toEqual(['2 copyright'])
    expect(material.parts.map(({ status }) => status)).toEqual(['done', 'failed', 'done'])
    expect(material.parts[1].copyrightBlocks).toBe(3)
    // 뒤의 부분이 끝났어도, 빠짐없이 분석한 데까지만 말한다.
    expect(analyzedMinutes(material)).toBe(Math.floor(parseTime(material.parts[1].from!)! / 60))

    const { store } = await open(disk)
    const still = fakeAi(video(3000))
    await expect(readPart(store, name, '2', options(still))).rejects.toMatchObject({ kind: 'copyright' })
    expect(still.fetchImpl).not.toHaveBeenCalled()
  })

  it('2번 막힌 뒤 다른 이유로 멈추면, 이어서 할 때 1번만 더 해 본다', async () => {
    const quota = () => new Response('{"error":{"code":"quota_exceeded"}}', { status: 429 })
    const ai = fakeAi(video(2000), { fail: (n) => (n === 1 ? null : n <= 3 ? blocked() : quota()) })
    const { disk, store } = await open()
    const name = await saveVideo(store, INPUT, DAY, options(ai))
    await expect(processParts(store, name, DAY, options(ai))).rejects.toMatchObject({ kind: 'quota' })
    expect(findMaterial(store.notebook, name)!.parts[1]).toMatchObject({ status: 'waiting', copyrightBlocks: 2 })

    const again = await open(disk)
    const still = fakeAi(video(2000), { fail: blocked })
    await expect(readPart(again.store, name, '2', options(still))).rejects.toMatchObject({ kind: 'copyright' })
    expect(still.fetchImpl).toHaveBeenCalledTimes(1)
  })

  it('첫 부분도 3번 막힐 때까지 다시 읽고, 안 되면 저장하지 않는다', async () => {
    const { store } = await open()
    const ai = fakeAi(video(2000), { fail: blocked })
    await expect(saveVideo(store, INPUT, DAY, options(ai))).rejects.toMatchObject({ kind: 'copyright' })
    expect(ai.fetchImpl).toHaveBeenCalledTimes(3)
    expect(store.notebook.materials).toEqual([])
  })

  it('저작권으로 막혔다가 되면 횟수를 지운다', async () => {
    const { material } = await run(fakeAi(video(2000), { fail: (n) => (n === 2 ? blocked() : null) }))
    expect(material.parts.some((part) => 'copyrightBlocks' in part)).toBe(false)
  })

  it('안전 문제로 막힌 것은 저작권으로 세지 않고 바로 다음으로 간다', async () => {
    const { material, failures } = await run(fakeAi(video(3000), { fail: (n) => (n === 2 ? safety() : null) }))
    expect(failures).toEqual(['2 blocked'])
    expect(material.parts[1]).not.toHaveProperty('copyrightBlocks')
  })

  it('닫았다 열면 끝난 부분은 다시 부르지 않고 남은 것만 한다', async () => {
    const lines = video(2000)
    const { disk, store } = await open()
    const ai = fakeAi(lines, { fail: (n) => (n === 2 ? new Response('{"error":{"code":"quota_exceeded"}}', { status: 429 }) : null) })
    const name = await saveVideo(store, INPUT, DAY, options(ai))
    await expect(processParts(store, name, DAY, options(ai))).rejects.toMatchObject({ kind: 'quota' })
    expect(findMaterial(store.notebook, name)!.parts.map(({ status }) => status)).toEqual(['done', 'waiting'])

    const again = await open(disk)
    expect(again.store.notebook.broken).toEqual([])
    expect(hasUnfinished(findMaterial(again.store.notebook, name)!)).toBe(true)
    const rest = fakeAi(lines, { jitter: 3 })
    await processParts(again.store, name, DAY, options(rest))
    expect(rest.log.filter((item) => item.startsWith('video'))).toHaveLength(2)
    expect(rest.log.filter((item) => item.startsWith('text'))).toHaveLength(2)
    expectWhole(findMaterial(again.store.notebook, name)!, lines, 180, 1680)
  })

  it('받아쓴 부분은 표현 뽑기부터 한다 (D16)', async () => {
    const { disk, store } = await open()
    const name = await saveVideo(store, INPUT, DAY, options(fakeAi(video(2000))))
    const again = await open(disk)
    const ai = fakeAi(video(2000))
    await processParts(again.store, name, DAY, options(ai))
    expect(ai.log[0]).toMatch(/^text/)
    expect(currentBatch(findMaterial(again.store.notebook, name)!, '1')?.items).toEqual(['x1'])
  })

  it('이미 끝난 부분은 다시 뽑지 않는다', async () => {
    const ai = fakeAi(video(2000))
    const { store, name } = await run(ai)
    const count = ai.log.length
    await extractInto(store, name, DAY, options(ai), '1')
    expect(ai.log.length).toBe(count)
  })
})

describe('AI가 빠뜨리거나 되풀이할 때', () => {
  const lines = video(2000)
  it('부분의 앞머리를 건너뛰면 바로 한 번 더 읽는다', async () => {
    const ai = fakeAi(lines, { hear: (said, n) => (n === 2 ? said.filter(({ time }) => time > said[0].time + 142) : said) })
    const { material, failures } = await run(ai)
    expect(failures).toEqual([])
    expect(ai.log.filter((item) => item.startsWith('video'))).toHaveLength(4)
    expectWhole(material, lines, 180, 1680)
  })
  it('첫 문장만 듣고 건너뛰어도 알아챈다', async () => {
    const ai = fakeAi(lines, { hear: (said, n) => (n === 2 ? said.filter(({ time }) => time < said[0].time + 15 || time > said[0].time + 142) : said) })
    const { material } = await run(ai)
    expectWhole(material, lines, 180, 1680)
  })
  it('두 번 다 건너뛰면 그 부분만 실패로 두고, 빠진 채로 저장하지 않는다', async () => {
    const ai = fakeAi(lines, { hear: (said, n) => (n === 2 || n === 3 ? said.filter(({ time }) => time > said[0].time + 142) : said) })
    const { material, failures } = await run(ai)
    expect(failures).toEqual(['2 skipped'])
    expect(material.parts.map(({ status }) => status)).toEqual(['done', 'failed', 'done'])
  })
  it.each([1, 2, 3])('%i번째 읽기를 일찍 멈춰도 거기서부터 이어 읽는다', async (at) => {
    const ai = fakeAi(lines, { hear: (said, n) => (n === at ? said.filter(({ time }) => time < said[0].time + 300) : said) })
    const { material } = await run(ai)
    expectWhole(material, lines, 180, 1680)
    expect(oversize(material)).toEqual([])
  })
  it('영상 끝의 짧은 말을 두 번 넣거나 빈 부분을 만들지 않는다', async () => {
    const short = [...video(235), { time: 234, text: 'Thank you.', opens: false }]
    const ai = fakeAi(short, { length: 240 })
    const { material } = await run(ai, { ...INPUT, from: 0, to: 1800 })
    expect(material.sentences.filter(({ text }) => text === 'Thank you.')).toHaveLength(1)
    expect(material.parts).toMatchObject([{ no: '1', to: '3:55', splitBy: 'range', status: 'done' }])
  })
})

describe('이음매 맞추기', () => {
  const line = (time: number, text: string, dialogue = 0): DialogueSentence => ({ id: 0, time, text, clear: true, dialogue, topic: 't' })
  it('조금 다르게 받아써도 같은 문장으로 본다', () => {
    expect(sameSentence('Um, so we went to the big store.', 'So we went to the big store.')).toBe(true)
    expect(sameSentence('Yeah.', 'Yeah.')).toBe(false)
    expect(sameSentence('We went to the store.', 'They never told us why.')).toBe(false)
  })
  it('첫 문장을 놓쳤으면 앞에서 받아쓴 것으로 채운다', () => {
    const carried = [
      { time: '10:00', text: 'My second story is about love.', clear: true },
      { time: '10:04', text: 'I found what I loved early.', clear: true },
    ]
    const heard = [line(597, 'And that was it.'), line(605, 'I found what I loved early.')]
    expect(joinCarried(carried, heard, 600).map(({ text }) => text)).toEqual(carried.map(({ text }) => text))
  })
  it('10분 뒤에 말이 없으면 나누지 않는다', () => {
    expect(splitPoint([line(10, 'a'), line(590, 'b', 1)], 0)).toBeNull()
  })
})
