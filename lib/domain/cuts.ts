import type { ReadRange, TranscriptSentence } from '@/lib/domain/transcript'
import type { DialogueCut, MaterialFile } from '@/lib/domain/types'
import { formatTime, parseTime } from '@/lib/time'

/** 끊긴 대화를 찾으려고 구간 앞뒤로 더 읽는 시간이자, 안쪽으로 빼는 최대 시간 (V4) */
export const MARGIN = 60
/** 받아쓴 시간의 오차. 경계와 이만큼 안에서 만나면 끊긴 것으로 보지 않는다 (D24). */
const TOLERANCE = 3
/** 읽은 범위의 끝에 이만큼 말이 없으면 대화가 거기서 끝난 것으로 본다 (D24). */
const SILENCE = 10
const WORDS_PER_SECOND = 2.5

export interface DialogueSentence extends TranscriptSentence {
  /** 몇 번째 대화인지 */
  dialogue: number
  topic: string
}

export type Skip = 'outside' | 'cut'

export interface Split {
  /** 문장마다 퀴즈에서 빼는 이유. 빼지 않으면 null */
  skips: (Skip | null)[]
  /** 시작 쪽, 끝 쪽 순서 */
  cuts: DialogueCut[]
}

export const readRange = ({ from, to }: ReadRange): ReadRange => ({ from: Math.max(0, from - MARGIN), to: to + MARGIN })

/** 문장의 끝을 낱말 수로 어림한다. 받아쓰기에는 시작 시간만 있다 (D24). */
export const spokenEnd = ({ text, time }: { text: string; time: number }): number =>
  time + Math.max(1, Math.round(text.split(/\s+/).length / WORDS_PER_SECOND))

interface Span {
  items: { index: number; time: number }[]
  start: number
  end: number
  startKnown: boolean
  endKnown: boolean
  topic: string
}

/** 받아쓰기에는 시작 시간만 있어, 대화가 끝난 때는 마지막 문장의 길이로 어림하되 다음 대화를 넘지 않는다. */
function toSpans(sentences: DialogueSentence[], read: ReadRange): Span[] {
  const spans: Span[] = []
  for (const [index, { time, dialogue, topic }] of sentences.entries()) {
    if (index === 0 || dialogue !== sentences[index - 1].dialogue) {
      spans.push({ items: [], start: time, end: time, startKnown: true, endKnown: true, topic })
    }
    spans[spans.length - 1].items.push({ index, time })
  }
  spans.forEach((span, order) => {
    const last = span.items[span.items.length - 1]
    const spoken = spokenEnd({ time: last.time, text: sentences[last.index].text })
    const next = spans[order + 1]?.start ?? read.to
    span.end = Math.max(last.time + 1, Math.min(spoken, next))
    if (order === 0) span.startKnown = read.from === 0 || span.start >= read.from + SILENCE
    if (order === spans.length - 1) span.endKnown = span.end <= read.to - SILENCE
  })
  return spans
}

/** 내가 정한 시작과 끝에 걸린 대화를 찾아 안쪽으로 최대 1분까지 뺀다 (V4). 시간은 초 */
export function splitAtEdges(sentences: DialogueSentence[], range: ReadRange, read: ReadRange): Split {
  const skips: (Skip | null)[] = sentences.map(() => null)
  const cuts: DialogueCut[] = []

  for (const span of toSpans(sentences, read)) {
    const { items, start, end, startKnown, endKnown, topic } = span
    if (end <= range.from + TOLERANCE || start >= range.to - TOLERANCE) {
      for (const { index } of items) skips[index] = 'outside'
      continue
    }
    const atStart = start < range.from - TOLERANCE
    const atEnd = end > range.to + TOLERANCE
    const add = (side: DialogueCut['side'], from: number, to: number) => {
      for (const { index, time } of items) if (time >= from && time < to) skips[index] = 'cut'
      cuts.push({
        side,
        ...(startKnown ? { start: formatTime(start) } : {}),
        startKnown,
        ...(endKnown ? { end: formatTime(end) } : {}),
        endKnown,
        excluded: { from: formatTime(from), to: formatTime(to) },
        summary: topic,
      })
    }

    // 1분을 넘으면 문장이 시작하는 곳에 맞춰 1분 안쪽만 뺀다.
    if (atStart) {
      const limit = Math.min(range.from + MARGIN, range.to)
      const kept = items.filter(({ time }) => time > range.from && time <= limit).at(-1)?.time
      add('start', range.from, end <= limit ? end : (kept ?? limit))
    }
    if (atEnd) {
      const limit = Math.max(range.to - MARGIN, range.from)
      const first = items.find(({ time }) => time >= limit && time < range.to)?.time
      add('end', start >= limit ? start : (first ?? limit), range.to)
    }
    for (const { index, time } of items) {
      if ((atStart && time < range.from) || time >= range.to) skips[index] = 'outside'
    }
    // 끝을 넘어가는 문장 하나가 1분보다 길면 뺀 구간보다 먼저 시작한다. 그래도 끊긴 문장이다.
    if (atEnd) {
      const last = items.filter(({ time }) => time < range.to).at(-1)
      if (last && last.time === items[items.length - 1].time) skips[last.index] = 'cut'
    }
  }
  return { skips, cuts: cuts.sort((a, b) => Number(a.side === 'end') - Number(b.side === 'end')) }
}

