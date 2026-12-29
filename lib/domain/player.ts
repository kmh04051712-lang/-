/** 쿠키를 덜 쓰는 유튜브 플레이어. 유튜브의 스크립트는 앱에 넣지 않고 메시지만 주고받는다 (D37). */
export const PLAYER_ORIGIN = 'https://www.youtube-nocookie.com'

export const playerUrl = (videoId: string, origin: string): string =>
  `${PLAYER_ORIGIN}/embed/${videoId}?enablejsapi=1&origin=${encodeURIComponent(origin)}`

/** 플레이어에게 상태를 알려 달라고 하는 말 */
export const PLAYER_HELLO = JSON.stringify({ event: 'listening', id: 1, channel: 'widget' })

/** 플레이어의 첫 메시지에서 영상 길이(초)를 꺼낸다. 볼 수 없는 영상은 0, 다른 메시지는 null이다. */
export function playerLength(data: unknown): number | null {
  if (typeof data !== 'string') return null
  try {
    const { event, info } = JSON.parse(data)
    if (event === 'onError') return 0
    if (event !== 'initialDelivery' && event !== 'infoDelivery') return null
    const length = info?.duration
    if (typeof length !== 'number' || !Number.isFinite(length)) return null
    return length > 0 ? Math.floor(length) : event === 'initialDelivery' ? 0 : null
  } catch {
    return null
  }
}

const STEP = 10

/** 영상 길이에 맞춘 막대의 눈금과 두 손잡이. 고른 시작이 영상 밖이면 null이다 (D7). */
export function rangeBar(from: number, to: number, length: number): { max: number; step: number; value: [number, number] } | null {
  const end = Math.min(to, length)
  if (from >= end) return null
  // 짧은 영상은 1초씩 움직인다.
  return { max: length, step: length <= STEP * 60 ? 1 : STEP, value: [from, end] }
}
