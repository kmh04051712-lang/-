/** 붙여 넣는 글의 최대 길이 (D9) */
export const MAX_TEXT_LENGTH = 10_000
/** 이보다 짧으면 이야기도 짧다고 알린다 (I1). */
export const SHORT_TEXT_SENTENCES = 5

const TITLES = new Set(
  'mr mrs ms dr prof sr jr st vs mt gen col sgt capt lt rev hon gov sen rep e.g i.e cf'.split(' '),
)
/** 문장 끝에도 오는 줄임말. 다음 낱말이 문장의 첫 낱말다울 때만 나눈다. */
const SOFT = new Set('etc inc ltd co corp dept approx jan feb mar apr jun jul aug sep sept oct nov dec'.split(' '))
const STARTERS = new Set(
  'a an the i we you he she it they this that these those there here my our your his her its their but and so or then when what why how who where if in on at after before as while no yes'.split(
    ' ',
  ),
)
const SPEECH = 'said|asked|replied|answered|whispered|shouted|yelled|added|told|cried|murmured|muttered'
/** "..." she said. 처럼 말한 사람으로 끝난 곳 */
const SPEECH_TAG = new RegExp(`[,?!.…][”"]\\s+(?:[\\w'’]+\\s+){0,3}(?:${SPEECH})(?:\\s+[\\w'’]+){0,3}\\.$`)

function endsSentence(before: string, end: string, next: string): boolean {
  const lower = /^[a-z]/.test(next)
  // "Wait!" he said. / Well... maybe
  if (lower && (/["'”’)\]]$/.test(end) || /…|\.\./.test(end))) return false
  // "Don't worry," she said. "We'll be fine." 은 한 사람의 말이라 나누지 않는다 (기획서의 예시).
  if (/^["“]/.test(next) && SPEECH_TAG.test(before)) return false
  if (end !== '.') return true

  const words = before.slice(0, -1).split(/\s+/)
  const last = (words.at(-1) ?? '').replace(/^["'“‘([]+/, '')
  const previous = words.at(-2)
  const key = last.toLowerCase()
  if (TITLES.has(key)) return false
  if (key === 'no' && /^\d/.test(next)) return false
  // J. K. Rowling. 다만 "So do I."는 문장의 끝이다.
  if (/^[A-Z]$/.test(last) && last !== 'I' && (!previous || /^[A-Z]/.test(previous))) return false
  if (SOFT.has(key) || /^(?:[a-z]\.)+[a-z]$/.test(key)) {
    const first = next.replace(/^["'“‘([]+/, '').match(/^[A-Za-z]+/)?.[0] ?? ''
    return /^[A-Z]/.test(first) && STARTERS.has(first.toLowerCase())
  }
  return true
}

/** 붙여 넣은 글을 문장으로 나눈다. 빈 줄은 늘 경계이고, 줄바꿈 하나는 띄어쓰기로 본다. */
export function splitSentences(text: string): string[] {
  const sentences: string[] = []
  for (const block of text.replace(/\r\n?/g, '\n').split(/\n\s*\n/)) {
    const paragraph = block.replace(/\s+/g, ' ').trim()
    let start = 0
    for (const match of paragraph.matchAll(/([.!?…]+["'”’)\]]*)\s/g)) {
      const cut = match.index + match[1].length
      if (!endsSentence(paragraph.slice(start, cut), match[1], paragraph.slice(cut + 1))) continue
      sentences.push(paragraph.slice(start, cut))
      start = cut + 1
    }
    sentences.push(paragraph.slice(start))
  }
  return sentences.map((sentence) => sentence.trim()).filter((sentence) => /[A-Za-z]/.test(sentence))
}
