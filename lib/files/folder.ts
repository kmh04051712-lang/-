/** 읽은 뒤에 다른 탭이나 편집기에서 파일이 바뀌었다. 덮어쓰지 않았다. */
export class FileChangedError extends Error {
  constructor(readonly path: string) {
    super(`${path}: 다른 곳에서 바뀌었어요.`)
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

const isMissing = (error: unknown) => error instanceof DOMException && error.name === 'NotFoundError'

const stampOf = (file: File) => `${file.lastModified}:${file.size}`

/**
 * 내가 고른 폴더. 경로는 "단어장.json"이나 "자료/2026-12-29_제목.json"이다.
 * 마지막으로 본 파일의 바뀐 시각을 기억해, 그 뒤에 바뀐 파일은 덮어쓰지 않는다.
 */
export class NotebookFolder {
  private readonly stamps = new Map<string, string>()
  private readonly broken = new Set<string>()
  private queue: Promise<unknown> = Promise.resolve()

  constructor(readonly handle: FileSystemDirectoryHandle) {}

  get name(): string {
    return this.handle.name
  }

  /** 파일이 없으면 null */
  async read(path: string): Promise<string | null> {
    const file = await this.find(path)
    if (!file) {
      this.stamps.delete(path)
      this.broken.delete(path)
      return null
    }
    const text = await file.text()
    this.stamps.set(path, stampOf(file))
    this.broken.delete(path)
    return text
  }

  markBroken(path: string): void {
    this.broken.add(path)
  }

  /** 하위 폴더 안의 .json 파일 이름. 폴더가 없으면 빈 목록 */
  async list(directory: string): Promise<string[]> {
    try {
      const handle = await this.handle.getDirectoryHandle(directory)
      const names: string[] = []
      for await (const entry of handle.values()) {
        if (entry.kind === 'file' && entry.name.toLowerCase().endsWith('.json')) names.push(entry.name)
      }
      return names
    } catch (error) {
      if (isMissing(error)) return []
      throw error
    }
  }

  /** 저장은 부른 순서대로 하나씩 한다. */
  write(path: string, text: string): Promise<void> {
    const done = this.queue.then(() => this.replace(path, text))
    this.queue = done.catch(() => {})
    return done
  }

  private async replace(path: string, text: string): Promise<void> {
    if (this.broken.has(path)) throw new BrokenFileError(path)
    const current = await this.find(path)
    if ((current ? stampOf(current) : undefined) !== this.stamps.get(path)) throw new FileChangedError(path)

    const { parent, name } = await this.locate(path, true)
    const target = await parent.getFileHandle(name, { create: true })
    // 임시 파일에 쓰고 close()에서 한 번에 바꾼다. 그전에 끊기면 원래 파일이 남는다.
    const writable = await target.createWritable()
    try {
      await writable.write(text)
      await writable.close()
    } catch (error) {
      await writable.abort().catch(() => {})
      if (!current) await parent.removeEntry(name).catch(() => {})
      throw error
    }
    this.stamps.set(path, stampOf(await target.getFile()))
  }

  private async find(path: string): Promise<File | null> {
    try {
      const { parent, name } = await this.locate(path, false)
      return await (await parent.getFileHandle(name)).getFile()
    } catch (error) {
      if (isMissing(error)) return null
      throw error
    }
  }

  private async locate(path: string, create: boolean) {
    const [directory, name] = path.includes('/') ? path.split('/') : [null, path]
    const parent = directory ? await this.handle.getDirectoryHandle(directory, { create }) : this.handle
    return { parent, name }
  }
}
