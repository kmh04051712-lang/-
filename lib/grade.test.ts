import { describe, expect, it } from 'vitest'
import { gradeAnswers } from '@/lib/grade'

// 예시 대목의 빈칸: figure / out / turned out / ended up
const statuses = (answers: string[]) => gradeAnswers(answers).map((result) => result.status)

describe('gradeAnswers', () => {
  it('원문과 같으면 맞음', () => {
    expect(statuses(['figure', 'out', 'turned out', 'ended up'])).toEqual(['correct', 'correct', 'correct'])
  })

  it('대소문자와 공백은 무시한다', () => {
    expect(statuses([' Figure', 'OUT ', '  Turned   Out ', 'ENDED UP'])).toEqual(['correct', 'correct', 'correct'])
  })

  it('활용형 목록에 있으면 형태만 확인', () => {
    expect(statuses(['figured', 'out', 'turn out', 'ending up'])).toEqual(['form', 'form', 'form'])
  })

  it('목록에 없는 답은 원문과 다름', () => {
    expect(statuses(['work', 'out', 'turned up', 'finished'])).toEqual(['differs', 'differs', 'differs'])
  })

  it('비운 칸은 원문과 다름', () => {
    expect(statuses(['', '', '   ', ''])).toEqual(['differs', 'differs', 'differs'])
    expect(statuses([])).toEqual(['differs', 'differs', 'differs'])
  })

  it('떨어진 표현은 한 문제이고, 한 칸만 맞으면 원문과 다름', () => {
    const [figureOut, ...rest] = gradeAnswers(['figure', '', 'turned out', 'ended up'])
    expect(figureOut).toMatchObject({ mine: 'figure', status: 'differs' })
    expect(rest).toHaveLength(2)
  })
})
