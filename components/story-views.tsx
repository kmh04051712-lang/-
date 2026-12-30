'use client'

import { useRef, useState, type KeyboardEvent, type MouseEvent, type ReactNode } from 'react'
import { ChevronDown } from 'lucide-react'
import { ActionBar } from '@/components/action-bar'
import { Bear, type BearMood } from '@/components/bear'
import { Highlighted } from '@/components/highlighted'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { SpeakButton } from '@/components/speak-button'
import { Turns } from '@/components/turns'
import { useStory } from '@/components/story-provider'
import { TITLES } from '@/lib/copy'
import { draftInputs, wordsOf, type StoryDraft } from '@/lib/domain/blanks'
import { firstLetters, hintStage, markKo, openHint } from '@/lib/domain/hints'
import { canCompare, toSegments, type Segment } from '@/lib/domain/story'
import type { AnswerResult, MaterialExpression, MaterialSentence, StoryAnswer } from '@/lib/domain/types'
import { cn } from '@/lib/utils'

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

function StoryHeading({ heading, children }: { heading: string; children?: ReactNode }) {
  return (
    <div data-heading className="fixed top-0 right-(--side) left-0 z-20 border-b bg-card">
      <div className="mx-auto flex min-h-16 w-full max-w-[880px] flex-wrap items-center justify-between gap-x-6 px-6 py-2">
        <h2 className="text-xl font-bold">{heading}</h2>
        {children}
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
    <label title={hint} className="flex min-h-11 cursor-pointer items-center gap-3 text-base">
      <input
        type="checkbox"
        role="switch"
        checked={checked}
        disabled={disabled}
        onChange={(event) => onChange(event.target.checked)}
        className="relative h-6 w-10 shrink-0 cursor-pointer appearance-none rounded-full bg-input transition-colors before:absolute before:top-1 before:left-1 before:size-4 before:rounded-full before:bg-card before:transition-transform checked:bg-primary checked:before:translate-x-4 disabled:opacity-50 forced-colors:appearance-auto"
      />
      {label}
    </label>
  )
}

const HINT_LABELS = ['뜻 보기', '첫 글자 보기', '정답 보기 (오답 처리)']
/** 한 문장에 표현이 여럿일 때 순서대로 쓰는 색 (D39) */
const HINT_COLORS = ['bg-hint-1', 'bg-hint-2', 'bg-hint-3']
/** 이보다 빨리 이어 누른 것은 무시해, 잘못 눌러 정답이 열리지 않게 한다. */
const HINT_GAP = 500

interface SentenceHintsProps {
  ko?: string
  showKo: boolean
  /** 이 문장의 표현. 원문 순서다. */
  items: MaterialExpression[]
  draft: StoryDraft
  /** 지금 쓰는 칸의 표현. 그 버튼에만 단축키를 적는다 (D40). */
  focused: string | null
  busy: boolean
  onHint: (item: MaterialExpression, event: MouseEvent) => void
  sinceOf?: (item: MaterialExpression) => string | null
}

