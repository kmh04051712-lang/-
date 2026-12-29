'use client'

import { FishBubbles, staticFish } from '@/mockup/components/fish'
import { useMeme } from '@/mockup/components/meme-provider'
import { PartCard } from '@/mockup/components/part-card'
import { ScreenFrame } from '@/mockup/components/screen-frame'
import { Button } from '@/components/ui/button'
import { READING_PARTS } from '@/mockup/lib/mock-data'
import type { ScreenProps } from '@/mockup/lib/screens'

export function Reading({ go }: ScreenProps) {
  const { meme } = useMeme()
  const line = meme('reading')

  return (
    <ScreenFrame srTitle="넣기: 읽는 중">
      <div className="flex items-start gap-6">
        <div className="w-40 shrink-0 pt-0.5">
          <FishBubbles text={staticFish()} bubbles={['.', 'o', 'O']} />
        </div>
        <div className="flex flex-col gap-2">
          {line ? <p className="text-xl font-semibold">{line}</p> : null}
          <p className="text-base">영상을 읽는 중이에요.&nbsp; 3:00 ~ 28:00</p>
        </div>
      </div>

      <div className="flex flex-col gap-4">
        {READING_PARTS.map((part) => (
          <PartCard
            key={part.id}
            part={part}
            action={
              part.id === 'p1' ? (
                <Button type="button" onClick={() => go('2-1')}>
                  먼저 공부하기
                </Button>
              ) : undefined
            }
          />
        ))}
      </div>

      <p className="text-base text-muted-foreground">닫아도 받아쓴 문장은 폴더에 남아 있어요.</p>
    </ScreenFrame>
  )
}
