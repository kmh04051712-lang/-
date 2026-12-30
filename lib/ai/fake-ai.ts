import { answerAi } from '@/lib/server/ai'

/**
 * 자동 시험에서 쓴다. 브라우저의 요청이 진짜 서버 규칙을 거쳐 가짜 Google(google)로 간다.
 * google이 받는 것과 돌려주는 것은 Gemini의 형식 그대로다.
 */
export const throughServer = (google: unknown): typeof fetch => (url, init) =>
  answerAi(
    {
      visitor: async () => ({ kind: 'owner', userId: 'me', loginId: 'me' }),
      take: async () => true,
      apiKey: () => 'k',
      fetchImpl: google as typeof fetch,
    },
    new Request(`http://localhost${String(url)}`, init),
  )
