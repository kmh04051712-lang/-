import { formatTime } from '@/lib/time'
import { readRange, type DialogueSentence } from '@/lib/domain/cuts'
import { addTranscript, isWholeSentence, MAX_PART_SECONDS } from '@/lib/domain/parts'
import {
  allSentences,
  countOddTimes,
  detectTimeBase,
  parseSpokenTime,
  toVideoTime,
  type ReadRange,
  type Transcript,
} from '@/lib/domain/transcript'
import { FILE_VERSION, type DateString, type MaterialFile } from '@/lib/domain/types'
import { parseVideoId, videoUrl } from '@/lib/domain/youtube'

/** 한 번에 넣을 수 있는 길이 (I2) */
export const MAX_VIDEO_SECONDS = 60 * 60
export { isWholeSentence, MAX_PART_SECONDS }

export interface VideoInput extends ReadRange {
  videoId: string
}

export type VideoForm = { ok: true; input: VideoInput } | { ok: false; at: 'link' | 'range'; reason: string | null }

/** 넣은 링크와 시간을 본다. reason이 null이면 아직 비어 있는 것이다. */
export function readVideoForm(link: string, start: string, end: string): VideoForm {
  const [from, to] = [start, end].map(parseSpokenTime)
  const range = (reason: string): VideoForm => ({ ok: false, at: 'range', reason })
  if (from === null || to === null) return range('시간은 3:00처럼 분:초로 적어 주세요.')
  if (to <= from) return range('끝이 시작보다 늦어야 해요.')
  if (to - from > MAX_VIDEO_SECONDS) return range('한 번에 60분까지예요.')
  if (!link.trim()) return { ok: false, at: 'link', reason: null }
  const videoId = parseVideoId(link)
  if (!videoId) return { ok: false, at: 'link', reason: '유튜브 영상 링크가 아니에요. 주소를 확인해 주세요.' }
  return { ok: true, input: { videoId, from: Math.floor(from), to: Math.floor(to) } }
}

const ENDS = /[.!?…]["'”’)\]]*$/
/** 이보다 길어지면 문장부호가 없는 받아쓰기로 보고 더 잇지 않는다. */
const MAX_JOINED_WORDS = 80
/** 말이 이만큼(초) 비면 건너뛴 곳일 수 있다 (D23). */
const GAP = 60

/**
 * AI가 자막처럼 잘게 끊은 조각을 문장으로 잇는다. 시간은 첫 조각의 것이다.
 * 말이 끊긴 표시(—)로 끝나거나 대화나 화자가 바뀌면 잇지 않는다.
 */
export function joinFragments(transcript: Transcript): DialogueSentence[] {
  const joined: DialogueSentence[] = []
  for (const [dialogue, { topic, sentences }] of transcript.dialogues.entries()) {
    let open: DialogueSentence | null = null
    for (const sentence of sentences) {
      if (open && open.speaker === sentence.speaker && `${open.text} ${sentence.text}`.split(/\s+/).length <= MAX_JOINED_WORDS) {
        open.text = `${open.text} ${sentence.text}`
        open.clear &&= sentence.clear
      } else {
        open = { ...sentence, dialogue, topic }
        joined.push(open)
      }
      if (ENDS.test(open.text) || /[—–-]$/.test(open.text)) open = null
    }
  }
  return joined.map((sentence, index) => ({ ...sentence, id: index + 1 }))
}

/** 받아쓴 처음과 끝 사이의 3분의 1 넘게 비어 있는지. 시간은 초 */
export function skipsTooMuch(times: number[]): boolean {
  const empty = times.slice(1).reduce((sum, time, index) => sum + (time - times[index] > GAP ? time - times[index] : 0), 0)
  return times.length > 1 && empty > (times[times.length - 1] - times[0]) / 3
}

/**
 * 받아쓴 것을 원본 영상 기준의 시간(초)이 붙은 문장으로 바꾼다. read는 실제로 읽은 구간이다.
 * 시간의 절반 넘게 구간 밖이면 다른 내용을 지어낸 것일 수 있어 null을 돌려준다.
 */
export function heardSentences(transcript: Transcript, read: ReadRange): DialogueSentence[] | null {
  const base = detectTimeBase(allSentences(transcript).map(({ time }) => time), read) ?? 'original'
  const sentences = joinFragments(transcript).map((sentence) => ({
    ...sentence,
    time: Math.floor(toVideoTime(sentence.time, base, read)),
  }))
  const { outside } = countOddTimes(sentences.map(({ time }) => time), read)
  return outside > sentences.length / 2 ? null : sentences
}

/** 첫 부분을 읽을 구간. 10분이 넘으면 뒤는 나중에 읽는다. */
export const firstReadRange = (range: ReadRange): ReadRange =>
  range.to - range.from <= MAX_PART_SECONDS
    ? readRange(range)
    : { from: readRange(range).from, to: range.from + MAX_PART_SECONDS + 60 }

/**
 * 첫 부분을 받아쓴 것을 새 자료로 바꾼다. transcript는 firstReadRange만큼 읽은 것이다.
 * 구간 밖과 끊긴 대화의 문장은 표시만 해 두고 남긴다. 그래야 다시 받아쓰지 않고 포함할 수 있다 (V6).
 */
export function videoMaterial(
  { videoId, ...range }: VideoInput,
  transcript: Transcript,
  addedAt: DateString,
): MaterialFile | null {
  const heard = heardSentences(transcript, firstReadRange(range))
  if (!heard) return null
  const from = formatTime(range.from)
  const material = addTranscript(
    {
      version: FILE_VERSION,
      source: { kind: 'video', title: '', addedAt, url: videoUrl(videoId) },
      range: { from, to: formatTime(range.to) },
      parts: [{ no: '1', from, status: 'waiting' }],
      sentences: [],
      expressions: [],
      batches: [],
      stories: [],
    },
    '1',
    heard,
  )
  return { ...material, source: { ...material.source, title: material.parts[0].topic ?? '' } }
}

/** 유튜브의 그 장면을 여는 주소. 파일을 고쳐 다른 주소가 들어 있어도 유튜브로만 간다. */
export function sceneUrl(url: string | undefined, time: string | undefined): string | null {
  const videoId = url ? parseVideoId(url) : null
  const seconds = time ? parseSpokenTime(time) : null
  return videoId && seconds !== null ? videoUrl(videoId, seconds) : null
}