/** 문장 밑의 해석과, 표현마다 하나인 힌트 버튼 (W4, D31, D39) */
function SentenceHints({ ko = '', showKo, items, draft, focused, busy, onHint, sinceOf }: SentenceHintsProps) {
  const opened = items.filter(({ id }) => hintStage(draft, id) > 0)
  const { segments, unmarked } = markKo(ko, opened)
  const colorOf = (id: string) => HINT_COLORS[items.findIndex((item) => item.id === id) % HINT_COLORS.length]
  const number = (id: string) =>
    items.length > 1 ? <span className="mr-1 text-sm font-bold">{items.findIndex((item) => item.id === id) + 1}</span> : null
  return (
    <div className="mb-3 flex flex-col gap-2 empty:hidden">
      {ko && (showKo || opened.length > 0) ? (
        <p className="text-base text-muted-foreground">
          {segments.map(({ id, text }, index) =>
            id ? (
              <mark key={index} className={cn('rounded px-1 font-bold text-foreground', colorOf(id))}>
                {number(id)}
                {text}
              </mark>
            ) : (
              <span key={index}>{text}</span>
            ),
          )}
        </p>
      ) : null}
      {items.length > 0 ? <div className="flex flex-wrap items-center gap-x-5 gap-y-2">{items.map((item) => {
        const stage = hintStage(draft, item.id)
        const since = sinceOf?.(item)
        return (
          <div key={item.id} className="flex flex-wrap items-center gap-x-3 gap-y-1">
            {stage < 3 ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={busy}
                aria-keyshortcuts={focused === item.id ? 'Control+Enter' : undefined}
                // 쓰던 칸의 커서를 빼앗지 않는다.
                onMouseDown={(event) => event.preventDefault()}
                onClick={(event) => onHint(item, event)}
              >
                <span>
                  {number(item.id)}
                  {HINT_LABELS[stage]}
                </span>
                {focused === item.id ? (
                  <kbd aria-hidden="true" className="font-sans text-sm font-normal text-muted-foreground">
                    Ctrl+Enter
                  </kbd>
                ) : null}
              </Button>
            ) : (
              number(item.id)
            )}
            <span aria-live="polite" className="flex flex-wrap items-baseline gap-x-3">
              {stage > 0 ? (
                <span className={unmarked.includes(item.id) ? cn('rounded px-1', colorOf(item.id)) : 'sr-only'}>
                  뜻: {item.meaning}
                </span>
              ) : null}
              {stage === 2 ? (
                <span lang="en" className="text-lg font-bold">
                  {item.parts.map(firstLetters).join(' ')}
                </span>
              ) : null}
              {stage === 3 ? (
                <>
                  <span lang="en" className="text-lg font-bold">
                    {item.parts.join(' ... ')}
                  </span>
                  <span className="text-muted-foreground">정답을 봐서 오답으로 기록돼요</span>
                </>
              ) : null}
            </span>
            {since ? <span className="text-sm text-muted-foreground">{since}</span> : null}
          </div>
        )
      })}</div> : null}
    </div>
  )
}

