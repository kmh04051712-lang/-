import type { DateString } from '@/lib/domain/types'

export const SETTINGS = '설정.json'
export const VOCAB = '단어장.json'
export const STUDY_LOG = '학습기록.json'
export const REVIEW = '복습.json'
export const MATERIALS = '자료'

export const materialPath = (fileName: string) => `${MATERIALS}/${fileName}`

const TITLE_LENGTH = 20

/** 글의 제목은 첫 문장의 앞 20자다 (D4). */
export function titleFromText(firstSentence: string): string {
  return Array.from(firstSentence.replace(/\s+/g, ' ').trim()).slice(0, TITLE_LENGTH).join('').trim()
}

/** 날짜_제목.json. 못 쓰는 문자는 빼고, 겹치면 끝에 -2, -3을 붙인다 (D4). */
export function materialFileName(date: DateString, title: string, existing: Iterable<string>): string {
  const clean = title
    .normalize('NFC')
    .replace(/[\\/:*?"<>|\u0000-\u001f\u007f]/g, '')
    .replace(/\s+/g, ' ')
    .replace(/^[\s.]+|[\s.]+$/g, '')
  const base = `${date}_${clean || '제목 없음'}`
  // 윈도우는 대소문자가 달라도 같은 파일로 본다.
  const taken = new Set(Array.from(existing, (name) => name.normalize('NFC').toLowerCase()))
  for (let count = 1; ; count += 1) {
    const name = count === 1 ? `${base}.json` : `${base}-${count}.json`
    if (!taken.has(name.toLowerCase())) return name
  }
}

/** 앱이 쓰는 경로인지. 서버와 가져오기에서 다른 이름은 받지 않는다. */
export function isNotebookPath(path: string): boolean {
  if ([SETTINGS, VOCAB, STUDY_LOG, REVIEW].includes(path)) return true
  const [directory, name, ...rest] = path.split('/')
  return (
    directory === MATERIALS &&
    rest.length === 0 &&
    name !== undefined &&
    name.length <= 200 &&
    /^[^\\:*?"<>|\u0000-\u001f\u007f]+\.json$/i.test(name)
  )
}
