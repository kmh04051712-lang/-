'use client'

import { useState } from 'react'
import { Fish, progressFish, staticFish } from '@/components/fish'
import { useMeme } from '@/components/meme-provider'
import { Notice } from '@/components/notice'
import { useReview, type ReviewSummary } from '@/components/review-provider'
import { ScreenFrame } from '@/components/screen-frame'
import { BlanksView, GradeView } from '@/components/story-views'
import { Button } from '@/components/ui/button'
import { draftInputs } from '@/lib/domain/blanks'
import { gradeAnswer, joinInputs } from '@/lib/domain/grade'
import { NEXT_REVIEW, REVIEW_BATCH_SIZE, REVIEW_DUE_TOTAL, REVIEW_ITEMS, REVIEW_SENTENCES } from '@/lib/mock-data'
import type { ScreenProps } from '@/lib/screens'

const SAMPLE_SUMMARY: ReviewSummary = { correct: 8, form: 1, different: 1 }

function NothingDue({ go }: Pick<ScreenProps, 'go'>) {
  return (
    <Notice
      fish={<Fish text={staticFish('^')} />}
      actions={
        <Button type="button" onClick={() => go('1-1')}>
          새 자료 넣기
        </Button>
      }
    >
      오늘 복습할 표현이 없어요. 다음 복습일은 {NEXT_REVIEW.date}이고, 그날 {NEXT_REVIEW.count}개를 복습해요.
    </Notice>
  )
}

export function ReviewStart({ go }: ScreenProps) {
  const { due, batch } = useReview()

  return (
    <ScreenFrame srTitle="복습하기: 복습 시작">
      {due === 0 ? (
        <NothingDue go={go} />
      ) : (
        <section className="flex flex-col gap-4 rounded-xl border bg-card p-6">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <Fish text={progressFish(0, batch)} />
            <h2 className="text-xl font-bold">오늘 복습할 표현 {due}개</h2>
          </div>
          <p className="text-base">
            배운 이야기의 빈칸을 다시 채워요.
            {due > batch ? ` 예정일이 가장 많이 지난 ${batch}개부터 풀어요.` : null}
          </p>
          <div>
            <Button type="button" size="lg" onClick={() => go('4-2')}>
              복습 시작
            </Button>
          </div>
        </section>
      )}
    </ScreenFrame>
  )
}

export function ReviewStory({ go }: ScreenProps) {
  const { due, batch, draft, setDraft, finishBatch } = useReview()
  const [graded, setGraded] = useState(false)

  if (due === 0) {
    return (
      <ScreenFrame srTitle="복습하기: 복습할 것이 없음">
        <NothingDue go={go} />
      </ScreenFrame>
    )
  }

  const heading = `복습 대목 1/${batch === REVIEW_BATCH_SIZE ? 4 : 1}`

  const passage = { heading, total: batch, items: REVIEW_ITEMS, sentences: REVIEW_SENTENCES }
  if (!graded) {
    return (
      <ScreenFrame srTitle="복습하기: 이야기 빈칸">
        <BlanksView
          {...passage}
          done={0}
          draft={draft}
          setDraft={setDraft}
          onCheck={() => {
            setGraded(true)
            window.scrollTo({ top: 0 })
          }}
        />
      </ScreenFrame>
    )
  }

  const answers = REVIEW_ITEMS.map((item) => ({
    input: joinInputs(draftInputs(draft, item, false)),
    result: gradeAnswer(draftInputs(draft, item, false), item),
  }))

  return (
    <ScreenFrame srTitle="복습하기: 채점">
      <GradeView
        {...passage}
        done={answers.length}
        answerOf={(item) => answers[REVIEW_ITEMS.indexOf(item)]}
        nextLabel="다음 대목"
        onNext={() => {
          finishBatch(answers.map(({ result }) => result))
          go('4-3')
        }}
      />
    </ScreenFrame>
  )
}

export function ReviewEnd({ go }: ScreenProps) {
  const { due, summary } = useReview()
  const shown = summary ?? SAMPLE_SUMMARY
  const remaining = summary ? due : REVIEW_DUE_TOTAL - REVIEW_BATCH_SIZE
  const total = shown.correct + shown.form + shown.different

  return (
    <ScreenFrame srTitle="복습하기: 복습 끝">
      <section className="flex flex-col gap-4 rounded-xl border bg-card p-6">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <Fish text={progressFish(total, total, '^')} />
          <h2 className="text-xl font-bold">
            {total}/{total}&nbsp; 복습 끝!
          </h2>
        </div>
        <p className="text-base">
          맞음 {shown.correct}&nbsp;&nbsp; 형태만 확인 {shown.form}&nbsp;&nbsp; 원문과 다름 {shown.different}
        </p>
        <p className="text-base">
          {remaining > 0
            ? `오늘 복습할 표현이 ${remaining}개 남았어요.`
            : `오늘 복습을 모두 마쳤어요. 다음 복습일은 ${NEXT_REVIEW.date}이에요.`}
        </p>
        <div className="flex flex-wrap items-center gap-3">
          {remaining > 0 ? (
            <Button type="button" onClick={() => go('4-2')}>
              10개 더
            </Button>
          ) : (
            <Button type="button" onClick={() => go('1-1')}>
              새 자료 넣기
            </Button>
          )}
          <Button type="button" variant="outline" onClick={() => go('3-1')}>
            내 파일로 가기
          </Button>
        </div>
      </section>
    </ScreenFrame>
  )
}

export function ReviewEmpty({ go }: ScreenProps) {
  return (
    <ScreenFrame srTitle="복습하기: 복습할 것이 없을 때">
      <NothingDue go={go} />
      <Notice
        fish={<Fish text="><(o>" />}
        actions={
          <Button type="button" onClick={() => go('1-1')}>
            새 자료 넣기
          </Button>
        }
      >
        배우는 중인 표현이 아직 없어요. 새 자료에서 표현을 배우면 다음 날부터 복습할 수 있어요.
      </Notice>
    </ScreenFrame>
  )
}

export function ReviewResume({ go }: ScreenProps) {
  const { meme } = useMeme()

  return (
    <ScreenFrame srTitle="복습하기: 이어 하기">
      <Notice
        fish={<Fish text={staticFish('O')} />}
        meme={meme('resumed')}
        actions={
          <Button type="button" onClick={() => go('4-2')}>
            이어 하기
          </Button>
        }
      >
        지난번에 복습을 풀다 멈췄어요. 남은 문제부터 이어서 할까요?
      </Notice>
    </ScreenFrame>
  )
}
