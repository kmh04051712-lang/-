import { describe, expect, it } from 'vitest'
import { TEXT_MATERIAL } from '@/lib/domain/types.examples'
import { BROKEN_EXAMPLE, EXAMPLE_FILES } from '@/lib/files/examples'
import { FakeDirectory } from '@/lib/files/fake-folder'
import { NotebookFolder } from '@/lib/files/folder'
import { parseMaterial, parseSettings, toJson } from '@/lib/files/format'
import { readNotebook, saveMaterial, saveVocab } from '@/lib/files/notebook'

async function example() {
  const disk = new FakeDirectory()
  const writer = new NotebookFolder(disk.handle)
  for (const { path, text } of EXAMPLE_FILES) await writer.write(path, text)
  const folder = new NotebookFolder(disk.handle)
  return { disk, folder, notebook: await readNotebook(folder) }
}

describe('readNotebook', () => {
  it('빈 폴더는 기록이 없다고 알린다', async () => {
    const notebook = await readNotebook(new NotebookFolder(new FakeDirectory().handle))
    expect(notebook).toMatchObject({ exists: false, settings: null, review: null, materials: [], broken: [] })
  })

  it('모든 파일을 읽고, 새 자료를 앞에 두고, 깨진 파일은 따로 알린다', async () => {
    const { notebook } = await example()
    expect(notebook.settings?.level).toBe('B1')
    expect(notebook.vocab.words).toHaveLength(1)
    expect(notebook.studyLog.records).toHaveLength(1)
    expect(notebook.review?.items).toHaveLength(2)
    expect(notebook.materials.map(({ fileName }) => fileName)).toEqual([
      '2026-12-29_카페 인터뷰 진짜.json',
      '2026-12-28_막차를 놓친 날.json',
    ])
    expect(notebook.materials[1].material).toEqual(TEXT_MATERIAL)
    expect(notebook.broken).toEqual([{ path: BROKEN_EXAMPLE, reason: 'JSON 형식이 깨져서 읽을 수 없어요.' }])
  })

  it('깨진 파일은 덮어쓰지 않고, 고친 뒤 다시 읽으면 쓸 수 있다', async () => {
    const { disk, folder } = await example()
    const fileName = BROKEN_EXAMPLE.split('/')[1]
    const materials = disk.directories.get('자료')!
    const before = materials.files.get(fileName)
    await expect(saveMaterial(folder, fileName, TEXT_MATERIAL)).rejects.toMatchObject({ name: 'BrokenFileError' })
    expect(materials.files.get(fileName)).toBe(before)

    materials.edit(fileName, toJson(TEXT_MATERIAL))
    expect((await readNotebook(folder)).broken).toEqual([])
    await saveMaterial(folder, fileName, TEXT_MATERIAL)
  })

  it('단어장이 깨지면 빈 단어장으로 덮어쓰지 않는다', async () => {
    const { disk, folder } = await example()
    disk.edit('단어장.json', '{"version":1}')
    const notebook = await readNotebook(folder)
    expect(notebook.materials).toHaveLength(2)
    await expect(saveVocab(folder, notebook.vocab)).rejects.toMatchObject({ name: 'BrokenFileError' })
    expect(disk.files.get('단어장.json')?.text).toBe('{"version":1}')
  })
})

describe('파일 형식', () => {
  const settings = { version: 1, level: 'B1', model: 'm', memeLevel: 'spicy' }

  it('모르는 항목은 버리지 않는다', () => {
    const value = { ...settings, future: { a: 1 } }
    expect(parseSettings(toJson(value))).toEqual({ ok: true, value })
  })

  it.each([
    ['빈 파일', ''],
    ['목록', '[]'],
    ['버전 없음', '{}'],
    ['새 버전', JSON.stringify({ ...settings, version: 2 })],
    ['없는 수준', JSON.stringify({ ...settings, level: 'Z9' })],
  ])('%s은 읽지 않는다', (_, json) => expect(parseSettings(json).ok).toBe(false))

  it('틀린 곳을 알려 준다', () => {
    const json = toJson({ ...TEXT_MATERIAL, sentences: [{ id: 1, text: 3, clear: true }] } as never)
    expect(parseMaterial(json)).toMatchObject({ ok: false, reason: expect.stringContaining('sentences[0].text') })
  })
})
