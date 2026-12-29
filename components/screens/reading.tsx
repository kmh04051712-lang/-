'use client'

import { HalfDone, JobFailed, JobRunning } from '@/components/job-notice'
import type { Job } from '@/components/material-provider'
import { useNotebook } from '@/components/notebook-provider'
import { PartCard, sentenceCounts } from '@/components/part-card'
import { ScreenFrame } from '@/components/screen-frame'
import type { VideoInput } from '@/lib/domain/video'
import { findMaterial } from '@/lib/files/intake'
import { formatTime } from '@/lib/time'

interface ReadingProps {
  job: Job
  input: VideoInput
  openSettings: () => void
  /** 영상부터 다시 읽는다. */
  onRetry: () => void
  /** 저장된 문장에서 표현만 다시 뽑는다. */
  onExtract: (fileName: string) => void
  onEdit: () => void
  onOther: () => void
}

/** 영상을 읽는 중이거나 실패했을 때 (1-3, 1-6) */
export function Reading({ job, input, openSettings, onRetry, onExtract, onEdit, onOther }: ReadingProps) {
  const { opened } = useNotebook()
  const { fileName, error, received } = job
  const material = opened ? findMaterial(opened.notebook, fileName) : undefined

  const status = material
    ? `문장은 저장됨. ${error ? '표현 고르기 실패' : '표현 고르는 중'}`
    : error
      ? '받아쓰기 실패'
      : '받아쓰는 중'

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
      {error && fileName ? <HalfDone failed video onRetry={() => onExtract(fileName)} /> : null}

      <PartCard
        title="부분 1"
        range={`${formatTime(input.from)} ~ ${formatTime(input.to)}`}
        topic={material?.source.title}
        status={status}
        counts={material ? sentenceCounts(material.sentences) : error ? '저장된 문장 없음' : `지금까지 문장 ${received}개`}
      />

      {error ? null : (
        <p className="text-base text-muted-foreground">
          {material
            ? '닫아도 받아쓴 문장은 폴더에 남아 있어요.'
            : '받아쓰기가 끝나면 바로 폴더에 저장해요. 그전에 닫으면 처음부터 다시 읽어야 해요.'}
        </p>
      )}
    </ScreenFrame>
  )
}
