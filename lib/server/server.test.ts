import { describe, expect, it, vi } from 'vitest'
import { notebookUrl } from '@/lib/server/db-url'
import { getIndex, OPENED_BY, readFiles, saveFiles, type NotebookRows, type SaveResult, type Visitor } from '@/lib/server/handlers'

const parts = (visitor: Visitor) => {
  const rows = { index: vi.fn(async () => []), read: vi.fn(async () => []), save: vi.fn(async (): Promise<SaveResult> => 'saved') } satisfies NotebookRows
  return { visitor: async () => visitor, rows }
}
const send = (body: unknown) =>
  new Request('http://localhost/api/notebook', { method: 'PUT', body: typeof body === 'string' ? body : JSON.stringify(body) })
const ME: Visitor = { kind: 'owner', userId: 'me', loginId: 'me' }
const change = { path: '단어장.json', revision: 0, text: '{"version":1}' }

describe('API의 문', () => {
  it('로그인하지 않으면 DB를 부르지 않는다', async () => {
    const all = parts({ kind: 'signed-out' })
    const answers = [await getIndex(all, new Request('http://localhost/api/notebook')), await readFiles(all, send({ paths: ['단어장.json'] })), await saveFiles(all, send({ changes: [change] }))]
    expect(answers.map((answer) => answer.status)).toEqual([401, 401, 401])
    for (const call of Object.values(all.rows)) expect(call).not.toHaveBeenCalled()
  })

  it('다른 계정의 화면에서 온 요청이면 412이고 DB를 부르지 않는다', async () => {
    const all = parts(ME)
    const from = (userId: string, body?: unknown) =>
      new Request('http://localhost/api/notebook', { method: body ? 'PUT' : 'GET', headers: { [OPENED_BY]: userId }, body: body ? JSON.stringify(body) : undefined })
    const answers = [
      await getIndex(all, from('you')),
      await readFiles(all, from('you', { paths: ['단어장.json'] })),
      await saveFiles(all, from('you', { changes: [change] })),
    ]
    expect(answers.map((answer) => answer.status)).toEqual([412, 412, 412])
    for (const call of Object.values(all.rows)) expect(call).not.toHaveBeenCalled()
    expect((await saveFiles(all, from('me', { changes: [change] }))).status).toBe(200)
  })

  it('요청에 적은 사용자는 무시하고 로그인한 사용자로만 읽고 쓴다', async () => {
    const all = parts(ME)
    await saveFiles(all, send({ userId: 'you', changes: [change] }))
    expect(all.rows.save).toHaveBeenCalledWith('me', [change])
  })

  it.each([
    ['그 사이 바뀌었으면', 'changed', 409],
    ['한 사람의 한도를 넘으면', 'full', 507],
  ] as const)('%s %s', async (_, result, status) => {
    const all = parts(ME)
    all.rows.save.mockResolvedValue(result)
    expect((await saveFiles(all, send({ changes: [change] }))).status).toBe(status)
  })

  it.each([
    ['JSON이 아님', '{'],
    ['빈 목록', { changes: [] }],
    ['모르는 이름', { changes: [{ ...change, path: '비밀.json' }] }],
    ['위로 가는 경로', { changes: [{ ...change, path: '자료/../단어장.json' }] }],
    ['내용이 JSON이 아님', { changes: [{ ...change, text: '{깨짐' }] }],
    ['내용이 목록', { changes: [{ ...change, text: '[]' }] }],
    ['없는 것을 지움', { changes: [{ ...change, text: null }] }],
    ['같은 파일이 둘', { changes: [change, change] }],
    ['틀린 revision', { changes: [{ ...change, revision: -1 }] }],
  ])('%s: 400이고 저장하지 않는다', async (_, body) => {
    const all = parts(ME)
    expect((await saveFiles(all, send(body))).status).toBe(400)
    expect(all.rows.save).not.toHaveBeenCalled()
  })

  it('오류의 내용은 답에 넣지 않는다', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    const all = parts(ME)
    all.rows.index.mockRejectedValue(new Error('postgres://secret'))
    const answer = await getIndex(all, new Request('http://localhost/api/notebook'))
    expect(answer.status).toBe(500)
    expect(await answer.text()).not.toContain('secret')
    log.mockRestore()
  })
})

it('배포한 앱만 진짜 DB를 쓴다', () => {
  const url = 'postgresql://u:p@host.example/neondb?sslmode=require'
  expect(notebookUrl(url, 'production')).toBe(url)
  for (const env of ['preview', 'development', undefined])
    expect(notebookUrl(url, env)).toBe('postgresql://u:p@host.example/expression_note_dev?sslmode=require')
})
