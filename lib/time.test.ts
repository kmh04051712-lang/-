import { describe, expect, it } from 'vitest'
import { formatTime, parseTime } from '@/lib/time'

describe('formatTime', () => {
  it.each([
    [0, '0:00'],
    [9, '0:09'],
    [60, '1:00'],
    [761, '12:41'],
    [3600, '60:00'],
    [59.6, '1:00'],
    [-5, '0:00'],
  ])('%s초는 %s', (seconds, text) => {
    expect(formatTime(seconds)).toBe(text)
  })
})

describe('parseTime', () => {
  it.each([
    ['0:00', 0],
    ['3:00', 180],
    ['12:41', 761],
    ['60:00', 3600],
    [' 3:05 ', 185],
  ])('"%s"는 %s초', (text, seconds) => {
    expect(parseTime(text)).toBe(seconds)
  })

  it.each(['', '3', '3:5', '3:60', '-1:00', '1:02:03', '삼분'])('"%s"는 시간이 아니다', (text) => {
    expect(parseTime(text)).toBeNull()
  })

  it('바꾼 글자를 다시 읽으면 같은 시간이다', () => {
    for (let seconds = 0; seconds <= 3600; seconds += 1) {
      expect(parseTime(formatTime(seconds))).toBe(seconds)
    }
  })
})
