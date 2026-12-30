import { AiError } from '@/lib/ai/errors'

export interface Usage {
  total_input_tokens?: number
  total_output_tokens?: number
  total_thought_tokens?: number
}

export interface StreamEvent {
  event_type?: string
  delta?: { type?: string; text?: string }
  interaction?: { status?: string; usage?: Usage }
  error?: { kind?: string; code?: string; message?: string }
}

/** 한 줄씩 오는 답(SSE)을 이벤트로 읽는다. 서버는 Gemini의 답을, 브라우저는 우리 서버의 답을 읽는다. */
export async function* readEvents(stream: ReadableStream<Uint8Array>): AsyncGenerator<StreamEvent> {
  const reader = stream.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  try {
    for (;;) {
      const { done, value } = await reader.read()
      buffer += done ? `${decoder.decode()}\n` : decoder.decode(value, { stream: true })
      const lines = buffer.split(/\r?\n/)
      buffer = lines.pop() ?? ''
      for (const line of lines) {
        if (!line.startsWith('data:')) continue
        const data = line.slice(5).trim()
        if (!data || data === '[DONE]') continue
        try {
          yield JSON.parse(data) as StreamEvent
        } catch (error) {
          if (error instanceof SyntaxError) throw new AiError('format', '답의 조각을 읽을 수 없어요.')
          throw error
        }
      }
      if (done) return
    }
  } finally {
    void reader.cancel().catch(() => {})
  }
}
