'use client'

import { useEffect, useMemo, useRef } from 'react'
import { IntakeTabs } from '@/components/intake-tabs'
import { HalfDone, JobFailed, JobRunning } from '@/components/job-notice'
import { useMaterial, type Finished } from '@/components/material-provider'
import { PickButton } from '@/components/pick-button'
import { PrivacyNote } from '@/components/privacy-note'
import { ResumeLatest, ResumeStudy } from '@/components/resume-notice'
import { ScreenFrame } from '@/components/screen-frame'
import { Textarea } from '@/components/ui/textarea'
import { MAX_TEXT_LENGTH, SHORT_TEXT_SENTENCES, splitSentences } from '@/lib/domain/sentences'
import type { ScreenProps } from '@/lib/screens'

export function IntakeText({ go, openSettings }: ScreenProps) {
  const { draft, setDraft, job, running, start, extractAgain } = useMaterial()
  const request = job?.request
  const shown = useRef(true)
  useEffect(() => {
    shown.current = true
    return () => {
      shown.current = false
    }
  }, [])

  const text = draft.trim()
  const count = useMemo(() => splitSentences(draft).length, [draft])
  const over = text.length - MAX_TEXT_LENGTH
  // 글을 고치면 새 자료로 본다. 고치지 않았으면 저장된 문장으로 다시 한다.
  const failed = job?.error && request?.kind === 'text' && request.text === text ? { ...job, error: job.error } : null
  const saved = failed?.fileName ?? null

  // 기다리는 동안 다른 화면으로 갔으면 끌고 오지 않는다.
  const follow = async (work: Promise<Finished>) => {
    if ((await work) && shown.current) go('2-1')
  }

  return (
    <ScreenFrame srTitle="넣기: 문장">
      <IntakeTabs active="text" go={go} />
      <ResumeLatest go={go} />
      <ResumeStudy go={go} />
      <div className="relative">
        <label htmlFor="story-text" className="sr-only">
          영어 글
        </label>
        <Textarea
          id="story-text"
          lang="en"
          value={draft}
          readOnly={running}
          placeholder="영어 글을 붙여 넣어 주세요"
          aria-describedby="story-text-note"
          onChange={(event) => setDraft(event.target.value)}
          className="max-h-[60vh] min-h-72 pb-12 text-xl leading-relaxed"
        />
        <span className="pointer-events-none absolute right-4 bottom-3 bg-card pl-2 text-base text-muted-foreground">
          문장 {count}개
        </span>
      </div>
      <p id="story-text-note" role="status" className="text-base empty:hidden">
        {over > 0
          ? `한 번에 ${MAX_TEXT_LENGTH.toLocaleString()}자까지 넣을 수 있어요. ${over.toLocaleString()}자를 줄여 주세요.`
          : text && count === 0
            ? '영어 문장을 찾지 못했어요. 영어 글을 넣어 주세요.'
            : count > 0 && count < SHORT_TEXT_SENTENCES
              ? '앞뒤 내용이 짧아 이야기도 짧아요.'
              : null}
      </p>

      {running && job ? <JobRunning job={job} /> : null}
      {failed ? (
        <JobFailed error={failed.error} openSettings={openSettings} onOther={() => setDraft('')} />
      ) : null}
      {saved ? <HalfDone failed onRetry={() => void follow(extractAgain(saved))} /> : null}

      <PrivacyNote />
      {saved ? null : (
        <PickButton
          onClick={() => void follow(start({ kind: 'text', text }))}
          disabled={running || count === 0 || over > 0}
        />
      )}
    </ScreenFrame>
  )
}
