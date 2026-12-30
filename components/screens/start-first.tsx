'use client'

import { useState } from 'react'
import { ImportRecords } from '@/components/import-records'
import { brokenSettings, storageErrorText, useNotebook } from '@/components/notebook-provider'
import { RadioOption } from '@/components/radio-option'
import { ScreenFrame } from '@/components/screen-frame'
import { Button } from '@/components/ui/button'
import { RadioGroup } from '@/components/ui/radio-group'
import { DEFAULT_MODEL, FILE_VERSION, LEVELS, type Level } from '@/lib/domain/types'
import type { ScreenProps } from '@/lib/screens'

export function StartFirst({ go }: ScreenProps) {
  const { loaded, open } = useNotebook()
  const [startError, setStartError] = useState<string | null>(null)
  const [pickedLevel, setPickedLevel] = useState<Level | null>(null)
  const [starting, setStarting] = useState(false)

  const broken = loaded ? brokenSettings(loaded.notebook) : null
  const level = pickedLevel ?? loaded?.notebook.settings?.level ?? null

  const begin = async () => {
    if (!loaded || broken || !level) return
    setStarting(true)
    setStartError(null)
    const saved = loaded.notebook.settings
    const settings =
      saved?.level === level
        ? saved
        : { version: FILE_VERSION, model: DEFAULT_MODEL, memeLevel: 'spicy' as const, ...saved, level }
    try {
      await open(loaded, settings)
      go('1-1')
    } catch (error) {
      setStartError(storageErrorText(error))
      setStarting(false)
    }
  }

  return (
    <ScreenFrame srTitle="처음 한 번" narrow className="gap-8 pt-12">
      <div className="flex flex-col gap-1">
        <p className="text-[28px] leading-tight font-bold text-balance">영상과 글에서 만난 영어 표현을 내 것으로 만들어요.</p>
        <p className="text-xl">공부한 기록은 내 아이디에 저장해요. 다른 기기에서도 같은 아이디로 이어서 할 수 있어요.</p>
      </div>

      <section aria-labelledby="step-level" className="flex flex-col gap-3 rounded-xl border bg-card p-6">
        <h2 id="step-level" className="text-base font-bold">
          내 영어 수준
        </h2>
        <RadioGroup
          aria-labelledby="step-level"
          value={level ?? ''}
          onValueChange={(value) => setPickedLevel(value as Level)}
          className="grid-cols-2 sm:grid-cols-4"
        >
          {LEVELS.map((item) => (
            <RadioOption key={item} value={item} label={item} />
          ))}
        </RadioGroup>
      </section>

      <div className="flex flex-col gap-2">
        <Button type="button" size="lg" className="self-start" disabled={!level || broken !== null || starting} onClick={begin}>
          시작하기
        </Button>
        {level ? null : <p className="text-base text-muted-foreground">영어 수준을 골라 주세요.</p>}
        {(startError ?? broken) ? <p role="alert">{startError ?? broken}</p> : null}
      </div>

      <section aria-labelledby="step-import" className="flex flex-col gap-3 rounded-xl border bg-card p-6">
        <h2 id="step-import" className="text-base font-bold">
          전에 쓰던 기록이 있나요?
        </h2>
        <p className="text-base text-muted-foreground">가져와도 폴더의 원본은 그대로 있어요. 나중에 설정에서도 할 수 있어요.</p>
        <ImportRecords />
      </section>
    </ScreenFrame>
  )
}
