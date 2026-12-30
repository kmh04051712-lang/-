'use client'

import type { ReactNode } from 'react'
import { Bear } from '@/components/bear'
import { CutBubble } from '@/components/cut-bubble'
import { isGivenUp, useMaterial, type Job, type JobError } from '@/components/material-provider'
import { useNotebook } from '@/components/notebook-provider'
import { Notice } from '@/components/notice'
import { Button } from '@/components/ui/button'
import { TITLES } from '@/lib/copy'
import { MAX_RETRIES } from '@/lib/ai/gemini'
import { quotaResetHour } from '@/lib/domain/dates'
import { findMaterial } from '@/lib/files/intake'
import { formatTime } from '@/lib/time'

interface ErrorCopy {
  icon: ReactNode
  title?: string
  text: string
  actions?: { label: string; to: 'edit' | 'other' }[]
}

/** 요청이 몰린 동안의 안내. 내 잘못이 아님을 먼저 알린다. */
const BUSY = '구글이 지금 요청을 바로 받지 못해요. 자료의 문제는 아니에요.'
export const retryText = (retry: number) => `${BUSY} 기다렸다가 다시 하는 중이에요. ${retry}/${MAX_RETRIES}`

const TRY_AGAIN = '아래 버튼으로 다시 해 주세요.'

function errorCopy(error: JobError): ErrorCopy {
  const { kind, message, analyzed } = error
  const icon = <Bear mood="trouble" />
  switch (kind) {
    case 'busy':
      return { icon, text: `${BUSY} 여러 번 다시 해도 안 됐으니 잠시 뒤에 ${TRY_AGAIN}` }
    case 'quota':
      return {
        icon: <Bear mood="rest" />,
        title: TITLES.rateLimited,
        text: `오늘 쓸 수 있는 AI 요청을 다 썼어요. 오후 ${quotaResetHour()}시에 풀려요.`,
      }
    case 'key':
      return {
        icon,
        text: '앱의 AI 연결에 문제가 있어요. 운영하는 사람이 고쳐야 해요. 저장한 기록은 그대로예요.',
      }
    case 'signedOut':
      return { icon, text: '로그인이 풀렸어요. 새로고침해서 다시 로그인해 주세요.' }
    case 'region':
      return { icon, text: '이 지역에서는 AI 기능을 쓸 수 없어요. 저장한 기록은 그대로 공부할 수 있어요.' }
    case 'video':
      return {
        icon,
        title: TITLES.noInvite,
        text: '공개 영상만 읽을 수 있어요. 영상이 공개인지, 주소가 맞는지 확인해 주세요.',
        actions: [{ label: '다른 링크 넣기', to: 'edit' }],
      }
    case 'range':
      return {
        icon,
        text: '이 구간에는 영상이 없어요. 영상 길이를 확인하고 구간을 바꿔 주세요.',
        actions: [{ label: '구간 바꾸기', to: 'edit' }],
      }
    case 'silent':
      return {
        icon,
        text: '이 구간에서 영어 말소리를 찾지 못했어요.',
        actions: [
          { label: '구간 바꾸기', to: 'edit' },
          { label: '다른 자료 넣기', to: 'other' },
        ],
      }
    case 'copyright':
      return {
        icon,
        ...(analyzed === undefined
          ? { text: '영상 저작권으로 인하여 이 영상은 추출할 수 없습니다.' }
          : { text: `영상이 너무 길어서 한번에 처리하기 어려워요, ${analyzed}분까지 분석했어요` }),
        actions: [
          { label: '구간 바꾸기', to: 'edit' },
          { label: '다른 자료 넣기', to: 'other' },
        ],
      }
    case 'blocked':
      return {
        icon,
        text: '이 자료는 처리할 수 없어요.',
        actions: [
          { label: '구간 바꾸기', to: 'edit' },
          { label: '다른 자료 넣기', to: 'other' },
        ],
      }
    case 'skipped':
      return {
        icon,
        text: '받아쓰면서 중간을 크게 건너뛰어서 쓰지 않았어요. 다시 시도해 주세요. 원래 말이 없는 곳이 길면 구간을 바꿔 주세요.',
        actions: [{ label: '구간 바꾸기', to: 'edit' }],
      }
    case 'nothingLeft':
      return {
        icon: <CutBubble side="none" />,
        text: '끊긴 대화를 빼니 남는 내용이 없어요. 구간을 조금 더 길게 잡아 주세요.',
        actions: [{ label: '시간 다시 정하기', to: 'edit' }],
      }
    case 'offline':
      return { icon, title: TITLES.offline, text: `인터넷 연결을 확인하고 ${TRY_AGAIN}` }
    case 'truncated':
      return { icon, text: `답이 중간에 잘려서 쓰지 않았어요. ${TRY_AGAIN}` }
    case 'format':
      return { icon, text: `답이 약속한 형식이 아니라서 쓰지 않았어요. ${TRY_AGAIN} (${message})` }
    case 'unfinished':
      return { icon, text: '이 부분은 받아쓰지 못했어요. 다른 부분은 그대로 공부할 수 있어요.' }
    case 'storage':
      return { icon, text: message }
    default:
      return { icon, text: `알 수 없는 이유로 실패했어요. ${TRY_AGAIN} (${message})` }
  }
}

