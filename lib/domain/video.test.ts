import { describe, expect, it } from 'vitest'
import type { Transcript } from '@/lib/domain/transcript'
import { isWholeSentence, joinFragments, readVideoForm, sceneUrl, skipsTooMuch, videoMaterial } from '@/lib/domain/video'
import { parseMaterial, toJson } from '@/lib/files/format'

const LINK = 'https://youtu.be/jNQXAC9IVRw'
const transcript = (...times: number[]): Transcript => ({
  dialogues: [
    { topic: '코끼리 구경', sentences: times.map((time, i) => ({ id: i + 1, time, text: `Sentence ${i}.`, clear: true })) },
  ],
})

describe('readVideoForm', () => {
  it('링크와 구간을 초로 바꾼다', () => {
    expect(readVideoForm(LINK, '3:00', '13:00')).toEqual({
      ok: true,
      input: { videoId: 'jNQXAC9IVRw', from: 180, to: 780 },
    })
    expect(readVideoForm(LINK, '1:15:00', '1:20:00')).toMatchObject({ input: { from: 4500, to: 4800 } })
  })
  it.each([
    ['', '0:00', '10:00', 'link', null],
    ['https://example.com/watch?v=jNQXAC9IVRw', '0:00', '10:00', 'link', '유튜브'],
    [LINK, '5:00', '3:00', 'range', '늦어야'],
    [LINK, '3:00', '3:00', 'range', '늦어야'],
    [LINK, '0:00', '60:01', 'range', '60분까지'],
    [LINK, '3', '10:00', 'range', '분:초'],
  ])('%s %s~%s은 잠근다', (link, start, end, at, reason) => {
    const form = readVideoForm(link, start, end)
    expect(form).toMatchObject({ ok: false, at })
    if (!form.ok) expect(form.reason).toEqual(reason === null ? null : expect.stringContaining(reason))
  })
})

describe('videoMaterial', () => {
  const input = { videoId: 'jNQXAC9IVRw', from: 180, to: 780 }
  it('저장할 수 있는 자료가 된다', () => {
    const material = videoMaterial(input, transcript(180, 200.6, 779), '2026-12-29')!
    expect(parseMaterial(toJson(material))).toEqual({ ok: true, value: material })
    expect(material.sentences.map(({ time }) => time)).toEqual(['3:00', '3:20', '12:59'])
    expect(material.parts).toEqual([
      { no: '1', from: '3:00', to: '13:00', topic: '코끼리 구경', splitBy: 'range', status: 'transcribed' },
    ])
  })
  it('잘라 낸 구간 기준으로 답하면 원본 시간으로 옮긴다', () => {
    expect(videoMaterial(input, transcript(0, 20, 60), '2026-12-29')?.sentences[0].time).toBe('2:00')
  })
  it('시간이 거의 다 구간 밖이면 쓰지 않는다', () => {
    expect(videoMaterial(input, transcript(3000, 3001, 200), '2026-12-29')).toBeNull()
  })
  it('AI가 잘 들렸다고 해도 끊긴 문장은 표시한다', () => {
    const cut = transcript(180, 190, 200)
    cut.dialogues[0].sentences[0].text = 'workflow was not an option.'
    cut.dialogues[0].sentences[2].text = "If you're able to detect it, whatever"
    expect(videoMaterial(input, cut, '2026-12-29')?.sentences.map(({ clear }) => clear)).toEqual([false, true, false])
  })
})

describe('화자 (D32)', () => {
  const talk = (...said: [string, string][]): Transcript => ({
    dialogues: [{ topic: '대화', sentences: said.map(([speaker, text], id) => ({ id, time: id * 5, text, clear: true, speaker })) }],
  })

  it('화자가 바뀌면 끝나지 않은 말도 잇지 않는다', () => {
    const joined = joinFragments(talk(['A', 'So we were'], ['A', 'going home.'], ['A', 'And then'], ['B', 'Yeah.']))
    expect(joined.map(({ speaker, text }) => `${speaker}: ${text}`)).toEqual(['A: So we were going home.', 'A: And then', 'B: Yeah.'])
  })

  it('이름은 그대로, 모르는 화자는 A부터 적어 저장한다', () => {
    const material = videoMaterial(
      { videoId: 'jNQXAC9IVRw', from: 0, to: 60 },
      talk(['Host', 'Welcome back.'], ['Elon Musk', 'Thanks.'], ['Elon', 'It is good.']),
      '2026-12-30',
    )
    expect(material?.sentences.map(({ speaker }) => speaker)).toEqual(['A', 'Elon Musk', 'Elon Musk'])
  })
})

describe('joinFragments', () => {
  const join = (...dialogues: [string, boolean?][][]) =>
    joinFragments({
      dialogues: dialogues.map((items) => ({
        topic: 't',
        sentences: items.map(([text, clear = true], i) => ({ id: i + 1, time: i * 5, text, clear })),
      })),
    })
  it('자막처럼 끊긴 조각을 문장으로 잇고 첫 조각의 시간을 쓴다', () => {
    const result = join([['We left.'], ['And one day I woke up'], ['with three days', false], ['until the deadline.'], ['Sorry.']])
    expect(result.map(({ id, time, text, clear }) => [id, time, text, clear])).toEqual([
      [1, 0, 'We left.', true],
      [2, 5, 'And one day I woke up with three days until the deadline.', false],
      [3, 20, 'Sorry.', true],
    ])
  })
  it('말이 끊긴 곳과 대화의 경계는 넘지 않는다', () => {
    expect(join([['Wait, no—'], ['Yes.'], ['And then']], [['Hello.']])).toHaveLength(4)
  })
  it('문장부호가 없으면 끝없이 잇지 않는다', () => {
    const result = join(Array.from({ length: 40 }, () => ['one two three four five'] as [string]))
    expect(result.map(({ text }) => text.split(' ').length)).toEqual([80, 80, 40])
  })
})

it('크게 건너뛴 받아쓰기를 알아본다', () => {
  expect(skipsTooMuch([13, 20, 54, 602])).toBe(true)
  expect(skipsTooMuch([0, 30, 60, 90, 180, 200, 230, 260, 290, 320, 350])).toBe(false)
  // 영상이 구간보다 짧은 것은 건너뛴 것이 아니다.
  expect(skipsTooMuch([1, 5, 16])).toBe(false)
  expect(skipsTooMuch([5])).toBe(false)
})

it.each([
  ['"Really?"', true], ['Yes…', true], ['(Laughs.)', true], ['3 of us left.', true],
  ['and then we left.', false], ['They have really', false], ['Wait, no—', false],
])('%s → %s', (text, whole) => expect(isWholeSentence(text)).toBe(whole))

it('장면 주소는 유튜브로만 간다', () => {
  expect(sceneUrl('https://www.youtube.com/watch?v=jNQXAC9IVRw', '1:05')).toBe(
    'https://www.youtube.com/watch?v=jNQXAC9IVRw&t=65s',
  )
  expect(sceneUrl('javascript:alert(1)', '1:05')).toBeNull()
  expect(sceneUrl('https://www.youtube.com/watch?v=jNQXAC9IVRw', undefined)).toBeNull()
  expect(sceneUrl(undefined, '1:05')).toBeNull()
})