/** 빼고도 퀴즈에 남아 있는 부분. 끊긴 대화가 1분보다 길 때만 있다. */
export function keptRange(cut: DialogueCut, range: { from: string; to: string }): { from: string; to: string } | null {
  const [first, last] = [cut.start ?? range.from, cut.end ?? range.to].map((time) => parseTime(time) ?? 0)
  const [from, to] = [range.from, range.to].map((time) => parseTime(time) ?? 0)
  const [a, b] =
    cut.side === 'end'
      ? [Math.max(first, from), parseTime(cut.excluded.from) ?? 0]
      : [parseTime(cut.excluded.to) ?? 0, Math.min(last, to)]
  return b > a ? { from: formatTime(a), to: formatTime(b) } : null
}

/** 시작과 끝을 모두 알아야 어디까지 늘릴지 알 수 있다 (V6). */
export const canInclude = (cut: DialogueCut): boolean => cut.startKnown && cut.endKnown

/** "이 대화도 포함하기"로 새로 들어올 문장의 번호 */
export function sentencesToInclude({ sentences }: MaterialFile, cut: DialogueCut): number[] {
  const [start, end] = [cut.start, cut.end].map((time) => (time ? parseTime(time) : null))
  if (start === null || end === null) return []
  return sentences
    .filter(({ skip, time }) => {
      const at = time ? parseTime(time) : null
      return skip && at !== null && at >= start && at < end
    })
    .map(({ id }) => id)
}

/** 구간을 대화 끝까지 늘리고, 그 대화의 안내를 없앤다. */
export function includeDialogue(material: MaterialFile, cut: DialogueCut): MaterialFile {
  const included = new Set(sentencesToInclude(material, cut))
  const { range } = material
  if (included.size === 0 || !range || !cut.start || !cut.end) return material
  const seconds = (time: string) => parseTime(time) ?? 0
  const wider = {
    from: seconds(cut.start) < seconds(range.from) ? cut.start : range.from,
    to: seconds(cut.end) > seconds(range.to) ? cut.end : range.to,
  }
  return {
    ...material,
    range: wider,
    parts: material.parts.map((part) => ({
      ...part,
      ...(part.from === range.from ? { from: wider.from } : {}),
      ...(part.to === range.to ? { to: wider.to } : {}),
    })),
    // 한 대화가 양쪽에 걸렸으면 안내도 둘 다 없어진다.
    cuts: material.cuts?.filter((other) => other.start !== cut.start || other.end !== cut.end),
    sentences: material.sentences.map((sentence) => {
      if (!included.has(sentence.id)) return sentence
      const { skip: _skip, ...rest } = sentence
      return rest
    }),
  }
}

/**
 * "이 대화부터 이어서 분석하기"의 구간. 대화가 시작한 때부터 10분이다 (V7, D8).
 * 그때가 이번 구간의 시작보다 이르면 같은 곳을 되풀이하므로, 이번에 뺀 곳부터 잇는다 (D24).
 */
export function continueRange(cut: DialogueCut, range: { from: string }, length: number): { from: string; to: string } {
  const start = cut.start ? parseTime(cut.start) : null
  const from = start !== null && start > (parseTime(range.from) ?? 0) ? start : (parseTime(cut.excluded.from) ?? 0)
  return { from: formatTime(from), to: formatTime(from + length) }
}
