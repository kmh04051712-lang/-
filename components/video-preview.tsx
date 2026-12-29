import { useEffect, useRef } from 'react'
import { PLAYER_HELLO, PLAYER_ORIGIN, playerLength, playerUrl } from '@/lib/domain/player'

/** 이만큼(ms) 답이 없으면 길이를 못 읽은 것으로 본다. */
const PATIENCE = 10_000

interface VideoPreviewProps {
  videoId: string
  /** 읽은 길이(초). 못 읽었으면 0 */
  onLength: (seconds: number) => void
}

/** 넣은 영상을 보여주고 길이를 읽는다. 영상마다 key를 다르게 준다. */
export function VideoPreview({ videoId, onLength }: VideoPreviewProps) {
  const frame = useRef<HTMLIFrameElement>(null)
  const tell = useRef(onLength)
  useEffect(() => {
    tell.current = onLength
  })

  useEffect(() => {
    const player = frame.current
    if (!player) return
    const hello = () => player.contentWindow?.postMessage(PLAYER_HELLO, PLAYER_ORIGIN)
    const finish = (seconds: number) => {
      stop()
      tell.current(seconds)
    }
    const listen = (event: MessageEvent) => {
      if (event.source !== player.contentWindow || event.origin !== PLAYER_ORIGIN) return
      const seconds = playerLength(event.data)
      if (seconds !== null) finish(seconds)
    }
    const asking = setInterval(hello, 500)
    const waiting = setTimeout(() => finish(0), PATIENCE)
    const stop = () => {
      clearInterval(asking)
      clearTimeout(waiting)
      window.removeEventListener('message', listen)
    }
    window.addEventListener('message', listen)
    // 주소는 듣기 시작한 뒤에 넣는다.
    player.src = playerUrl(videoId, window.location.origin)
    return stop
  }, [videoId])

  return (
    <iframe
      ref={frame}
      title="넣은 영상 미리 보기"
      allow="encrypted-media; fullscreen"
      referrerPolicy="strict-origin-when-cross-origin"
      className="aspect-video w-full max-w-96 rounded-lg border"
    />
  )
}
