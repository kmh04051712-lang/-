import { MARGIN, spokenEnd, splitAtEdges, type DialogueSentence } from '@/lib/domain/cuts'
import { partSentences } from '@/lib/domain/picking'
import type { ReadRange } from '@/lib/domain/transcript'
import type { CarriedSentence, MaterialFile, MaterialPart, MaterialSentence } from '@/lib/domain/types'
import { isNamed, labelSpeakers, speakersIn } from '@/lib/domain/speakers'
import { batchPhase } from '@/lib/domain/story'
import { formatTime, parseTime } from '@/lib/time'

/** 한 부분의 최대 길이 (V1) */
export const MAX_PART_SECONDS = 10 * 60
/** 나눌 곳을 찾으려고 10분 뒤로 더 읽는 시간 */
const AHEAD = 60
/** 이음매의 첫 문장이 잘리지 않게 앞으로 더 읽는 시간 */
const LEAD = 5
/** 이보다 짧은 부분은 만들지 않는다. */
const MIN_PART = 60
/** 이음매를 맞추려고 다음 부분에 넘기는 문장 수 */
const CARRIED = 5
/** 저작권을 이유로 이만큼 막히면 더 시도하지 않는다 (D26). */
export const MAX_COPYRIGHT_BLOCKS = 3
const ENDS = /[.!?…]["'”’)\]]*$/

const seconds = (time: string | undefined) => parseTime(time ?? '') ?? 0

/** 문장 하나가 온전한지. AI가 경계에서 잘린 문장도 잘 들렸다고 답할 때가 있어 코드로 한 번 더 본다 (X3). */
export const isWholeSentence = (text: string): boolean => !/^["'“‘(]*[a-z]/.test(text) && ENDS.test(text.trim())

interface Place {
  part: MaterialPart
  index: number
  from: number
  /** 내가 정한 구간의 끝까지 읽는 부분인지 */
  last: boolean
  /** 뒤에 이미 읽은 부분이 있으면 그 부분 (실패한 가운데 부분을 다시 읽을 때) */
  next: MaterialPart | undefined
}

function placeOf({ parts, range }: MaterialFile, no: string): Place {
  const index = parts.findIndex((part) => part.no === no)
  if (index < 0 || !range) throw new Error(`부분 ${no}을 찾을 수 없어요.`)
  const part = parts[index]
  const next = parts[index + 1]?.status === 'waiting' ? undefined : parts[index + 1]
  const from = seconds(part.from)
  return { part, index, from, next, last: !next && seconds(range.to) - from <= MAX_PART_SECONDS }
}

/** 이 부분을 받아쓸 때 실제로 읽을 구간. 처음과 마지막은 끊긴 대화를 찾으려고 1분씩 더 읽는다 (V4). */
export function partReadRange(material: MaterialFile, no: string): ReadRange {
  const { index, from, last, next } = placeOf(material, no)
  return {
    from: Math.max(0, from - (index === 0 ? MARGIN : LEAD)),
    to: last
      ? seconds(material.range?.to) + MARGIN
      : next
        ? seconds(next.from) + AHEAD / 2
        : from + MAX_PART_SECONDS + AHEAD,
  }
}

const words = (text: string) => text.toLowerCase().match(/[a-z0-9']+/g) ?? []

/** 두 문장에 함께 있는 낱말의 비율. "Yeah." 같은 짧은 말은 어디에나 있어 0으로 본다. */
function likeness(a: string, b: string): number {
  const [left, right] = [words(a), words(b)]
  if (left.length < 3 || right.length < 3) return 0
  const pool = [...right]
  let shared = 0
  for (const word of left) {
    const at = pool.indexOf(word)
    if (at >= 0) {
      shared += 1
      pool.splice(at, 1)
    }
  }
  return (2 * shared) / (left.length + right.length)
}

const SAME = 0.75

/** 두 번 받아쓴 같은 문장인지 */
export const sameSentence = (a: string, b: string): boolean => likeness(a, b) >= SAME

/** 앞뒤 20초 안에서 가장 닮은 문장의 번호. 없으면 -1 */
function findSame(sentences: { text: string; time: number }[], text: string, time: number): number {
  let best = -1
  let score = 0
  for (const [index, item] of sentences.entries()) {
    const away = Math.abs(item.time - time)
    if (away > 20) continue
    const same = likeness(item.text, text)
    // 똑같이 닮았으면 시간이 가까운 쪽이다.
    const value = same - away / 1000
    if (same >= SAME && value > score) {
      best = index
      score = value
    }
  }
  return best
}

/**
 * 앞 부분을 읽을 때 넘겨받은 문장과 맞춰, 빠지거나 겹치지 않게 잇는다 (V1).
 * 시간은 두 번 읽으면 몇 초씩 어긋나므로 글을 먼저 보고, 맞는 문장이 없을 때만 시간을 쓴다.
 */
export function joinCarried(carried: CarriedSentence[], heard: DialogueSentence[], from: number): DialogueSentence[] {
  for (const [order, { text, time }] of carried.entries()) {
    const at = findSame(heard, text, seconds(time))
    if (at < 0) continue
    const { dialogue, topic } = heard[at]
    const missed = carried.slice(0, order).map((item) => ({
      id: 0, text: item.text, clear: item.clear, time: seconds(item.time), dialogue, topic,
      // 이름을 모르는 화자의 A, B는 다시 읽으면 다른 사람일 수 있다.
      ...(isNamed(item.speaker) ? { speaker: item.speaker } : {}),
    }))
    return [...missed, ...heard.slice(at)]
  }
  return heard.filter(({ time }) => time >= from - 1)
}

/** 넘겨받은 문장이 없으면, 앞 부분의 마지막 문장까지를 뺀다. 짧은 말도 글이 같으면 같은 문장이다. */
function afterPrevious(heard: DialogueSentence[], previous: MaterialSentence[], from: number): DialogueSentence[] {
  const same = (a: string, b: string) => words(a).join(' ') === words(b).join(' ') || sameSentence(a, b)
  const known = heard.findLastIndex((item) =>
    previous.slice(-3).some(({ text, time }) => Math.abs(item.time - seconds(time)) <= 10 && same(item.text, text)),
  )
  return heard.slice(known + 1).filter(({ time }) => time >= from - 1)
}

/** 부분의 문장만 남긴다. 처음 부분은 앞에 더 읽은 것도 끊긴 대화를 찾는 데 쓴다. */
function ownSentences(material: MaterialFile, no: string, heard: DialogueSentence[]): DialogueSentence[] {
  const { part, index, from } = placeOf(material, no)
  if (index === 0) return heard
  if (part.carried?.length) return joinCarried(part.carried, heard, from)
  return afterPrevious(heard, partSentences(material, material.parts[index - 1].no), from)
}

/**
 * AI가 부분의 앞머리를 건너뛰었는지 (D25). 앞 부분을 읽을 때 여기에 말이 있는 것을 이미 들었는데,
 * 이번에는 한참 뒤부터 받아썼으면 그 사이가 빠진 것이다.
 */
export function skipsOpening(material: MaterialFile, no: string, heard: DialogueSentence[]): boolean {
  const { part, from } = placeOf(material, no)
  if (!part.carried?.length) return false
  const own = ownSentences(material, no, heard)
  const known = part.carried.length
  const gap = own.slice(0, known + 1).some(({ time }, order) => time - (own[order - 1]?.time ?? from) > MIN_PART)
  return own.length === 0 || gap
}

/**
 * 10분을 넘지 않는 마지막 대화 경계의 문장 번호. 없으면 10분에 가장 가까운 문장의 시작이다 (V1).
 * 10분 뒤에 말이 없으면 나눌 것이 없어 null이다.
 */
export function splitPoint(sentences: DialogueSentence[], from: number): { at: number; by: 'topic' | 'sentence' } | null {
  const limit = from + MAX_PART_SECONDS
  const beyond = sentences.findIndex(({ time }) => time > limit)
  if (beyond < 0) return null
  for (let at = beyond; at > 0; at -= 1) {
    const { time, dialogue } = sentences[at]
    if (time > limit) continue
    if (time < from + MIN_PART) break
    if (dialogue !== sentences[at - 1].dialogue) return { at, by: 'topic' }
  }
  const at = sentences.findLastIndex(({ time }) => time <= limit)
  return { at: at > 0 && sentences[at].time >= from + MIN_PART ? at : beyond, by: 'sentence' }
}

/** 문장 끝에서 나뉜 긴 대화는 2-1, 2-2로 적는다. */
function numbers(no: string, by: 'topic' | 'sentence'): { no: string; next: string } {
  const [major, minor] = no.split('-').map(Number)
  if (by === 'topic') return { no, next: String(major + 1) }
  return { no: minor ? no : `${major}-1`, next: `${major}-${(minor || 1) + 1}` }
}

const nextNumber = (no: string) => String(Number(no.split('-')[0]) + 1)

/** 이미 읽은 다음 부분이 시작하는 문장의 번호. 글로 못 찾으면 시간으로 가른다. */
function startOfNext(list: DialogueSentence[], following: MaterialSentence[], from: number): number {
  for (const [order, { text, time }] of following.slice(0, CARRIED).entries()) {
    const at = findSame(list, text, seconds(time))
    if (at >= 0) return Math.max(0, at - order)
  }
  return list.findIndex(({ time }) => time >= from)
}

/** 받아쓴 것을 그 부분에 넣고, 남은 구간이 있으면 다음에 읽을 부분을 만든다. 다른 부분은 바꾸지 않는다 (V2). */
export function addTranscript(material: MaterialFile, no: string, heard: DialogueSentence[]): MaterialFile {
  const place = placeOf(material, no)
  const { part, index, from, next } = place
  const { from: start, to: end } = material.range ?? { from: '0:00', to: '0:00' }
  const read = partReadRange(material, no)
  const list = ownSentences(material, no, heard)
  if (list.length === 0) return skipSilence(material, no)
  const heardUntil = spokenEnd(list[list.length - 1])
  // 끝까지 읽었는데 한참 앞에서 멈췄으면, 정말 말이 없는지 거기서부터 한 번 더 읽는다.
  const last = place.last && (index === 0 || heardUntil >= seconds(end) - MIN_PART)

  // 이미 읽은 다음 부분의 첫 문장부터는 그 부분의 것이다.
  const taken = next ? startOfNext(list, partSentences(material, next.no), seconds(next.from)) : -1
  const split = last || next ? null : splitPoint(list, from)
  const count = split ? split.at : taken >= 0 ? taken : list.length
  const here = list.slice(0, count)
  const rest = split ? list.slice(count) : []

  const { skips, cuts } = splitAtEdges(
    list,
    { from: index === 0 ? seconds(start) : 0, to: last ? seconds(end) : Infinity },
    { from: index === 0 ? read.from : 0, to: read.to },
  )

  const label = split ? numbers(no, split.by) : { no, next: nextNumber(no) }
  const until = last
    ? seconds(end)
    : next
      ? seconds(next.from)
      : split
        ? rest[0].time
        : heardUntil >= from + MIN_PART
          ? Math.min(from + MAX_PART_SECONDS, heardUntil)
          : from + MAX_PART_SECONDS
  const long = !last || index > 0
  const firstId = Math.max(0, ...material.sentences.map(({ id }) => id)) + 1
  const speakers = labelSpeakers(here.map(({ speaker }) => speaker), speakersIn(material.sentences))
  const added: MaterialSentence[] = here.map(({ text, clear, time }, order) => ({
    id: firstId + order,
    ...(long ? { part: label.no } : {}),
    text,
    ...(speakers[order] ? { speaker: speakers[order] } : {}),
    clear: clear && isWholeSentence(text),
    ...(skips[order] ? { skip: skips[order] } : {}),
    time: formatTime(time),
  }))
  const done: MaterialPart = {
    no: label.no,
    from: part.from,
    to: formatTime(last || next || split ? until : heardUntil),
    topic: here[Math.max(0, skips.slice(0, count).indexOf(null))].topic,
    ...(split ? { splitBy: split.by } : last ? { splitBy: 'range' as const } : {}),
    // 끊긴 대화를 빼니 남는 것이 없으면 뽑을 것도 없다.
    status: added.some(({ skip }) => !skip) ? 'transcribed' : 'done',
  }
  const waiting: MaterialPart[] =
    last || next || until >= seconds(end)
      ? []
      : [
          {
            no: label.next,
            from: formatTime(until),
            status: 'waiting',
            ...(rest.length > 0
              ? {
                  carried: rest
                    .slice(0, CARRIED)
                    .map(({ text, speaker, time, clear }) => ({
                      text, time: formatTime(time), clear, ...(speaker ? { speaker } : {}),
                    })),
                }
              : {}),
          },
        ]
  const parts = [...material.parts.slice(0, index), done, ...waiting, ...(next ? material.parts.slice(index + 1) : [])]
  const before = parts.slice(0, index).flatMap((item) => partSentences(material, item.no))
  const after = next ? material.parts.slice(index + 1).flatMap((item) => partSentences(material, item.no)) : []
  return {
    ...material,
    read: {
      from: index === 0 ? formatTime(read.from) : (material.read?.from ?? start),
      to: next ? (material.read?.to ?? end) : formatTime(read.to),
    },
    parts,
    cuts: [...(material.cuts ?? []), ...cuts],
    sentences: [...before, ...added, ...after],
  }
}

/** 말이 없는 곳은 부분으로 만들지 않고 넘어간다. */
export function skipSilence(material: MaterialFile, no: string): MaterialFile {
  const { index, from, last, next } = placeOf(material, no)
  if (last) return dropUnread(material)
  if (next) return { ...material, parts: material.parts.filter((part) => part.no !== no) }
  const waiting: MaterialPart = { no, from: formatTime(from + MAX_PART_SECONDS), status: 'waiting' }
  return { ...material, parts: [...material.parts.slice(0, index), waiting] }
}

/** 영상이 내가 정한 끝보다 먼저 끝났다. 읽을 것이 더 없다. */
export function dropUnread(material: MaterialFile): MaterialFile {
  const read = material.parts.filter(({ status }) => status !== 'waiting')
  return {
    ...material,
    parts: read.map((part, index) => (index === read.length - 1 ? { ...part, splitBy: part.splitBy ?? 'range' } : part)),
  }
}

/** 처음부터 빠짐없이 분석한 데가 영상의 몇 분까지인지. 저작권으로 막힌 부분의 안내에 쓴다 (D26). */
export function analyzedMinutes({ parts }: MaterialFile): number {
  const next = parts.find(({ status }) => status !== 'done')
  return Math.floor((parseTime(next?.from ?? parts.at(-1)?.to ?? '') ?? 0) / 60)
}

export const countCopyrightBlock = (material: MaterialFile, no: string): MaterialFile => ({
  ...material,
  parts: material.parts.map((part) =>
    part.no === no ? { ...part, copyrightBlocks: (part.copyrightBlocks ?? 0) + 1 } : part,
  ),
})

/** 이 부분만 받아쓰지 못했다. 표시해 두고 10분 뒤부터 이어 간다 (V2). */
export function markFailed(material: MaterialFile, no: string): MaterialFile {
  const { part, index, from, last, next } = placeOf(material, no)
  if (next) return material
  const to = last ? seconds(material.range?.to) : from + MAX_PART_SECONDS
  const failed: MaterialPart = { ...part, to: formatTime(to), status: 'failed' }
  return {
    ...material,
    parts: [
      ...material.parts.slice(0, index),
      failed,
      ...(last ? [] : [{ no: nextNumber(no), from: formatTime(to), status: 'waiting' as const }]),
    ],
  }
}

/** 남은 일이 있는지. 실패한 부분은 따로 다시 시도한다. */
export const hasUnfinished = ({ parts }: MaterialFile): boolean =>
  parts.length > 1 && parts.some(({ status }) => status === 'waiting' || status === 'transcribed')

/** 화면 2에서 여는 부분. 고르다 멈춘 곳, 없으면 처음 끝난 곳이다. */
export function defaultPart(material: MaterialFile): MaterialPart | undefined {
  const { parts, batches } = material
  const phases = batches.map((batch) => ({ part: batch.part, phase: batchPhase(material, batch) }))
  // 풀던 이야기가 있으면 그 부분부터 잇는다.
  const stopped =
    phases.find(({ phase }) => phase === 'story') ??
    phases.find(({ phase }) => phase === 'pick') ??
    phases.find(({ phase }) => phase === 'ready')
  return (
    parts.find(({ no }) => no === stopped?.part) ??
    parts.findLast(({ no }) => batches.some(({ part, items }) => part === no && items.length > 0)) ??
    parts[0]
  )
}

