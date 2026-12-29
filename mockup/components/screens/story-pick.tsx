'use client'

import { Fish, progressFish } from '@/mockup/components/fish'
import { Highlighted } from '@/mockup/components/highlighted'
import { useMeme } from '@/mockup/components/meme-provider'
import { Segmented } from '@/mockup/components/segmented'
import { ScreenFrame } from '@/mockup/components/screen-frame'
import { useStory } from '@/mockup/components/story-provider'
import { TimeLink } from '@/mockup/components/time-link'
import { Button } from '@/components/ui/button'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { EXPRESSIONS, PART_TABS, STORY_TITLE, type PickChoice } from '@/mockup/lib/mock-data'
import type { ScreenProps } from '@/mockup/lib/screens'

const CHOICES: { value: PickChoice; label: string }[] = [
  { value: 'learn', label: '배우기' },
  { value: 'known', label: '이미 알아요' },
]

function FooterLine({ text }: { text: string }) {
  const parts = text.split('배우기')
  return (
    <p className="text-base">
      {parts.map((part, index) => (
        <span key={index}>
          {part}
          {index < parts.length - 1 ? <strong className="font-bold">배우기</strong> : null}
        </span>
      ))}
    </p>
  )
}

export function StoryPick({ go }: ScreenProps) {
  const { picks, setPick } = useStory()
  const { meme } = useMeme()

  const total = EXPRESSIONS.length
  const learnCount = EXPRESSIONS.filter((e) => picks[e.id] === 'learn').length
  const knownCount = EXPRESSIONS.filter((e) => picks[e.id] === 'known').length
  const done = learnCount + knownCount
  const remaining = total - done
  const footer = meme('pickFooter')

  const choose = (id: number, choice: PickChoice) => {
    setPick(id, choice)
    const allKnown = EXPRESSIONS.every((e) => (e.id === id ? choice : picks[e.id]) === 'known')
    if (allKnown) go('2-6a')
  }

  return (
    <>
      <ScreenFrame srTitle="단어와 이야기: 단어 고르기">
        <h2 className="text-[28px] leading-tight font-bold">{STORY_TITLE}</h2>
        <Tabs value="part-1">
          <TabsList aria-label="부분">
            {PART_TABS.map((tab) => (
              <TabsTrigger key={tab.value} value={tab.value} disabled={tab.disabled}>
                {tab.label}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border bg-card px-6 py-4">
          <Fish text={progressFish(done, total)} />
          <span className="text-base font-medium">
            {done}/{total}
          </span>
          <span className="text-base">배우기 {learnCount}</span>
          <span className="text-base">이미 알아요 {knownCount}</span>
        </div>

        <ul className="flex flex-col gap-4">
          {EXPRESSIONS.map((item) => (
            <li key={item.id} className="flex flex-col gap-3 rounded-xl border bg-card p-6">
              <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <h3 className="text-xl font-bold">{item.phrase}</h3>
                <span className="text-base text-muted-foreground">{item.kind}</span>
                <TimeLink time={item.time} />
              </div>
              <p className="text-base">{item.meaning}</p>
              <p className="text-xl">
                <Highlighted sentence={item.sentence} highlights={item.highlights} />
              </p>
              <p className="text-base text-muted-foreground">{item.translation}</p>
              <Segmented
                label={`${item.phrase} 고르기`}
                value={picks[item.id] as PickChoice}
                options={CHOICES}
                onChange={(choice) => choose(item.id, choice)}
              />
            </li>
          ))}
        </ul>
      </ScreenFrame>

      <div className="fixed inset-x-0 bottom-0 z-30 border-t bg-card">
        <div className="mx-auto flex min-h-16 w-full max-w-[880px] items-center justify-between gap-4 px-6 py-3">
          {remaining === 0 ? (
            <>
              <span />
              <Button type="button" onClick={() => go('2-2')}>
                이야기로 가기
              </Button>
            </>
          ) : (
            <>
              {footer ? <FooterLine text={footer} /> : <span />}
              <p className="text-base font-medium">고를 것 {remaining}개 남음</p>
            </>
          )}
        </div>
      </div>
    </>
  )
}
