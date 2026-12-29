import { describe, expect, it } from 'vitest'
import { castOf, labelSpeakers, renameSpeaker, toTurns } from '@/lib/domain/speakers'
import { splitSentences } from '@/lib/domain/sentences'
import { textMaterial } from '@/lib/domain/picking'
import type { MaterialFile } from '@/lib/domain/types'

const material = (...speakers: (string | undefined)[]): MaterialFile => ({
  ...textMaterial('Hi.', '제목', '2026-12-30'),
  sentences: speakers.map((speaker, index) => ({ id: index + 1, text: 'Hi.', clear: true, ...(speaker ? { speaker } : {}) })),
})

describe('화자 이름 (D32)', () => {
  it('이름은 그대로, 모르는 사람은 나온 순서대로 A, B, C', () => {
    expect(labelSpeakers(['Speaker 2', 'Nora', 'Host', '', 'speaker 2', undefined])).toEqual(
      ['A', 'Nora', 'B', undefined, 'A', undefined],
    )
    expect(labelSpeakers(['B', 'A', 'B'])).toEqual(['A', 'B', 'A'])
  })

  it('앞 부분과 이름의 길이가 달라도 같은 사람으로 본다', () => {
    expect(labelSpeakers(['Elon Musk', 'chris', 'Elon'], ['Elon', 'Chris Anderson', 'A'])).toEqual(
      ['Elon', 'Chris Anderson', 'Elon'],
    )
    // 누구인지 가릴 수 없으면 합치지 않는다.
    expect(labelSpeakers(['Chris'], ['Chris Rock', 'Chris Anderson'])).toEqual(['Chris'])
    expect(labelSpeakers(['Chris Rock'], ['Chris Anderson'])).toEqual(['Chris Rock'])
  })

  it('혼자 말하면 화자를 보여주지 않는다', () => {
    const cast = (item: MaterialFile) => castOf(item, item.sentences[0])
    expect(cast(material('Nora', undefined, 'Nora'))).toEqual([])
    expect(cast(material('Nora', 'Ben'))).toEqual(['Nora', 'Ben'])
  })

  it('둘이면 자리를 지키고, 셋이면 바뀔 때마다 반대쪽으로 간다', () => {
    const sides = (list: (string | undefined)[], cast: string[]) =>
      toTurns(list, (speaker) => speaker, cast).map(({ speaker, side, items }) => `${speaker}:${side}:${items.length}`)
    expect(sides(['Ben', 'Ben', undefined, 'Nora'], ['Nora', 'Ben'])).toEqual(
      ['Ben:right:2', 'undefined:undefined:1', 'Nora:left:1'],
    )
    expect(sides(['A', 'B', 'C', undefined, 'C'], ['A', 'B', 'C'])).toEqual(
      ['A:left:1', 'B:right:1', 'C:left:1', 'undefined:undefined:1', 'C:left:1'],
    )
    expect(sides(['A', undefined], [])).toEqual(['undefined:undefined:2'])
  })

  it('이름을 고치면 같은 사람이 모두 바뀌고, A는 그 부분에서만 바뀐다', () => {
    const names = (item: MaterialFile) => item.sentences.map(({ speaker }) => speaker)
    expect(names(renameSpeaker(material('A', 'B', 'A'), 3, ' Nora '))).toEqual(['Nora', 'B', 'Nora'])
    expect(names(renameSpeaker(material('A'), 1, '  '))).toEqual(['A'])
    const parts = material('A', 'Ben', 'A', 'Ben')
    parts.sentences.forEach((sentence, index) => (sentence.part = index < 2 ? '1' : '2'))
    expect(names(renameSpeaker(parts, 1, 'Nora'))).toEqual(['Nora', 'Ben', 'A', 'Ben'])
    expect(names(renameSpeaker(parts, 2, 'Tom'))).toEqual(['A', 'Tom', 'A', 'Tom'])
  })
})

describe('대화를 문장으로 나누기', () => {
  it('두 사람의 말을 한 문장으로 묶지 않는다', () => {
    expect(splitSentences(`"Need a ride?" he asked. "You're a lifesaver!" Nora shouted. We left.`)).toEqual(
      ['"Need a ride?" he asked.', `"You're a lifesaver!" Nora shouted.`, 'We left.'],
    )
    expect(splitSentences(`"Don't worry," she said. "We'll be fine."`)).toHaveLength(1)
  })

  it('대본은 줄마다 나누고, 쌍점이 하나인 글은 그대로 둔다', () => {
    expect(splitSentences('Nora: You coming\nBen: Yeah, in a minute')).toEqual(['Nora: You coming', 'Ben: Yeah, in a minute'])
    expect(splitSentences('Note: we left\nearly.')).toEqual(['Note: we left early.'])
  })
})