/** 표현을 뽑는 동안. 가짜 퍼센트는 쓰지 않는다. */
export function JobRunning({ job }: { job: Job }) {
  const { cancel } = useMaterial()
  // 부분이 여럿인 영상만 번호를 말한다.
  const { opened } = useNotebook()
  const material = opened ? findMaterial(opened.notebook, job.fileName) : undefined
  const long = job.part !== null && (material?.parts.length ?? 0) > 1
  return (
    <div role="status">
      <Notice
        icon={<Bear mood="waiting" />}
        title={TITLES.reading}
        actions={
          <Button type="button" variant="outline" onClick={cancel}>
            그만두기
          </Button>
        }
      >
        {job.retry > 0
          ? retryText(job.retry)
          : long
            ? `부분 ${job.part}: ${job.reading ? '영상을 읽는 중이에요.' : '표현을 고르는 중이에요.'} 끝난 부분은 먼저 공부할 수 있어요.`
            : job.fileName
              ? '표현을 고르는 중이에요. 문장은 저장했어요.'
              : job.request?.kind === 'video'
                ? `영상을 읽는 중이에요. ${formatTime(job.request.input.from)} ~ ${formatTime(job.request.input.to)}`
                : '문장을 저장하는 중이에요.'}
      </Notice>
    </div>
  )
}

interface JobFailedProps {
  error: JobError
  /** 다른 자료를 넣으러 간다. */
  onOther: () => void
  /** 링크나 구간을 고치러 간다. 글이면 없다. */
  onEdit?: () => void
  /** 받아쓰기부터 다시 한다. 문장이 저장됐으면 없다. */
  onRetry?: () => void
  /** 다른 일을 하는 중이면 다시 시도를 잠근다. */
  disabled?: boolean
}

/** 실패한 이유와 다음에 누를 것 (PRD 7장) */
export function JobFailed({ error, onOther, onEdit, onRetry, disabled }: JobFailedProps) {
  const copy = errorCopy(error)
  const go = { other: onOther, edit: onEdit }
  const actions = copy.actions?.filter(({ to }) => go[to]) ?? []
  const retry = isGivenUp(error) ? undefined : onRetry
  return (
    <div role="alert">
      <Notice
        icon={copy.icon}
        title={copy.title}
        actions={
          actions.length > 0 || retry ? (
            <>
              {retry ? (
                <Button type="button" disabled={disabled} onClick={retry}>
                  다시 시도
                </Button>
              ) : null}
              {actions.map(({ label, to }) => (
                <Button key={label} type="button" variant="outline" onClick={go[to]}>
                  {label}
                </Button>
              ))}
            </>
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
  return (
    <Notice
      icon={<Bear />}
      title={TITLES.halfDone}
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
