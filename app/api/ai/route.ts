import { answerAi } from '@/lib/server/ai'
import { aiParts } from '@/lib/server/parts'

/** 10분 영상은 몇 분씩 걸린다. */
export const maxDuration = 300

export const POST = (request: Request) => answerAi(aiParts(request), request)
