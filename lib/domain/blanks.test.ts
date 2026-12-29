import { describe, expect, it } from 'vitest'
import { toPartInputs, toWordInputs, wordsOf } from '@/lib/domain/blanks'
import { gradeAnswer } from '@/lib/domain/grade'

describe('단어마다 빈칸 (D29)', () => {
  it('붙임표로 이은 말은 한 단어다', () => {
    expect(wordsOf('out-torque')).toHaveLength(1)
    expect(wordsOf('ended up')).toEqual(['ended', 'up'])
  })

  it('바꿨다 되돌려도 쓴 답이 남는다', () => {
    const parts = ['get used up', 'with']
    const words = toWordInputs(['get used', 'with'], parts)
    expect(words).toEqual(['get', 'used', '', 'with'])
    expect(toPartInputs(words, parts)).toEqual(['get used', 'with'])
    expect(toWordInputs(['one two three four'], ['ended up'])).toEqual(['one', 'two three four'])
    expect(toWordInputs([], ['ended up'])).toEqual(['', ''])
  })

  it('채점 결과는 한 칸으로 쓸 때와 같다', () => {
    const item = { parts: ['ended up'], forms: ['end up', 'ended up'] }
    const grade = (...inputs: string[]) => gradeAnswer(toPartInputs(inputs, item.parts), item)
    expect(grade('Ended', ' up ')).toBe('correct')
    expect(grade('end', 'up')).toBe('form')
    expect(grade('ended', '')).toBe('different')
    const split = { parts: ['figure', 'out'], forms: ['figure out'] }
    expect(gradeAnswer(toPartInputs(['figure', 'out'], split.parts), split)).toBe('correct')
  })
})
