import { expect, it } from 'vitest'
import { addDays, quotaResetHour, today } from '@/lib/domain/dates'

it('오늘은 내 컴퓨터의 날짜다', () => {
  expect(today(new Date(2026, 0, 5, 0, 1))).toBe('2026-01-05')
  expect(today(new Date(2026, 11, 31, 23, 59))).toBe('2026-12-31')
})

it('달과 해를 넘겨 더한다', () => {
  expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
  expect(addDays('2028-02-28', 1)).toBe('2028-02-29')
  expect(addDays('2026-12-29', 3)).toBe('2027-01-01')
})

it('한도는 서머타임이면 오후 4시, 아니면 5시에 풀린다', () => {
  expect(quotaResetHour(new Date('2026-12-29T00:00:00Z'))).toBe(5)
  expect(quotaResetHour(new Date('2026-07-01T00:00:00Z'))).toBe(4)
})
