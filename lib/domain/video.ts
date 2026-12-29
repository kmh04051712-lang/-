import { formatTime } from '@/lib/time'
import { readRange, splitAtEdges, type DialogueSentence } from '@/lib/domain/cuts'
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
/** 한 부분의 길이. 스프린트 6에서 긴 영상을 나누기 전까지는 여기까지만 받는다. */
export const MAX_PART_SECONDS = 10 * 60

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
  if (to - from > MAX_PART_SECONDS) return range('10분이 넘는 영상은 아직 준비 중이에요. 10분 이하로 정해 주세요.')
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
 * 말이 끊긴 표시(—)로 끝나거나 대화가 바뀌면 잇지 않는다.
 */
export function joinFragments(transcript: Transcript): DialogueSentence[] {
  const joined: DialogueSentence[] = []
  for (const [dialogue, { topic, sentences }] of transcript.dialogues.entries()) {
    let open: DialogueSentence | null = null
    for (const sentence of sentences) {
      if (open && `${open.text} ${sentence.text}`.split(/\s+/).length <= MAX_JOINED_WORDS) {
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

/** 문장 하나가 온전한지. AI가 경계에서 잘린 문장도 잘 들렸다고 답할 때가 있어 코드로 한 번 더 본다 (X3). */
export const isWholeSentence = (text: string): boolean =>
  !/^["'“‘(]*[a-z]/.test(text) && ENDS.test(text.trim())

/**
 * 받아쓴 것을 자료로 바꾼다. 시간은 원본 영상 기준이다. transcript는 readRange만큼 읽은 것이다.
 * 구간 밖과 끊긴 대화의 문장은 표시만 해 두고 남긴다. 그래야 다시 받아쓰지 않고 포함할 수 있다 (V6).
 * 시간의 절반 넘게 구간 밖이면 다른 내용을 지어낸 것일 수 있어 null을 돌려준다.
 */
export function videoMaterial(
  { videoId, ...range }: VideoInput,
  transcript: Transcript,
  addedAt: DateString,
): MaterialFile | null {
  const read = readRange(range)
  const base = detectTimeBase(allSentences(transcript).map(({ time }) => time), read) ?? 'original'
  const sentences = joinFragments(transcript)
  const times = sentences.map(({ time }) => Math.floor(toVideoTime(time, base, read)))
  if (countOddTimes(times, read).outside > sentences.length / 2) return null

  const { skips, cuts } = splitAtEdges(
    sentences.map((sentence, index) => ({ ...sentence, time: times[index] })),
    range,
    read,
  )
  const { topic } = sentences[Math.max(0, skips.indexOf(null))]
  const span = { from: formatTime(range.from), to: formatTime(range.to) }
  return {
    version: FILE_VERSION,
    source: { kind: 'video', title: topic, addedAt, url: videoUrl(videoId) },
    range: span,
    read: { from: formatTime(read.from), to: formatTime(read.to) },
    parts: [{ no: '1', ...span, topic, splitBy: 'range', status: 'transcribed' }],
    cuts,
    sentences: sentences.map(({ id, text, clear }, index) => ({
      id,
      text,
      clear: clear && isWholeSentence(text),
      ...(skips[index] ? { skip: skips[index] } : {}),
      time: formatTime(times[index]),
    })),
    expressions: [],
    batches: [],
    stories: [],
  }
}

/** 유튜브의 그 장면을 여는 주소. 파일을 고쳐 다른 주소가 들어 있어도 유튜브로만 간다. */
export function sceneUrl(url: string | undefined, time: string | undefined): string | null {
  const videoId = url ? parseVideoId(url) : null
  const seconds = time ? parseSpokenTime(time) : null
  return videoId && seconds !== null ? videoUrl(videoId, seconds) : null
}
