import { describe, expect, it } from 'vitest'
import { parseVideoId, videoUrl } from '@/lib/domain/youtube'

describe('parseVideoId', () => {
  it.each([
    'https://www.youtube.com/watch?v=9hE5-98ZeCg',
    'https://youtube.com/watch?list=abc&v=9hE5-98ZeCg&t=30s',
    'https://m.youtube.com/watch?v=9hE5-98ZeCg',
    ' https://youtu.be/9hE5-98ZeCg?si=xyz ',
    'https://www.youtube.com/shorts/9hE5-98ZeCg',
    'https://www.youtube.com/live/9hE5-98ZeCg?feature=share',
  ])('%s', (link) => {
    expect(parseVideoId(link)).toBe('9hE5-98ZeCg')
  })

  it.each([
    '',
    '9hE5-98ZeCg',
    'https://www.youtube.com/',
    'https://www.youtube.com/watch?v=short',
    'https://www.youtube.com/playlist?list=PL123',
    'https://youtube.com.example.com/watch?v=9hE5-98ZeCg',
    'https://vimeo.com/12345678901',
  ])('"%s"는 받지 않는다', (link) => {
    expect(parseVideoId(link)).toBeNull()
  })
})

it('장면 주소는 소수점을 버린 초로 만든다', () => {
  expect(videoUrl('9hE5-98ZeCg', 245.9)).toBe('https://www.youtube.com/watch?v=9hE5-98ZeCg&t=245s')
})
