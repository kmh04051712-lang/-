import { partSentences } from '@/lib/domain/picking'
import type { MaterialFile, MaterialSentence } from '@/lib/domain/types'

/** 이름을 모르는 화자를 가리키는 말. AI가 A, B 대신 이렇게 답할 때가 있다. */
const UNNAMED =
  /^(?:[a-z]|(?:the |an? )?(?:speaker|voice|person|unknown|unnamed|man|woman|male|female|host|interviewer|interviewee|guest|moderator|audience|caller|reporter)\b.*)$/i
export const MAX_NAME = 30

/** 이름을 모르는 화자의 글자인지 */
export const isLetter = (speaker: string): boolean => /^[A-Z]$/.test(speaker)
export const isNamed = (speaker: string | undefined): boolean => !!speaker && !UNNAMED.test(speaker.trim())

const first = (name: string) => name.toLowerCase().split(/\s+/)[0]

/** "Elon"과 "Elon Musk"처럼 한쪽이 이름만 적은 같은 사람을 찾는다. 후보가 둘이면 모르는 것이다. */
function sameName(name: string, known: string[]): string | undefined {
  const exact = known.find((other) => other.toLowerCase() === name.toLowerCase())
  if (exact) return exact
  const alike = known.filter((other) => first(other) === first(name) && (!/\s/.test(other) || !/\s/.test(name)))
  return alike.length === 1 ? alike[0] : undefined
}

/**
 * AI가 답한 화자를 이름이나 A, B, C로 정리한다 (D32). 빈 답은 지문이다.
 * known은 앞 부분에서 이미 나온 이름이다. 글자는 한 부분 안에서 나온 순서대로 붙인다.
 */
export function labelSpeakers(raws: (string | undefined)[], known: string[] = []): (string | undefined)[] {
  const names = known.filter((name) => !isLetter(name))
  const letters = new Map<string, string>()
  return raws.map((raw) => {
    const speaker = raw?.trim().slice(0, MAX_NAME)
    if (!speaker) return undefined
    if (isNamed(speaker)) {
      const same = sameName(speaker, names)
      if (!same) names.push(speaker)
      return same ?? speaker
    }
    const key = speaker.toLowerCase()
    // 26명이 넘으면 가릴 글자가 없다.
    if (!letters.has(key)) letters.set(key, letters.size < 26 ? String.fromCharCode(65 + letters.size) : '?')
    return letters.get(key)
  })
}

/** 이 자료에 나온 화자. 나온 순서다. */
export const speakersIn = (sentences: MaterialSentence[]): string[] =>
  Array.from(new Set(sentences.flatMap(({ speaker }) => (speaker ? [speaker] : []))))

/** 이 문장이 있는 부분에서 말하는 사람들. 한 명뿐이면 누구인지 보여줄 필요가 없다. */
export function castOf(material: MaterialFile, sentence: MaterialSentence | undefined): string[] {
  if (!sentence) return []
  const cast = speakersIn(partSentences(material, sentence.part ?? material.parts[0].no).filter(({ skip }) => !skip))
  return cast.length > 1 ? cast : []
}

export interface Turn<T> {
  speaker?: string
  /** 말풍선을 놓을 쪽. 지문은 없다. */
  side?: 'left' | 'right'
  items: T[]
}

/**
 * 한 사람이 이어서 한 말을 묶고, 놓을 쪽을 정한다 (D32).
 * 둘이면 저마다 자리가 있고, 셋부터는 화자가 바뀔 때마다 반대쪽으로 간다.
 */
export function toTurns<T>(items: T[], speakerOf: (item: T) => string | undefined, cast: string[]): Turn<T>[] {
  const turns: Turn<T>[] = []
  let last: Turn<T> | undefined
  for (const item of items) {
    const speaker = cast.length > 1 ? speakerOf(item) : undefined
    const open = turns.at(-1)
    if (open && open.speaker === speaker) {
      open.items.push(item)
      continue
    }
    const turn: Turn<T> = { items: [item] }
    if (speaker) {
      turn.speaker = speaker
      if (cast.length === 2) turn.side = cast.indexOf(speaker) === 1 ? 'right' : 'left'
      else if (last?.speaker === speaker) turn.side = last.side
      else turn.side = last?.side === 'left' ? 'right' : 'left'
      last = turn
    }
    turns.push(turn)
  }
  return turns
}

/** 화자의 이름을 고친다. A, B는 부분마다 다른 사람일 수 있어 그 부분에서만 바꾼다. */
export function renameSpeaker(material: MaterialFile, sentence: number, name: string): MaterialFile {
  const next = name.trim().slice(0, MAX_NAME)
  const at = material.sentences.find(({ id }) => id === sentence)
  const old = at?.speaker
  if (!next || !at || !old || old === next) return material
  return {
    ...material,
    sentences: material.sentences.map((item) =>
      item.speaker === old && (!isLetter(old) || item.part === at.part) ? { ...item, speaker: next } : item,
    ),
  }
}
