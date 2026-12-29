'use client'

import { useId, useState } from 'react'
import { Fish, staticFish } from '@/components/fish'
import { KeyLink } from '@/components/key-link'
import { brokenSettings, folderErrorText, useNotebook } from '@/components/notebook-provider'
import { RadioOption } from '@/components/radio-option'
import { ScreenFrame } from '@/components/screen-frame'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { RadioGroup } from '@/components/ui/radio-group'
import { AiError } from '@/lib/ai/errors'
import { MODELS } from '@/lib/ai/gemini'
import { checkApiKey } from '@/lib/ai/key'
import { FILE_VERSION, LEVELS, type Level } from '@/lib/domain/types'
import type { ScreenProps } from '@/lib/screens'

export function keyErrorText(error: unknown): string {
  const kind = error instanceof AiError ? error.kind : 'unknown'
  if (kind === 'key') return 'API 키가 맞지 않아요. 키를 확인하고 다시 넣어 주세요.'
  if (kind === 'offline') return '구글에 연결하지 못했어요. 인터넷 연결을 확인하고 다시 눌러 주세요.'
  if (kind === 'busy' || kind === 'quota') return '구글이 지금은 확인해 주지 못해요. 잠시 뒤에 다시 눌러 주세요.'
  return `키를 확인하지 못했어요. (${error instanceof Error ? error.message : String(error)})`
}

export function StartFirst({ go }: ScreenProps) {
  const keyId = useId()
  const { apiKey, chosen, choose, open } = useNotebook()
  const [folderError, setFolderError] = useState<string | null>(null)
  const [keyText, setKeyText] = useState(apiKey)
  const [confirmedKey, setConfirmedKey] = useState(apiKey)
  const [keyError, setKeyError] = useState<string | null>(null)
  const [checking, setChecking] = useState(false)
  const [pickedLevel, setPickedLevel] = useState<Level | null>(null)
  const [starting, setStarting] = useState(false)

  const key = keyText.trim()
  const keyConfirmed = key !== '' && key === confirmedKey
  const broken = chosen ? brokenSettings(chosen) : null
  const folder = broken ? null : chosen
  const level = pickedLevel ?? folder?.notebook.settings?.level ?? null

  const missing = [
    folder ? null : '기록 폴더',
    keyConfirmed ? null : 'API 키',
    level ? null : '영어 수준',
  ].filter((name): name is string => name !== null)

  const pick = async () => {
    setFolderError(null)
    try {
      await choose()
    } catch (error) {
      setFolderError(folderErrorText(error))
    }
  }

  const confirmKey = async () => {
    setChecking(true)
    setKeyError(null)
    try {
      await checkApiKey(key)
      setConfirmedKey(key)
    } catch (error) {
      setKeyError(keyErrorText(error))
    } finally {
      setChecking(false)
    }
  }

  const begin = async () => {
    if (!folder || !level || !keyConfirmed) return
    setStarting(true)
    setFolderError(null)
    const saved = folder.notebook.settings
    const settings =
      saved?.level === level
        ? saved
        : { version: FILE_VERSION, model: MODELS[0], memeLevel: 'spicy' as const, ...saved, level }
    try {
      await open(folder, key, settings)
      go('1-1')
    } catch (error) {
      setFolderError(folderErrorText(error))
      setStarting(false)
    }
  }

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
          <Button type="button" variant="outline" onClick={pick}>
            폴더 고르기
          </Button>
          {folder ? (
            <span className="flex items-center gap-3">
              <span className="text-base">{folder.folder.name}</span>
              <Fish text={staticFish('^')} />
              {folder.notebook.exists ? <span>전에 쓰던 기록이 있어요</span> : null}
            </span>
          ) : null}
        </div>
        {(folderError ?? broken) ? <p role="alert">{folderError ?? broken}</p> : null}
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
              setKeyError(null)
            }}
            className="min-w-0 flex-1"
          />
          <Button type="button" variant="outline" disabled={!key || checking || keyConfirmed} onClick={confirmKey}>
            {checking ? '확인하는 중' : '확인'}
          </Button>
          {keyConfirmed ? (
            <>
              <Fish text={staticFish('^')} />
              <span className="sr-only">키를 확인했어요</span>
            </>
          ) : null}
        </div>
        {keyError ? <p role="alert">{keyError}</p> : null}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <KeyLink />
          <span className="text-base text-muted-foreground">구글 계정으로 로그인하면 키를 보거나 새로 만들 수 있어요.</span>
        </div>
        <p className="text-base text-muted-foreground">키는 이 브라우저에만 저장돼요. 폴더에는 쓰지 않아요.</p>
      </section>

      <section aria-labelledby="step-level" className="flex flex-col gap-3 rounded-xl border bg-card p-6">
        <h2 id="step-level" className="text-base font-bold">
          3. 내 영어 수준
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
        <Button type="button" size="lg" className="self-start" disabled={missing.length > 0 || starting} onClick={begin}>
          시작하기
        </Button>
        {missing.length > 0 ? (
          <p className="text-base text-muted-foreground">아직 비어 있어요: {missing.join(', ')}</p>
        ) : null}
      </div>
    </ScreenFrame>
  )
}
