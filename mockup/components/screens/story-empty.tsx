'use client'

import { Fish, progressFish } from '@/mockup/components/fish'
import { useMeme } from '@/mockup/components/meme-provider'
import { Notice } from '@/mockup/components/notice'
import { ScreenFrame } from '@/mockup/components/screen-frame'
import { useStory } from '@/mockup/components/story-provider'
import { Button } from '@/components/ui/button'
import { EXPRESSIONS, type PickChoice } from '@/mockup/lib/mock-data'
import type { ScreenProps } from '@/mockup/lib/screens'

function AllKnownNotice({ go }: Pick<ScreenProps, 'go'>) {
  const { meme } = useMeme()
  const { resetPicks } = useStory()

  return (
    <Notice
      fish={<Fish text={progressFish(10, 10, '^')} />}
      meme={meme('allKnown')}
      actions={
        <Button
          type="button"
          onClick={() => {
            resetPicks({})
            go('2-1')
          }}
        >
          10개 더
        </Button>
      }
    >
      10개 모두 아는 표현이라 이야기는 건너뛸게요.
    </Notice>
  )
}

export function AllKnown({ go }: ScreenProps) {
  return (
    <ScreenFrame srTitle="단어와 이야기: 모두 이미 알아요">
      <AllKnownNotice go={go} />
    </ScreenFrame>
  )
}

export function StoryEmpty({ go }: ScreenProps) {
  const { meme } = useMeme()
  const { resetPicks } = useStory()

  const resume = () => {
    const next: Record<number, PickChoice> = {}
    EXPRESSIONS.slice(0, 4).forEach((item) => {
      next[item.id] = 'learn'
    })
    resetPicks(next)
    go('2-1')
  }

  return (
    <ScreenFrame srTitle="단어와 이야기: 비어 있거나 멈췄을 때">
      <AllKnownNotice go={go} />

      <Notice
        fish={<Fish text="><(o>" />}
        meme={meme('starving')}
        actions={
          <Button type="button" onClick={() => go('1-1')}>
            새 자료 넣기
          </Button>
        }
      >
        이 자료에서는 배울 만한 표현을 찾지 못했어요. 더 긴 글이나 다른 자료를 넣어 보세요.
      </Notice>

      <Notice
        fish={<Fish text={progressFish(4, 10, 'O')} />}
        meme={meme('resumed')}
        actions={
          <Button type="button" onClick={resume}>
            5번째부터 이어 하기
          </Button>
        }
      >
        지난번에 4개까지 골랐어요. 이어서 할까요?
      </Notice>
    </ScreenFrame>
  )
}
