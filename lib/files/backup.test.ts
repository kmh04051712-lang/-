import { describe, expect, it } from 'vitest'
import { hasRecords, makeBackup, readBackup, readFolder, replaceWith } from '@/lib/files/backup'
import { BROKEN_EXAMPLE, EXAMPLE_FILES } from '@/lib/files/examples'
import { FakeServer } from '@/lib/files/fake-server'
import { readNotebook } from '@/lib/files/notebook'

const GOOD = EXAMPLE_FILES.filter(({ path }) => path !== BROKEN_EXAMPLE)

const inFolder = (path: string, text: string) =>
  Object.defineProperty(new File([text], path.split('/').at(-1)!), 'webkitRelativePath', { value: `표현노트/${path}` })

async function empty() {
  const server = new FakeServer()
  const files = server.open()
  await files.load()
  return { server, files }
}

describe('가져오기와 내보내기 (D44)', () => {
  it('전에 쓰던 폴더에서 앱의 파일만 가져오고, 깨진 것은 알린다', async () => {
    const backup = await readFolder([
      ...EXAMPLE_FILES.map(({ path, text }) => inFolder(path, text)),
      inFolder('메모.json', '{}'),
      inFolder('자료/안쪽/x.json', '{}'),
      inFolder('사진.png', ''),
    ])
    expect(backup.files).toEqual(GOOD)
    expect(backup.broken.map(({ path }) => path)).toEqual([BROKEN_EXAMPLE])
  })

  it('맥에서 풀어 쓴 한글 이름도 알아본다', async () => {
    const { path, text } = GOOD[1]
    expect((await readFolder([inFolder(path.normalize('NFD'), text)])).files).toEqual([{ path, text }])
  })

  it('가져온 것을 내보내고 다시 가져오면 똑같다', async () => {
    const { server, files } = await empty()
    await replaceWith(files, GOOD)
    const { name, text } = makeBackup(files, '2026-12-30')
    expect(name).toBe('표현노트_백업_2026-12-30.json')

    const other = await empty()
    await replaceWith(other.files, readBackup(text)!.files)
    expect(other.server.paths.sort()).toEqual(server.paths.sort())
    for (const { path } of GOOD) expect(other.server.text(path)).toBe(server.text(path))
  })

  it('지금 기록을 통째로 바꾸고, 깨진 파일도 바꿀 수 있고, 설정은 남긴다', async () => {
    const { server, files } = await empty()
    for (const { path, text } of EXAMPLE_FILES) server.edit(path, text)
    expect(hasRecords(await readNotebook(files))).toBe(true)
    const vocab = { path: '단어장.json', text: '{\n  "version": 1,\n  "words": []\n}\n' }
    await replaceWith(files, [vocab])
    expect(server.paths.sort()).toEqual(['단어장.json', '설정.json'])
    expect(server.text('단어장.json')).toBe(vocab.text)
    expect(hasRecords(await readNotebook(files))).toBe(false)
  })

  it.each([['깨진 글', '{'], ['다른 JSON', '{"files":{}}'], ['목록', '[]'], ['null', 'null']])('%s은 백업이 아니다', (_, text) =>
    expect(readBackup(text)).toBeNull(),
  )

  it('백업 안의 모르는 경로는 버린다', () => {
    const text = JSON.stringify({ app: '표현노트', version: 1, files: { '../x.json': {}, '자료/a/b.json': {}, 'x.json': {} } })
    expect(readBackup(text)).toEqual({ files: [], broken: [] })
  })
})
