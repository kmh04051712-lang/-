'use client'

import { useState, type KeyboardEvent, type ReactNode } from 'react'
import { useStory } from '@/components/story-provider'
import { MAX_NAME, toTurns } from '@/lib/domain/speakers'
import type { MaterialSentence } from '@/lib/domain/types'

/** 화자의 이름. 누르면 고칠 수 있다. AI가 이름을 모르거나 잘못 들었을 때 쓴다. */
function SpeakerName({ sentence, speaker }: { sentence: number; speaker: string }) {
  const { rename } = useStory()
  const [editing, setEditing] = useState(false)

  if (!editing) {
    return (
      <button
        type="button"
        aria-label={`${speaker}, 이름 고치기`}
        title="이름 고치기"
        onClick={() => setEditing(true)}
        className="cursor-pointer text-sm font-bold text-foreground hover:underline"
      >
        {speaker}
      </button>
    )
  }
  const finish = (name: string) => {
    setEditing(false)
    if (name.trim() && name.trim() !== speaker) rename(sentence, name)
  }
  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.nativeEvent.isComposing) return
    if (event.key === 'Enter') finish(event.currentTarget.value)
    if (event.key === 'Escape') setEditing(false)
  }
  return (
    <input
      autoFocus
      aria-label="화자 이름"
      defaultValue={speaker}
      maxLength={MAX_NAME}
      onKeyDown={onKeyDown}
      onBlur={(event) => finish(event.currentTarget.value)}
      className="mr-2 h-9 w-40 rounded-lg border border-input bg-card px-2 text-lg"
    />
  )
}

/** 말하는 사람마다 다른 색 */
const AVATARS = [
  'bg-state-form text-state-form-strong',
  'bg-primary text-primary-foreground',
  'bg-state-correct text-state-correct-strong',
  'bg-state-diff text-state-diff-strong',
]

interface TurnsProps<T> {
  items: T[]
  sentenceOf: (item: T) => MaterialSentence
  cast: string[]
  /** name은 그 사람이 말을 시작하는 문장에만 있다. */
  children: (item: T, name: ReactNode) => ReactNode
}

/** 대화는 말한 사람마다 말풍선으로 나눠 양쪽에 놓고, 지문과 혼자 하는 말은 그대로 둔다 (D32). */
export function Turns<T>({ items, sentenceOf, cast, children }: TurnsProps<T>) {
  return toTurns(items, (item) => sentenceOf(item).speaker, cast).map(({ speaker, side, items: said }) => {
    const { id, text } = sentenceOf(said[0])
    // "Nora: Hi."처럼 원문에 이름이 있으면 또 붙이지 않는다.
    const name =
      speaker && !text.toLowerCase().startsWith(`${speaker.toLowerCase()}:`) ? (
        <SpeakerName key={speaker} sentence={id} speaker={speaker} />
      ) : null
    if (!side) {
      return (
        <div key={id} data-side={side} className="flex flex-col gap-1">
          {said.map((item, index) => children(item, index === 0 ? name : null))}
        </div>
      )
    }
    const mine = side === 'right'
    return (
      <div key={id} data-side={side} className={`flex max-w-[92%] items-start gap-3 ${mine ? 'flex-row-reverse self-end' : 'self-start'}`}>
        <span aria-hidden="true" className={`mt-1 flex size-10 shrink-0 items-center justify-center rounded-lg font-bold ${AVATARS[Math.max(0, cast.indexOf(speaker ?? '')) % AVATARS.length]}`}>
          {speaker?.slice(0, 1).toUpperCase()}
        </span>
        <div className={`flex min-w-0 flex-col gap-1 ${mine ? 'items-end' : 'items-start'}`}>
          {name}
          <div className={`flex flex-col gap-1 rounded-xl px-5 py-2 ${mine ? 'rounded-tr-sm bg-accent' : 'rounded-tl-sm bg-background'}`}>
            {said.map((item) => children(item, null))}
          </div>
        </div>
      </div>
    )
  })
}
