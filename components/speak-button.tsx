'use client'

import { useState } from 'react'
import { Volume2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { speak } from '@/lib/speech'
import { cn } from '@/lib/utils'

/** 표현의 발음을 듣는 버튼. 답이 드러나므로 빈칸을 푸는 동안에는 두지 않는다. */
export function SpeakButton({ text, className }: { text: string; className?: string }) {
  const [failed, setFailed] = useState(false)
  return (
    <span className={cn('inline-flex items-center gap-2 self-center', className)}>
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        aria-label={`${text} 발음 듣기`}
        title="발음 듣기"
        onClick={() => void speak(text).then((ok) => setFailed(!ok))}
      >
        <Volume2 aria-hidden="true" />
      </Button>
      {failed ? (
        <span role="status" className="text-base">
          영어 음성을 재생하지 못했어요. 컴퓨터에 영어 음성이 설치돼 있는지 확인해 주세요.
        </span>
      ) : null}
    </span>
  )
}
