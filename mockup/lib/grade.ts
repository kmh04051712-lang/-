import { GRADED_EXPRESSIONS, type ExpressionKey, type GradeStatus } from '@/mockup/lib/mock-data'

export interface GradeResult {
  key: ExpressionKey
  mine: string
  status: GradeStatus
}

function normalize(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, ' ')
}

export function gradeAnswers(answers: string[]): GradeResult[] {
  return GRADED_EXPRESSIONS.map((key) => {
    const mine = key.blankIds
      .map((id) => answers[id] ?? '')
      .join(' ')
      .trim()
    const normalized = normalize(mine)
    let status: GradeStatus = 'differs'
    if (normalized === normalize(key.answer)) status = 'correct'
    else if (key.forms.some((form) => normalize(form) === normalized)) status = 'form'
    return { key, mine, status }
  })
}
