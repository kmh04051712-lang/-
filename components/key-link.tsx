import { ExternalLink } from 'lucide-react'
import { buttonVariants } from '@/components/ui/button'

/** 내 Gemini API 키를 보거나 새로 만드는 구글의 화면 */
const KEY_PAGE = 'https://aistudio.google.com/apikey'

export function KeyLink() {
  return (
    <a
      href={KEY_PAGE}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="내 API 키 보기, 구글 AI 스튜디오 (새 탭)"
      className={buttonVariants({ variant: 'outline', className: 'self-start' })}
    >
      내 API 키 보기
      <ExternalLink aria-hidden="true" />
    </a>
  )
}
