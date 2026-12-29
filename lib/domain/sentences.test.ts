import { describe, expect, it } from 'vitest'
import { splitSentences } from '@/lib/domain/sentences'

describe('splitSentences', () => {
  it('기획서의 예시를 그대로 나눈다', () => {
    const text = `We missed the last train, and nobody had a car. "Don't worry," she said. "We'll figure something out." Ten minutes later, she had found us a ride.`
    expect(splitSentences(text)).toEqual([
      'We missed the last train, and nobody had a car.',
      `"Don't worry," she said. "We'll figure something out."`,
      'Ten minutes later, she had found us a ride.',
    ])
  })

  it.each([
    ['Mr. Kim met Dr. Lee. They talked.', 2],
    ['J. K. Rowling wrote it. So do I. We agree.', 3],
    ['We left at 5 p.m. The train was late.', 2],
    ['The U.S. Army arrived. It costs $3.50 now.', 2],
    ['I like tea, e.g. Earl Grey. No. I mean it.', 3],
    ['"Wait!" he said. "What?" she asked.', 2],
    ['Well... maybe not. Really?! Yes!', 3],
    ['i went home. it was late.', 2],
    ['One line\nwrapped here.\n\nA title without a dot\n\nEnd.', 3],
    ['끝이 없는 문장 no dot', 1],
    ['*** \n\n 123. \n\n ...', 0],
    ['', 0],
  ])('%j → %i문장', (text, count) => expect(splitSentences(text)).toHaveLength(count))

  it('글자를 잃거나 더하지 않는다', () => {
    const text = 'He said, "I\'m tired. Let\'s go." We did (finally). “Curly?” Yes…  Done'
    expect(splitSentences(text).join(' ')).toBe(text.replace(/\s+/g, ' '))
  })
})
