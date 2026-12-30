import { NotebookFiles } from '@/lib/files/remote'
import { getIndex, readFiles, saveFiles, type NotebookRows, type Visitor } from '@/lib/server/handlers'

const OWNER: Visitor = { kind: 'owner', userId: 'me', email: 'me@example.com' }

/** 자동 시험에서 쓰는 서버. DB만 메모리로 바꾸고 API의 규칙은 진짜를 쓴다. */
export class FakeServer {
  visitor: Visitor = OWNER
  /** 다음 저장이 서버에서 실패한다. */
  failNext = false
  /** 저장할 자리가 없다. */
  full = false
  /** 다음 저장은 되지만 답이 오지 않는다. */
  loseAnswer = false
  readonly requests: string[] = []
  private readonly users = new Map<string, Map<string, { revision: number; text: string }>>()

  private of(userId: string) {
    let files = this.users.get(userId)
    if (!files) this.users.set(userId, (files = new Map()))
    return files
  }

  private readonly rows: NotebookRows = {
    index: async (userId) =>
      [...this.of(userId)].map(([path, { revision, text }]) => ({ path, revision, size: new TextEncoder().encode(text).length })),
    read: async (userId, paths) =>
      paths.flatMap((path) => {
        const file = this.of(userId).get(path)
        return file ? [{ path, ...file }] : []
      }),
    save: async (userId, changes) => {
      if (this.failNext) {
        this.failNext = false
        throw new Error('DB에 쓰지 못함')
      }
      const files = this.of(userId)
      if (changes.some(({ path, revision }) => (files.get(path)?.revision ?? 0) !== revision)) return 'changed'
      if (this.full) return 'full'
      for (const { path, revision, text } of changes) {
        if (text === null) files.delete(path)
        else files.set(path, { revision: revision + 1, text })
      }
      return 'saved'
    },
  }

  readonly fetch: typeof fetch = async (input, init) => {
    const url = String(input)
    const method = init?.method ?? 'GET'
    this.requests.push(`${method} ${url}`)
    const parts = { visitor: async () => this.visitor, rows: this.rows }
    const request = new Request(`http://localhost${url}`, { method, body: init?.body, headers: init?.headers })
    if (method === 'GET') return getIndex(parts, request)
    if (method === 'POST') return readFiles(parts, request)
    const answer = await saveFiles(parts, request)
    if (!this.loseAnswer) return answer
    this.loseAnswer = false
    throw new TypeError('Failed to fetch')
  }

  /** 기기 하나에서 앱을 연다. */
  open = () => new NotebookFiles(this.fetch)

  /** 다른 기기에서 고친 것처럼 바꾼다. */
  edit(path: string, text: string) {
    const files = this.of('me')
    files.set(path, { revision: (files.get(path)?.revision ?? 0) + 1, text })
  }

  text = (path: string) => this.of('me').get(path)?.text
  has = (path: string) => this.of('me').has(path)
  get paths() {
    return [...this.of('me').keys()]
  }
}
