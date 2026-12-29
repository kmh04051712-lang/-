import type { AnswerResult, MaterialExpression } from '@/lib/domain/types'

/** 대소문자, 앞뒤와 겹친 공백, 따옴표의 모양은 보지 않는다 (D1, D27). */
const normalize = (value: string) => value.replace(/[‘’`´]/g, "'").trim().toLowerCase().replace(/\s+/g, ' ')

/** 칸이 둘이면 띄어서 하나로 적는다. */
export const joinInputs = (inputs: string[]): string => inputs.map((input) => input.trim()).filter(Boolean).join(' ')

/**
 * 문장의 빈칸과 먼저 비교하고, 다르면 활용형에서 찾는다 (W3, D1).
 * 떨어진 표현은 칸마다 맞아야 "맞음"이다.
 */
export function gradeAnswer(inputs: string[], { parts, forms }: Pick<MaterialExpression, 'parts' | 'forms'>): AnswerResult {
  if (parts.every((part, index) => normalize(inputs[index] ?? '') === normalize(part))) return 'correct'
  const mine = normalize(joinInputs(inputs))
  // 칸을 비우고 다른 칸에 모두 적은 것은 활용형으로 보지 않는다.
  const filled = parts.every((_, index) => normalize(inputs[index] ?? '') !== '')
  return filled && forms.some((form) => normalize(form) === mine) ? 'form' : 'different'
}
