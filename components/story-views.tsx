'use client'

import { useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { Fish, progressFish, staticFish, type FishEye } from '@/components/fish'
import { Highlighted } from '@/components/highlighted'
import { useMeme } from '@/components/meme-provider'
import { Notice, type NoticeTone } from '@/components/notice'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { toSegments } from '@/lib/domain/story'
import type { AnswerResult, MaterialExpression, MaterialSentence, StoryAnswer } from '@/lib/domain/types'
import type { MemeKey } from '@/lib/meme-copy'

/** 채점하기 전의 답. 표현은 MaterialExpression.id로 가리킨다. */
export interface StoryDraft {
  inputs: Record<string, string[]>
  /** 한국어 뜻을 연 표현. 힌트를 쓴 것으로 남는다 (W4). */
  meaning: string[]
  /** 첫 글자를 연 표현 */
  letter: string[]
}

export const EMPTY_DRAFT: StoryDraft = { inputs: {}, meaning: [], letter: [] }

interface PassageProps {
  sentences: MaterialSentence[]
  /** 이 대목의 빈칸이 되는 표현. 원문 순서다. */
  items: MaterialExpression[]
}

interface HeadingProps {
  heading: string
  /** 채점한 표현 수 (D10) */
  done: number
  total: number
}

function StoryHeading({ heading, done, total }: HeadingProps) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
      <h2 className="text-xl font-bold">{heading}</h2>
      <div className="flex items-center gap-3">
        <span className="text-base">
          빈칸 {done}/{total}
        </span>
        <Fish text={progressFish(done, total)} />
      </div>
    </div>
  )
}

interface BlanksViewProps extends PassageProps, HeadingProps {
  draft: StoryDraft
  setDraft: (change: (now: StoryDraft) => StoryDraft) => void
  onCheck: () => void
  busy?: boolean
  error?: string | null
}

const add = (list: string[], id: string) => (list.includes(id) ? list : [...list, id])

/** 이야기 빈칸 (2-2). 푸는 동안에는 밈을 쓰지 않는다. */
export function BlanksView({
  sentences,
  items,
  heading,
  done,
  total,
  draft,
  setDraft,
  onCheck,
  busy = false,
  error,
}: BlanksViewProps) {
  const [focused, setFocused] = useState<string | null>(null)
  const passage = useRef<HTMLElement>(null)
  const checkButton = useRef<HTMLButtonElement>(null)
  const rows = sentences.map((sentence) => ({ sentence, segments: toSegments(sentence, items) }))
  const order = rows.flatMap(({ segments }) => segments.filter((segment) => typeof segment !== 'string'))
  const current = items.find(({ id }) => id === focused) ?? order[0]?.item
  const numberOf = (id: string, part: number) => order.findIndex((blank) => blank.item.id === id && blank.part === part) + 1

  const write = (item: MaterialExpression, part: number, value: string) =>
    setDraft((now) => ({
      ...now,
      inputs: {
        ...now.inputs,
        [item.id]: item.parts.map((_, index) => (index === part ? value : (now.inputs[item.id]?.[index] ?? ''))),
      },
    }))
  /** Enter는 다음 칸으로, 마지막 칸이면 "답 확인"으로 옮긴다. 실수로 채점하지 않게 한다. */
  const moveOn = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key !== 'Enter' || event.nativeEvent.isComposing) return
    event.preventDefault()
    const inputs = Array.from(passage.current?.querySelectorAll('input') ?? [])
    const next = inputs[inputs.indexOf(event.currentTarget) + 1] ?? checkButton.current
    next?.focus()
  }

  return (
    <>
      <StoryHeading heading={heading} done={done} total={total} />

      <section ref={passage} aria-label="이야기" className="flex flex-col gap-1 rounded-xl border bg-card p-6">
        {rows.map(({ sentence, segments }) => (
          <p key={sentence.id} lang="en" className="text-xl leading-[2.2]">
            {segments.map((segment, index) =>
              typeof segment === 'string' ? (
                <span key={index}>{segment}</span>
              ) : (
                // 칸의 너비를 모두 같게 해 글자 수가 답을 알려주지 않게 한다 (W2).
                <Input
                  key={index}
                  aria-label={`빈칸 ${numberOf(segment.item.id, segment.part)}`}
                  value={draft.inputs[segment.item.id]?.[segment.part] ?? ''}
                  onChange={(event) => write(segment.item, segment.part, event.target.value)}
                  onFocus={() => setFocused(segment.item.id)}
                  onKeyDown={moveOn}
                  readOnly={busy}
                  autoComplete="off"
                  autoCapitalize="off"
                  autoCorrect="off"
                  spellCheck={false}
                  className="mx-1 inline-block h-10 w-36 px-2 align-baseline text-xl"
                />
              ),
            )}
          </p>
        ))}
      </section>

      {current ? (
        <section aria-label="힌트" className="flex flex-col gap-3 rounded-xl border bg-card p-6">
          <h3 className="text-base font-bold">지금 칸의 힌트</h3>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-3" aria-live="polite">
            <Button
              type="button"
              variant="outline"
              onClick={() => setDraft((now) => ({ ...now, meaning: add(now.meaning, current.id) }))}
            >
              한국어 뜻 보기
            </Button>
            {draft.meaning.includes(current.id) ? <span className="text-base">{current.meaning}</span> : null}
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-3" aria-live="polite">
            <Button
              type="button"
              variant="outline"
              disabled={!draft.meaning.includes(current.id)}
              onClick={() => setDraft((now) => ({ ...now, letter: add(now.letter, current.id) }))}
            >
              첫 글자 보기
            </Button>
            {draft.letter.includes(current.id) ? (
              <span lang="en" className="text-xl font-bold">
                {current.parts.map((part) => `${part[0]} . . .`).join('   ')}
              </span>
            ) : null}
          </div>
        </section>
      ) : null}

      {error ? <p role="alert">{error}</p> : null}
      <div>
        <Button ref={checkButton} type="button" size="lg" disabled={busy} onClick={onCheck}>
          답 확인
        </Button>
      </div>
    </>
  )
}

