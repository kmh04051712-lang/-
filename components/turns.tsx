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
        className="mr-2 cursor-pointer font-bold text-primary hover:underline"
      >
        {speaker} :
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
      className="mr-2 h-9 w-40 rounded-lg border bg-card px-2 text-lg"
    />
  )
}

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
    return (
      <div
        key={id}
        data-side={side}
        className={
          side
            ? `flex w-fit max-w-[88%] flex-col gap-1 rounded-2xl border px-5 py-3 ${
                side === 'left' ? 'self-start rounded-tl-sm bg-muted/50' : 'self-end rounded-tr-sm bg-accent'
              }`
            : 'flex flex-col gap-1'
        }
      >
        {said.map((item, index) => children(item, index === 0 ? name : null))}
      </div>
    )
  })
}
