import type { DateString } from '@/lib/domain/types'

/** 내 컴퓨터의 시간으로 오늘 */
export function today(now = new Date()): DateString {
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
}

export function addDays(date: DateString, days: number): DateString {
  const next = new Date(`${date}T00:00:00Z`)
  next.setUTCDate(next.getUTCDate() + days)
  return next.toISOString().slice(0, 10)
}

/** from부터 to까지 지난 날 수. 시계가 어긋나 거꾸로면 0이다. */
export const daysBetween = (from: DateString, to: DateString): number =>
  Math.max(0, Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000))

/** 하루 한도가 풀리는 때(미국 태평양 시간 자정)의 한국 시간. 서머타임이면 오후 4시, 아니면 오후 5시 */
export function quotaResetHour(now = new Date()): 4 | 5 {
  const zone = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Los_Angeles', timeZoneName: 'shortOffset' })
    .formatToParts(now)
    .find(({ type }) => type === 'timeZoneName')?.value
  return zone === 'GMT-7' ? 4 : 5
}
