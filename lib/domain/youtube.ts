const ID = /^[\w-]{11}$/

/** 유튜브 링크에서 영상 번호를 꺼낸다. 유튜브 링크가 아니면 null */
export function parseVideoId(link: string): string | null {
  let url: URL
  try {
    url = new URL(link.trim())
  } catch {
    return null
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null

  const host = url.hostname.replace(/^(www|m|music)\./, '')
  const [first, second] = url.pathname.split('/').filter(Boolean)
  let id: string | null | undefined
  if (host === 'youtu.be') id = first
  else if (host === 'youtube.com') {
    if (first === 'watch') id = url.searchParams.get('v')
    else if (first === 'shorts' || first === 'live' || first === 'embed') id = second
  }
  return id && ID.test(id) ? id : null
}

export function videoUrl(videoId: string, seconds?: number): string {
  const base = `https://www.youtube.com/watch?v=${videoId}`
  return seconds === undefined ? base : `${base}&t=${Math.max(0, Math.floor(seconds))}s`
}
