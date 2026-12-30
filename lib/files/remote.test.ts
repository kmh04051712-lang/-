import { describe, expect, it } from 'vitest'
import { FakeServer } from '@/lib/files/fake-server'
import { BATCH_BYTES, batches, type NotebookFiles } from '@/lib/files/remote'

const V = '단어장.json'
const LOG = '학습기록.json'
const json = (value: unknown) => JSON.stringify({ value })

async function setup() {
  const server = new FakeServer()
  const device = async () => {
    const files = server.open()
    await files.load()
    return files
  }
  return { server, device, files: await device() }
}
const put = (files: NotebookFiles, path: string, value: unknown) => files.write([{ path, text: json(value) }])

describe('NotebookFiles', () => {
  it('쓴 그대로 다른 기기에서 읽는다', async () => {
    const { files, device } = await setup()
    expect(files.read(V)).toBeNull()
    await put(files, V, '하나')
    await put(files, '자료/2026-12-29_막차.json', '둘')
    const other = await device()
    expect(other.read(V)).toBe(json('하나'))
    expect(other.paths).toEqual([V, '자료/2026-12-29_막차.json'])
    expect(other.email).toBe('me@example.com')
  })

  it('이어서 여러 번 저장해도 마지막 내용이 남는다', async () => {
    const { files, server } = await setup()
    await Promise.all([1, 2, 3].map((value) => put(files, V, value)))
    expect(server.text(V)).toBe(json(3))
  })

  it('다른 기기에서 바뀐 파일은 덮지 않고, 다시 읽으면 쓸 수 있다', async () => {
    const { files, device, server } = await setup()
    await put(files, V, '처음')
    const other = await device()
    await put(other, V, '남의 것')
    await expect(put(files, V, '내 것')).rejects.toMatchObject({ name: 'FileChangedError' })
    expect(server.text(V)).toBe(json('남의 것'))
    await files.load()
    await put(files, V, '내 것')
    expect(server.text(V)).toBe(json('내 것'))
  })

  it('두 기기에서 같은 파일을 처음 만들어도 하나만 된다', async () => {
    const { files, device } = await setup()
    const other = await device()
    await put(files, V, 1)
    await expect(put(other, V, 2)).rejects.toMatchObject({ name: 'FileChangedError' })
  })

  it('함께 저장하는 것 중 하나라도 바뀌었으면 아무것도 저장하지 않는다', async () => {
    const { files, server } = await setup()
    await put(files, V, 1)
    server.edit(LOG, json('남의 것'))
    await expect(files.write([{ path: V, text: json(2) }, { path: LOG, text: json(2) }])).rejects.toMatchObject({ name: 'FileChangedError' })
    expect(server.text(V)).toBe(json(1))
  })

  it('저장은 됐는데 답을 못 받으면 알리고, 다시 읽으면 저장된 것이 보인다', async () => {
    const { files, server } = await setup()
    server.loseAnswer = true
    await expect(put(files, V, 1)).rejects.toMatchObject({ kind: 'offline' })
    await expect(put(files, V, 2)).rejects.toMatchObject({ name: 'FileChangedError' })
    await files.load()
    expect(files.read(V)).toBe(json(1))
  })

  it('다시 읽을 때 바뀐 파일만 받는다', async () => {
    const { files, server } = await setup()
    await put(files, V, 1)
    server.requests.length = 0
    await files.load()
    expect(server.requests).toEqual(['GET /api/notebook'])
    server.edit(V, json(2))
    await files.load()
    expect(files.read(V)).toBe(json(2))
    expect(server.requests).toHaveLength(3)
  })

  it('다시 읽다 실패하면 전에 읽은 것이 남는다', async () => {
    const { files, server } = await setup()
    await put(files, V, 1)
    server.visitor = { kind: 'signed-out' }
    await expect(files.load()).rejects.toMatchObject({ kind: 'signed-out' })
    expect(files.read(V)).toBe(json(1))
  })

  it('지울 수 있고, 없는 것을 지우면 아무 일도 없다', async () => {
    const { files, server } = await setup()
    await put(files, V, 1)
    await files.write([{ path: V, text: null }, { path: LOG, text: null }])
    expect(server.paths).toEqual([])
    await put(files, V, 2)
  })

  it('다른 탭에서 계정이 바뀌면 새 계정의 기록을 읽거나 쓰지 않는다', async () => {
    const { files, server } = await setup()
    await put(files, V, 1)
    server.visitor = { kind: 'owner', userId: 'you', email: 'you@example.com' }
    await expect(files.load()).rejects.toMatchObject({ kind: 'switched' })
    await expect(put(files, LOG, 1)).rejects.toMatchObject({ kind: 'switched' })
    expect(files.read(V)).toBe(json(1))
    const other = server.open()
    await other.load()
    expect(other.paths).toEqual([])
  })

  it('저장할 자리가 없으면 알리고 전의 기록은 그대로다', async () => {
    const { files, server } = await setup()
    await put(files, V, 1)
    server.full = true
    await expect(put(files, V, 2)).rejects.toMatchObject({ kind: 'full' })
    expect(files.read(V)).toBe(json(1))
    expect(server.text(V)).toBe(json(1))
  })

  it('너무 큰 것은 보내지 않는다', async () => {
    const { files, server } = await setup()
    await expect(put(files, V, '가'.repeat(1_500_000))).rejects.toMatchObject({ kind: 'too-large' })
    expect(server.paths).toEqual([])
  })
})

it('한도 안에서 묶고, 혼자 넘는 것은 따로 둔다', () => {
  const half = BATCH_BYTES / 2
  expect(batches([half, half, 1, BATCH_BYTES * 2, 1], (size) => size)).toEqual([[half, half], [1], [BATCH_BYTES * 2], [1]])
  expect(batches([], () => 1)).toEqual([])
})
