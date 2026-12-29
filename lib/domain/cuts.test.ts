import { describe, expect, it } from 'vitest'
import {
  canInclude, continueRange, includeDialogue, keptRange, readRange, sentencesToInclude, splitAtEdges, type DialogueSentence,
} from '@/lib/domain/cuts'
import type { MaterialFile } from '@/lib/domain/types'
import { parseTime } from '@/lib/time'

const RANGE = { from: 180, to: 780 }
/** 대화마다 문장의 시작 시간. 문장은 5낱말(2초)이다. */
const talk = (...dialogues: string[][]): DialogueSentence[] =>
  dialogues.flatMap((times, dialogue) =>
    times.map((time) => ({
      id: 0, time: parseTime(time)!, text: 'We went home right now.', clear: true, dialogue, topic: `주제 ${dialogue}`,
    })),
  )
const split = (...dialogues: string[][]) => splitAtEdges(talk(...dialogues), RANGE, readRange(RANGE))
const MIDDLE = ['5:00', '6:00', '7:00']

describe('splitAtEdges', () => {
  it('끝에서 끊긴 대화 (기획서의 예시)', () => {
    const { cuts, skips } = split(MIDDLE, ['12:41', '12:50', '13:05', '13:23'], ['13:25', '13:40'])
    expect(cuts).toEqual([
      {
        side: 'end', start: '12:41', startKnown: true, end: '13:25', endKnown: true,
        excluded: { from: '12:41', to: '13:00' }, summary: '주제 1',
      },
    ])
    expect(skips).toEqual([null, null, null, 'cut', 'cut', 'outside', 'outside', 'outside', 'outside'])
  })

  it('시작에서 끊긴 대화', () => {
    const { cuts, skips } = split(['2:05', '2:20'], ['2:35', '2:58', '3:05', '3:18'], MIDDLE)
    expect(cuts).toMatchObject([{ side: 'start', start: '2:35', end: '3:20', excluded: { from: '3:00', to: '3:20' } }])
    expect(skips.slice(0, 6)).toEqual(['outside', 'outside', 'outside', 'outside', 'cut', 'cut'])
    expect(skips.slice(6)).toEqual([null, null, null])
  })

  it('양쪽이 끊기면 시작, 끝 순서로 둘 다 알린다', () => {
    const { cuts } = split(['2:35', '3:10'], MIDDLE, ['12:41', '13:05'], ['13:30'])
    expect(cuts.map(({ side }) => side)).toEqual(['start', 'end'])
  })

  it('1분보다 길면 가까운 1분만 문장에 맞춰 빼고, 남은 부분을 알려준다', () => {
    const { cuts, skips } = split(MIDDLE, ['10:30', '11:58', '12:03', '12:50', '13:23'], ['13:25'])
    expect(cuts[0]).toMatchObject({ start: '10:30', end: '13:25', excluded: { from: '12:03', to: '13:00' } })
    expect(skips.slice(3)).toEqual([null, null, 'cut', 'cut', 'outside', 'outside'])
    expect(keptRange(cuts[0], { from: '3:00', to: '13:00' })).toEqual({ from: '10:30', to: '12:03' })
  })

  it('시작 쪽도 1분만 뺀다', () => {
    const { cuts, skips } = split(['2:05'], ['2:35', '3:30', '3:58', '4:20'], MIDDLE)
    expect(cuts[0].excluded).toEqual({ from: '3:00', to: '3:58' })
    expect(skips.slice(1, 5)).toEqual(['outside', 'cut', null, null])
    expect(keptRange(cuts[0], { from: '3:00', to: '13:00' })).toEqual({ from: '3:58', to: '4:22' })
  })

  it('더 읽은 1분 안에서 끝이나 시작을 못 찾으면 시간을 지어내지 않는다', () => {
    const { cuts } = split(['2:01', '3:10'], MIDDLE, ['12:41', '13:30', '13:58'])
    expect(cuts[0]).toMatchObject({ side: 'start', startKnown: false, endKnown: true })
    expect(cuts[0]).not.toHaveProperty('start')
    expect(cuts[1]).toMatchObject({ side: 'end', startKnown: true, endKnown: false })
    expect(cuts[1]).not.toHaveProperty('end')
    expect(cuts.map(canInclude)).toEqual([false, false])
  })

  it('영상이 먼저 끝났거나 처음부터 읽었으면 끝과 시작을 안다', () => {
    expect(split(MIDDLE, ['12:41', '13:20']).cuts[0]).toMatchObject({ endKnown: true, end: '13:22' })
    const range = { from: 30, to: 600 }
    expect(splitAtEdges(talk(['0:01', '0:40'], MIDDLE), range, readRange(range)).cuts[0]).toMatchObject({
      startKnown: true, start: '0:01',
    })
  })

  it.each([
    ['경계에서 바로 끝남', [['2:40', '2:57'], ['3:00', '12:57'], ['13:00', '13:10']]],
    ['받아쓴 시간이 2초 어긋남', [['2:40'], ['2:58', '12:59'], ['13:02']]],
    ['영상이 구간보다 짧음', [['3:01', '5:00']]],
  ])('%s: 끊겼다고 하지 않는다', (_, dialogues) => expect(split(...dialogues).cuts).toEqual([]))

  it('2초 이르게 시작한 대화의 첫 문장도 퀴즈에 들어간다', () => {
    expect(split(['2:58', '3:10'], MIDDLE).skips[0]).toBeNull()
  })

  it('짧은 구간 전체가 한 대화의 가운데면 남는 것이 없다', () => {
    const range = { from: 180, to: 280 }
    const { skips, cuts } = splitAtEdges(talk(['2:01', '2:40', '3:10', '3:40', '4:10', '4:50', '5:38']), range, readRange(range))
    expect(cuts).toHaveLength(2)
    expect(skips.filter((skip) => skip === null).length).toBeLessThanOrEqual(1)
  })

  it('뺀 구간은 늘 구간 안쪽 1분을 넘지 않는다', () => {
    for (let gap = 3; gap <= 70; gap += 1) {
      const times = Array.from({ length: Math.floor(720 / gap) }, (_, i) => 121 + i * gap)
      const sentences = times.map((time) => ({ ...talk(['0:00'])[0], time }))
      const { cuts, skips } = splitAtEdges(sentences, RANGE, readRange(RANGE))
      for (const { excluded } of cuts) {
        const [a, b] = [parseTime(excluded.from)!, parseTime(excluded.to)!]
        expect(b - a).toBeLessThanOrEqual(60)
        expect(b).toBeGreaterThanOrEqual(a)
        // 뺀 구간의 문장은 하나도 남지 않는다.
        sentences.forEach(({ time }, i) => time >= a && time < b && expect(skips[i]).not.toBeNull())
      }
      sentences.forEach(({ time }, i) => (time < 177 || time >= 780) && expect(skips[i]).not.toBeNull())
    }
  })
})

