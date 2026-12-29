import {
  FILE_VERSION,
  type MaterialFile,
  type ReviewFile,
  type SettingsFile,
  type StudyLogFile,
  type VocabFile,
} from '@/lib/domain/types'
import { NotebookFolder } from '@/lib/files/folder'
import {
  parseMaterial,
  parseReview,
  parseSettings,
  parseStudyLog,
  parseVocab,
  toJson,
  type Parsed,
} from '@/lib/files/format'
import { materialPath, MATERIALS, REVIEW, SETTINGS, STUDY_LOG, VOCAB } from '@/lib/files/names'

export interface StoredMaterial {
  fileName: string
  material: MaterialFile
}

export interface BrokenFile {
  path: string
  reason: string
}

/** 폴더에서 읽은 내용. 파일이 없으면 null이거나 비어 있다. */
export interface Notebook {
  /** 표현노트의 파일이 하나라도 있는지. 깨진 파일도 센다. */
  exists: boolean
  settings: SettingsFile | null
  vocab: VocabFile
  studyLog: StudyLogFile
  review: ReviewFile | null
  /** 새 자료가 앞 */
  materials: StoredMaterial[]
  broken: BrokenFile[]
}

export async function readNotebook(folder: NotebookFolder): Promise<Notebook> {
  const broken: BrokenFile[] = []
  let exists = false

  const load = async <T>(path: string, parse: (json: string) => Parsed<T>): Promise<T | null> => {
    const json = await folder.read(path)
    if (json === null) return null
    exists = true
    const parsed = parse(json)
    if (parsed.ok) return parsed.value
    folder.markBroken(path)
    broken.push({ path, reason: parsed.reason })
    return null
  }

  const [settings, vocab, studyLog, review, fileNames] = await Promise.all([
    load(SETTINGS, parseSettings),
    load(VOCAB, parseVocab),
    load(STUDY_LOG, parseStudyLog),
    load(REVIEW, parseReview),
    folder.list(MATERIALS),
  ])
  const loaded = await Promise.all(
    fileNames.map(async (fileName) => ({ fileName, material: await load(materialPath(fileName), parseMaterial) })),
  )

  return {
    exists,
    settings,
    vocab: vocab ?? { version: FILE_VERSION, words: [] },
    studyLog: studyLog ?? { version: FILE_VERSION, records: [] },
    review,
    materials: loaded
      .filter((item): item is StoredMaterial => item.material !== null)
      .sort((a, b) => (a.fileName < b.fileName ? 1 : -1)),
    broken: broken.sort((a, b) => (a.path < b.path ? -1 : 1)),
  }
}

export const saveSettings = (folder: NotebookFolder, value: SettingsFile) => folder.write(SETTINGS, toJson(value))
export const saveVocab = (folder: NotebookFolder, value: VocabFile) => folder.write(VOCAB, toJson(value))
export const saveStudyLog = (folder: NotebookFolder, value: StudyLogFile) => folder.write(STUDY_LOG, toJson(value))
export const saveReview = (folder: NotebookFolder, value: ReviewFile) => folder.write(REVIEW, toJson(value))
export const saveMaterial = (folder: NotebookFolder, fileName: string, value: MaterialFile) =>
  folder.write(materialPath(fileName), toJson(value))
