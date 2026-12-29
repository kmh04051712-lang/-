'use client'

import { useCallback, useState, type ReactElement } from 'react'
import { ScreenPicker } from '@/mockup/components/screen-picker'
import { SettingsSheet } from '@/mockup/components/settings-sheet'
import { TopBar } from '@/mockup/components/top-bar'
import { CutCases } from '@/mockup/components/screens/cut-cases'
import { CutEnd } from '@/mockup/components/screens/cut-end'
import { FilesEmpty, FilesList } from '@/mockup/components/screens/files-list'
import { IntakeText } from '@/mockup/components/screens/intake-text'
import { IntakeVideo } from '@/mockup/components/screens/intake-video'
import { Reading } from '@/mockup/components/screens/reading'
import { RequestErrors } from '@/mockup/components/screens/request-errors'
import { ReviewEmpty, ReviewEnd, ReviewResume, ReviewStart, ReviewStory } from '@/mockup/components/screens/review'
import { StartFirst } from '@/mockup/components/screens/start-first'
import { StartReopen, StartUnsupported } from '@/mockup/components/screens/start-other'
import { StoryBlanks } from '@/mockup/components/screens/story-blanks'
import { StoryEmpty, AllKnown } from '@/mockup/components/screens/story-empty'
import { StoryEnd } from '@/mockup/components/screens/story-end'
import { StoryDiff, StoryGrade } from '@/mockup/components/screens/story-grade'
import { StoryPick } from '@/mockup/components/screens/story-pick'
import { VocabList } from '@/mockup/components/screens/vocab-list'
import type { PickerValue, ScreenId, ScreenProps } from '@/mockup/lib/screens'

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
  '3-1e': FilesEmpty,
  '3-2': VocabList,
  '4-1': ReviewStart,
  '4-2': ReviewStory,
  '4-3': ReviewEnd,
  '4-4': ReviewEmpty,
  '4-5': ReviewResume,
}

export function AppShell() {
  const [screen, setScreen] = useState<ScreenId>('1-1')
  const [settingsOpen, setSettingsOpen] = useState(false)

  const go = useCallback((next: ScreenId) => {
    setSettingsOpen(false)
    setScreen(next)
    window.scrollTo({ top: 0 })
  }, [])

  const openSettings = useCallback(() => setSettingsOpen(true), [])

  const onPick = (value: PickerValue) => {
    if (value === 'settings') setSettingsOpen(true)
    else go(value)
  }

  const pickerValue: PickerValue = settingsOpen ? 'settings' : screen === '2-6a' ? '2-6' : screen
  const Screen = SCREENS[screen]

  return (
    <div className="min-h-screen bg-background">
      <TopBar screen={screen} go={go} openSettings={openSettings} />
      <Screen go={go} openSettings={openSettings} />
      <SettingsSheet open={settingsOpen} onOpenChange={setSettingsOpen} />
      <ScreenPicker value={pickerValue} onChange={onPick} lifted={screen === '2-1'} />
    </div>
  )
}