describe('포함하기와 이어서 분석하기', () => {
  const sentences = talk(MIDDLE, ['12:41', '12:50', '13:05'], ['13:25'])
  const { cuts, skips } = splitAtEdges(sentences, RANGE, readRange(RANGE))
  const material: MaterialFile = {
    version: 1,
    source: { kind: 'video', title: 't', addedAt: '2026-12-29' },
    range: { from: '3:00', to: '13:00' },
    parts: [{ no: '1', from: '3:00', to: '13:00', status: 'done' }],
    cuts,
    sentences: sentences.map(({ text, time }, i) => ({
      id: i + 1, text, clear: true, time: `${Math.floor(time / 60)}:${String(time % 60).padStart(2, '0')}`,
      ...(skips[i] ? { skip: skips[i] } : {}),
    })),
    expressions: [], batches: [], stories: [],
  }

  it('그 대화만 되살리고 구간을 늘린다', () => {
    expect(sentencesToInclude(material, cuts[0])).toEqual([4, 5, 6])
    const wider = includeDialogue(material, cuts[0])
    expect(wider).toMatchObject({ range: { from: '3:00', to: '13:07' }, parts: [{ to: '13:07' }], cuts: [] })
    expect(wider.sentences.map(({ skip }) => skip)).toEqual([undefined, undefined, undefined, undefined, undefined, undefined, 'outside'])
  })

  it('대화가 시작한 때부터 10분을 채운다', () => {
    expect(continueRange(cuts[0], { from: '3:00' }, 600)).toEqual({ from: '12:41', to: '22:41' })
  })
  it('대화가 이번 구간보다 먼저 시작했으면 뺀 곳부터 잇는다', () => {
    const long = { ...cuts[0], start: '2:30', excluded: { from: '12:05', to: '13:00' } }
    expect(continueRange(long, { from: '3:00' }, 600).from).toBe('12:05')
  })
})
