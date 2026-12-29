'use client'

import { useCallback, useState, type ReactElement } from 'react'
import { useNotebook, type StartKind } from '@/components/notebook-provider'
import { SettingsSheet } from '@/components/settings-sheet'
import { TopBar } from '@/components/top-bar'
import { CutCases } from '@/components/screens/cut-cases'
import { CutEnd } from '@/components/screens/cut-end'
import { FilesList } from '@/components/screens/files-list'
import { IntakeText } from '@/components/screens/intake-text'
import { IntakeVideo } from '@/components/screens/intake-video'
import { Reading } from '@/components/screens/reading'
import { RequestErrors } from '@/components/screens/request-errors'
import { ReviewEmpty, ReviewEnd, ReviewResume, ReviewStart, ReviewStory } from '@/components/screens/review'
import { StartFirst } from '@/components/screens/start-first'
import { StartReopen, StartUnsupported } from '@/components/screens/start-other'
import { StoryBlanks } from '@/components/screens/story-blanks'
import { StoryEmpty, AllKnown } from '@/components/screens/story-empty'
import { StoryEnd } from '@/components/screens/story-end'
import { StoryDiff, StoryGrade } from '@/components/screens/story-grade'
import { StoryPick } from '@/components/screens/story-pick'
import { VocabList } from '@/components/screens/vocab-list'
import type { ScreenId, ScreenProps } from '@/lib/screens'

const SCREENS: Record<ScreenId, (props: ScreenProps) => ReactElement> = {
  '0-1': StartFirst,
  '0-2': StartReopen,
  '0-3': () => <StartUnsupported />,
  '1-1': IntakeText,
  '1-2': IntakeVideo,
  '1-3': Reading,
  '1-4': CutEnd,
  '1-5': CutCases,
  '1-6': RequestErrors,
  '2-1': StoryPick,
  '2-2': StoryBlanks,
  '2-3': StoryGrade,
  '2-4': StoryDiff,
  '2-5': StoryEnd,
  '2-6': StoryEmpty,
  '2-6a': AllKnown,
  '3-1': FilesList,
  '3-2': VocabList,
  '4-1': ReviewStart,
  '4-2': ReviewStory,
  '4-3': ReviewEnd,
  '4-4': ReviewEmpty,
  '4-5': ReviewResume,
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
  const Screen = screen ? SCREENS[screen] : null

  return (
    <div className="min-h-screen bg-background">
      <TopBar screen={screen ?? '0-2'} go={go} openSettings={openSettings} />
      {Screen ? <Screen go={go} openSettings={openSettings} /> : null}
      <SettingsSheet key={opened?.folder.name} open={settingsOpen} onOpenChange={setSettingsOpen} />
    </div>
  )
}
