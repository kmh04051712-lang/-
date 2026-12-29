import type { MaterialFile, ReviewFile, SettingsFile, StudyLogFile, VocabFile } from '@/lib/domain/types'
import { FileChangedError, type NotebookFolder } from '@/lib/files/folder'
import { readNotebook, saveMaterial, saveReview, saveSettings, saveStudyLog, saveVocab, type Notebook } from '@/lib/files/notebook'

/** 바꿀 파일만 담는다. */
export interface NotebookChange {
  settings?: SettingsFile
  vocab?: VocabFile
  studyLog?: StudyLogFile
  material?: { fileName: string; material: MaterialFile }
  review?: ReviewFile
}

/** 지금 내용을 받아 바꿀 것을 돌려준다. 다시 불릴 수 있으므로 다른 일을 하지 않는다. */
export type NotebookEdit = (notebook: Notebook) => NotebookChange

/**
 * 열린 폴더의 내용. 읽기와 쓰기를 한 줄로 세워, 빨리 눌러도 앞의 결과를 잃지 않는다.
 * 다른 곳에서 파일이 바뀌었으면 덮어쓰지 않고 다시 읽은 뒤, 새 내용에 한 번 더 해 본다 (PRD 7장).
 */
export class NotebookStore {
  private queue: Promise<unknown> = Promise.resolve()

  constructor(
    readonly folder: NotebookFolder,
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
        // 앞 파일만 저장됐을 수 있으므로, 실패하면 늘 폴더의 내용으로 맞춘다.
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
    this.set(await readNotebook(this.folder))
  }

  /** 단어장, 학습기록, 자료, 복습 순서로 쓴다. 뒤의 것이 실패해도 다시 누르면 같은 표현에 이어지고 기록도 겹치지 않는다. */
  private async save({ settings, vocab, studyLog, material, review }: NotebookChange) {
    if (settings) await saveSettings(this.folder, settings)
    if (vocab) await saveVocab(this.folder, vocab)
    if (studyLog) await saveStudyLog(this.folder, studyLog)
    if (material) await saveMaterial(this.folder, material.fileName, material.material)
    if (review) await saveReview(this.folder, review)
    if (!settings && !vocab && !studyLog && !material && !review) return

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
