import { describe, expect, it } from 'vitest'
import { EMPTY_DRAFT } from '@/lib/domain/blanks'
import { firstLetters, hintStage, locateKo, markKo, openHint, openHintByKey } from '@/lib/domain/hints'

const KO = '"걱정 마." 그녀가 말했다. "어떻게든 방법을 찾을 거야."'

describe('힌트 (W4, D39)', () => {
  it('표현마다 뜻, 첫 글자, 정답 순서로 하나씩 연다', () => {
    const steps = [EMPTY_DRAFT]
    for (let step = 0; step < 4; step += 1) steps.push(openHint(steps.at(-1)!, 'x1'))
    expect(steps.map((draft) => hintStage(draft, 'x1'))).toEqual([0, 1, 2, 3, 3])
    expect(steps[4]).toEqual({ inputs: {}, meaning: ['x1'], letter: ['x1'], revealed: ['x1'] })
    expect(hintStage(steps[4], 'x2')).toBe(0)
  })

  it('단축키는 첫 글자까지만 열고, 정답은 다른 키로 그 뒤에만 연다 (D40)', () => {
    const press = (...answers: boolean[]) =>
      hintStage(answers.reduce((draft, answer) => openHintByKey(draft, 'x1', answer), EMPTY_DRAFT), 'x1')
    expect(press(true)).toBe(0)
    expect(press(false, true)).toBe(1)
    expect(press(false, false, false, false)).toBe(2)
    expect(press(false, false, true)).toBe(3)
    expect(press(false, false, true, true, false)).toBe(3)
  })

  it('첫 글자는 단어마다 보여준다', () => {
    expect(firstLetters('ended up')).toBe('e… u…')
  })

  it.each([
    ['한 곳', ['방법을 찾을 거야'], ['방법을 찾을 거야']],
    ['떨어진 두 곳은 해석의 순서로', ['찾을 거야', '어떻게든'], ['어떻게든', '찾을 거야']],
    ['해석에 없음', ['찾아내다'], undefined],
    ['여러 번 나와 알 수 없음', ['"'], undefined],
    ['서로 겹침', ['방법을 찾을', '찾을 거야'], undefined],
    ['비어 있음', [], undefined],
    ['전에 뽑은 자료', undefined, undefined],
  ])('해석에서 찾기: %s', (_, parts, found) => {
    expect(locateKo(KO, parts)?.map(({ start, end }) => KO.slice(start, end))).toEqual(found)
  })

  it('표현마다 해석을 나누고, 색칠할 곳을 모르면 따로 알린다', () => {
    const { segments, unmarked } = markKo(KO, [
      { id: 'x1', koParts: ['찾을 거야'] },
      { id: 'x2', koParts: ['걱정 마'] },
      { id: 'x3', koParts: ['방법을 찾을'] },
      { id: 'x4' },
    ])
    expect(segments.map(({ text }) => text).join('')).toBe(KO)
    expect(segments.filter(({ id }) => id)).toEqual([{ id: 'x2', text: '걱정 마' }, { id: 'x1', text: '찾을 거야' }])
    expect(unmarked).toEqual(['x3', 'x4'])
  })
})
