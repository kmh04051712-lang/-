'use client'

import { HalfDone, JobFailed, JobRunning } from '@/components/job-notice'
import { isGivenUp, type Job } from '@/components/material-provider'
import { useNotebook } from '@/components/notebook-provider'
import { PartCard, sentenceCounts } from '@/components/part-card'
import { ScreenFrame } from '@/components/screen-frame'
import { Button } from '@/components/ui/button'
import { partSentences } from '@/lib/domain/picking'
import type { MaterialPart } from '@/lib/domain/types'
import type { VideoInput } from '@/lib/domain/video'
import { findMaterial } from '@/lib/files/intake'
import { formatTime } from '@/lib/time'

interface ReadingProps {
  job: Job
  /** 저장된 자료를 이어서 하는 중이면 null */
  input: VideoInput | null
  openSettings: () => void
  /** 영상부터 다시 읽는다. */
  onRetry: () => void
  /** 저장된 자료의 남은 일을 이어서 한다. */
  onExtract: (fileName: string) => void
  /** 끝난 부분부터 공부한다 (V2). */
  onStudy: (fileName: string) => void
  onEdit: () => void
  onOther: () => void
}

/** 영상을 읽는 중이거나 실패했을 때 (1-3, 1-6) */
export function Reading({ job, input, openSettings, onRetry, onExtract, onStudy, onEdit, onOther }: ReadingProps) {
  const { opened } = useNotebook()
  const { fileName, error, received } = job
  const material = opened ? findMaterial(opened.notebook, fileName) : undefined
  const parts = material?.parts ?? []
  const long = parts.length > 1
  const firstDone = parts.find(({ status }) => status === 'done')

  const statusOf = ({ no, status }: MaterialPart) => {
    const working = no === job.part
    if (status === 'done') return '끝'
    if (status === 'transcribed') {
      const step = !working && long ? '표현 고르기가 남음' : error ? '표현 고르기 실패' : '표현 고르는 중'
      return `문장은 저장됨. ${step}`
    }
    if (working) return error ? '받아쓰기 실패' : '받아쓰는 중'
    return status === 'failed' ? '받아쓰기 실패' : '기다리는 중'
  }

  return (
    <ScreenFrame srTitle="넣기: 영상 읽는 중">
      {error ? (
        <JobFailed
          error={error}
          openSettings={openSettings}
          onEdit={onEdit}
          onOther={onOther}
          onRetry={fileName ? undefined : onRetry}
        />
      ) : (
        <JobRunning job={job} />
      )}
      {error && fileName && !long ? <HalfDone failed video onRetry={() => onExtract(fileName)} /> : null}

      {material && fileName ? (
        parts.map((part) => {
          const working = part.no === job.part
          const sentences = partSentences(material, part.no)
          return (
            <PartCard
              key={part.no}
              title={`부분 ${part.no}`}
              range={part.to ? `${part.from} ~ ${part.to}` : undefined}
              topic={part.topic}
              status={statusOf(part)}
              counts={
                sentences.length > 0
                  ? sentenceCounts(sentences)
                  : working && !error
                    ? `지금까지 문장 ${received}개`
                    : undefined
              }
              action={
                working && error && long && !isGivenUp(error) ? (
                  <Button type="button" onClick={() => onExtract(fileName)}>
                    다시 시도
                  </Button>
                ) : long && part === firstDone ? (
                  <Button type="button" variant="outline" onClick={() => onStudy(fileName)}>
                    먼저 공부하기
                  </Button>
                ) : null
              }
            />
          )
        })
      ) : input ? (
        <PartCard
          title="부분 1"
          range={`${formatTime(input.from)} ~ ${formatTime(input.to)}`}
          status={error ? '받아쓰기 실패' : '받아쓰는 중'}
          counts={error ? '저장된 문장 없음' : `지금까지 문장 ${received}개`}
        />
      ) : null}

      {error ? null : (
        <p className="text-base text-muted-foreground">
          {material
            ? `닫아도 받아쓴 문장은 폴더에 남아 있어요.${long ? ' 다시 열면 남은 부분만 이어서 해요.' : ''}`
            : '받아쓰기가 끝나면 바로 폴더에 저장해요. 그전에 닫으면 처음부터 다시 읽어야 해요.'}
        </p>
      )}
    </ScreenFrame>
  )
}
