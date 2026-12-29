type Voice = Pick<SpeechSynthesisVoice, 'lang' | 'localService' | 'default'>

const isEnglish = ({ lang }: Voice) => /^en\b/i.test(lang.replace('_', '-'))
const isAmerican = ({ lang }: Voice) => /^en-us$/i.test(lang.replace('_', '-'))

/** 내 컴퓨터 안에서 읽는 목소리를 먼저 쓴다. 온라인 목소리는 표현을 밖으로 보내기 때문이다. 그다음은 미국 영어다. */
export function pickVoice<T extends Voice>(voices: T[]): T | undefined {
  const score = (voice: T) => Number(voice.localService) * 4 + Number(isAmerican(voice)) * 2 + Number(voice.default)
  return voices.filter(isEnglish).sort((a, b) => score(b) - score(a))[0]
}

/**
 * 목소리 목록은 처음에 비어 있다가 나눠서 온다. Edge는 온라인 목소리를 먼저 준다 (2026-12-30 확인).
 * 컴퓨터 안의 영어 목소리가 올 때까지 잠깐 기다리고, 없으면 그때까지 온 것을 쓴다.
 */
export function loadVoices(
  synth: Pick<SpeechSynthesis, 'getVoices' | 'addEventListener' | 'removeEventListener'>,
  wait = 1000,
): Promise<SpeechSynthesisVoice[]> {
  const ready = () => synth.getVoices().some((voice) => voice.localService && isEnglish(voice))
  if (ready()) return Promise.resolve(synth.getVoices())
  return new Promise((resolve) => {
    const done = () => {
      clearTimeout(timer)
      synth.removeEventListener('voiceschanged', check)
      resolve(synth.getVoices())
    }
    const check = () => {
      if (ready()) done()
    }
    const timer = setTimeout(done, wait)
    synth.addEventListener('voiceschanged', check)
  })
}

/** 영어로 읽는다. 읽던 것은 멈춘다. 영어 목소리가 없거나 읽지 못하면 false다. AI를 부르지 않는다. */
export async function speak(text: string): Promise<boolean> {
  const synth = typeof window === 'undefined' ? undefined : window.speechSynthesis
  if (!synth) return false
  const voice = pickVoice(await loadVoices(synth))
  if (!voice) return false
  synth.cancel()
  return new Promise((resolve) => {
    const speech = new SpeechSynthesisUtterance(text)
    speech.voice = voice
    speech.lang = voice.lang
    speech.rate = 0.9
    speech.onend = () => resolve(true)
    // 다른 단어를 눌러 멈춘 것은 실패가 아니다.
    speech.onerror = ({ error }) => resolve(error === 'canceled' || error === 'interrupted')
    synth.speak(speech)
  })
}
