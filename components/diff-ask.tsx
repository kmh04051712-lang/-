'use client'

import { FishBubbles, staticFish } from '@/components/fish'
import { JobFailed } from '@/components/job-notice'
import { ActionNote } from '@/components/notice'
import { useStory, type AskRequest } from '@/components/story-provider'
import { Button } from '@/components/ui/button'
import type { ScreenProps } from '@/lib/screens'

interface DiffAskProps extends Pick<ScreenProps, 'go' | 'openSettings'> {
  /** MaterialExpression.id */
  id: string
}

interface AskProps extends DiffAskProps {
  request: AskRequest | undefined
  onAsk: () => void
  label: string
  waiting: string
}

/** AI에 묻는 버튼과 그 기다림, 실패. 답이 오면 자료 파일에 저장되고, 이 자리에 답이 나온다. */
function Ask({ request, onAsk, label, waiting, go, openSettings }: Omit<AskProps, 'id'>) {
  if (request?.error) {
    return <JobFailed error={request.error} openSettings={openSettings} onOther={() => go('1-1')} onRetry={onAsk} />
  }
  if (request) {
    return (
      <div role="status" className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <FishBubbles text={staticFish()} bubbles={['.', 'o', 'O']} />
        <span>
          {request.retry > 0 ? `요청이 잠시 몰려서 기다리고 있어요. 다시 시도 ${request.retry}/2` : waiting}
        </span>
      </div>
    )
  }
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
      <Button type="button" variant="outline" onClick={onAsk}>
        {label}
      </Button>
      <ActionNote>AI 요청 1번</ActionNote>
    </div>
  )
}

/** "차이 보기" (W5, 2-4) */
export function DiffAsk({ id, ...rest }: DiffAskProps) {
  const { diffOf, explain } = useStory()
  return (
    <Ask
      {...rest}
      request={diffOf(id)}
      onAsk={() => void explain(id)}
      label="차이 보기"
      waiting="차이를 살펴보는 중이에요. 다음으로 넘어가도 설명은 저장돼요."
    />
  )
}

/** 자세한 설명이 없는 표현. 한 번 물으면 묶음의 설명을 모두 만든다 (D30). */
export function UsageAsk({ id, ...rest }: DiffAskProps) {
  const { usageOf, askUsage } = useStory()
  return (
    <Ask
      {...rest}
      request={usageOf(id)}
      onAsk={() => void askUsage(id)}
      label="자세한 설명 만들기"
      waiting="느낌과 자주 쓰는 상황을 정리하는 중이에요. 다음으로 넘어가도 저장돼요."
    />
  )
}
