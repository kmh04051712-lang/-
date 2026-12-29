'use client'

import { useState } from 'react'
import { IntakeTabs } from '@/mockup/components/intake-tabs'
import { PickButton } from '@/mockup/components/pick-button'
import { PrivacyNote } from '@/mockup/components/privacy-note'
import { ScreenFrame } from '@/mockup/components/screen-frame'
import { Textarea } from '@/components/ui/textarea'
import { countSentences, STORY_TEXT } from '@/mockup/lib/mock-data'
import type { ScreenProps } from '@/mockup/lib/screens'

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
