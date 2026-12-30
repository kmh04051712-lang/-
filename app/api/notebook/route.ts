import { getIndex, saveFiles } from '@/lib/server/handlers'
import { serverParts } from '@/lib/server/parts'

export const GET = (request: Request) => getIndex(serverParts(request), request)
export const PUT = (request: Request) => saveFiles(serverParts(request), request)