const RESULT_VIEW: Record<AnswerResult, { label: string; eye: FishEye; tone: NoticeTone; meme: MemeKey }> = {
  correct: { label: '맞음', eye: '^', tone: 'correct', meme: 'correct' },
  form: { label: '형태만 확인', eye: '~', tone: 'form', meme: 'formOnly' },
  different: { label: '원문과 다름', eye: '?', tone: 'diff', meme: 'differs' },
}

function Reason({ children }: { children: ReactNode }) {
  return (
    <p className="text-base">
      <span className="font-bold">왜 이 표현?</span>&nbsp; {children}
    </p>
  )
}

function ResultCard({
  item,
  met,
  sentence,
  answer,
}: {
  item: MaterialExpression
  /** 전에 배운 표현을 새 문맥에서 푼 것 (D22) */
  met: boolean
  sentence: MaterialSentence | undefined
  answer: StoryAnswer
}) {
  const { meme } = useMeme()
  const view = RESULT_VIEW[answer.result]
  const original = (
    <div className="flex flex-col gap-1">
      <p lang="en" className="text-xl">
        <Highlighted sentence={sentence?.text ?? ''} highlights={item.parts} />
      </p>
      <p>{sentence?.ko}</p>
    </div>
  )

  return (
    <Notice fish={<Fish text={staticFish(view.eye)} />} meme={meme(view.meme)} tone={view.tone}>
      <div className="flex flex-col gap-3">
        <p className="flex flex-wrap items-baseline gap-x-3">
          <span className="font-bold">{view.label}</span>
          <span lang="en" className="text-xl font-bold">
            {item.text}
          </span>
          <span>{item.meaning}</span>
          {met ? <span className="text-muted-foreground">다시 만난 표현</span> : null}
        </p>
        {answer.result === 'correct' ? (
          <>
            {original}
            <Reason>{item.reason}</Reason>
          </>
        ) : (
          <>
            <dl className="grid grid-cols-[3.5rem_1fr] gap-x-3 gap-y-1 text-xl">
              <dt className="pt-0.5 text-base text-muted-foreground">내 답</dt>
              <dd lang="en">{answer.input || '-'}</dd>
              <dt className="pt-0.5 text-base text-muted-foreground">원문</dt>
              <dd lang="en" className="font-bold">
                {item.parts.join(' ... ')}
              </dd>
            </dl>
            {answer.result === 'form' && item.formNote ? <p>{item.formNote}</p> : null}
            <details>
              <summary className="min-h-11 cursor-pointer py-2">쓰인 이유 보기</summary>
              <div className="mt-2 flex flex-col gap-3">
                {original}
                <Reason>{item.reason}</Reason>
              </div>
            </details>
          </>
        )}
      </div>
    </Notice>
  )
}

interface ResultsProps extends PassageProps {
  answerOf: (item: MaterialExpression) => StoryAnswer | undefined
  isMet?: (item: MaterialExpression) => boolean
}

/** 채점한 표현과, 빈칸을 채운 대목과 해석 (2-3) */
export function StoryResults({ sentences, items, answerOf, isMet }: ResultsProps) {
  return (
    <>
      <div className="flex flex-col gap-4">
        {items.map((item) => {
          const answer = answerOf(item)
          return answer ? (
            <ResultCard
              key={item.id}
              item={item}
              met={isMet?.(item) ?? false}
              sentence={sentences.find(({ id }) => id === item.sentence)}
              answer={answer}
            />
          ) : null
        })}
      </div>

      <section aria-label="완성된 대목" className="flex flex-col gap-4 rounded-xl border bg-card p-6">
        <h3 className="text-base font-bold">대목 전체와 해석</h3>
        {sentences.map((sentence) => (
          <div key={sentence.id} className="flex flex-col gap-1">
            <p lang="en" className="text-xl">
              {toSegments(sentence, items).map((segment, index) =>
                typeof segment === 'string' ? (
                  <span key={index}>{segment}</span>
                ) : (
                  <strong key={index} className="font-bold">
                    {segment.text}
                  </strong>
                ),
              )}
            </p>
            {sentence.ko ? <p className="text-base text-muted-foreground">{sentence.ko}</p> : null}
          </div>
        ))}
      </section>
    </>
  )
}

interface GradeViewProps extends ResultsProps, HeadingProps {
  nextLabel: string
  onNext: () => void
}

export function GradeView({ heading, done, total, nextLabel, onNext, ...results }: GradeViewProps) {
  return (
    <>
      <StoryHeading heading={heading} done={done} total={total} />
      <StoryResults {...results} />
      <div>
        <Button type="button" size="lg" onClick={onNext}>
          {nextLabel}
        </Button>
      </div>
    </>
  )
}
