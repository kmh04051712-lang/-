import { describe, expect, it } from 'vitest'
import { materialFileName, titleFromText } from '@/lib/files/names'

const DAY = '2026-12-29'

describe('materialFileName', () => {
  it.each([
    ['막차를 놓친 날', '2026-12-29_막차를 놓친 날.json'],
    ['a/b\\c:d*e?f"g<h>i|j', '2026-12-29_abcdefghij.json'],
    ['줄\n바꿈\t탭', '2026-12-29_줄바꿈탭.json'],
    [' ..점과 공백.. ', '2026-12-29_점과 공백.json'],
    ['???', '2026-12-29_제목 없음.json'],
  ])('%j', (title, name) => expect(materialFileName(DAY, title, [])).toBe(name))

  it('겹치면 비어 있는 번호를 붙인다', () => {
    const names = ['2026-12-29_Cafe.json', '2026-12-29_cafe-2.json']
    expect(materialFileName(DAY, 'cafe', names)).toBe('2026-12-29_cafe-3.json')
    expect(materialFileName(DAY, '카페', ['2026-12-29_카페.json'.normalize('NFD')])).toBe('2026-12-29_카페-2.json')
  })
})

it('제목은 첫 문장의 앞 20자이고 글자를 반으로 자르지 않는다', () => {
  expect(titleFromText('We missed the last train, and nobody had a car.')).toBe('We missed the last t')
  expect(titleFromText(`${'가'.repeat(19)}😀끝`)).toBe(`${'가'.repeat(19)}😀`)
})
