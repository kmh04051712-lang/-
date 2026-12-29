import { describe, expect, it } from 'vitest'
import { hasForm, locateParts, matchExpression } from '@/lib/domain/match'
import type { ExpressionKind } from '@/lib/domain/types'

const match = (sentence: string, text: string, kind: ExpressionKind, parts: string[], forms: string[] = []) =>
  matchExpression(sentence, { text, kind, parts, forms })

describe('떨어진 구동사는 빈칸이 둘이다', () => {
  it.each([
    ["We'll figure something out.", 'figure out', ['figure', 'out']],
    ['She turned the offer down.', 'turn down', ['turned', 'down'], ['turned down']],
    ['Can you pick me up?', 'pick up', ['pick', 'up']],
    ['He gave it all away.', 'give away', ['gave', 'away'], ['gave away']],
    ['Put your coat on.', 'put on', ['Put', 'on']],
    ['I looked the word up online.', 'look up', ['looked', 'up'], ['looked up']],
    ['They called the whole thing off.', 'call off', ['called', 'off'], ['called off']],
    ['Please turn it off.', 'turn off', ['turn', 'off']],
    ['She talked him into it.', 'talk into', ['talked', 'into'], ['talked into']],
    ['Take your shoes off, please.', 'take off', ['Take', 'off']],
  ])('%s', (sentence, text, expected, forms = [] as string[]) => {
    expect(match(sentence, text, 'phrasal', expected, forms)).toEqual(expected)
    // AI가 통째로 답하거나, 붙여서 답하거나, 소문자로 답해도 같다.
    const whole = sentence.slice(sentence.indexOf(expected[0]), sentence.lastIndexOf(expected[1]) + expected[1].length)
    expect(match(sentence, text, 'phrasal', [whole], forms)).toEqual(expected)
    expect(match(sentence, text, 'phrasal', [expected.join(' ').toLowerCase()], forms)).toEqual(expected)
  })
})

describe('matchExpression', () => {
  it('붙어 있으면 빈칸 하나로 합친다', () => {
    expect(match('It turned out fine.', 'turn out', 'phrasal', ['turned', 'out'], ['turned out'])).toEqual([
      'turned out',
    ])
  })
  it('관용구의 바뀌는 자리를 받아들인다', () => {
    expect(
      match('She had found us a ride.', 'find someone a ride', 'idiom', ['found us a ride'], ['found someone a ride']),
    ).toEqual(['found us a ride'])
  })
  it('기본형으로 답해도 문장에 적힌 활용형을 찾는다', () => {
    expect(match('Set clear boundaries.', 'boundary', 'word', ['boundary'], ['boundaries'])).toEqual(['boundaries'])
  })
  it('굽은 따옴표도 같은 글자로 본다', () => {
    expect(match('I couldn’t care less.', "couldn't care less", 'idiom', ["couldn't care less"])).toEqual([
      'couldn’t care less',
    ])
  })
  it.each<[string, string, string, ExpressionKind, string[], string[]]>([
    ['없는 표현', 'We went home.', 'give up', 'phrasal', ['give up'], ['gave up']],
    ['문장에 있는 다른 말', 'We went home.', 'give up', 'phrasal', ['went'], ['gave up']],
    ['낱말의 일부', 'The category changed.', 'cat', 'word', ['cat'], ['cats']],
    ['거꾸로 된 순서', 'Out we figure.', 'figure out', 'phrasal', ['figure', 'out'], []],
    ['너무 멀리 떨어진 말', 'I turn left and walk for ten long minutes then go out.', 'turn out', 'phrasal', ['turn out'], []],
    ['관용구의 한 낱말뿐', 'I ate the cake.', 'piece of cake', 'idiom', ['cake'], []],
    ['빈 조각', 'We went home.', 'stay', 'word', [], ['stayed']],
    ['다른 구동사', 'I looked up.', 'give up', 'phrasal', ['looked up'], ['gave up']],
  ])('%s은 버린다', (_, sentence, text, kind, parts, forms) => {
    expect(match(sentence, text, kind, parts, forms)).toBeNull()
  })
})

it('여러 곳에 있으면 가장 촘촘한 곳을 고른다', () => {
  const sentence = 'Figure it is, so figure it out.'
  expect(locateParts(sentence, ['figure', 'out'])?.[0].start).toBe(17)
})

it('활용형으로 단어장의 표현이 나온 문장을 찾는다', () => {
  expect(hasForm('She figured it out.', ['figure out', 'figured out'])).toBe(true)
  expect(hasForm('She went out.', ['figure out', 'figured out'])).toBe(false)
})
