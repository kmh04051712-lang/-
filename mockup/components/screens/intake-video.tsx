'use client'

import { useId, useState } from 'react'
import { Fish, staticFish } from '@/mockup/components/fish'
import { IntakeTabs } from '@/mockup/components/intake-tabs'
import { LinkField } from '@/mockup/components/link-field'
import { Notice } from '@/mockup/components/notice'
import { PickButton } from '@/mockup/components/pick-button'
import { PrivacyNote } from '@/mockup/components/privacy-note'
import { ScreenFrame } from '@/mockup/components/screen-frame'
import { Input } from '@/components/ui/input'
import { Slider } from '@/components/ui/slider'
import { SAMPLE_VIDEO_URL } from '@/mockup/lib/mock-data'
import type { ScreenProps } from '@/mockup/lib/screens'
import { formatTime, parseTime } from '@/mockup/lib/time'

const MAX_SLIDER = 3600
const MAX_RANGE = 3600
const SPLIT_FROM = 600

export function IntakeVideo({ go }: ScreenProps) {
  const startId = useId()
  const endId = useId()
  const [url, setUrl] = useState(SAMPLE_VIDEO_URL)
  const [start, setStart] = useState(180)
  const [end, setEnd] = useState(1680)
  const [startText, setStartText] = useState('3:00')
  const [endText, setEndText] = useState('28:00')

  const duration = end - start
  const minutes = Math.round(duration / 60)
  const tooLong = duration > MAX_RANGE
  const invalid = duration <= 0

  const commit = (which: 'start' | 'end', text: string) => {
    const parsed = parseTime(text)
    if (which === 'start') {
      if (parsed !== null && parsed < end) {
        setStart(parsed)
        setStartText(formatTime(parsed))
      } else setStartText(formatTime(start))
    } else if (parsed !== null && parsed > start) {
      setEnd(parsed)
      setEndText(formatTime(parsed))
    } else setEndText(formatTime(end))
  }

  const onSlide = (value: number | readonly number[]) => {
    if (!Array.isArray(value)) return
    const [nextStart, nextEnd] = value as number[]
    setStart(nextStart)
    setEnd(nextEnd)
    setStartText(formatTime(nextStart))
    setEndText(formatTime(nextEnd))
  }

  return (
    <ScreenFrame srTitle="넣기: 영상">
      <IntakeTabs active="video" go={go} />
      <LinkField value={url} onChange={setUrl} />

      <section aria-labelledby="range-heading" className="flex flex-col gap-4 rounded-xl border bg-card p-6">
        <h2 id="range-heading" className="text-base font-bold">
          어디부터 어디까지
        </h2>
        <div className="flex flex-wrap items-start gap-x-6 gap-y-4">
          <div className="flex flex-col gap-2">
            <label htmlFor={startId} className="text-base">
              시작
            </label>
            <Input
              id={startId}
              value={startText}
              inputMode="numeric"
              onChange={(event) => setStartText(event.target.value)}
              onBlur={(event) => commit('start', event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') commit('start', event.currentTarget.value)
              }}
              className="w-28"
            />
          </div>
          <div className="flex flex-col gap-2">
            <label htmlFor={endId} className="text-base">
              끝
            </label>
            <Input
              id={endId}
              value={endText}
              inputMode="numeric"
              aria-invalid={tooLong}
              onChange={(event) => setEndText(event.target.value)}
              onBlur={(event) => commit('end', event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') commit('end', event.currentTarget.value)
              }}
              className="w-28"
            />
            {tooLong ? <p className="text-base font-medium">한 번에 60분까지예요</p> : null}
          </div>
          <p className="pt-9 text-base text-muted-foreground">{minutes}분</p>
        </div>
        <div className="px-3 pt-2">
          <Slider
            min={0}
            max={MAX_SLIDER}
            step={10}
            minStepsBetweenValues={1}
            value={[Math.min(start, MAX_SLIDER), Math.min(end, MAX_SLIDER)]}
            onValueChange={onSlide}
            aria-label="구간"
          />
          <div className="mt-2 flex justify-between text-base text-muted-foreground">
            <span>0분</span>
            <span>60분</span>
          </div>
        </div>
      </section>

      {duration > SPLIT_FROM ? (
        <Notice fish={<Fish text={staticFish()} />}>
          10분이 넘어서 주제가 바뀌는 곳에서 나눠 드려요. 끊긴 대화를 찾으려고 앞뒤 1분씩 더 읽어요.
        </Notice>
      ) : null}

      <PrivacyNote />
      <PickButton onClick={() => go('1-3')} disabled={tooLong || invalid} />
    </ScreenFrame>
  )
}
