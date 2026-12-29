'use client'

import {
  CUT_END_FISH,
  CUT_LONG_FISH,
  CUT_NONE_FISH,
  CUT_START_FISH,
  Fish,
} from '@/mockup/components/fish'
import { useMeme } from '@/mockup/components/meme-provider'
import { Notice } from '@/mockup/components/notice'
import { ScreenFrame } from '@/mockup/components/screen-frame'
import { Button } from '@/components/ui/button'
import type { ScreenProps } from '@/mockup/lib/screens'

export function CutCases({ go }: ScreenProps) {
  const { meme } = useMeme()

  return (
    <ScreenFrame srTitle="넣기: 끊긴 대화의 다른 경우">
      <Notice
        fish={<Fish text={CUT_START_FISH} />}
        meme={meme('cutStart')}
        actions={
          <Button type="button" onClick={() => go('1-3')}>
            이 대화도 포함하기
          </Button>
        }
      >
        시작부분에서 대화가 끊겼습니다. 3:00에서 잘렸습니다. 이 대화는 2:35에 시작해 3:20까지 이어집니다. 퀴즈에서 뺀 구간: 3:00-3:20
      </Notice>

      <Notice
        fish={<Fish text={CUT_END_FISH} />}
        meme={meme('cutEndOpen')}
        actions={
          <Button type="button" onClick={() => go('1-3')}>
            이 대화부터 이어서 분석하기
          </Button>
        }
      >
        이 대화는 14:00 이후에도 이어집니다. 퀴즈에서 뺀 구간: 12:41-13:00
      </Notice>

      <Notice
        fish={<Fish text={CUT_LONG_FISH} />}
        meme={meme('cutLong')}
        actions={
          <>
            <Button type="button" onClick={() => go('1-3')}>
              이 대화도 포함하기
            </Button>
            <Button type="button" variant="outline" onClick={() => go('1-3')}>
              이 대화부터 이어서 분석하기
            </Button>
          </>
        }
      >
        이 대화는 10:30에 시작해 13:25까지 이어집니다. 퀴즈에서 뺀 구간: 12:00-13:00. 이 대화의 앞부분 10:30-12:00은 퀴즈에 남아 있습니다.
      </Notice>

      <Notice
        fish={<Fish text={CUT_NONE_FISH} />}
        meme={meme('cutNothingLeft')}
        actions={
          <Button type="button" onClick={() => go('1-2')}>
            시간 다시 정하기
          </Button>
        }
      >
        끊긴 대화를 빼니 남는 내용이 없어요. 구간을 조금 더 길게 잡아 주세요.
      </Notice>
    </ScreenFrame>
  )
}
