'use client'

import { useState } from 'react'
import { Fish, progressFish, staticFish } from '@/mockup/components/fish'
import { Highlighted } from '@/mockup/components/highlighted'
import { useMeme } from '@/mockup/components/meme-provider'
import { Notice } from '@/mockup/components/notice'
import { ScreenFrame } from '@/mockup/components/screen-frame'
import { useStory } from '@/mockup/components/story-provider'
import { Button } from '@/components/ui/button'
import { GRADE_SUMMARY, RETURNED_WORDS, type ReturnedWord } from '@/mockup/lib/mock-data'
import type { ScreenProps } from '@/mockup/lib/screens'

function Example({ label, data }: { label: string; data: NonNullable<ReturnedWord['now']> }) {
  return (
    <div className="grid grid-cols-[3rem_1fr] gap-x-3">
      <span className="pt-0.5 text-base text-muted-foreground">{label}</span>
      <div className="flex flex-col">
        <span className="text-xl">
          <Highlighted sentence={data.sentence} highlights={[data.highlight]} />
        </span>
        <span className="text-base text-muted-foreground">{data.translation}</span>
      </div>
    </div>
  )
}

function ReturnedCard({ word }: { word: ReturnedWord }) {
  const [open, setOpen] = useState(word.defaultOpen)

  return (
    <article className="flex flex-col gap-3 rounded-xl border bg-card p-6">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h3 className="text-xl font-bold">{word.phrase}</h3>
        <span className="text-base text-muted-foreground">{word.note}</span>
      </div>
      <p className="text-base">{word.meaning}</p>
      {open ? (
        <div className="flex flex-col gap-3">
          {word.now ? <Example label="이번" data={word.now} /> : null}
          {word.before ? <Example label="전에" data={word.before} /> : null}
        </div>
      ) : null}
      {!word.defaultOpen ? (
        <div>
          <Button type="button" variant="outline" aria-expanded={open} onClick={() => setOpen((value) => !value)}>
            {open ? '접기' : '펼치기'}
          </Button>
        </div>
      ) : null}
    </article>
  )
}

export function StoryEnd({ go }: ScreenProps) {
  const { meme } = useMeme()
  const { resetPicks } = useStory()

  return (
    <ScreenFrame srTitle="단어와 이야기: 이야기 끝">
      <section className="flex flex-col gap-4 rounded-xl border bg-card p-6">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <Fish text={progressFish(7, 7, '^')} />
          <span className="text-xl font-bold">7/7&nbsp; 이야기 끝!</span>
        </div>
        <p className="text-base">
          맞음 {GRADE_SUMMARY.correct}&nbsp;&nbsp; 형태만 확인 {GRADE_SUMMARY.form}&nbsp;&nbsp; 원문과 다름{' '}
          {GRADE_SUMMARY.differs}
        </p>
        <div className="flex flex-wrap items-center gap-3">
          <Button
            type="button"
            onClick={() => {
              resetPicks({})
              go('2-1')
            }}
          >
            10개 더
          </Button>
          <Button type="button" variant="outline" onClick={() => go('2-1')}>
            다음 부분 2-1
          </Button>
          <Button type="button" variant="outline" onClick={() => go('3-1')}>
            내 파일로 가기
          </Button>
        </div>
      </section>

      <section aria-label="다시 만난 표현" className="flex flex-col gap-4">
        <Notice fish={<Fish text={staticFish('O')} />} meme={meme('returned')} />
        {RETURNED_WORDS.map((word) => (
          <ReturnedCard key={word.id} word={word} />
        ))}
      </section>
    </ScreenFrame>
  )
}
