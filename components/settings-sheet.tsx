'use client'

import { useId, useState } from 'react'
import { KeyLink } from '@/components/key-link'
import { useMeme } from '@/components/meme-provider'
import { useMaterial } from '@/components/material-provider'
import { brokenSettings, folderErrorText, useNotebook, type ChosenFolder } from '@/components/notebook-provider'
import { RadioOption } from '@/components/radio-option'
import { keyErrorText } from '@/components/screens/start-first'
import { Segmented } from '@/components/segmented'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { RadioGroup } from '@/components/ui/radio-group'
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { MODELS } from '@/lib/ai/gemini'
import { checkApiKey } from '@/lib/ai/key'
import { LEVELS, type SettingsFile } from '@/lib/domain/types'
import { MEME_LEVELS, type MemeLevel } from '@/lib/meme-copy'

const LEVEL_OPTIONS = LEVELS.map((value) => ({ value, label: value }))

interface SettingsSheetProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** 다른 폴더를 연 뒤 */
  onFolder: () => void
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

export function SettingsSheet({ open, onOpenChange, onFolder }: SettingsSheetProps) {
  const uid = useId()
  const { level: memeLevel, setLevel: setMemeLevel } = useMeme()
  const { opened, store, apiKey, changeKey, choose, open: openFolder } = useNotebook()
  const { running } = useMaterial()
  const settings = opened?.notebook.settings
  // 밈 농도의 저장은 스프린트 10에서 붙인다 (S6).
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
      setSaveError(folderErrorText(error))
    }
  }

  const [folderError, setFolderError] = useState<string | null>(null)
  /** 표현노트의 설정이 없는 폴더. 새로 시작할지 묻는다 (S3). */
  const [fresh, setFresh] = useState<ChosenFolder | null>(null)

  const enter = async (chosen: ChosenFolder, next: SettingsFile) => {
    await openFolder(chosen, apiKey, next)
    onFolder()
  }
  const changeFolder = async (work: () => Promise<void>) => {
    setFolderError(null)
    setFresh(null)
    try {
      await work()
    } catch (error) {
      setFolderError(folderErrorText(error))
    }
  }
  const pickAnother = () =>
    changeFolder(async () => {
      const chosen = await choose()
      if (!chosen) return
      const broken = brokenSettings(chosen)
      if (broken) setFolderError(broken)
      else if (chosen.notebook.settings) await enter(chosen, chosen.notebook.settings)
      else setFresh(chosen)
    })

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

          <Section id={`${uid}-folder`} title="폴더">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
              <span className="text-base">{opened?.folder.name}</span>
              <Button type="button" variant="outline" onClick={() => void pickAnother()}>
                바꾸기
              </Button>
            </div>
            {running ? <p>지금 하는 분석은 폴더를 바꾸면 멈춰요. 저장된 문장은 그 폴더에 남아요.</p> : null}
            {fresh && settings ? (
              <div className="flex flex-col gap-3 rounded-lg border p-4">
                <p>
                  {fresh.folder.name} 폴더에는 표현노트의 {fresh.notebook.exists ? '설정이' : '파일이'} 없어요. 지금 수준과
                  모델로 여기서 시작할까요?
                </p>
                <div className="flex flex-wrap gap-3">
                  <Button type="button" onClick={() => void changeFolder(() => enter(fresh, settings))}>
                    여기서 시작하기
                  </Button>
                  <Button type="button" variant="ghost" onClick={() => setFresh(null)}>
                    취소
                  </Button>
                </div>
              </div>
            ) : null}
            {folderError ? <p role="alert">{folderError}</p> : null}
          </Section>

          <Section id={`${uid}-meme`} title="밈 농도">
            <RadioGroup
              aria-labelledby={`${uid}-meme`}
              value={memeLevel}
              onValueChange={(value) => setMemeLevel(value as MemeLevel)}
            >
              {MEME_LEVELS.map((item) => (
                <RadioOption key={item.value} value={item.value} label={item.label} hint={item.hint} />
              ))}
            </RadioGroup>
          </Section>
        </div>
      </SheetContent>
    </Sheet>
  )
}
