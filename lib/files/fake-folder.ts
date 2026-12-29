/** 자동 시험에서 쓰는 메모리 폴더. 실제 폴더처럼 close()를 해야 내용이 바뀐다. */
interface FakeFile {
  text: string
  modified: number
}

const missing = () => new DOMException('없음', 'NotFoundError')

export class FakeDirectory {
  readonly kind = 'directory'
  readonly files = new Map<string, FakeFile>()
  readonly directories = new Map<string, FakeDirectory>()
  /** 다음 저장을 이 단계에서 실패시킨다. */
  failAt: 'write' | 'close' | null = null
  private clock = 1000

  constructor(readonly name = '표현노트') {}

  get handle(): FileSystemDirectoryHandle {
    return this as unknown as FileSystemDirectoryHandle
  }

  /** 다른 편집기에서 고친 것처럼 바꾼다. */
  edit(name: string, text: string) {
    this.files.set(name, { text, modified: (this.clock += 1) })
  }

  async getDirectoryHandle(name: string, { create = false } = {}) {
    let directory = this.directories.get(name)
    if (!directory) {
      if (!create) throw missing()
      directory = new FakeDirectory(name)
      this.directories.set(name, directory)
    }
    return directory
  }

  async getFileHandle(name: string, { create = false } = {}) {
    if (!this.files.has(name)) {
      if (!create) throw missing()
      this.edit(name, '')
    }
    return {
      kind: 'file',
      name,
      getFile: async () => {
        const file = this.files.get(name)
        if (!file) throw missing()
        return new File([file.text], name, { lastModified: file.modified })
      },
      createWritable: async () => {
        let next = ''
        const fail = (step: 'write' | 'close') => {
          if (this.failAt !== step) return
          this.failAt = null
          throw new DOMException('디스크가 가득 참', 'QuotaExceededError')
        }
        return {
          write: async (text: string) => {
            next += text
            fail('write')
          },
          close: async () => {
            fail('close')
            this.edit(name, next)
          },
          abort: async () => {},
        }
      },
    }
  }

  async removeEntry(name: string) {
    if (!this.files.delete(name)) throw missing()
  }

  async *values() {
    for (const name of this.files.keys()) yield { kind: 'file', name }
    for (const directory of this.directories.values()) yield directory
  }
}
