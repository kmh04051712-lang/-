'use client'

import { useCallback, useState, type ReactElement } from 'react'
import { useNotebook, type StartKind } from '@/components/notebook-provider'
import { SettingsSheet } from '@/components/settings-sheet'
import { MaterialPanel } from '@/components/material-panel'
import { TopBar } from '@/components/top-bar'
import { CutDialogues } from '@/components/screens/cut-dialogues'
import { FilesList } from '@/components/screens/files-list'
import { IntakeText } from '@/components/screens/intake-text'
import { IntakeVideo } from '@/components/screens/intake-video'
import { Review } from '@/components/screens/review'
import { StartFirst } from '@/components/screens/start-first'
import { StartBlocked, StartSignIn } from '@/components/screens/start-other'
import { StoryPick } from '@/components/screens/story-pick'
import { VocabList } from '@/components/screens/vocab-list'
import type { ScreenId, ScreenProps } from '@/lib/screens'
import { cn } from '@/lib/utils'

const SCREENS: Record<ScreenId, (props: ScreenProps) => ReactElement> = {
  '0-1': StartFirst,
  '0-2': StartSignIn,
  '0-3': StartBlocked,
  '1-1': IntakeText,
  '1-2': IntakeVideo,
  // 읽는 중과 실패는 넣기 화면 안에서 보여주고, 끊긴 대화는 쪽과 길이에 따라 내용만 바뀐다.
  '1-4': CutDialogues,
  // 고르기, 이야기 빈칸, 채점, 끝은 저장된 상태에 따라 한 화면에서 이어진다.
  '2-1': StoryPick,
  '3-1': FilesList,
  '3-2': VocabList,
  // 시작, 빈칸, 채점, 끝, 이어 하기도 한 화면이다.
  '4-1': Review,
}

/** 기록을 열기 전에는 시작 화면만 보인다. */
const START_SCREENS: Record<StartKind, ScreenId | null> = {
  checking: null,
  'signed-out': '0-2',
  forbidden: '0-3',
  failed: '0-3',
  first: '0-1',
}

export function AppShell() {
  const { start, opened } = useNotebook()
  const [wanted, setWanted] = useState<ScreenId>('1-1')
  const [settingsOpen, setSettingsOpen] = useState(false)

  const go = useCallback((next: ScreenId) => {
    setSettingsOpen(false)
    setWanted(next)
    window.scrollTo({ top: 0 })
  }, [])

  const openSettings = useCallback(() => setSettingsOpen(true), [])

  const screen = opened ? wanted : START_SCREENS[start]
  const showMaterials = screen === '2-1' && (opened?.notebook.materials.length ?? 0) > 0
  const Screen = screen ? SCREENS[screen] : null

  return (
    <div
      className={cn(
        'min-h-screen',
        opened ? 'bg-card pr-(--side) [--side:96px]' : 'bg-background',
        showMaterials && 'lg:[--side:376px]',
      )}
    >
      <TopBar screen={screen ?? '0-2'} go={go} openSettings={openSettings} />
      {showMaterials ? <MaterialPanel /> : null}
      {Screen ? (
        <Screen go={go} openSettings={openSettings} />
      ) : (
        <p role="status" className="px-6 pt-12 text-center text-base text-muted-foreground">
          기록을 불러오는 중이에요.
        </p>
      )}
      <SettingsSheet open={settingsOpen} onOpenChange={setSettingsOpen} />
    </div>
  )
}
