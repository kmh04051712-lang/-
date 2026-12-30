import { OPENED_BY, type FileChange, type StoredFile } from '@/lib/server/handlers'

/** 읽은 뒤에 다른 기기나 탭에서 파일이 바뀌었다. 아무것도 저장하지 않았다. */
export class FileChangedError extends Error {
  constructor() {
    super('다른 곳에서 바뀌었어요.')
    this.name = 'FileChangedError'
  }
}

/** 읽을 수 없는 파일이라 덮어쓰지 않았다. */
export class BrokenFileError extends Error {
  constructor(readonly path: string) {
    super(`${path}: 읽을 수 없는 파일이라 건드리지 않았어요.`)
    this.name = 'BrokenFileError'
  }
}

export type StorageProblem = 'offline' | 'signed-out' | 'forbidden' | 'switched' | 'too-large' | 'full' | 'server'

/** 저장소에 닿지 못했거나 거절당했다. */
export class StorageError extends Error {
  constructor(
    readonly kind: StorageProblem,
    detail: string = kind,
  ) {
    super(detail)
    this.name = 'StorageError'
  }
}

const API = '/api/notebook'
/** Vercel의 한도(4.5MB)를 넘지 않게 나눠 읽고 쓴다. JSON 안에 다시 담으면 따옴표 때문에 조금 커진다. */
export const BATCH_BYTES = 2_500_000
const MAX_BYTES = 4_400_000
const TIMEOUT = 30_000

export const byteLength = (text: string) => new TextEncoder().encode(text).length

/** 크기의 합이 한도를 넘지 않게 묶는다. 혼자서 넘는 것은 따로 둔다. */
export function batches<T>(items: T[], size: (item: T) => number): T[][] {
  const groups: T[][] = []
  let room = 0
  for (const item of items) {
    const bytes = size(item)
    if (groups.length === 0 || bytes > room) {
      groups.push([])
      room = BATCH_BYTES
    }
    groups[groups.length - 1].push(item)
    room -= bytes
  }
  return groups
}

/** text가 null이면 지운다. */
export interface FileWrite {
  path: string
  text: string | null
}

/**
 * DB에 있는 내 파일. 경로는 "단어장.json"이나 "자료/2026-12-29_제목.json"이다.
 * 마지막으로 읽은 revision을 기억해, 그 뒤에 바뀐 파일은 덮어쓰지 않는다.
 */
export class NotebookFiles {
  /** 로그인한 계정 */
  email = ''
  /** 처음 읽을 때 정해진다. 그 뒤의 요청은 모두 이 계정의 것이어야 한다. */
  userId = ''
  private files = new Map<string, { revision: number; text: string }>()
  private readonly broken = new Set<string>()
  private queue: Promise<unknown> = Promise.resolve()

  constructor(private readonly fetchImpl: typeof fetch = (...request) => fetch(...request)) {}

  /** 목록을 보고 그 사이 바뀐 파일만 다시 읽는다. 실패하면 전에 읽은 것이 그대로 남는다. */
  async load(): Promise<void> {
    const index = (await this.ask(API)) as {
      userId: string
      email: string
      files: { path: string; revision: number; size: number }[]
    }
    this.userId = index.userId
    const next = new Map<string, { revision: number; text: string }>()
    const stale = index.files.filter(({ path, revision }) => {
      const known = this.files.get(path)
      if (known?.revision !== revision) return true
      next.set(path, known)
      return false
    })
    const read = await Promise.all(
      batches(stale, ({ size }) => size).map(async (group) => {
        const paths = group.map(({ path }) => path)
        const answer = await this.ask(`${API}/read`, { method: 'POST', body: JSON.stringify({ paths }) })
        return (answer as { files: StoredFile[] }).files
      }),
    )
    for (const { path, revision, text } of read.flat()) next.set(path, { revision, text })
    this.email = index.email
    this.files = next
    this.broken.clear()
  }

  /** 마지막으로 읽은 내용. 파일이 없으면 null */
  read(path: string): string | null {
    return this.files.get(path)?.text ?? null
  }

  get paths(): string[] {
    return [...this.files.keys()]
  }

  markBroken(path: string): void {
    this.broken.add(path)
  }

  /** 모두 저장하거나 아무것도 저장하지 않는다. 부른 순서대로 하나씩 한다. */
  write(files: FileWrite[]): Promise<void> {
    const done = this.queue.then(() => this.replace(files))
    this.queue = done.catch(() => {})
    return done
  }

  private async replace(files: FileWrite[]): Promise<void> {
    const wanted = files.filter(({ path, text }) => text !== null || this.files.has(path))
    if (wanted.length === 0) return
    for (const { path } of wanted) if (this.broken.has(path)) throw new BrokenFileError(path)
    const changes: FileChange[] = wanted.map(({ path, text }) => ({
      path,
      text,
      revision: this.files.get(path)?.revision ?? 0,
    }))
    const body = JSON.stringify({ changes })
    if (byteLength(body) > MAX_BYTES) throw new StorageError('too-large')
    await this.ask(API, { method: 'PUT', body })
    for (const { path, text, revision } of changes) {
      if (text === null) this.files.delete(path)
      else this.files.set(path, { revision: revision + 1, text })
    }
  }

  private async ask(url: string, init: RequestInit = {}): Promise<unknown> {
    let response: Response
    try {
      response = await this.fetchImpl(url, {
        ...init,
        headers: { 'Content-Type': 'application/json', ...(this.userId ? { [OPENED_BY]: this.userId } : {}) },
        cache: 'no-store',
        signal: AbortSignal.timeout(TIMEOUT),
      })
      if (response.ok) return await response.json()
    } catch (error) {
      throw new StorageError('offline', String(error))
    }
    if (response.status === 401) throw new StorageError('signed-out')
    if (response.status === 403) throw new StorageError('forbidden')
    if (response.status === 409) throw new FileChangedError()
    if (response.status === 412) throw new StorageError('switched')
    if (response.status === 413) throw new StorageError('too-large')
    if (response.status === 507) throw new StorageError('full')
    throw new StorageError('server', String(response.status))
  }
}
