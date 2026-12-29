'use client'

import { useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { Fish, progressFish, staticFish, type FishEye } from '@/components/fish'
import { Highlighted } from '@/components/highlighted'
import { useMeme } from '@/components/meme-provider'
import { Notice, type NoticeTone } from '@/components/notice'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { SpeakButton } from '@/components/speak-button'
import { Turns } from '@/components/turns'
import { useStory } from '@/components/story-provider'
import { draftInputs, wordsOf, type StoryDraft } from '@/lib/domain/blanks'
import { canCompare, toSegments, type Segment } from '@/lib/domain/story'
import type { AnswerResult, MaterialExpression, MaterialSentence, StoryAnswer } from '@/lib/domain/types'
import type { MemeKey } from '@/lib/meme-copy'

interface PassageProps {
  sentences: MaterialSentence[]
  /** 이 대목의 빈칸이 되는 표현. 원문 순서다. */
  items: MaterialExpression[]
  /** 이 부분에서 말하는 사람들. 둘보다 적으면 비어 있다 (D32). */
  cast?: string[]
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
  /** 마지막으로 복습한 지 며칠인지. 복습에만 있다 (D38). */
  sinceOf?: (item: MaterialExpression) => string | null
}

/** 빈칸을 단어마다 나눈다. part는 그 표현의 몇 번째 단어인지가 된다. */
function splitWords(segments: Segment[]): Segment[] {
  return segments.flatMap((segment): Segment[] => {
    if (typeof segment === 'string') return [segment]
    const before = segment.item.parts.slice(0, segment.part).flatMap(wordsOf).length
    return wordsOf(segment.text).map((text, index) => ({ ...segment, part: before + index, text }))
  })
}

interface SwitchProps {
  label: string
  hint?: string
  checked: boolean
  disabled: boolean
  onChange: (on: boolean) => void
}

function Switch({ label, hint, checked, disabled, onChange }: SwitchProps) {
  return (
    <label className="flex min-h-11 cursor-pointer items-center gap-3 text-base">
      <input
        type="checkbox"
        role="switch"
        checked={checked}
        disabled={disabled}
        onChange={(event) => onChange(event.target.checked)}
        className="size-5 accent-primary"
      />
      {label}
      {hint ? <span className="text-muted-foreground">{hint}</span> : null}
    </label>
  )
}

const add = (list: string[], id: string) => (list.includes(id) ? list : [...list, id])

/** 이야기 빈칸 (2-2). 푸는 동안에는 밈을 쓰지 않는다. */
export function BlanksView({
  sentences,
  items,
  cast = [],
  heading,
  done,
  total,
  draft,
  setDraft,
  onCheck,
  busy = false,
  error,
  sinceOf,
}: BlanksViewProps) {
  const [focused, setFocused] = useState<string | null>(null)
  const passage = useRef<HTMLElement>(null)
  const checkButton = useRef<HTMLButtonElement>(null)
  const { wordBlanks, showKo, setOptions, saving } = useStory()
  const rows = sentences.map((sentence) => {
    const segments = toSegments(sentence, items)
    return { sentence, segments: wordBlanks ? splitWords(segments) : segments }
  })
  const order = rows.flatMap(({ segments }) => segments.filter((segment) => typeof segment !== 'string'))
  const current = items.find(({ id }) => id === focused) ?? order[0]?.item
  const numberOf = (id: string, part: number) => order.findIndex((blank) => blank.item.id === id && blank.part === part) + 1

  const write = (item: MaterialExpression, part: number, value: string) =>
    setDraft((now) => {
      const inputs = Object.fromEntries(items.map((other) => [other.id, draftInputs(now, other, wordBlanks)]))
      const size = (wordBlanks ? item.parts.flatMap(wordsOf) : item.parts).length
      const mine = Array.from({ length: size }, (_, index) => (index === part ? value : (inputs[item.id][index] ?? '')))
      return { ...now, byWord: wordBlanks, inputs: { ...inputs, [item.id]: mine } }
    })
  /** Enter는 다음 칸으로, 마지막 칸이면 "답 확인"으로 옮긴다. 단어마다 빈칸이면 스페이스도 다음 칸으로 간다. */
  const moveOn = (event: KeyboardEvent<HTMLInputElement>) => {
    const space = wordBlanks && event.key === ' '
    if ((event.key !== 'Enter' && !space) || event.nativeEvent.isComposing) return
    event.preventDefault()
    // 빈 칸에서 누른 스페이스는 무시해, 습관처럼 두 번 눌러도 칸을 건너뛰지 않는다.
    if (space && !event.currentTarget.value.trim()) return
    const inputs = Array.from(passage.current?.querySelectorAll<HTMLInputElement>('input[data-blank]') ?? [])
    const next = inputs[inputs.indexOf(event.currentTarget) + 1]
    if (next) next.focus()
    else if (!space) checkButton.current?.focus()
  }

  return (
    <>
      <StoryHeading heading={heading} done={done} total={total} />

      <div className="flex flex-wrap gap-x-8 gap-y-1">
        <Switch
          label="단어마다 빈칸"
          hint={wordBlanks ? '스페이스를 누르면 다음 칸' : '이어진 단어는 한 칸'}
          checked={wordBlanks}
          disabled={saving}
          onChange={(on) => setOptions({ wordBlanks: on })}
        />
        <Switch
          label="해석 보기"
          checked={showKo}
          disabled={saving}
          onChange={(on) => setOptions({ showKo: on })}
        />
      </div>

      <section ref={passage} aria-label="이야기" className="flex flex-col gap-3 rounded-xl border bg-card p-6">
        <Turns items={rows} sentenceOf={({ sentence }) => sentence} cast={cast}>
          {({ sentence, segments }, name) => (
            <div key={sentence.id}>
              <p lang="en" className="text-xl leading-[2.2]">
                {name}
                {segments.map((segment, index) =>
                  typeof segment === 'string' ? (
                    <span key={index}>{segment}</span>
                  ) : (
                    // 칸의 너비를 모두 같게 해 글자 수가 답을 알려주지 않게 한다 (W2).
                    <Input
                      key={index}
                      data-blank
                      aria-label={`빈칸 ${numberOf(segment.item.id, segment.part)}`}
                      value={draftInputs(draft, segment.item, wordBlanks)[segment.part] ?? ''}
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
              {showKo && sentence.ko ? <p className="mb-3 text-base text-muted-foreground">{sentence.ko}</p> : null}
            </div>
          )}
        </Turns>
      </section>

      {current ? (
        <section aria-label="힌트" className="flex flex-col gap-3 rounded-xl border bg-card p-6">
          <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
            <h3 className="text-base font-bold">지금 칸의 힌트</h3>
            {sinceOf?.(current) ? <p className="text-muted-foreground">{sinceOf(current)}</p> : null}
          </div>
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
                {current.parts.flatMap(wordsOf).map((word) => `${word[0]} . . .`).join('   ')}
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

/** 자세한 설명이 있으면 나눠서, 만들지 못했을 때만 표현을 뽑을 때 받은 한 줄로 보여준다 (D30). */
function Reason({ item: { usage, reason }, ask, asking }: { item: MaterialExpression; ask?: ReactNode; asking: boolean }) {
  if (!usage && asking) {
    return (
      <section aria-label="왜 이 표현?" className="flex flex-col gap-2 rounded-lg border bg-card p-4">
        <h4 className="font-bold">왜 이 표현?</h4>
        {ask}
      </section>
    )
  }
  if (!usage) {
    return (
      <div className="flex flex-col gap-3">
        <p className="text-base">
          <span className="font-bold">왜 이 표현?</span>&nbsp; {reason}
        </p>
        {ask}
      </div>
    )
  }
  const { feeling, compare, partners, when, example, exampleKo, awkward, here } = usage
  const english = (text: string) => (
    <span lang="en" className="block text-lg">
      {text}
    </span>
  )
  return (
    <section aria-label="왜 이 표현?" className="flex flex-col gap-2 rounded-lg border bg-card p-4">
      <h4 className="font-bold">왜 이 표현?</h4>
      <dl className="grid grid-cols-[6.5rem_1fr] gap-x-3 gap-y-3">
        <dt className="text-muted-foreground">이 문장에서는</dt>
        <dd>{here}</dd>
        <dt className="text-muted-foreground">느낌</dt>
        <dd>{feeling}</dd>
        {compare ? (
          <>
            <dt className="text-muted-foreground">
              <span lang="en">{compare.word}</span> 대신
            </dt>
            <dd>{compare.note}</dd>
          </>
        ) : null}
        {partners?.length ? (
          <>
            <dt className="text-muted-foreground">함께 쓰는 말</dt>
            <dd>
              <ul className="flex flex-col gap-1">
                {partners.map(({ en, ko }) => (
                  <li key={en} className="flex flex-wrap items-baseline gap-x-3">
                    <span lang="en" className="text-lg">
                      {en}
                    </span>
                    <span className="text-muted-foreground">{ko}</span>
                  </li>
                ))}
              </ul>
            </dd>
          </>
        ) : null}
        <dt className="text-muted-foreground">자주 쓰는 상황</dt>
        <dd>
          {when}
          {english(example)}
          {exampleKo ? <span className="block text-muted-foreground">{exampleKo}</span> : null}
        </dd>
        {awkward ? (
          <>
            <dt className="text-muted-foreground">어색한 예</dt>
            <dd>
              {english(awkward.text)}
              {awkward.note}
              <span className="mt-1 block text-muted-foreground">이렇게 말해요</span>
              {english(awkward.better)}
            </dd>
          </>
        ) : null}
      </dl>
      {partners ? null : ask}
      <p className="text-sm text-muted-foreground">AI가 만든 설명이라 틀릴 수 있어요.</p>
    </section>
  )
}

function ResultCard({
  item,
  met,
  sentence,
  answer,
  diff,
  usage,
  asking = false,
  since,
  onAccept,
}: {
  item: MaterialExpression
  /** 전에 배운 표현을 새 문맥에서 푼 것 (D22) */
  met: boolean
  sentence: MaterialSentence | undefined
  answer: StoryAnswer
  /** "차이 보기"의 버튼, 기다림, 실패 */
  diff?: ReactNode
  /** 자세한 설명이 없을 때의 버튼, 기다림, 실패 */
  usage?: ReactNode
  /** 자세한 설명을 만드는 중인지 */
  asking?: boolean
  since?: string | null
  /** 오타를 정답으로 처리하거나 되돌린다. 없으면 버튼을 뺀다. */
  onAccept?: (accept: boolean) => void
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
          <SpeakButton text={item.text} />
          <span>{item.meaning}</span>
          {met ? <span className="text-muted-foreground">다시 만난 표현</span> : null}
          {since ? <span className="text-muted-foreground">{since}</span> : null}
        </p>
        {answer.result === 'correct' ? (
          <>
            {answer.accepted ? (
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                <p>
                  오타라서 정답으로 처리했어요. 내 답: <span lang="en">{answer.input}</span>
                </p>
                {onAccept ? (
                  <Button type="button" variant="outline" onClick={() => onAccept(false)}>
                    되돌리기
                  </Button>
                ) : null}
              </div>
            ) : null}
            {original}
            <Reason item={item} ask={usage} asking={asking} />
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
            {onAccept && canCompare(answer) ? (
              <div>
                <Button type="button" variant="outline" onClick={() => onAccept(true)}>
                  오타예요, 정답 처리
                </Button>
              </div>
            ) : null}
            {answer.result === 'form' && item.formNote ? <p>{item.formNote}</p> : null}
            {answer.diffNote ? (
              <div className="flex flex-col gap-1 rounded-lg border bg-card p-4">
                {meme('diffNote') ? <p className="font-semibold">{meme('diffNote')}</p> : null}
                <p>{answer.diffNote}</p>
              </div>
            ) : canCompare(answer) ? (
              diff
            ) : null}
            <details>
              <summary className="min-h-11 cursor-pointer py-2">쓰인 이유 보기</summary>
              <div className="mt-2 flex flex-col gap-3">
                {original}
                <Reason item={item} ask={usage} asking={asking} />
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
  /** 아직 설명이 없는 "원문과 다름"에 보여줄 것. 없으면 "차이 보기"를 뺀다. */
  diffFor?: (item: MaterialExpression) => ReactNode
  /** 자세한 설명이 없는 표현에 보여줄 것 */
  usageFor?: (item: MaterialExpression) => ReactNode
  isAsking?: (item: MaterialExpression) => boolean
  sinceOf?: (item: MaterialExpression) => string | null
  onAccept?: (item: MaterialExpression, accept: boolean) => void
}

/** 채점한 표현과, 빈칸을 채운 대목과 해석 (2-3) */
export function StoryResults({ sentences, items, cast = [], answerOf, isMet, diffFor, usageFor, isAsking, sinceOf, onAccept }: ResultsProps) {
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
              diff={diffFor?.(item)}
              usage={usageFor?.(item)}
              asking={isAsking?.(item)}
              since={sinceOf?.(item)}
              onAccept={onAccept && ((accept) => onAccept(item, accept))}
            />
          ) : null
        })}
      </div>

      <section aria-label="완성된 대목" className="flex flex-col gap-4 rounded-xl border bg-card p-6">
        <h3 className="text-base font-bold">대목 전체와 해석</h3>
        <Turns items={sentences} sentenceOf={(sentence) => sentence} cast={cast}>
          {(sentence, name) => (
            <div key={sentence.id} className="mb-2 flex flex-col gap-1">
              <p lang="en" className="text-xl">
                {name}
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
          )}
        </Turns>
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
