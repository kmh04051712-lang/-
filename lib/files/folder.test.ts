import { describe, expect, it } from 'vitest'
import { FakeDirectory } from '@/lib/files/fake-folder'
import { NotebookFolder } from '@/lib/files/folder'

const setup = () => {
  const disk = new FakeDirectory()
  return { disk, folder: new NotebookFolder(disk.handle) }
}

describe('NotebookFolder', () => {
  it('쓴 그대로 다시 읽고, 하위 폴더도 만든다', async () => {
    const { disk, folder } = setup()
    await folder.write('자료/막차.json', '하나')
    expect(await new NotebookFolder(disk.handle).read('자료/막차.json')).toBe('하나')
  })

  it('없는 파일과 폴더는 null과 빈 목록', async () => {
    const { folder } = setup()
    expect(await folder.read('단어장.json')).toBeNull()
    expect(await folder.read('자료/x.json')).toBeNull()
    expect(await folder.list('자료')).toEqual([])
  })

  it('이어서 여러 번 저장해도 마지막 내용이 남는다', async () => {
    const { disk, folder } = setup()
    await Promise.all(['1', '2', '3'].map((text) => folder.write('단어장.json', text)))
    expect(disk.files.get('단어장.json')?.text).toBe('3')
  })

  it('읽은 뒤에 바뀐 파일은 덮지 않고, 다시 읽으면 쓸 수 있다', async () => {
    const { disk, folder } = setup()
    await folder.write('단어장.json', '내 것')
    disk.edit('단어장.json', '남의 것')
    await expect(folder.write('단어장.json', '새것')).rejects.toMatchObject({ name: 'FileChangedError' })
    expect(disk.files.get('단어장.json')?.text).toBe('남의 것')

    await folder.read('단어장.json')
    await folder.write('단어장.json', '새것')
    expect(disk.files.get('단어장.json')?.text).toBe('새것')
  })

  it('읽어 보지 않은 파일과 사라진 파일도 바뀐 것으로 본다', async () => {
    const { disk, folder } = setup()
    disk.edit('단어장.json', '있던 것')
    await expect(folder.write('단어장.json', '새것')).rejects.toMatchObject({ name: 'FileChangedError' })
    await folder.read('단어장.json')
    disk.files.delete('단어장.json')
    await expect(folder.write('단어장.json', '새것')).rejects.toMatchObject({ name: 'FileChangedError' })
  })

  it.each(['write', 'close'] as const)('%s에서 끊겨도 원래 파일이 남고, 다음 저장은 된다', async (step) => {
    const { disk, folder } = setup()
    await folder.write('단어장.json', '원래')
    disk.failAt = step
    await expect(folder.write('단어장.json', '새것')).rejects.toMatchObject({ name: 'QuotaExceededError' })
    expect(disk.files.get('단어장.json')?.text).toBe('원래')
    await folder.write('단어장.json', '새것')
    expect(disk.files.get('단어장.json')?.text).toBe('새것')
  })

  it('처음 쓰다가 끊기면 빈 파일을 남기지 않는다', async () => {
    const { disk, folder } = setup()
    disk.failAt = 'close'
    await expect(folder.write('단어장.json', '새것')).rejects.toThrow()
    expect(disk.files.has('단어장.json')).toBe(false)
  })
})
