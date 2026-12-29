'use client'

import { useState } from 'react'
import { IntakeTabs } from '@/components/intake-tabs'
import { PickButton } from '@/components/pick-button'
import { PrivacyNote } from '@/components/privacy-note'
import { ScreenFrame } from '@/components/screen-frame'
import { Textarea } from '@/components/ui/textarea'
import { countSentences, STORY_TEXT } from '@/lib/mock-data'
import type { ScreenProps } from '@/lib/screens'

export function IntakeText({ go }: ScreenProps) {
  const [text, setText] = useState(STORY_TEXT)

  return (
    <ScreenFrame srTitle="넣기: 문장">
      <IntakeTabs active="text" go={go} />
      <div className="relative">
        <label htmlFor="story-text" className="sr-only">
          영어 글
        </label>
        <Textarea
          id="story-text"
          value={text}
          onChange={(event) => setText(event.target.value)}
          className="min-h-72 pb-12 text-xl leading-relaxed"
        />
        <span className="pointer-events-none absolute right-4 bottom-3 text-base text-muted-foreground">
          문장 {countSentences(text)}개
        </span>
      </div>
      <PrivacyNote />
      <PickButton onClick={() => go('2-1')} />
    </ScreenFrame>
  )
}
