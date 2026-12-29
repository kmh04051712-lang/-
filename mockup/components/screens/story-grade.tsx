'use client'

import { useState } from 'react'
import { Fish, progressFish, staticFish, type FishEye } from '@/mockup/components/fish'
import { useMeme } from '@/mockup/components/meme-provider'
import { ActionNote, Notice, type NoticeTone } from '@/mockup/components/notice'
import { ScreenFrame } from '@/mockup/components/screen-frame'
import { useStory } from '@/mockup/components/story-provider'
import { Button } from '@/components/ui/button'
import { gradeAnswers, type GradeResult } from '@/mockup/lib/grade'
import { DIFF_EXAMPLE, PASSAGE_TRANSLATION, PRESET_ANSWERS, type GradeStatus } from '@/mockup/lib/mock-data'
import type { MemeKey } from '@/mockup/lib/meme-copy'
import type { ScreenProps } from '@/mockup/lib/screens'

interface StatusView {
  label: string
  eye: FishEye
  tone: NoticeTone
  meme: MemeKey
}

const STATUS_VIEW: Record<GradeStatus, StatusView> = {
  correct: { label: '맞음', eye: '^', tone: 'correct', meme: 'correct' },
  form: { label: '형태만 확인', eye: '~', tone: 'form', meme: 'formOnly' },
  differs: { label: '원문과 다름', eye: '?', tone: 'diff', meme: 'differs' },
}

function Compare({ mine, original }: { mine: string; original: string }) {
  return (
    <dl className="grid grid-cols-[3.5rem_1fr] gap-x-3 gap-y-1 text-xl">
      <dt className="text-base text-muted-foreground">내 답</dt>
      <dd>{mine || '-'}</dd>
      <dt className="text-base text-muted-foreground">원문</dt>
      <dd className="font-bold">{original}</dd>
    </dl>
  )
}

function DiffPanel({ result }: { result: GradeResult }) {
  const { meme } = useMeme()
  const { mine, original, explanation } = DIFF_EXAMPLE

  if (result.key.id !== 'end-up' || result.mine.trim().toLowerCase() !== mine.changed) {
    return (
      <Notice fish={<Fish text={staticFish('?')} />} tone="diff">
        시안에는 end up 자리에 finished를 넣었을 때의 설명만 들어 있어요.
      </Notice>
    )
  }

  return (
    <Notice fish={<Fish text={staticFish('?')} />} meme={meme('diffNote')} tone="diff">
      <div className="flex flex-col gap-4">
        <dl className="grid grid-cols-[3.5rem_1fr] gap-x-3 gap-y-3">
          {[
            { label: '내 답', data: mine },
            { label: '원문', data: original },
          ].map(({ label, data }) => (
            <div key={label} className="contents">
              <dt className="pt-0.5 text-base text-muted-foreground">{label}</dt>
              <dd className="flex flex-col">
                <span className="text-xl">
                  {data.before}
                  <strong className="font-bold">{data.changed}</strong>
                  {data.after}
                </span>
                <span className="text-base text-muted-foreground">{data.gloss}</span>
              </dd>
            </div>
          ))}
        </dl>
        <p className="text-base">{explanation}</p>
      </div>
    </Notice>
  )
}

function ResultCard({ result, diffOpen, onToggleDiff }: { result: GradeResult; diffOpen: boolean; onToggleDiff: () => void }) {
  const { meme } = useMeme()
  const view = STATUS_VIEW[result.status]
  const { key } = result

  return (
    <div className="flex flex-col gap-4">
      <Notice
        fish={<Fish text={staticFish(view.eye)} />}
        meme={meme(view.meme)}
        tone={view.tone}
        actions={
          result.status === 'differs' ? (
            <>
              <Button type="button" variant="outline" aria-expanded={diffOpen} onClick={onToggleDiff}>
                차이 보기
              </Button>
              <ActionNote>AI 요청 1번</ActionNote>
            </>
          ) : undefined
        }
      >
        <div className="flex flex-col gap-3">
          <p className="flex flex-wrap items-baseline gap-x-3">
            <span className="text-base font-bold">{view.label}</span>
            <span className="text-xl font-bold">{key.label}</span>
          </p>
          {result.status === 'correct' ? (
            <>
              <p className="text-xl">{result.mine}</p>
              {key.why ? (
                <p className="text-base">
                  <span className="font-bold">왜 이 표현?</span>&nbsp; {key.why}
                </p>
              ) : null}
            </>
          ) : (
            <>
              <Compare mine={result.mine} original={key.answer} />
              {result.status === 'form' && key.formNote ? <p className="text-base">{key.formNote}</p> : null}
            </>
          )}
        </div>
      </Notice>
      {result.status === 'differs' && diffOpen ? <DiffPanel result={result} /> : null}
    </div>
  )
}

interface GradeViewProps {
  srTitle: string
  heading: string
  total: number
  results: GradeResult[]
  diffOpenAtStart?: boolean
  onNext: () => void
}

export function GradeView({ srTitle, heading, total, results, diffOpenAtStart = false, onNext }: GradeViewProps) {
  const [openDiffs, setOpenDiffs] = useState<string[]>(() =>
    diffOpenAtStart ? results.filter((result) => result.status === 'differs').map((result) => result.key.id) : [],
  )
  const toggleDiff = (id: string) =>
    setOpenDiffs((current) => (current.includes(id) ? current.filter((value) => value !== id) : [...current, id]))

  return (
    <ScreenFrame srTitle={srTitle}>
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
        <h2 className="text-xl font-bold">{heading}</h2>
        <div className="flex items-center gap-3">
          <span className="text-base">빈칸 {results.length}/{total}</span>
          <Fish text={progressFish(results.length, total)} />
        </div>
      </div>

      <div className="flex flex-col gap-4">
        {results.map((result) => (
          <ResultCard
            key={result.key.id}
            result={result}
            diffOpen={openDiffs.includes(result.key.id)}
            onToggleDiff={() => toggleDiff(result.key.id)}
          />
        ))}
      </div>

      <section aria-labelledby="translation-heading" className="flex flex-col gap-2 rounded-xl border bg-card p-6">
        <h3 id="translation-heading" className="text-base font-bold">
          대목 전체 해석
        </h3>
        <p className="text-base">{PASSAGE_TRANSLATION}</p>
      </section>

      <div>
        <Button type="button" size="lg" onClick={onNext}>
          다음 대목
        </Button>
      </div>
    </ScreenFrame>
  )
}

interface StoryGradeProps extends ScreenProps {
  diffOpenAtStart?: boolean
}

function StoryGradeView({ go, diffOpenAtStart = false }: StoryGradeProps) {
  const { answers, hasTyped } = useStory()

  return (
    <GradeView
      srTitle={diffOpenAtStart ? '단어와 이야기: 차이 보기' : '단어와 이야기: 채점'}
      heading="이야기 대목 1/3"
      total={7}
      results={gradeAnswers(diffOpenAtStart || !hasTyped ? PRESET_ANSWERS : answers)}
      diffOpenAtStart={diffOpenAtStart}
      onNext={() => go('2-5')}
    />
  )
}

export function StoryGrade(props: ScreenProps) {
  return <StoryGradeView {...props} />
}

export function StoryDiff(props: ScreenProps) {
  return <StoryGradeView {...props} diffOpenAtStart />
}
