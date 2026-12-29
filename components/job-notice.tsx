'use client'

import type { ReactNode } from 'react'
import { Fish, FishBubbles, staticFish } from '@/components/fish'
import type { Job, JobError } from '@/components/material-provider'
import { useMeme } from '@/components/meme-provider'
import { Notice } from '@/components/notice'
import { Button } from '@/components/ui/button'
import { quotaResetHour } from '@/lib/domain/dates'
import type { MemeKey } from '@/lib/meme-copy'

interface ErrorCopy {
  fish: string
  meme?: MemeKey
  text: string
  action?: 'settings' | 'other'
  label?: string
}

const TRY_AGAIN = '아래 버튼으로 다시 해 주세요.'

function errorCopy({ kind, message }: JobError): ErrorCopy {
  const fish = staticFish('x')
  switch (kind) {
    case 'busy':
      return { fish, text: `요청이 몰려서 2번 다시 해도 안 됐어요. 잠시 뒤에 ${TRY_AGAIN}` }
    case 'quota':
      return {
        fish: '><(((-> zZ',
        meme: 'rateLimited',
        text: `오늘 쓸 수 있는 요청을 다 썼어요. 오후 ${quotaResetHour()}시에 풀려요.`,
        action: 'settings',
        label: '다른 모델 고르기',
      }
    case 'key':
      return { fish, text: 'API 키가 맞지 않아요. 키를 확인해 주세요.', action: 'settings', label: '키 다시 입력하기' }
    case 'blocked':
      return { fish, meme: 'rejected', text: '이 자료는 처리할 수 없어요.', action: 'other', label: '다른 자료 넣기' }
    case 'offline':
      return { fish, meme: 'offline', text: `인터넷 연결을 확인하고 ${TRY_AGAIN}` }
    case 'truncated':
      return { fish, text: `답이 중간에 잘려서 쓰지 않았어요. ${TRY_AGAIN}` }
    case 'format':
      return { fish, text: `답이 약속한 형식이 아니라서 쓰지 않았어요. ${TRY_AGAIN} (${message})` }
    case 'folder':
      return { fish, text: message }
    default:
      return { fish, text: `알 수 없는 이유로 실패했어요. ${TRY_AGAIN} (${message})` }
  }
}

/** 표현을 뽑는 동안. 가짜 퍼센트는 쓰지 않는다. */
export function JobRunning({ job }: { job: Job }) {
  const { meme } = useMeme()
  return (
    <div role="status">
      <Notice fish={<FishBubbles text={staticFish()} bubbles={['.', 'o', 'O']} />} meme={meme('reading')}>
        {job.retry > 0
          ? `요청이 잠시 몰려서 기다리고 있어요. 다시 시도 ${job.retry}/2`
          : job.fileName
            ? '표현을 고르는 중이에요. 문장은 폴더에 저장했어요.'
            : '문장을 폴더에 저장하는 중이에요.'}
      </Notice>
    </div>
  )
}

interface JobFailedProps {
  error: JobError
  openSettings: () => void
  /** 다른 자료를 넣으러 간다. */
  onOther: () => void
}

/** 실패한 이유와 다음에 누를 것 (PRD 7장) */
export function JobFailed({ error, openSettings, onOther }: JobFailedProps) {
  const { meme } = useMeme()
  const copy = errorCopy(error)
  return (
    <div role="alert">
      <Notice
        fish={<Fish text={copy.fish} />}
        meme={copy.meme ? meme(copy.meme) : null}
        actions={
          copy.action ? (
            <Button type="button" variant="outline" onClick={copy.action === 'settings' ? openSettings : onOther}>
              {copy.label}
            </Button>
          ) : null
        }
      >
        {copy.text}
      </Notice>
    </div>
  )
}

interface HalfDoneProps {
  /** 방금 실패했는지. 아니면 전에 멈춘 자료다. */
  failed: boolean
  video?: boolean
  disabled?: boolean
  onRetry: () => void
  children?: ReactNode
}

/** 문장은 저장됐고 표현 뽑기만 남은 자료 (D16) */
export function HalfDone({ failed, video, disabled, onRetry, children }: HalfDoneProps) {
  const { meme } = useMeme()
  return (
    <Notice
      fish={<Fish text="><(((^> x" />}
      meme={meme('halfDone')}
      actions={
        <>
          <Button type="button" disabled={disabled} onClick={onRetry}>
            표현 다시 고르기
          </Button>
          {children}
        </>
      }
    >
      {video ? '받아쓴 문장은' : '넣은 글은'} 저장돼 있고, {failed ? '표현 고르기만 실패했어요.' : '표현 고르기만 남았어요.'}
      {video ? ' 영상은 다시 안 읽어요.' : ''}
    </Notice>
  )
}