/** 이야기 빈칸 (2-2) */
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
  // 칸을 벗어나도 지우지 않는다. 지우면 버튼이 줄어 "답 확인"을 누르는 사이에 화면이 밀릴 수 있다.
  const [focused, setFocused] = useState<string | null>(null)
  const lastHint = useRef({ id: '', at: -Infinity })
  const passage = useRef<HTMLElement>(null)
  const checkButton = useRef<HTMLButtonElement>(null)
  const { wordBlanks, showKo, setOptions, saving } = useStory()
  const rows = sentences.map((sentence) => {
    const segments = toSegments(sentence, items)
    const asked = segments.flatMap((segment) => (typeof segment === 'string' ? [] : [segment.item]))
    return { sentence, segments: wordBlanks ? splitWords(segments) : segments, asked: Array.from(new Set(asked)) }
  })
  /** 한 문장에 표현이 여럿이면, 힌트 버튼과 같은 번호를 빈칸 앞에도 붙인다 (D39). */
  const mark = (segments: Segment[], index: number, asked: MaterialExpression[]) => {
    const [segment, before] = [segments[index], segments[index - 1]]
    if (typeof segment === 'string' || asked.length < 2) return null
    if (before && typeof before !== 'string' && before.item === segment.item) return null
    return asked.indexOf(segment.item) + 1
  }
  const order = rows.flatMap(({ segments }) => segments.filter((segment) => typeof segment !== 'string'))
  const numberOf = (id: string, part: number) => order.findIndex((blank) => blank.item.id === id && blank.part === part) + 1

  const write = (item: MaterialExpression, part: number, value: string) =>
    setDraft((now) => {
      const inputs = Object.fromEntries(items.map((other) => [other.id, draftInputs(now, other, wordBlanks)]))
      const size = (wordBlanks ? item.parts.flatMap(wordsOf) : item.parts).length
      const mine = Array.from({ length: size }, (_, index) => (index === part ? value : (inputs[item.id][index] ?? '')))
      return { ...now, byWord: wordBlanks, inputs: { ...inputs, [item.id]: mine } }
    })
  /** 다음 힌트를 연다. 같은 표현을 너무 빨리 이어 눌렀으면 열지 않고 false다. */
  const nextHint = (item: MaterialExpression, time: number) => {
    const { id, at } = lastHint.current
    lastHint.current = { id: item.id, at: time }
    if (id === item.id && time - at < HINT_GAP) return false
    setDraft((now) => openHint(now, item.id))
    return true
  }
  const showHint = (item: MaterialExpression, event: MouseEvent) => {
    const last = hintStage(draft, item.id) === 2
    if (!nextHint(item, event.timeStamp)) return
    // 마우스로 눌렀거나 버튼이 사라질 때는 그 표현의 칸으로 간다. 이미 그 칸에 있으면 그대로 둔다.
    if (event.detail === 0 && !last) return
    const blanks = blankInputs().filter(({ dataset }) => dataset.blank === item.id)
    if (blanks.some((blank) => blank === document.activeElement)) return
    const target = blanks.find(({ value }) => !value.trim()) ?? blanks[0]
    target?.focus({ preventScroll: true })
  }
  const blankInputs = () => Array.from(passage.current?.querySelectorAll<HTMLInputElement>('input[data-blank]') ?? [])
  /** Ctrl+Enter는 힌트, 빈 칸의 Backspace는 이전 칸 (D40). 길게 눌러 되풀이된 것은 무시한다. */
  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>, item: MaterialExpression) => {
    if (event.nativeEvent.isComposing) return
    if (event.key === 'Enter' && event.ctrlKey) {
      event.preventDefault()
      if (!event.repeat && !busy) nextHint(item, event.timeStamp)
    } else if (event.key === 'Backspace' && !event.currentTarget.value) {
      // 글자를 지우려고 누르고 있던 키가 앞 칸까지 지우지 않게 한다.
      event.preventDefault()
      const inputs = blankInputs()
      const before = inputs[inputs.indexOf(event.currentTarget) - 1]
      if (event.repeat || !before) return
      before.focus()
      before.setSelectionRange(before.value.length, before.value.length)
    } else moveOn(event)
  }
  /** Enter는 다음 칸으로, 마지막 칸이면 "답 확인"으로 옮긴다. 단어마다 빈칸이면 스페이스도 다음 칸으로 간다. */
  const moveOn = (event: KeyboardEvent<HTMLInputElement>) => {
    const space = wordBlanks && event.key === ' '
    if (event.key !== 'Enter' && !space) return
    event.preventDefault()
    // 빈 칸에서 누른 스페이스는 무시해, 습관처럼 두 번 눌러도 칸을 건너뛰지 않는다.
    if (space && !event.currentTarget.value.trim()) return
    const inputs = blankInputs()
    const next = inputs[inputs.indexOf(event.currentTarget) + 1]
    if (next) next.focus()
    else if (!space) checkButton.current?.focus()
  }

  return (
    <>
      <StoryHeading heading={heading}>
      <div className="flex flex-wrap gap-x-6 gap-y-1">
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
      </StoryHeading>

      <section ref={passage} aria-label="이야기" className="flex flex-col gap-4 pt-2">
        <Turns items={rows} sentenceOf={({ sentence }) => sentence} cast={cast}>
          {({ sentence, segments, asked }, name) => (
            <div key={sentence.id} className="[&:last-child>div]:mb-1">
              <p lang="en" className="text-[22px] leading-[2.2]">
                {name}
                {segments.map((segment, index) =>
                  typeof segment === 'string' ? (
                    <span key={index}>{segment}</span>
                  ) : (
                    // 칸의 너비를 모두 같게 해 글자 수가 답을 알려주지 않게 한다 (W2).
                    <span key={index} className="whitespace-nowrap">
                      {mark(segments, index, asked) ? (
                        <span aria-hidden="true" className="ml-1 text-sm font-bold">
                          {mark(segments, index, asked)}
                        </span>
                      ) : null}
                      <Input
                        data-blank={segment.item.id}
                        aria-label={`빈칸 ${numberOf(segment.item.id, segment.part)}`}
                        value={draftInputs(draft, segment.item, wordBlanks)[segment.part] ?? ''}
                        onChange={(event) => write(segment.item, segment.part, event.target.value)}
                        placeholder={hintStage(draft, segment.item.id) === 2 ? firstLetters(segment.text) : undefined}
                        onFocus={() => setFocused(segment.item.id)}
                        onKeyDown={(event) => onKeyDown(event, segment.item)}
                        readOnly={busy}
                        autoComplete="off"
                        autoCapitalize="off"
                        autoCorrect="off"
                        spellCheck={false}
                        className="mx-1 inline-block h-10 w-36 px-2 align-baseline text-xl"
                      />
                    </span>
                  ),
                )}
              </p>
              <SentenceHints
                ko={sentence.ko}
                showKo={showKo}
                items={asked}
                draft={draft}
                focused={focused}
                busy={busy}
                onHint={showHint}
                sinceOf={sinceOf}
              />
            </div>
          )}
        </Turns>
      </section>

      {error ? <p role="alert">{error}</p> : null}
      <ActionBar done={done} total={total}>
        <Button ref={checkButton} type="button" size="lg" disabled={busy} onClick={onCheck}>
          답 확인
        </Button>
      </ActionBar>
    </>
  )
}

