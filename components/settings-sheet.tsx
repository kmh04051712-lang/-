'use client'

import { useId, useState } from 'react'
import { ImportRecords } from '@/components/import-records'
import { KeyLink } from '@/components/key-link'
import { useMaterial } from '@/components/material-provider'
import { storageErrorText, useNotebook } from '@/components/notebook-provider'
import { RadioOption } from '@/components/radio-option'
import { keyErrorText } from '@/components/screens/start-first'
import { Segmented } from '@/components/segmented'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { RadioGroup } from '@/components/ui/radio-group'
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { MODELS } from '@/lib/ai/gemini'
import { checkApiKey } from '@/lib/ai/key'
import { today } from '@/lib/domain/dates'
import { LEVELS, type SettingsFile } from '@/lib/domain/types'
import { makeBackup } from '@/lib/files/backup'

const LEVEL_OPTIONS = LEVELS.map((value) => ({ value, label: value }))

interface SettingsSheetProps {
  open: boolean
  onOpenChange: (open: boolean) => void
}

function Section({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return (
    <section aria-labelledby={id} className="flex flex-col gap-3 border-b pb-6 last:border-b-0">
      <h3 id={id} className="text-base font-bold">
        {title}
      </h3>
      {children}
    </section>
  )
}

export function SettingsSheet({ open, onOpenChange }: SettingsSheetProps) {
  const uid = useId()
  const { opened, store, apiKey, changeKey, logout } = useNotebook()
  const { running } = useMaterial()
  const settings = opened?.notebook.settings
  const [saveError, setSaveError] = useState<string | null>(null)
  const [editingKey, setEditingKey] = useState(false)
  const [keyText, setKeyText] = useState('')
  const [keyError, setKeyError] = useState<string | null>(null)
  const [checking, setChecking] = useState(false)

  const save = async (change: Partial<SettingsFile>) => {
    setSaveError(null)
    try {
      await store?.update(({ settings: now }) => (now ? { settings: { ...now, ...change } } : {}))
    } catch (error) {
      setSaveError(storageErrorText(error))
    }
  }

  const backUp = () => {
    if (!opened) return
    const { name, text } = makeBackup(opened.files, today())
    const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }))
    const link = document.createElement('a')
    link.href = url
    link.download = name
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 10_000)
  }

  const [logoutError, setLogoutError] = useState(false)
  const leave = async () => {
    setLogoutError(false)
    try {
      await logout()
      onOpenChange(false)
    } catch {
      setLogoutError(true)
    }
  }

  const stopEditingKey = () => {
    setEditingKey(false)
    setKeyText('')
    setKeyError(null)
  }

  const confirmKey = async () => {
    const key = keyText.trim()
    setChecking(true)
    setKeyError(null)
    try {
      await checkApiKey(key)
      changeKey(key)
      stopEditingKey()
    } catch (error) {
      setKeyError(keyErrorText(error))
    } finally {
      setChecking(false)
    }
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent>
        <SheetHeader className="border-b p-6">
          <SheetTitle className="text-xl font-bold">설정</SheetTitle>
        </SheetHeader>
        <div className="flex flex-1 flex-col gap-6 overflow-y-auto px-6 pb-8">
          <Section id={`${uid}-level`} title="내 수준">
            <Segmented
              label="내 수준"
              value={settings?.level ?? null}
              options={LEVEL_OPTIONS}
              onChange={(level) => void save({ level })}
            />
            {saveError ? <p role="alert">{saveError}</p> : null}
          </Section>

          <Section id={`${uid}-model`} title="AI 모델">
            <RadioGroup
              aria-labelledby={`${uid}-model`}
              value={settings?.model ?? ''}
              onValueChange={(value) => void save({ model: String(value) })}
            >
              {MODELS.map((item) => (
                <RadioOption key={item} value={item} label={item} />
              ))}
            </RadioGroup>
          </Section>

          <Section id={`${uid}-key`} title="API 키">
            {editingKey ? (
              <div className="flex flex-wrap items-center gap-3">
                <label htmlFor={`${uid}-key-input`} className="sr-only">
                  API 키
                </label>
                <Input
                  id={`${uid}-key-input`}
                  type="password"
                  autoComplete="off"
                  value={keyText}
                  onChange={(event) => setKeyText(event.target.value)}
                  className="min-w-0 flex-1"
                />
                <Button
                  type="button"
                  variant="outline"
                  disabled={!keyText.trim() || checking}
                  onClick={() => void confirmKey()}
                >
                  {checking ? '확인하는 중' : '확인'}
                </Button>
                <Button type="button" variant="ghost" onClick={stopEditingKey}>
                  취소
                </Button>
                {keyError ? <p role="alert">{keyError}</p> : null}
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
                <span className="text-base" aria-label="가려진 API 키">
                  ••••••••••••••••
                </span>
                <Button type="button" variant="outline" onClick={() => setEditingKey(true)}>
                  다시 입력
                </Button>
              </div>
            )}
            <KeyLink />
          </Section>

          <Section id={`${uid}-records`} title="내 기록">
            <div>
              <Button type="button" variant="outline" onClick={backUp}>
                백업 파일로 내보내기
              </Button>
            </div>
            {running ? <p>지금 하는 분석이 끝난 뒤에 가져올 수 있어요.</p> : <ImportRecords />}
          </Section>

          <Section id={`${uid}-account`} title="계정">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
              <span className="min-w-0 text-base break-words">{opened?.files.email}</span>
              <Button type="button" variant="outline" onClick={() => void leave()}>
                로그아웃
              </Button>
            </div>
            <p className="text-base text-muted-foreground">로그아웃해도 API 키는 이 브라우저에 남아요.</p>
            {logoutError ? <p role="alert">로그아웃하지 못했어요. 다시 해 주세요.</p> : null}
          </Section>
        </div>
      </SheetContent>
    </Sheet>
  )
}
