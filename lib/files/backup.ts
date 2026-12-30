import type { DateString } from '@/lib/domain/types'
import { parseMaterial, parseReview, parseSettings, parseStudyLog, parseVocab, type Parsed } from '@/lib/files/format'
import { isNotebookPath, REVIEW, SETTINGS, STUDY_LOG, VOCAB } from '@/lib/files/names'
import type { BrokenFile, Notebook } from '@/lib/files/notebook'
import { batches, byteLength, type FileWrite, type NotebookFiles } from '@/lib/files/remote'

const APP = '표현노트'
const PARSERS: Record<string, (json: string) => Parsed<unknown>> = {
  [SETTINGS]: parseSettings,
  [VOCAB]: parseVocab,
  [STUDY_LOG]: parseStudyLog,
  [REVIEW]: parseReview,
}

export interface Backup {
  files: { path: string; text: string }[]
  /** 읽을 수 없어 가져오지 않는 파일 */
  broken: BrokenFile[]
}

/** 모든 기록을 파일 하나로 만든다. */
export function makeBackup(files: NotebookFiles, date: DateString): { name: string; text: string } {
  const entries = files.paths.map((path) => [path, JSON.parse(files.read(path) ?? 'null')])
  return {
    name: `${APP}_백업_${date}.json`,
    text: `${JSON.stringify({ app: APP, version: 1, files: Object.fromEntries(entries) }, null, 2)}\n`,
  }
}

function sorted(found: { path: string; text: string }[]): Backup {
  const backup: Backup = { files: [], broken: [] }
  for (const { path, text } of found) {
    const parsed = (PARSERS[path] ?? parseMaterial)(text)
    if (parsed.ok) backup.files.push({ path, text })
    else backup.broken.push({ path, reason: parsed.reason })
  }
  return backup
}

/** 내보낸 백업 파일을 읽는다. 백업 파일이 아니면 null */
export function readBackup(text: string): Backup | null {
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    return null
  }
  if (typeof data !== 'object' || data === null || !('app' in data) || data.app !== APP) return null
  if (!('files' in data) || typeof data.files !== 'object' || data.files === null) return null
  return sorted(
    Object.entries(data.files)
      .filter(([path]) => isNotebookPath(path))
      .map(([path, value]) => ({ path, text: `${JSON.stringify(value, null, 2)}\n` })),
  )
}

/** 전에 쓰던 폴더에서 표현노트의 파일만 고른다. 폴더의 파일은 읽기만 한다. */
export async function readFolder(files: Iterable<File>): Promise<Backup> {
  const found = Array.from(files, (file) => ({
    file,
    // 맨 앞은 고른 폴더의 이름이다. 맥은 한글을 풀어서 적는다.
    path: file.webkitRelativePath.split('/').slice(1).join('/').normalize('NFC'),
  })).filter(({ path }) => isNotebookPath(path))
  return sorted(await Promise.all(found.map(async ({ file, path }) => ({ path, text: await file.text() }))))
}

/** 가져오면 사라질 기록이 있는지. 설정만 있으면 없는 것으로 본다. */
export const hasRecords = ({ materials, vocab, studyLog, broken }: Notebook): boolean =>
  materials.length + vocab.words.length + studyLog.records.length + broken.length > 0

/**
 * 지금 기록을 가져온 기록으로 바꾼다. 가져온 것에 설정이 없으면 지금 설정을 둔다.
 * 한 번에 다 보내지 못할 수 있어 자료부터 나눠 쓰고, 단어장과 학습기록과 지울 것은 마지막에 함께 쓴다.
 */
export async function replaceWith(files: NotebookFiles, incoming: Backup['files']): Promise<void> {
  // 깨진 것으로 적어 둔 파일도 바꿀 수 있게 새로 읽는다.
  await files.load()
  const core = incoming.filter(({ path }) => path in PARSERS)
  const materials = incoming.filter(({ path }) => !(path in PARSERS))
  const kept = new Set([SETTINGS, ...incoming.map(({ path }) => path)])
  const gone: FileWrite[] = files.paths.filter((path) => !kept.has(path)).map((path) => ({ path, text: null }))
  for (const group of batches(materials, ({ text }) => byteLength(text))) await files.write(group)
  await files.write([...core, ...gone])
}
