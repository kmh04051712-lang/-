'use client'

import { DiffButton, UsageAsk } from '@/components/diff-ask'
import { Fish, progressFish, staticFish } from '@/components/fish'
import { useMeme } from '@/components/meme-provider'
import { useNotebook } from '@/components/notebook-provider'
import { Notice } from '@/components/notice'
import { useReview } from '@/components/review-provider'
import { ScreenFrame } from '@/components/screen-frame'
import { isWaiting, useStory } from '@/components/story-provider'
import { BlanksView, GradeView } from '@/components/story-views'
import { Button } from '@/components/ui/button'
import { today } from '@/lib/domain/dates'
import {
  currentPassage,
  dueWords,
  earlyWords,
  nextReviewDay,
  openReview,
  REVIEW_BATCH_SIZE,
  reviewPassages,
  reviewSummary,
  savedDiff,
  sinceReview,
  type ReviewPassage,
} from '@/lib/domain/review'
import type { ReviewFile } from '@/lib/domain/types'
import type { Notebook } from '@/lib/files/notebook'
import type { ScreenProps } from '@/lib/screens'

const dayText = (date: string) => `${Number(date.slice(5, 7))}월 ${Number(date.slice(8, 10))}일`

/** 마지막 복습부터 지난 날 (D38) */
function sinceText(since: ReturnType<typeof sinceReview>): string | null {
  if (!since) return null
  const { kind, days } = since
  if (kind === 'learned') return days === 0 ? '첫 복습 · 오늘 배웠어요' : `첫 복습 · 배운 지 ${days}일 됐어요`
  return days === 0 ? '오늘 이미 복습했어요' : `복습한 지 ${days}일 됐어요`
}

/** 배우는 중인 표현이 하나도 없을 때 (4-4) */
function NothingToReview({ go }: Pick<ScreenProps, 'go'>) {
  return (
    <Notice
      fish={<Fish text="><(o>" />}
      actions={
        <Button type="button" onClick={() => go('1-1')}>
          새 자료 넣기
        </Button>
      }
    >
      배우는 중인 표현이 아직 없어요. 새 자료에서 표현을 배우면 바로 복습할 수 있어요.
    </Notice>
  )
}

/** 복습 시작 (4-1). 복습일은 순서일 뿐이고 언제든 시작할 수 있다 (D36). */
function Start({ notebook, due, early }: { notebook: Notebook; due: number; early: number }) {
  const { begin, saving } = useReview()
  const batch = Math.min(due + early, REVIEW_BATCH_SIZE)
  const next = nextReviewDay(notebook.vocab, today())
  return (
    <section className="flex flex-col gap-4 rounded-xl border bg-card p-6">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <Fish text={progressFish(0, batch)} />
        <h2 className="text-xl font-bold">{due > 0 ? `오늘 복습할 표현 ${due}개` : '오늘이 복습일인 표현은 없어요'}</h2>
        {early > 0 ? <span>미리 복습할 수 있는 표현 {early}개</span> : null}
      </div>
      <p className="text-base">
        {due > batch
          ? `배운 이야기의 빈칸을 다시 채워요. 예정일이 가장 많이 지난 ${batch}개부터 풀어요.`
          : due > 0
            ? `배운 이야기의 빈칸을 다시 채워요. 오늘 것부터${early > 0 ? `, 복습일이 가까운 표현을 더해` : ''} ${batch}개를 풀어요.`
            : `다음 복습일은 ${next ? dayText(next.date) : ''}이지만 지금 해도 돼요. 복습일이 가까운 ${batch}개부터 풀어요.`}
      </p>
      {due < batch ? (
        <p className="text-muted-foreground">미리 맞힌 표현의 다음 복습일은 1주일 뒤나 그 뒤로 미뤄져요.</p>
      ) : null}
      <div>
        <Button type="button" size="lg" disabled={saving} onClick={() => void begin()}>
          {due > 0 ? '복습 시작' : '미리 복습하기'}
        </Button>
      </div>
    </section>
  )
}

/** 멈췄다 다시 열 때 (4-5) */
function Resume({ left, sameDay }: { left: number; sameDay: boolean }) {
  const { meme } = useMeme()
  const { begin, saving } = useReview()
  return (
    <Notice
      fish={<Fish text={staticFish('O')} />}
      meme={meme('resumed')}
      actions={
        <Button type="button" disabled={saving} onClick={() => void begin()}>
          이어 하기
        </Button>
      }
    >
      {sameDay
        ? `복습을 풀다 멈췄어요. 남은 문제 ${left}개부터 이어서 풀어요.`
        : '지난번에 복습을 풀다 멈췄어요. 남은 문제를 오늘 복습할 표현과 섞어서 풀어요.'}
    </Notice>
  )
}

interface PlayProps extends ScreenProps {
  notebook: Notebook
  review: ReviewFile
  passages: ReviewPassage[]
}

