'use client'

import { useId, useState } from 'react'
import { ImportRecords } from '@/components/import-records'
import { useMaterial } from '@/components/material-provider'
import { storageErrorText, useNotebook } from '@/components/notebook-provider'
import { Segmented } from '@/components/segmented'
import { Button } from '@/components/ui/button'
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet'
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
  const { opened, store, logout } = useNotebook()
  const { running } = useMaterial()
  const settings = opened?.notebook.settings
  const [saveError, setSaveError] = useState<string | null>(null)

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

          <Section id={`${uid}-records`} title="내 기록">
            <div>
              <Button type="button" variant="outline" onClick={backUp}>
                백업 파일로 내보내기
              </Button>
            </div>
            {running ? <p>지금 하는 분석이 끝난 뒤에 가져올 수 있어요.</p> : <ImportRecords />}
          </Section>

          <Section id={`${uid}-account`} title="내 아이디">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
              <span className="min-w-0 text-base break-words">{opened?.files.loginId}</span>
              <Button type="button" variant="outline" onClick={() => void leave()}>
                로그아웃
              </Button>
            </div>
            {logoutError ? <p role="alert">로그아웃하지 못했어요. 다시 해 주세요.</p> : null}
          </Section>
        </div>
      </SheetContent>
    </Sheet>
  )
}
