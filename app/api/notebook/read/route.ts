import { readFiles } from '@/lib/server/handlers'
import { serverParts } from '@/lib/server/parts'

export const POST = (request: Request) => readFiles(serverParts(request), request)
