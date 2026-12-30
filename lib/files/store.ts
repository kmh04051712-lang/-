import { readNotebook, toFiles, type Notebook, type NotebookChange } from '@/lib/files/notebook'
import { FileChangedError, type NotebookFiles } from '@/lib/files/remote'

/** 지금 내용을 받아 바꿀 것을 돌려준다. 다시 불릴 수 있으므로 다른 일을 하지 않는다. */
export type NotebookEdit = (notebook: Notebook) => NotebookChange

/**
 * 열린 기록. 읽기와 쓰기를 한 줄로 세워, 빨리 눌러도 앞의 결과를 잃지 않는다.
 * 다른 곳에서 파일이 바뀌었으면 덮어쓰지 않고 다시 읽은 뒤, 새 내용에 한 번 더 해 본다 (PRD 7장).
 */
export class NotebookStore {
  private queue: Promise<unknown> = Promise.resolve()

  constructor(
    readonly files: NotebookFiles,
    private current: Notebook,
    private readonly onChange: (notebook: Notebook) => void,
  ) {}

  get notebook(): Notebook {
    return this.current
  }

  refresh(): Promise<void> {
    return this.enqueue(() => this.reload())
  }

  update(edit: NotebookEdit): Promise<void> {
    return this.enqueue(async () => {
      try {
        await this.save(edit(this.current))
      } catch (error) {
        // 저장은 됐는데 답만 못 받았을 수 있으므로, 실패하면 늘 저장된 내용으로 맞춘다.
        await this.reload().catch(() => {})
        if (!(error instanceof FileChangedError)) throw error
        await this.save(edit(this.current))
      }
    })
  }

  private enqueue(work: () => Promise<void>): Promise<void> {
    const done = this.queue.then(work)
    this.queue = done.catch(() => {})
    return done
  }

  private async reload() {
    this.set(await readNotebook(this.files))
  }

  /** 함께 바뀌는 파일은 모두 저장되거나 하나도 저장되지 않는다. */
  private async save(change: NotebookChange) {
    const files = toFiles(change)
    if (files.length === 0) return
    await this.files.write(files)

    const { settings, vocab, studyLog, material, review } = change
    const { materials } = this.current
    this.set({
      ...this.current,
      exists: true,
      settings: settings ?? this.current.settings,
      vocab: vocab ?? this.current.vocab,
      studyLog: studyLog ?? this.current.studyLog,
      review: review ?? this.current.review,
      materials: material
        ? [...materials.filter(({ fileName }) => fileName !== material.fileName), material].sort((a, b) =>
            a.fileName < b.fileName ? 1 : -1,
          )
        : materials,
    })
  }

  private set(notebook: Notebook) {
    this.current = notebook
    this.onChange(notebook)
  }
}
