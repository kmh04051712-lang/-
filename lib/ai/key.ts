import { AiError, classifyError } from '@/lib/ai/errors'

/** 모델 목록을 조회해 키가 맞는지 본다 (S2). 틀리면 AiError를 던진다. */
export async function checkApiKey(apiKey: string, fetchImpl: typeof fetch = fetch): Promise<void> {
  let response: Response
  try {
    response = await fetchImpl('https://generativelanguage.googleapis.com/v1beta/models?pageSize=1', {
      headers: { 'x-goog-api-key': apiKey },
    })
  } catch (error) {
    // 헤더에 넣을 수 없는 글자(한글 등)가 있어도 TypeError가 난다.
    if (/[^\x21-\x7e]/.test(apiKey)) throw new AiError('key', '키에 쓸 수 없는 글자가 있어요.')
    throw new AiError('offline', String(error))
  }
  if (!response.ok) throw classifyError(response.status, await response.json().catch(() => null))
}
