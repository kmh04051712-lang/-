'use client'

import { ActionNote, Notice } from '@/mockup/components/notice'
import { CUT_END_FISH, Fish } from '@/mockup/components/fish'
import { useMeme } from '@/mockup/components/meme-provider'
import { ScreenFrame } from '@/mockup/components/screen-frame'
import { TimeLink } from '@/mockup/components/time-link'
import { Button } from '@/components/ui/button'
import { CUT_END_BAR } from '@/mockup/lib/mock-data'
import type { ScreenProps } from '@/mockup/lib/screens'

export function CutEnd({ go }: ScreenProps) {
  const { meme } = useMeme()
  const total = CUT_END_BAR.endSec - CUT_END_BAR.startSec
  const cutPercent = ((CUT_END_BAR.cutSec - CUT_END_BAR.startSec) / total) * 100

  return (
    <ScreenFrame srTitle="넣기: 끝에서 끊긴 대화">
      <Notice fish={<Fish text={CUT_END_FISH} />} meme={meme('cutEnd')}>
        끝부분에서 대화가 끊겼습니다. 13:00에서 잘렸습니다.
      </Notice>

      <section aria-label="끊긴 구간" className="flex flex-col gap-4 rounded-xl border bg-card p-6">
        <div className="relative flex h-14 w-full overflow-hidden rounded-lg border">
          <div
            className="flex items-center justify-center bg-state-form text-base font-medium"
            style={{ width: `${cutPercent}%` }}
          >
            퀴즈에서 뺌
          </div>
          <div
            className="flex flex-1 items-center justify-center border-l-2 border-dashed border-input text-base text-muted-foreground"
          >
            넣은 구간 밖
          </div>
        </div>
        <div className="relative h-7">
          <span className="absolute left-0">
            <TimeLink time={CUT_END_BAR.start} />
          </span>
          <span className="absolute -translate-x-1/2" style={{ left: `${cutPercent}%` }}>
            <TimeLink time={CUT_END_BAR.cut} />
          </span>
          <span className="absolute right-0">
            <TimeLink time={CUT_END_BAR.end} />
          </span>
        </div>
        <p className="text-base">내용: 막차를 놓친 뒤 집에 갈 방법을 의논하는 부분</p>
      </section>

      <div className="flex flex-col gap-4 rounded-xl border bg-card p-6">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <Button type="button" onClick={() => go('1-3')}>
            이 대화도 포함하기
          </Button>
          <ActionNote>13:25까지 늘려요. AI 요청 1번</ActionNote>
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <Button type="button" variant="outline" onClick={() => go('1-3')}>
            이 대화부터 이어서 분석하기
          </Button>
          <ActionNote>다음 시작을 12:41로 넣어 둬요</ActionNote>
        </div>
      </div>

      <div className="flex justify-end">
        <Button type="button" variant="ghost" onClick={() => go('2-1')}>
          이대로 단어 보러 가기
        </Button>
      </div>
    </ScreenFrame>
  )
}
