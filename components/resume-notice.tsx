'use client'

import { Fish, staticFish } from '@/components/fish'
import { JobFailed } from '@/components/job-notice'
import { useMaterial } from '@/components/material-provider'
import { useNotebook } from '@/components/notebook-provider'
import { Notice } from '@/components/notice'
import { Button } from '@/components/ui/button'
import { useMeme } from '@/components/meme-provider'
import { hasUnfinished } from '@/lib/domain/parts'
import { stopPoint } from '@/lib/domain/progress'
import type { MaterialFile } from '@/lib/domain/types'
import type { ScreenProps } from '@/lib/screens'

interface ResumeNoticeProps extends Pick<ScreenProps, 'go'> {
  fileName: string
  material: MaterialFile
  /** 있으면 방금 멈춘 이유도 보여준다. */
  openSettings?: () => void
  onResume?: () => void
}

/** 남은 부분이 있는 영상. 끝난 부분은 다시 부르지 않는다 (V3). */
export function ResumeNotice({ fileName, material, go, openSettings, onResume }: ResumeNoticeProps) {
  const { job, running, extractAgain } = useMaterial()
  const done = material.parts.filter(({ status }) => status === 'done').length
  const error = job?.fileName === fileName && job.request?.kind !== 'include' ? job.error : null
  return (
    <>
      {error && openSettings ? (
        <JobFailed error={error} openSettings={openSettings} onOther={() => go('1-1')} />
      ) : null}
      <Notice
        fish={<Fish text="><(((^> . . ." />}
        actions={
          <Button
            type="button"
            disabled={running}
            onClick={() => {
              onResume?.()
              void extractAgain(fileName)
            }}
          >
            이어서 처리하기
          </Button>
        }
      >
        {`"${material.source.title}" 영상에 남은 부분이 있어요. 끝난 부분 ${done}개는 다시 읽지 않아요.`}
      </Notice>
    </>
  )
}

/** 넣기 화면에서, 전에 멈춘 영상 가운데 가장 최근 것을 알린다. */
export function ResumeLatest({ go }: Pick<ScreenProps, 'go'>) {
  const { opened } = useNotebook()
  const { job, running, select } = useMaterial()
  const found = opened?.notebook.materials.find(({ material }) => hasUnfinished(material))
  if (!found || running || job?.error) return null
  return (
    <ResumeNotice
      {...found}
      go={go}
      onResume={() => {
        select(found.fileName)
        go('2-1')
      }}
    />
  )
}

/** 넣기 화면에서, 고르거나 풀다 멈춘 가장 최근 자료를 알린다 (W10, 2-6). */
export function ResumeStudy({ go }: Pick<ScreenProps, 'go'>) {
  const { meme } = useMeme()
  const { opened } = useNotebook()
  const { job, select } = useMaterial()
  const found = opened?.notebook.materials
    .map((item) => ({ ...item, stop: stopPoint(item.material) }))
    .find(({ stop }) => stop !== null)
  if (!found?.stop || job) return null
  const { stop } = found
  const [text, label] =
    stop.kind === 'pick'
      ? [`${stop.done}개까지 골랐어요`, `${stop.next}번째부터 이어 하기`]
      : stop.kind === 'story'
        ? [`이야기를 대목 ${stop.at - 1}까지 풀었어요`, `대목 ${stop.at}부터 이어 하기`]
        : ['표현을 다 골랐어요', '이야기 이어 하기']
  return (
    <Notice
      fish={<Fish text={staticFish('O')} />}
      meme={meme('resumed')}
      actions={
        <Button
          type="button"
          variant="outline"
          onClick={() => {
            select(found.fileName)
            go('2-1')
          }}
        >
          {label}
        </Button>
      }
    >
      {stop.kind === 'story' && stop.at === 1
        ? `"${found.material.source.title}"의 이야기를 풀 차례예요. 이어서 할까요?`
        : `지난번에 "${found.material.source.title}"에서 ${text}. 이어서 할까요?`}
    </Notice>
  )
}
