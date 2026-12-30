import { getIndex, saveFiles } from '@/lib/server/handlers'
import { serverParts } from '@/lib/server/parts'

export const GET = () => getIndex(serverParts())
export const PUT = (request: Request) => saveFiles(serverParts(), request)
