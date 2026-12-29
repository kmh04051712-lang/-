import { describe, expect, it } from 'vitest'
import { gradeAnswer } from '@/lib/domain/grade'

const figure = { parts: ['figure', 'out'], forms: ['figure out', 'figures out', 'figured out', 'figuring out'] }
const turned = { parts: ['turned out'], forms: ['turn out', 'turns out', 'turned out', 'turning out'] }
const gave = { parts: ['gave up'], forms: ['give up', 'gives up', 'gave up', 'given up', 'giving up'] }
const mind = { parts: ["don't mind"], forms: ['not mind', "don't mind", "doesn't mind"] }

// 11장의 시험 "채점": 맞는 답, 형태만 다른 답, 다른 답을 10개씩
describe('gradeAnswer (W3, D1)', () => {
  it.each([
    [['figure', 'out'], figure], [[' Figure', 'OUT '], figure], [['FIGURE', 'out'], figure],
    [['turned out'], turned], [['  Turned   Out '], turned], [['TURNED OUT'], turned],
    [['gave up'], gave], [['Gave up '], gave], [["don't mind"], mind], [['don’t mind'], mind],
  ])('맞음: %j', (inputs, item) => expect(gradeAnswer(inputs, item)).toBe('correct'))

  it.each([
    [['figured', 'out'], figure], [['figures', 'out'], figure], [['Figuring', 'OUT'], figure],
    [['turn out'], turned], [['turns out'], turned], [[' turning  out'], turned],
    [['give up'], gave], [['given up'], gave], [['giving up'], gave], [['doesn’t mind'], mind],
  ])('형태만 확인: %j', (inputs, item) => expect(gradeAnswer(inputs, item)).toBe('form'))

  it.each([
    [['', ''], figure], [['figure', ''], figure], [['figure out', ''], figure], [['out', 'figure'], figure],
    [['work', 'out'], figure], [[], turned], [['   '], turned], [['turned up'], turned],
    [['finished'], gave], [['mind'], mind],
  ])('원문과 다름: %j', (inputs, item) => expect(gradeAnswer(inputs, item)).toBe('different'))
})
