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
import { StartReopen, StartUnsupported } from '@/components/screens/start-other'
import { StoryPick } from '@/components/screens/story-pick'
import { VocabList } from '@/components/screens/vocab-list'
import type { ScreenId, ScreenProps } from '@/lib/screens'
import { cn } from '@/lib/utils'

const SCREENS: Record<ScreenId, (props: ScreenProps) => ReactElement> = {
  '0-1': StartFirst,
  '0-2': StartReopen,
  '0-3': () => <StartUnsupported />,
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

/** 폴더를 열기 전에는 시작 화면만 보인다. */
function startScreen(start: StartKind, wanted: ScreenId): ScreenId | null {
  if (start === 'checking') return null
  if (start === 'unsupported') return '0-3'
  return start === 'first' || wanted === '0-1' ? '0-1' : '0-2'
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

  const screen = opened ? wanted : startScreen(start, wanted)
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
      {Screen ? <Screen go={go} openSettings={openSettings} /> : null}
      <SettingsSheet key={opened?.folder.name} open={settingsOpen} onOpenChange={setSettingsOpen} onFolder={() => go('1-1')} />
    </div>
  )
}
