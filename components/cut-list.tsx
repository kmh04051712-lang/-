'use client'

import type { ReactNode } from 'react'
import { CUT_END_FISH, CUT_LONG_FISH, CUT_START_FISH, Fish } from '@/components/fish'
import { JobFailed, JobRunning } from '@/components/job-notice'
import { useMaterial } from '@/components/material-provider'
import { useMeme } from '@/components/meme-provider'
import { ActionNote, Notice } from '@/components/notice'
import { TimeLink } from '@/components/time-link'
import { Button } from '@/components/ui/button'
import { canInclude, continueRange, keptRange } from '@/lib/domain/cuts'
import type { DialogueCut, TimeRange } from '@/lib/domain/types'
import { MAX_PART_SECONDS, sceneUrl } from '@/lib/domain/video'
import type { MemeKey } from '@/lib/meme-copy'
import type { ScreenProps } from '@/lib/screens'
import { parseTime } from '@/lib/time'

const seconds = (time: string) => parseTime(time) ?? 0

function look(cut: DialogueCut, long: boolean): { fish: string; meme: MemeKey } {
  if (cut.side === 'end' && !cut.endKnown) return { fish: CUT_END_FISH, meme: 'cutEndOpen' }
  if (long) return { fish: CUT_LONG_FISH, meme: 'cutLong' }
  return cut.side === 'start' ? { fish: CUT_START_FISH, meme: 'cutStart' } : { fish: CUT_END_FISH, meme: 'cutEnd' }
}

/** 대화 전체에서 뺀 곳이 어디인지. 같은 내용이 글로도 있어 화면 낭독기는 건너뛴다. */
function CutBar({ start, end, excluded, range }: { start: string; end: string; excluded: TimeRange; range: TimeRange }) {
  const [a, b] = [seconds(start), seconds(end)]
  const inside = (from: number, to: number) => Math.max(0, Math.min(to, b) - Math.max(from, a))
  const pieces = [
    { label: '넣은 구간 밖', size: inside(0, seconds(range.from)), className: 'bg-background text-muted-foreground' },
    { label: '퀴즈에 남음', size: inside(seconds(range.from), seconds(excluded.from)), className: 'bg-state-correct' },
    { label: '퀴즈에서 뺌', size: inside(seconds(excluded.from), seconds(excluded.to)), className: 'bg-state-form' },
    { label: '퀴즈에 남음', size: inside(seconds(excluded.to), seconds(range.to)), className: 'bg-state-correct' },
    { label: '넣은 구간 밖', size: inside(seconds(range.to), Infinity), className: 'bg-background text-muted-foreground' },
  ].filter(({ size }) => size > 0)
  return (
    <div aria-hidden="true" className="flex w-full overflow-hidden rounded-lg border">
      {pieces.map(({ label, size, className }, index) => (
        <div
          key={index}
          style={{ flexGrow: size }}
          className={`min-w-16 basis-0 px-1 break-keep py-3 text-center text-base ${index > 0 ? 'border-l-2 border-dashed border-input' : ''} ${className}`}
        >
          {label}
        </div>
      ))}
    </div>
  )
}

/** 어디서 어떻게 끊겼는지와 할 수 있는 일 (V5, V6, V7). 아무것도 누르지 않아도 공부는 계속할 수 있다. */
export function CutList({ go, openSettings, cuts }: ScreenProps & { cuts: DialogueCut[] }) {
  const { meme } = useMeme()
  const { material, fileName, job, running, include, prepareNext, dismiss } = useMaterial()
  const { range, read } = material ?? {}
  if (!material || !range || !read) return null

  const link = (time: string) => (
    <TimeLink time={time} href={sceneUrl(material.source.url, time)} className="tabular-nums" />
  )
  const span = (from: string, to: string): ReactNode => (
    <>
      {link(from)}~{link(to)}
    </>
  )

  return cuts.map((cut) => {
    const kept = keptRange(cut, range)
    const { fish, meme: line } = look(cut, kept !== null)
    const edge = cut.side === 'start' ? range.from : range.to
    const mine = job?.fileName === fileName && job?.request?.kind === 'include' && job.request.side === cut.side ? job : null
    const next = continueRange(cut, range, MAX_PART_SECONDS)
    const grown = cut.side === 'start' ? cut.start : cut.end

    if (mine && !mine.error) return <JobRunning key={cut.side} job={mine} />
    return (
      <div key={cut.side} className="flex flex-col gap-4">
        {mine?.error ? (
          <JobFailed
            error={mine.error}
            openSettings={openSettings}
            onOther={() => {
              dismiss()
              go('1-1')
            }}
            onRetry={() => void include(cut.side)}
          />
        ) : null}
        <Notice
          fish={<Fish text={fish} />}
          meme={meme(line)}
          actions={
            <>
              {canInclude(cut) ? (
                <div className="flex w-full flex-wrap items-center gap-x-4 gap-y-2">
                  <Button type="button" variant="outline" disabled={running} onClick={() => void include(cut.side)}>
                    이 대화도 포함하기
                  </Button>
                  <ActionNote>
                    {grown}
                    {cut.side === 'start' ? '부터 넣도록' : '까지'} 늘려요. AI 요청 1번
                  </ActionNote>
                </div>
              ) : null}
              {cut.side === 'end' ? (
                <div className="flex w-full flex-wrap items-center gap-x-4 gap-y-2">
                  <Button
                    type="button"
                    variant="outline"
                    disabled={running}
                    onClick={() => {
                      prepareNext(cut)
                      go('1-2')
                    }}
                  >
                    이 대화부터 이어서 분석하기
                  </Button>
                  <ActionNote>다음 구간을 {next.from}~{next.to}에 맞춰 둬요</ActionNote>
                </div>
              ) : null}
            </>
          }
        >
          <div className="flex flex-col gap-2">
            <p>
              <strong>{cut.side === 'start' ? '시작부분' : '끝부분'}에서 대화가 끊겼습니다.</strong> {link(edge)}에서
              잘렸습니다.
            </p>
            <p>
              이 대화는 {cut.start ? <>{link(cut.start)}에 시작해 </> : <>{link(read.from)} 이전에 시작해 </>}
              {cut.end ? <>{link(cut.end)}까지 이어집니다.</> : <>{link(read.to)} 이후에도 이어집니다.</>}
            </p>
            <p>내용: {cut.summary}</p>
            <p>퀴즈에서 뺀 구간: {span(cut.excluded.from, cut.excluded.to)}</p>
            {kept ? (
              <p>
                이 대화의 {cut.side === 'start' ? '뒷부분' : '앞부분'} {span(kept.from, kept.to)}은 퀴즈에 남아 있습니다.
              </p>
            ) : null}
            {cut.start && cut.end ? (
              <CutBar start={cut.start} end={cut.end} excluded={cut.excluded} range={range} />
            ) : null}
          </div>
        </Notice>
      </div>
    )
  })
}
