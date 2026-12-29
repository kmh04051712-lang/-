'use client'

import type { ReactNode } from 'react'
import { Fish, staticFish } from '@/components/fish'
import { Highlighted } from '@/components/highlighted'
import { useMeme } from '@/components/meme-provider'
import { SpeakButton } from '@/components/speak-button'
import type { MaterialFile, MaterialSentence } from '@/lib/domain/types'
import type { ReturnedWord } from '@/lib/domain/words'

function Line({ label, text, ko, parts }: { label: string; text: string; ko?: string; parts: string[] }) {
  return (
    <div className="grid grid-cols-[3.5rem_1fr] gap-x-3">
      <span className="pt-0.5 text-base text-muted-foreground">{label}</span>
      <div className="flex flex-col gap-1">
        <p lang="en" className="text-xl">
          <Highlighted sentence={text} highlights={parts} />
        </p>
        {ko ? <p className="text-base text-muted-foreground">{ko}</p> : null}
      </div>
    </div>
  )
}

interface ReturnedWordsProps {
  words: ReturnedWord[]
  material: MaterialFile
  children?: ReactNode
}

/** 배우는 중인 표현을 새 자료에서 다시 만났을 때 (W8, 2-5). 전에 "원문과 다름"이었던 것은 펼쳐 둔다. */
export function ReturnedWords({ words, material, children }: ReturnedWordsProps) {
  const { meme } = useMeme()
  const sentenceOf = (id: number): MaterialSentence | undefined => material.sentences.find((item) => item.id === id)
  if (words.length === 0) return null
  return (
    <section aria-label="다시 만난 표현" className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
        <Fish text={staticFish('O')} />
        <div>
          {meme('returned') ? <p className="text-xl font-semibold">{meme('returned')}</p> : null}
          <p>배우는 중인 표현 {words.length}개를 다시 만났어요. {children}</p>
        </div>
      </div>
      {words.map(({ item, before, missed }) => {
        const now = sentenceOf(item.sentence)
        return (
          <details key={item.id} open={missed} className="rounded-xl border bg-card px-6 py-4">
            <summary className="cursor-pointer">
              <strong lang="en" className="text-xl">
                {item.text}
              </strong>
              <span className="mx-3">{item.meaning}</span>
              <span className="text-muted-foreground">{missed ? '전에 "원문과 다름"이었어요' : '배우는 중'}</span>
            </summary>
            <div className="mt-4 flex flex-col gap-4">
              <SpeakButton text={item.text} className="self-start" />
              <Line label="이번" text={now?.text ?? ''} ko={now?.ko} parts={item.parts} />
              {before ? <Line label="전에" text={before.text} ko={before.ko} parts={before.parts} /> : null}
            </div>
          </details>
        )
      })}
    </section>
  )
}