const RESULT_VIEW: Record<AnswerResult, { label: string; mood: BearMood; tone: string; ink: string; title: string }> = {
  correct: { label: '맞음', mood: 'happy', tone: 'bg-state-correct', ink: 'text-state-correct-strong', title: TITLES.correct },
  form: { label: '형태만 확인', mood: 'almost', tone: 'bg-state-form', ink: 'text-state-form-strong', title: TITLES.formOnly },
  different: { label: '원문과 다름', mood: 'curious', tone: 'bg-state-diff', ink: 'text-state-diff-strong', title: TITLES.differs },
}

/** 자세한 설명이 있으면 나눠서, 만들지 못했을 때만 표현을 뽑을 때 받은 한 줄로 보여준다 (D30). */
function Reason({ item: { usage, reason }, ask, asking }: { item: MaterialExpression; ask?: ReactNode; asking: boolean }) {
  if (!usage && asking) {
    return (
      <section aria-label="왜 이 표현?" className="flex flex-col gap-2 rounded-lg bg-background p-4">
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
    <section aria-label="왜 이 표현?" className="flex flex-col gap-2 rounded-lg bg-background p-4">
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
  const view = answer.revealed ? { ...RESULT_VIEW.different, label: '정답을 봤어요' } : RESULT_VIEW[answer.result]
  const original = (
    <div className="flex flex-col gap-1">
      <p lang="en" className="text-xl">
        <Highlighted sentence={sentence?.text ?? ''} highlights={item.parts} />
      </p>
      <p>{sentence?.ko}</p>
    </div>
  )

  return (
    <details className="group/result overflow-hidden rounded-xl bg-popover shadow-card">
      <summary className="flex min-h-16 cursor-pointer list-none items-center gap-4 px-5 py-3 transition-colors hover:bg-background focus-visible:rounded-xl focus-visible:-outline-offset-2 [&::-webkit-details-marker]:hidden">
        <span className={cn('w-28 shrink-0 rounded-lg px-2 text-center text-sm leading-7 font-bold', view.tone, view.ink)}>{view.label}</span>
        <span className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-3">
          <span lang="en" className="text-xl font-bold">
            {item.text}
          </span>
          <span className="text-muted-foreground">{item.meaning}</span>
        </span>
        {answer.result === 'correct' ? null : (
          <span lang="en" className="shrink-0">
            <span className="text-muted-foreground">{answer.input || '-'} → </span>
            <span className="font-bold">{item.parts.join(' ... ')}</span>
          </span>
        )}
        <ChevronDown aria-hidden="true" className="size-5 shrink-0 text-muted-foreground transition-transform group-open/result:rotate-180" />
      </summary>
      <div className="flex flex-col gap-3 border-t px-5 py-5">
        <div className="flex flex-wrap items-center gap-x-3">
          <Bear mood={view.mood} />
          <span className="font-bold">{view.title}</span>
          <SpeakButton text={item.text} />
          {met ? <span className="text-muted-foreground">다시 만난 표현</span> : null}
          {since ? <span className="text-muted-foreground">{since}</span> : null}
        </div>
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
              <div className="flex flex-col gap-1 rounded-lg bg-background p-4">
                <p className="font-bold">{TITLES.diffNote}</p>
                <p>{answer.diffNote}</p>
              </div>
            ) : canCompare(answer) ? (
              diff
            ) : null}
            {original}
            <Reason item={item} ask={usage} asking={asking} />
          </>
        )}
      </div>
    </details>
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
      <div className="flex flex-col gap-3">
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

      <section aria-label="완성된 대목" className="flex flex-col gap-4 pt-6">
        <h3 className="text-xl font-bold">대목 전체와 해석</h3>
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
      <StoryHeading heading={heading}>
        <p className="flex flex-wrap gap-2">
          {(['correct', 'form', 'different'] as const).map((result) => {
            const count = results.items.filter((item) => results.answerOf(item)?.result === result).length
            const { label, tone, ink } = RESULT_VIEW[result]
            return count > 0 ? (
              <span key={result} className={cn('rounded-lg px-3 py-1 text-sm font-bold', tone, ink)}>
                {label} {count}
              </span>
            ) : null
          })}
        </p>
      </StoryHeading>
      <StoryResults {...results} />
      <ActionBar done={done} total={total} mood={done === total ? 'happy' : 'idle'}>
        <Button type="button" size="lg" onClick={onNext}>
          {nextLabel}
        </Button>
      </ActionBar>
    </>
  )
}
