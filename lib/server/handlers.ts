import { isNotebookPath } from '@/lib/files/names'

/** 읽을 때의 revision을 함께 보낸다. 0이면 처음 만드는 파일이고, text가 null이면 지운다. */
export interface FileChange {
  path: string
  revision: number
  text: string | null
}

export interface StoredFile {
  path: string
  revision: number
  text: string
}

export type SaveResult = 'saved' | 'changed' | 'full'

/** 사용자마다 나뉜 파일을 두는 곳 */
export interface NotebookRows {
  index(userId: string): Promise<{ path: string; revision: number; size: number }[]>
  read(userId: string, paths: string[]): Promise<StoredFile[]>
  /** saved가 아니면 아무것도 저장하지 않았다. changed는 그 사이 바뀜, full은 한 사람의 한도를 넘음 */
  save(userId: string, changes: FileChange[]): Promise<SaveResult>
}

export type Visitor = { kind: 'owner'; userId: string; email: string } | { kind: 'signed-out' } | { kind: 'stranger' }

export interface ServerParts {
  visitor: () => Promise<Visitor>
  rows: NotebookRows
}

/** 한 사람이 DB에서 차지할 수 있는 크기. DB가 압축해 두므로 백업 파일의 크기보다 작다. */
export const MAX_USER_BYTES = 20_000_000

/** Vercel이 받는 4.5MB보다 조금 작게 막는다. */
export const MAX_BODY_BYTES = 4_400_000

const reply = (status: number, body: object) =>
  Response.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } })

/** 화면에 열린 기록의 주인. 다른 탭에서 계정을 바꾸면 쿠키의 계정과 달라진다. */
export const OPENED_BY = 'X-Notebook-User'

/** 로그인과 허용한 계정인지는 모든 요청에서 확인한다. */
async function asOwner(
  { visitor }: ServerParts,
  request: Request,
  work: (owner: Extract<Visitor, { kind: 'owner' }>) => Promise<Response>,
): Promise<Response> {
  try {
    const who = await visitor()
    if (who.kind === 'signed-out') return reply(401, { error: 'signed-out' })
    if (who.kind === 'stranger') return reply(403, { error: 'forbidden' })
    const openedBy = request.headers.get(OPENED_BY)
    if (openedBy !== null && openedBy !== who.userId) return reply(412, { error: 'switched' })
    return await work(who)
  } catch (error) {
    // 접속 주소나 기록이 답에 섞이지 않게 이유는 서버에만 남긴다.
    console.error('notebook api:', error instanceof Error ? error.message : 'unknown error')
    return reply(500, { error: 'server' })
  }
}

async function readBody(request: Request): Promise<unknown> {
  const text = await request.text()
  if (new TextEncoder().encode(text).length > MAX_BODY_BYTES) return 'too-large'
  try {
    return JSON.parse(text)
  } catch {
    return null
  }
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null

const isPathList = (value: unknown): value is string[] =>
  Array.isArray(value) && value.length > 0 && value.every((path) => typeof path === 'string' && isNotebookPath(path))

function isJsonObject(text: string): boolean {
  try {
    const value: unknown = JSON.parse(text)
    return isRecord(value) && !Array.isArray(value)
  } catch {
    return false
  }
}

const isChange = (value: unknown): value is FileChange =>
  isRecord(value) &&
  typeof value.path === 'string' &&
  isNotebookPath(value.path) &&
  Number.isInteger(value.revision) &&
  (value.revision as number) >= 0 &&
  (value.text === null ? (value.revision as number) > 0 : typeof value.text === 'string' && isJsonObject(value.text))

const isChangeList = (value: unknown): value is FileChange[] =>
  Array.isArray(value) &&
  value.length > 0 &&
  value.every(isChange) &&
  new Set(value.map(({ path }) => path)).size === value.length

export const getIndex = (parts: ServerParts, request: Request): Promise<Response> =>
  asOwner(parts, request, async ({ userId, email }) => reply(200, { userId, email, files: await parts.rows.index(userId) }))

export const readFiles = (parts: ServerParts, request: Request): Promise<Response> =>
  asOwner(parts, request, async ({ userId }) => {
    const body = await readBody(request)
    if (!isRecord(body) || !isPathList(body.paths)) return reply(400, { error: 'bad-request' })
    return reply(200, { files: await parts.rows.read(userId, body.paths) })
  })

export const saveFiles = (parts: ServerParts, request: Request): Promise<Response> =>
  asOwner(parts, request, async ({ userId }) => {
    const body = await readBody(request)
    if (body === 'too-large') return reply(413, { error: 'too-large' })
    if (!isRecord(body) || !isChangeList(body.changes)) return reply(400, { error: 'bad-request' })
    const result = await parts.rows.save(userId, body.changes)
    if (result === 'changed') return reply(409, { error: 'changed' })
    if (result === 'full') return reply(507, { error: 'full' })
    return reply(200, { ok: true })
  })
