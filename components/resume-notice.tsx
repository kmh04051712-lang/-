'use client'

import { Fish } from '@/components/fish'
import { JobFailed } from '@/components/job-notice'
import { useMaterial } from '@/components/material-provider'
import { useNotebook } from '@/components/notebook-provider'
import { Notice } from '@/components/notice'
import { Button } from '@/components/ui/button'
import { hasUnfinished } from '@/lib/domain/parts'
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
