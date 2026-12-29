'use client'

import { useState } from 'react'
import { Fish, progressFish } from '@/mockup/components/fish'
import { ScreenFrame } from '@/mockup/components/screen-frame'
import { useStory } from '@/mockup/components/story-provider'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { BLANK_HINTS, PASSAGE } from '@/mockup/lib/mock-data'
import type { ScreenProps } from '@/mockup/lib/screens'
import { cn } from '@/lib/utils'

const SPLIT_BLANKS = [0, 1]

interface BlanksViewProps {
  srTitle: string
  heading: string
  total: number
  answers: string[]
  setAnswer: (index: number, value: string) => void
  onCheck: () => void
}

export function BlanksView({ srTitle, heading, total, answers, setAnswer, onCheck }: BlanksViewProps) {
  const [focused, setFocused] = useState(0)
  const [meaningShown, setMeaningShown] = useState<boolean[]>([false, false, false, false])
  const [letterShown, setLetterShown] = useState<boolean[]>([false, false, false, false])

  const hint = BLANK_HINTS[focused]
  const mark = (list: boolean[], index: number) => list.map((value, i) => (i === index ? true : value))

  return (
    <ScreenFrame srTitle={srTitle}>
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
        <h2 className="text-xl font-bold">{heading}</h2>
        <div className="flex items-center gap-3">
          <span className="text-base">빈칸 0/{total}</span>
          <Fish text={progressFish(0, total)} />
        </div>
      </div>

      <section aria-label="이야기" className="rounded-xl border bg-card p-6">
        <p className="text-xl leading-[2.2]">
          {PASSAGE.map((segment, index) =>
            typeof segment === 'string' ? (
              <span key={index}>{segment}</span>
            ) : (
              <Input
                key={index}
                aria-label={`빈칸 ${segment.blank + 1}`}
                value={answers[segment.blank]}
                onChange={(event) => setAnswer(segment.blank, event.target.value)}
                onFocus={() => setFocused(segment.blank)}
                autoComplete="off"
                autoCapitalize="off"
                spellCheck={false}
                className={cn(
                  'mx-1 inline-block h-10 px-2 align-baseline text-xl',
                  SPLIT_BLANKS.includes(segment.blank) ? 'w-24' : 'w-32',
                )}
              />
            ),
          )}
        </p>
      </section>

      <section aria-label="힌트" className="flex flex-col gap-3 rounded-xl border bg-card p-6">
        <h3 className="text-base font-bold">지금 칸의 힌트</h3>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
          <Button
            type="button"
            variant="outline"
            onClick={() => setMeaningShown((list) => mark(list, focused))}
          >
            한국어 뜻 보기
          </Button>
          {meaningShown[focused] ? <span className="text-base">{hint.meaning}</span> : null}
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
          <Button
            type="button"
            variant="outline"
            disabled={!meaningShown[focused]}
            onClick={() => setLetterShown((list) => mark(list, focused))}
          >
            첫 글자 보기
          </Button>
          {letterShown[focused] ? <span className="text-xl font-bold">{hint.firstLetter}</span> : null}
        </div>
      </section>

      <div>
        <Button type="button" size="lg" onClick={onCheck}>
          답 확인
        </Button>
      </div>
    </ScreenFrame>
  )
}

export function StoryBlanks({ go }: ScreenProps) {
  const { answers, setAnswer } = useStory()

  return (
    <BlanksView
      srTitle="단어와 이야기: 이야기 빈칸"
      heading="이야기 대목 1/3"
      total={7}
      answers={answers}
      setAnswer={setAnswer}
      onCheck={() => go('2-3')}
    />
  )
}
