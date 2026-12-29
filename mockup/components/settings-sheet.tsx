'use client'

import { useId, useState } from 'react'
import { useMeme } from '@/mockup/components/meme-provider'
import { RadioOption } from '@/mockup/components/radio-option'
import { Segmented } from '@/mockup/components/segmented'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { RadioGroup } from '@/components/ui/radio-group'
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { FOLDER_NAME } from '@/mockup/lib/mock-data'
import { MEME_LEVELS, type MemeLevel } from '@/mockup/lib/meme-copy'

const LEVELS = ['A2', 'B1', 'B2', 'C1'].map((value) => ({ value, label: value }))
const MODELS = ['gemini-3.5-flash-lite', 'gemini-3.8-flash']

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
  const { level: memeLevel, setLevel: setMemeLevel } = useMeme()
  const [level, setLevel] = useState('B1')
  const [model, setModel] = useState(MODELS[0])
  const [editingKey, setEditingKey] = useState(false)
  const [keyText, setKeyText] = useState('')

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent>
        <SheetHeader className="border-b p-6">
          <SheetTitle className="text-xl font-bold">설정</SheetTitle>
        </SheetHeader>
        <div className="flex flex-1 flex-col gap-6 overflow-y-auto px-6 pb-8">
          <Section id={`${uid}-level`} title="내 수준">
            <Segmented label="내 수준" value={level} options={LEVELS} onChange={setLevel} />
          </Section>

          <Section id={`${uid}-model`} title="AI 모델">
            <RadioGroup
              aria-labelledby={`${uid}-model`}
              value={model}
              onValueChange={(value) => setModel(String(value))}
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
                <Button type="button" variant="outline" onClick={() => setEditingKey(false)}>
                  확인
                </Button>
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
          </Section>

          <Section id={`${uid}-folder`} title="폴더">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
              <span className="text-base">{FOLDER_NAME}</span>
              <Button type="button" variant="outline">
                바꾸기
              </Button>
            </div>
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
