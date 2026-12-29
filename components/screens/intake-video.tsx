'use client'

import { useEffect, useId, useRef } from 'react'
import { IntakeTabs } from '@/components/intake-tabs'
import { JobRunning } from '@/components/job-notice'
import { LinkField } from '@/components/link-field'
import { useMaterial, type Finished } from '@/components/material-provider'
import { PickButton } from '@/components/pick-button'
import { PrivacyNote } from '@/components/privacy-note'
import { useNotebook } from '@/components/notebook-provider'
import { ResumeLatest, ResumeStudy } from '@/components/resume-notice'
import { ScreenFrame } from '@/components/screen-frame'
import { Reading } from '@/components/screens/reading'
import { Input } from '@/components/ui/input'
import { Slider } from '@/components/ui/slider'
import { parseSpokenTime } from '@/lib/domain/transcript'
import { MAX_PART_SECONDS, MAX_VIDEO_SECONDS, readVideoForm } from '@/lib/domain/video'
import { findMaterial } from '@/lib/files/intake'
import type { ScreenProps } from '@/lib/screens'
import { formatTime } from '@/lib/time'

export function IntakeVideo({ go, openSettings }: ScreenProps) {
  const id = useId()
  const { video, setVideo, job, running, select, start, extractAgain, dismiss } = useMaterial()
  const { opened } = useNotebook()
  const shown = useRef(true)
  useEffect(() => {
    shown.current = true
    return () => {
      shown.current = false
    }
  }, [])

  // 기다리는 동안 다른 화면으로 갔으면 끌고 오지 않는다.
  const follow = async (work: Promise<Finished>) => {
    window.scrollTo({ top: 0 })
    const finished = await work
    if (finished && shown.current) go(finished === 'cuts' ? '1-4' : '2-1')
  }

  const request = job?.request
  const working = opened && job ? findMaterial(opened.notebook, job.fileName) : undefined
  const resumed = working?.source.kind === 'video' && request?.kind !== 'include'
  if (job && (request?.kind === 'video' || resumed)) {
    return (
      <Reading
        job={job}
        input={request?.kind === 'video' ? request.input : null}
        openSettings={openSettings}
        onRetry={() => {
          if (request?.kind === 'video') void follow(start(request))
        }}
        onStudy={(fileName) => {
          select(fileName)
          go('2-1')
        }}
        onExtract={(fileName) => void follow(extractAgain(fileName))}
        onEdit={dismiss}
        onOther={() => {
          dismiss()
          go('1-1')
        }}
      />
    )
  }

  const form = readVideoForm(video.link, video.start, video.end)
  const rangeProblem = !form.ok && form.at === 'range' ? form.reason : null
  const linkProblem = !form.ok && form.at === 'link' ? form.reason : null
  const from = parseSpokenTime(video.start)
  const to = parseSpokenTime(video.end)
  const ordered = from !== null && to !== null && to > from

  const onSlide = (value: number | readonly number[]) => {
    if (typeof value === 'number') return
    setVideo({ start: formatTime(value[0]), end: formatTime(value[1]) })
  }

  const timeInput = (which: 'start' | 'end', label: string) => (
    <div className="flex flex-col gap-2">
      <label htmlFor={`${id}-${which}`} className="text-base">
        {label}
      </label>
      <Input
        id={`${id}-${which}`}
        value={video[which]}
        aria-invalid={rangeProblem !== null}
        aria-describedby={`${id}-range-problem`}
        onChange={(event) => setVideo({ [which]: event.target.value })}
        className="w-28"
      />
    </div>
  )

  return (
    <ScreenFrame srTitle="넣기: 영상">
      <IntakeTabs active="video" go={go} />
      <ResumeLatest go={go} />
      <ResumeStudy go={go} />
      <LinkField value={video.link} onChange={(link) => setVideo({ link })} />
      <p role="status" className="text-base empty:hidden">
        {linkProblem}
      </p>

      <section aria-labelledby={`${id}-range`} className="flex flex-col gap-4 rounded-xl border bg-card p-6">
        <h2 id={`${id}-range`} className="text-base font-bold">
          어디부터 어디까지
        </h2>
        <div className="flex flex-wrap items-start gap-x-6 gap-y-4">
          {timeInput('start', '시작')}
          {timeInput('end', '끝')}
          {ordered ? (
            <p className="pt-9 text-base text-muted-foreground">
              {Math.floor((to - from) / 60)}분{(to - from) % 60 ? ` ${Math.floor((to - from) % 60)}초` : ''}
            </p>
          ) : null}
        </div>
        <p id={`${id}-range-problem`} role="status" className="text-base font-medium empty:hidden">
          {rangeProblem}
        </p>
        {/* 눈금을 영상 길이에 맞추는 것은 스프린트 10에서 한다 (D7). */}
        {ordered && to <= MAX_VIDEO_SECONDS ? (
          <div className="px-3 pt-2">
            <Slider
              min={0}
              max={MAX_VIDEO_SECONDS}
              step={10}
              minStepsBetweenValues={1}
              value={[from, to]}
              onValueChange={onSlide}
              aria-label="구간"
            />
            <div className="mt-2 flex justify-between text-base text-muted-foreground">
              <span>0분</span>
              <span>60분</span>
            </div>
          </div>
        ) : null}
      </section>

      {ordered && to - from > MAX_PART_SECONDS && to - from <= MAX_VIDEO_SECONDS ? (
        <p className="text-base">10분이 넘어서 이야기가 바뀌는 곳에서 나눠 드려요. 첫 부분이 끝나면 바로 공부할 수 있어요.</p>
      ) : null}
      <p className="text-base text-muted-foreground">끊긴 대화를 찾으려고 앞뒤 1분씩 더 읽어요.</p>

      {running && job ? <JobRunning job={job} /> : null}
      <PrivacyNote />
      <PickButton
        onClick={() => {
          if (form.ok) void follow(start({ kind: 'video', input: form.input }))
        }}
        disabled={running || !form.ok}
      />
    </ScreenFrame>
  )
}