/** 복습 빈칸과 채점 (4-2). 이야기의 화면을 그대로 쓴다. */
function Play({ notebook, review, passages, go, openSettings }: PlayProps) {
  const { graded, draft, setDraft, check, next, accept, diffOf, explain, saving, error } = useReview()
  const { usageOf, error: storyError } = useStory()
  const shown = graded && passages.find(({ items }) => items.some(({ id }) => graded.includes(id)))
  const passage = shown
    ? { ...shown, items: shown.items.filter(({ id }) => graded.includes(id)) }
    : currentPassage(passages, review)
  if (!passage) return null

  const { items, sentences, cast, origins } = passage
  const at = passages.findIndex((other) => other.items.some(({ id }) => id === items[0].id))
  const view = {
    sinceOf: ({ id }: { id: string }) => sinceText(sinceReview(notebook, id, review.answers[id]?.date ?? today())),
    cast,
    items,
    sentences,
    heading: `복습 대목 ${at + 1}/${passages.length}`,
    done: Object.keys(review.answers).length,
    total: new Set([...Object.keys(review.answers), ...passages.flatMap((other) => other.items.map(({ id }) => id))]).size,
  }
  const note =
    Object.keys(origins).length === 0 ? (
      <p className="text-muted-foreground">자료 파일을 찾지 못해, 단어장에 있는 문장 하나로 풀어요.</p>
    ) : null

  if (shown) {
    return (
      <>
        {error ? <p role="alert">{error}</p> : null}
        {note}
        <GradeView
          {...view}
          answerOf={({ id }) => {
            const answer = review.answers[id]
            const word = notebook.vocab.words.find(({ wordId }) => wordId === id)
            return answer && { ...answer, diffNote: savedDiff(word, answer.input) }
          }}
          diffFor={({ id }) => (
            <DiffButton request={diffOf(id)} onAsk={() => void explain(id)} go={go} openSettings={openSettings} />
          )}
          usageFor={({ id }) =>
            origins[id] ? <UsageAsk {...origins[id]} go={go} openSettings={openSettings} /> : null
          }
          isAsking={({ id }) => Boolean(origins[id] && isWaiting(usageOf(origins[id].id, origins[id].file)))}
          onAccept={({ id }, on) => accept(id, on)}
          nextLabel={review.done ? '복습 끝내기' : '다음 대목'}
          onNext={next}
        />
      </>
    )
  }
  return (
    <>
      {note}
      <BlanksView
        key={items[0].id}
        {...view}
        draft={draft}
        setDraft={setDraft}
        onCheck={() => void check(items)}
        busy={saving}
        error={error ?? storyError}
      />
    </>
  )
}

interface EndProps extends Pick<ScreenProps, 'go'> {
  notebook: Notebook
  review: ReviewFile
  due: number
  early: number
}

/** 복습 끝 (4-3) */
function End({ notebook, review, due, early, go }: EndProps) {
  const { begin, saving } = useReview()
  const { correct, form, different } = reviewSummary(review)
  const total = correct + form + different
  const next = nextReviewDay(notebook.vocab, today())
  return (
    <section className="flex flex-col gap-4 rounded-xl border bg-card p-6">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <Fish text={progressFish(total, total, '^')} />
        <h2 className="text-xl font-bold">
          {total}/{total}&nbsp; 복습 끝!
        </h2>
      </div>
      <p className="flex flex-wrap gap-x-4">
        <span>맞음 {correct}</span>
        <span>형태만 확인 {form}</span>
        <span>원문과 다름 {different}</span>
      </p>
      <p className="text-base">
        {due > 0
          ? `오늘 복습할 표현이 ${due}개 남았어요.`
          : next
            ? `오늘 복습을 모두 마쳤어요. 다음 복습일은 ${dayText(next.date)}이고, 그날 ${next.count}개를 복습해요.`
            : '오늘 복습을 모두 마쳤어요.'}
      </p>
      <div className="flex flex-wrap items-center gap-3">
        {due > 0 ? (
          <Button type="button" disabled={saving} onClick={() => void begin()}>
            {Math.min(due + early, REVIEW_BATCH_SIZE)}개 더
          </Button>
        ) : (
          <Button type="button" onClick={() => go('1-1')}>
            새 자료 넣기
          </Button>
        )}
        {due === 0 && early > 0 ? (
          <Button type="button" variant="outline" disabled={saving} onClick={() => void begin()}>
            미리 {Math.min(early, REVIEW_BATCH_SIZE)}개 더
          </Button>
        ) : null}
        <Button type="button" variant="outline" onClick={() => go('3-1')}>
          내 파일로 가기
        </Button>
      </div>
    </section>
  )
}

/** 복습하기. 시작, 이어 하기, 빈칸과 채점, 끝이 저장된 상태에 따라 한 화면에서 이어진다. AI를 부르지 않는다. */
export function Review(props: ScreenProps) {
  const { opened } = useNotebook()
  const { step, graded, error } = useReview()
  if (!opened) return <ScreenFrame srTitle="복습하기">{null}</ScreenFrame>

  const { notebook } = opened
  const { review } = notebook
  const due = dueWords(notebook.vocab, today()).length
  const early = earlyWords(notebook.vocab, notebook.studyLog, today()).length
  const open = openReview(notebook)
  const passages = review ? reviewPassages(review, notebook.vocab, notebook.materials) : []

  if (review && step === 'playing' && (graded || open)) {
    return (
      <ScreenFrame srTitle={`복습하기: ${graded ? '채점' : '이야기 빈칸'}`}>
        <Play {...props} notebook={notebook} review={review} passages={passages} />
      </ScreenFrame>
    )
  }
  if (review && step === 'ended') {
    return (
      <ScreenFrame srTitle="복습하기: 복습 끝">
        {error ? <p role="alert">{error}</p> : null}
        <End notebook={notebook} review={review} due={due} early={early} go={props.go} />
      </ScreenFrame>
    )
  }
  const left = open ? passages.flatMap(({ items }) => items).filter(({ id }) => !(id in open.answers)).length : 0
  return (
    <ScreenFrame srTitle="복습하기: 복습 시작">
      {error ? <p role="alert">{error}</p> : null}
      {left > 0 ? <Resume left={left} sameDay={open?.startedAt === today()} /> : due + early > 0 ? <Start notebook={notebook} due={due} early={early} /> : <NothingToReview go={props.go} />}
    </ScreenFrame>
  )
}
