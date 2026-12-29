'use client'

import { useId, useState } from 'react'
import { Fish, staticFish } from '@/mockup/components/fish'
import { RadioOption } from '@/mockup/components/radio-option'
import { ScreenFrame } from '@/mockup/components/screen-frame'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { RadioGroup } from '@/components/ui/radio-group'
import { FOLDER_NAME } from '@/mockup/lib/mock-data'
import type { ScreenProps } from '@/mockup/lib/screens'

const LEVELS = ['A2', 'B1', 'B2', 'C1']

export function StartFirst({ go }: ScreenProps) {
  const keyId = useId()
  const [folderChosen, setFolderChosen] = useState(false)
  const [keyText, setKeyText] = useState('')
  const [keyConfirmed, setKeyConfirmed] = useState(false)
  const [level, setLevel] = useState('')

  const missing = [
    folderChosen ? null : '기록 폴더',
    keyConfirmed ? null : 'API 키',
    level ? null : '영어 수준',
  ].filter((name): name is string => name !== null)

  return (
    <ScreenFrame srTitle="처음 한 번" narrow className="gap-8 pt-12">
      <div className="flex flex-col gap-1">
        <p className="text-[28px] leading-tight font-bold text-balance">안녕하세요. 저는 3초마다 까먹습니다.</p>
        <p className="text-xl">그래서 당신 폴더에 적어 두려고요.</p>
      </div>

      <section aria-labelledby="step-folder" className="flex flex-col gap-3 rounded-xl border bg-card p-6">
        <h2 id="step-folder" className="text-base font-bold">
          1. 기록을 둘 폴더
        </h2>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
          <Button type="button" variant="outline" onClick={() => setFolderChosen(true)}>
            폴더 고르기
          </Button>
          {folderChosen ? (
            <span className="flex items-center gap-3">
              <span className="text-base">{FOLDER_NAME}</span>
              <Fish text={staticFish('^')} />
            </span>
          ) : null}
        </div>
      </section>

      <section aria-labelledby="step-key" className="flex flex-col gap-3 rounded-xl border bg-card p-6">
        <h2 id="step-key" className="text-base font-bold">
          2. Gemini API 키
        </h2>
        <label htmlFor={keyId} className="sr-only">
          Gemini API 키
        </label>
        <div className="flex flex-wrap items-center gap-3">
          <Input
            id={keyId}
            type="password"
            autoComplete="off"
            value={keyText}
            onChange={(event) => {
              setKeyText(event.target.value)
              setKeyConfirmed(false)
            }}
            className="min-w-0 flex-1"
          />
          <Button
            type="button"
            variant="outline"
            disabled={keyText.trim().length === 0}
            onClick={() => setKeyConfirmed(true)}
          >
            확인
          </Button>
          {keyConfirmed ? (
            <>
              <Fish text={staticFish('^')} />
              <span className="sr-only">키를 확인했어요</span>
            </>
          ) : null}
        </div>
        <p className="text-base text-muted-foreground">키는 이 브라우저에만 저장돼요. 폴더에는 쓰지 않아요.</p>
      </section>

      <section aria-labelledby="step-level" className="flex flex-col gap-3 rounded-xl border bg-card p-6">
        <h2 id="step-level" className="text-base font-bold">
          3. 내 영어 수준
        </h2>
        <RadioGroup
          aria-labelledby="step-level"
          value={level}
          onValueChange={(value) => setLevel(String(value))}
          className="grid-cols-2 sm:grid-cols-4"
        >
          {LEVELS.map((item) => (
            <RadioOption key={item} value={item} label={item} />
          ))}
        </RadioGroup>
      </section>

      <div className="flex flex-col gap-2">
        <Button type="button" size="lg" className="self-start" disabled={missing.length > 0} onClick={() => go('1-1')}>
          시작하기
        </Button>
        {missing.length > 0 ? (
          <p className="text-base text-muted-foreground">아직 비어 있어요: {missing.join(', ')}</p>
        ) : null}
      </div>
    </ScreenFrame>
  )
}
