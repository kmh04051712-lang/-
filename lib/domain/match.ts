import type { ExpressionKind } from '@/lib/domain/types'

export interface TextRange {
  start: number
  end: number
}

interface Word extends TextRange {
  word: string
}

/** 떨어진 구동사 사이에 올 수 있는 낱말 수 */
const MAX_GAP = 5
const PLACEHOLDERS = new Set(
  "someone somebody something somewhere sb sth one one's oneself someone's somebody's your my his her their".split(' '),
)

const words = (text: string): Word[] =>
  Array.from(text.matchAll(/[A-Za-z0-9]+(?:['’][A-Za-z]+)*/g), (match) => ({
    word: match[0].toLowerCase().replace(/’/g, "'"),
    start: match.index,
    end: match.index + match[0].length,
  }))

/** 낱말만 남겨 비교한다. */
export const wordKey = (text: string): string =>
  words(text)
    .map(({ word }) => word)
    .join(' ')

const adjacent = (text: string, left: TextRange, right: TextRange) => /^[\s-]+$/.test(text.slice(left.end, right.start))

/** 조각들이 문장에 순서대로 있는 곳. 여러 곳이면 가장 촘촘한 곳. 없으면 null */
export function locateParts(sentence: string, parts: string[], maxGap = Infinity): TextRange[] | null {
  const tokens = words(sentence)
  const wanted = parts.map((part) => words(part).map(({ word }) => word))
  if (wanted.length === 0 || wanted.some((part) => part.length === 0)) return null

  const matchesAt = (part: string[], at: number) =>
    part.every(
      (word, i) => tokens[at + i]?.word === word && (i === 0 || adjacent(sentence, tokens[at + i - 1], tokens[at + i])),
    )

  let best: { ranges: TextRange[]; span: number } | null = null
  for (let first = 0; first < tokens.length; first += 1) {
    const ranges: TextRange[] = []
    let from = first
    for (const [index, part] of wanted.entries()) {
      const last = index === 0 ? first : Math.min(tokens.length - 1, from + maxGap)
      let at = from
      while (at <= last && !matchesAt(part, at)) at += 1
      if (at > last) break
      ranges.push({ start: tokens[at].start, end: tokens[at + part.length - 1].end })
      from = at + part.length
    }
    if (ranges.length < wanted.length) continue
    const span = ranges[ranges.length - 1].end - ranges[0].start
    if (!best || span < best.span) best = { ranges, span }
  }
  return best?.ranges ?? null
}

/** 붙어 있는 조각은 빈칸 하나로 합치고, 문장에 적힌 모양 그대로 돌려준다. */
function toParts(sentence: string, ranges: TextRange[]): string[] {
  const merged: TextRange[] = []
  for (const range of ranges) {
    const last = merged.at(-1)
    if (last && adjacent(sentence, last, range)) last.end = range.end
    else merged.push({ ...range })
  }
  return merged.map(({ start, end }) => sentence.slice(start, end))
}

const findForm = (sentence: string, form: string) => locateParts(sentence, form.split(' '), MAX_GAP)

/** 활용형 가운데 하나라도 문장에 있는지. 낱말 사이가 떨어져 있어도 된다. */
export const hasForm = (sentence: string, forms: string[]): boolean =>
  forms.some((form) => findForm(sentence, wordKey(form)) !== null)

/**
 * AI가 고른 표현이 정말 그 문장에 있는지 보고 빈칸을 정한다 (X2). 없으면 null.
 * figure something out을 통째로 답해도 figure와 out으로 나눈다.
 */
export function matchExpression(
  sentence: string,
  expression: { text: string; kind: ExpressionKind; parts: string[]; forms: string[] },
): string[] | null {
  const base = wordKey(expression.text)
  if (!base) return null
  const size = base.split(' ').length
  const forms = Array.from(new Set([base, ...expression.forms.map(wordKey)])).filter(Boolean)
  // 목적어가 낀 활용형(figured it out)은 빈칸을 정하는 데 쓰지 않는다.
  const sameSize = forms.filter((form) => form.split(' ').length === size)

  const located = locateParts(sentence, expression.parts)
  if (located) {
    const found = wordKey(expression.parts.join(' '))
    if (sameSize.includes(found)) return toParts(sentence, located)
    if (expression.kind === 'idiom' && isIdiom(base, forms, found)) return toParts(sentence, located)
  }
  for (const form of sameSize) {
    const ranges = findForm(sentence, form)
    if (ranges) return toParts(sentence, ranges)
  }
  return null
}

/** find someone a ride ↔ found us a ride. 자리만 잡아 둔 낱말(someone)은 달라도 된다. */
function isIdiom(base: string, forms: string[], found: string): boolean {
  const baseWords = base.split(' ')
  const fixed = baseWords.filter((word) => !PLACEHOLDERS.has(word))
  const slots = baseWords.length - fixed.length
  const known = new Set(forms.flatMap((form) => form.split(' ')).filter((word) => !PLACEHOLDERS.has(word)))
  const foundWords = found.split(' ')
  const matched = foundWords.filter((word) => known.has(word)).length
  return fixed.length > 0 && matched >= fixed.length && foundWords.length - matched <= slots + (slots > 0 ? 1 : 0)
}
