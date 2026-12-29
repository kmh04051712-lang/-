/** AI가 준 받아쓰기를 검사해 정리한 것. 시간은 초이고 AI가 답한 값 그대로다. */
export interface TranscriptSentence {
  id: number
  time: number
  text: string
  clear: boolean
  /** AI가 답한 그대로의 화자 */
  speaker?: string
}

export interface TranscriptDialogue {
  topic: string
  sentences: TranscriptSentence[]
}

export interface Transcript {
  dialogues: TranscriptDialogue[]
}

export type ParsedTranscript = { ok: true; transcript: Transcript } | { ok: false; reason: string }

/** "04:05", "1:02:03", "4:05.5"를 초로 바꾼다. */
export function parseSpokenTime(value: string): number | null {
  const match = value.trim().match(/^(?:(\d{1,2}):)?(\d{1,3}):([0-5]\d(?:\.\d+)?)$/)
  if (!match) return null
  const [, hours, minutes, seconds] = match
  if (hours !== undefined && Number(minutes) > 59) return null
  return Number(hours ?? 0) * 3600 + Number(minutes) * 60 + Number(seconds)
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

/**
 * AI의 답이 약속한 형식인지 본다. 하나라도 어긋나면 전체를 받지 않는다.
 * AI는 대화를 주제로 크게 묶는 버릇이 있어, 문장마다 답한 opens(새로 시작한 이야기의 제목)에서 한 번 더 나눈다 (D24).
 */
export function parseTranscript(text: string): ParsedTranscript {
  const fail = (reason: string): ParsedTranscript => ({ ok: false, reason })

  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    return fail('JSON이 아니거나 중간에 잘렸어요.')
  }
  if (!isRecord(data) || !Array.isArray(data.dialogues)) return fail('dialogues 목록이 없어요.')

  const dialogues: TranscriptDialogue[] = []
  let id = 0
  for (const [index, dialogue] of data.dialogues.entries()) {
    const where = `대화 ${index + 1}`
    if (!isRecord(dialogue)) return fail(`${where}의 형식이 달라요.`)
    if (typeof dialogue.topic !== 'string' || !dialogue.topic.trim()) return fail(`${where}에 주제가 없어요.`)
    if (!Array.isArray(dialogue.sentences) || dialogue.sentences.length === 0) return fail(`${where}에 문장이 없어요.`)

    let topic = dialogue.topic.trim()
    let sentences: TranscriptSentence[] = []
    for (const [order, sentence] of dialogue.sentences.entries()) {
      const at = `${where}의 문장 ${order + 1}`
      if (!isRecord(sentence)) return fail(`${at}의 형식이 달라요.`)
      if (typeof sentence.text !== 'string' || !sentence.text.trim()) return fail(`${at}에 내용이 없어요.`)
      if (typeof sentence.clear !== 'boolean') return fail(`${at}에 잘 들렸는지 표시가 없어요.`)
      const time = typeof sentence.time === 'string' ? parseSpokenTime(sentence.time) : null
      if (time === null) return fail(`${at}의 시간을 읽을 수 없어요.`)
      const opens = typeof sentence.opens === 'string' ? sentence.opens.trim() : ''
      if (opens && sentences.length === 0) topic = opens
      // 문장이 끝나지 않은 곳에서는 나누지 않는다.
      else if (opens && /[.!?…—–-]["'”’)\]]*$/.test(sentences[sentences.length - 1].text)) {
        dialogues.push({ topic, sentences })
        topic = opens
        sentences = []
      }
      id += 1
      const speaker = typeof sentence.speaker === 'string' ? sentence.speaker.trim() : ''
      sentences.push({ id, time, text: sentence.text.trim(), clear: sentence.clear, ...(speaker ? { speaker } : {}) })
    }
    dialogues.push({ topic, sentences })
  }
  if (id === 0) return fail('받아쓴 문장이 없어요.')
  return { ok: true, transcript: { dialogues } }
}

export const allSentences = (transcript: Transcript): TranscriptSentence[] =>
  transcript.dialogues.flatMap((dialogue) => dialogue.sentences)

/** original: 원본 영상 기준, clip: 잘라 낸 구간의 처음이 0:00 */
export type TimeBase = 'original' | 'clip'

export interface ReadRange {
  from: number
  to: number
}

const SLACK = 5

/**
 * AI가 답한 시간의 기준을 짐작한다. 두 기준에 들어맞는 문장 수를 비교한다.
 * 구간이 0:00에서 시작하면 둘이 같아 original이고, 가릴 수 없으면 null이다.
 */
export function detectTimeBase(times: number[], range: ReadRange): TimeBase | null {
  if (range.from === 0) return 'original'
  const inside = (from: number, to: number) =>
    times.filter((time) => time >= from - SLACK && time <= to + SLACK).length
  const original = inside(range.from, range.to)
  const clip = inside(0, range.to - range.from)
  if (original === clip) return null
  return original > clip ? 'original' : 'clip'
}

export function toVideoTime(time: number, base: TimeBase, range: ReadRange): number {
  return base === 'clip' ? time + range.from : time
}

/** 구간 밖이거나 앞 문장보다 이른 시간의 수. 시간을 믿어도 되는지 보는 데 쓴다. */
export function countOddTimes(videoTimes: number[], range: ReadRange): { outside: number; backward: number } {
  return {
    outside: videoTimes.filter((time) => time < range.from - SLACK || time > range.to + SLACK).length,
    backward: videoTimes.filter((time, index) => index > 0 && time < videoTimes[index - 1]).length,
  }
}

/** 처음부터 끝까지 고르게 count개를 고른다. */
export function pickEvenly<T>(items: T[], count: number): T[] {
  if (items.length <= count) return items
  return Array.from({ length: count }, (_, index) => items[Math.floor(((index + 0.5) * items.length) / count)])
}
