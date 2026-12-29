import { describe, expect, it } from 'vitest'
import { loadVoices, pickVoice } from '@/lib/speech'

const voice = (lang: string, localService = true, isDefault = false) => ({ lang, localService, default: isDefault })

describe('pickVoice', () => {
  it('영어 목소리만 고르고, 없으면 고르지 않는다', () => {
    expect(pickVoice([voice('ko-KR', true, true)])).toBeUndefined()
    expect(pickVoice([voice('ko-KR', true, true), voice('en-GB')])?.lang).toBe('en-GB')
  })
  it('컴퓨터 안의 목소리가 먼저이고, 그다음이 미국 영어다', () => {
    expect(pickVoice([voice('en-US', false), voice('en-GB'), voice('en-US')])).toEqual(voice('en-US'))
    expect(pickVoice([voice('en-US', false), voice('en-GB')])).toEqual(voice('en-GB'))
    expect(pickVoice([voice('en_US', false)])?.lang).toBe('en_US')
  })
})

describe('loadVoices', () => {
  /** 목록이 나눠서 오는 브라우저 */
  function synth(steps: ReturnType<typeof voice>[][]) {
    const target = new EventTarget()
    let now: ReturnType<typeof voice>[] = []
    steps.forEach((list, index) =>
      setTimeout(() => {
        now = list
        target.dispatchEvent(new Event('voiceschanged'))
      }, index * 5),
    )
    return Object.assign(target, { getVoices: () => now as SpeechSynthesisVoice[] }) as never
  }

  it('온라인 목소리가 먼저 와도 컴퓨터 안의 목소리를 기다린다', async () => {
    const online = voice('en-US', false)
    expect(pickVoice(await loadVoices(synth([[online], [online, voice('en-US')]])))).toEqual(voice('en-US'))
  })
  it('끝내 없으면 온 것을 쓴다', async () => {
    expect(await loadVoices(synth([[voice('en-US', false)]]), 30)).toEqual([voice('en-US', false)])
  })
})
