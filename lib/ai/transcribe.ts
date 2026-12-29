import { AiError } from '@/lib/ai/errors'
import { askGemini, type GeminiOptions, type Usage } from '@/lib/ai/gemini'
import { parseTranscript, type Transcript } from '@/lib/domain/transcript'
import { videoUrl } from '@/lib/domain/youtube'

export interface TranscribeInput {
  model: string
  videoId: string
  /** 초. 원본 영상 기준 */
  from: number
  to: number
}

const PROMPT = `Transcribe all the English speech in this video, from the first word to the last.

Rules:
- Write exactly what is said, in order. Do not summarize, skip, correct, or translate.
- Keep going until the end of the clip. Never jump ahead or leave out a stretch of speech.
- One item is one complete grammatical sentence, from its first word to its final period, question mark, or exclamation point, even if it is 40 words long or the speaker pauses. Never split a sentence into caption-sized pieces.
- Listen to the audio. Do not copy on-screen captions, and do not transcribe song lyrics or background music.
- "time" is when the sentence starts, as MM:SS, taken from the video's timestamps.
- "clear" is false if any word is hard to hear, is a guess, or if the sentence is cut off. Otherwise it is true. Never invent words to fill a gap.
- Group consecutive sentences about the same subject into one dialogue.
- Decide "opens" for every sentence. If the sentence opens a new exchange, write a short Korean title for that exchange, 20 characters or fewer. Otherwise write "". These open a new exchange: the host's or interviewer's next question, or the remark that leads into it, even if it follows up on the last answer; in a talk by one person, the first sentence of the next story, example or argument. These do not: any sentence inside an answer or a story, a short reaction such as "Yeah", or a quick clarifying question. An exchange usually lasts 20 seconds to 2 minutes, so a clip of several minutes has several.
- "speaker" is who says the sentence, judged by the voice and by who answers whom. Use the person's real name if it is spoken, shown on screen, or given in the video ("Chris", not "Host"). If you cannot tell the name, use "A" for the first unnamed voice, "B" for the second, and so on. Always write the same person the same way. Start a new item whenever the speaker changes, even for a short reply such as "Yeah.".
- "topic" is a short Korean title for the dialogue, 20 characters or fewer.`

const SCHEMA = {
  type: 'object',
  properties: {
    dialogues: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          topic: { type: 'string', description: 'Short title in Korean' },
          sentences: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                time: { type: 'string', description: 'Start time as MM:SS' },
                speaker: { type: 'string', description: 'Name, or A, B, C' },
                text: { type: 'string', description: 'The sentence in English, verbatim' },
                clear: { type: 'boolean', description: 'False if hard to hear or cut off' },
                opens: { type: 'string', description: 'Korean title if this sentence opens a new exchange, otherwise empty' },
              },
              required: ['time', 'speaker', 'text', 'clear', 'opens'],
            },
          },
        },
        required: ['topic', 'sentences'],
      },
    },
  },
  required: ['dialogues'],
}

export function transcribeRequest({ model, videoId, from, to }: TranscribeInput) {
  return {
    model,
    input: [
      {
        type: 'video',
        uri: videoUrl(videoId),
        processing: { type: 'static', start_offset: `${from}s`, end_offset: `${to}s` },
      },
      { type: 'text', text: PROMPT },
    ],
    response_format: { type: 'text', mime_type: 'application/json', schema: SCHEMA },
    generation_config: { max_output_tokens: 65_536 },
  }
}

export function transcribe(input: TranscribeInput, options: GeminiOptions): Promise<{ text: string; usage: Usage }> {
  return askGemini(transcribeRequest(input), options)
}

/** 받아쓰고 형식까지 검사한다. 온전하지 않은 답은 쓰지 않는다. */
export async function readTranscript(input: TranscribeInput, options: GeminiOptions): Promise<Transcript> {
  const { text } = await transcribe(input, options)
  const parsed = parseTranscript(text)
  if (parsed.ok) return parsed.transcript
  if (/^\s*\{\s*"dialogues"\s*:\s*\[\s*\]\s*\}\s*$/.test(text)) throw new AiError('silent', parsed.reason)
  throw new AiError('format', parsed.reason)
}
