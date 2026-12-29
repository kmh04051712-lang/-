import { describe, expect, it } from 'vitest'
import { playerLength, playerUrl, rangeBar } from './player'

const message = (event: string, info: unknown) => JSON.stringify({ event, info })

describe('유튜브 플레이어의 영상 길이 (D7, D37)', () => {
  it('첫 메시지에서 길이를 읽고, 볼 수 없는 영상은 0이다', () => {
    expect(playerLength(message('initialDelivery', { duration: 2451.4 }))).toBe(2451)
    expect(playerLength(message('initialDelivery', { duration: 0 }))).toBe(0)
    expect(playerLength(message('onError', 150))).toBe(0)
    expect(playerLength(message('infoDelivery', { duration: 19 }))).toBe(19)
  })

  it('다른 메시지와 깨진 메시지는 무시한다', () => {
    for (const data of [message('onReady', null), message('infoDelivery', { volume: 1 }), message('infoDelivery', { duration: 0 }), message('initialDelivery', { duration: '9' }), 'x', 'null', { event: 'onError' }, null])
      expect(playerLength(data)).toBeNull()
  })

  it('주소에 영상 번호와 앱의 주소를 넣는다', () => {
    expect(playerUrl('jNQXAC9IVRw', 'http://localhost:3000')).toBe(
      'https://www.youtube-nocookie.com/embed/jNQXAC9IVRw?enablejsapi=1&origin=http%3A%2F%2Flocalhost%3A3000',
    )
  })

  it('막대의 눈금은 영상 길이까지이고, 끝이 넘으면 영상 끝에 둔다', () => {
    expect(rangeBar(0, 600, 5400)).toEqual({ max: 5400, step: 10, value: [0, 600] })
    expect(rangeBar(0, 600, 19)).toEqual({ max: 19, step: 1, value: [0, 19] })
    expect(rangeBar(20, 600, 19)).toBeNull()
  })
})
