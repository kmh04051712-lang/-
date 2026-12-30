import {
  FILE_VERSION,
  type MaterialFile,
  type ReviewFile,
  type SettingsFile,
  type StudyLogFile,
  type VocabFile,
} from '@/lib/domain/types'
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
import type { FileWrite, NotebookFiles } from '@/lib/files/remote'

export interface StoredMaterial {
  fileName: string
  material: MaterialFile
}

export interface BrokenFile {
  path: string
  reason: string
}

/** 읽은 내용. 파일이 없으면 null이거나 비어 있다. */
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

/** 저장소를 다시 읽는다. */
export async function readNotebook(files: NotebookFiles): Promise<Notebook> {
  await files.load()
  const broken: BrokenFile[] = []
  let exists = false

  const load = <T>(path: string, parse: (json: string) => Parsed<T>): T | null => {
    const json = files.read(path)
    if (json === null) return null
    exists = true
    const parsed = parse(json)
    if (parsed.ok) return parsed.value
    files.markBroken(path)
    broken.push({ path, reason: parsed.reason })
    return null
  }

  const settings = load(SETTINGS, parseSettings)
  const vocab = load(VOCAB, parseVocab)
  const studyLog = load(STUDY_LOG, parseStudyLog)
  const review = load(REVIEW, parseReview)
  const loaded = files.paths
    .filter((path) => path.startsWith(`${MATERIALS}/`))
    .map((path) => ({ fileName: path.slice(MATERIALS.length + 1), material: load(path, parseMaterial) }))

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

/** 바꿀 파일만 담는다. */
export interface NotebookChange {
  settings?: SettingsFile
  vocab?: VocabFile
  studyLog?: StudyLogFile
  material?: StoredMaterial
  review?: ReviewFile
}

/** 함께 저장할 파일들 */
export function toFiles({ settings, vocab, studyLog, material, review }: NotebookChange): FileWrite[] {
  const files: FileWrite[] = []
  if (settings) files.push({ path: SETTINGS, text: toJson(settings) })
  if (vocab) files.push({ path: VOCAB, text: toJson(vocab) })
  if (studyLog) files.push({ path: STUDY_LOG, text: toJson(studyLog) })
  if (material) files.push({ path: materialPath(material.fileName), text: toJson(material.material) })
  if (review) files.push({ path: REVIEW, text: toJson(review) })
  return files
}
