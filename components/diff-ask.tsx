'use client'

import { FishBubbles, staticFish } from '@/components/fish'
import { JobFailed, retryText } from '@/components/job-notice'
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
  requests?: number
}

/** AI에 묻는 버튼과 그 기다림, 실패. 답이 오면 자료 파일에 저장되고, 이 자리에 답이 나온다. */
function Ask({ request, onAsk, label, waiting, requests = 1, go, openSettings }: Omit<AskProps, 'id'>) {
  if (request?.error) {
    return <JobFailed error={request.error} openSettings={openSettings} onOther={() => go('1-1')} onRetry={onAsk} />
  }
  if (request) {
    return (
      <div role="status" className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <FishBubbles text={staticFish()} bubbles={['.', 'o', 'O']} />
        <span>
          {request.retry > 0 ? retryText(request.retry) : waiting}
        </span>
      </div>
    )
  }
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
      <Button type="button" variant="outline" onClick={onAsk}>
        {label}
      </Button>
      <ActionNote>AI 요청 {requests}번</ActionNote>
    </div>
  )
}

/** "차이 보기" 버튼과 기다림 (W5, 2-4) */
export function DiffButton(props: Pick<AskProps, 'request' | 'onAsk' | 'go' | 'openSettings'>) {
  return <Ask {...props} label="차이 보기" waiting="차이를 살펴보는 중이에요. 다음으로 넘어가도 설명은 저장돼요." />
}

export function DiffAsk({ id, ...rest }: DiffAskProps) {
  const { diffOf, explain } = useStory()
  return <DiffButton {...rest} request={diffOf(id)} onAsk={() => void explain(id)} />
}

interface UsageAskProps extends DiffAskProps {
  /** 자료 파일의 이름. 없으면 지금 연 자료다. */
  file?: string
}

/** 자세한 설명이 없는 표현. 한 번 물으면 묶음의 설명을 모두 만든다 (D30). */
export function UsageAsk({ id, file, ...rest }: UsageAskProps) {
  const { usageOf, askUsage } = useStory()
  return (
    <Ask
      {...rest}
      request={usageOf(id, file)}
      onAsk={() => void askUsage(id, file)}
      label="자세한 설명 만들기"
      requests={2}
      waiting="느낌과 자주 쓰는 상황을 정리하는 중이에요. 1분쯤 걸릴 수 있고, 다음으로 넘어가도 저장돼요."
    />
  )
}
