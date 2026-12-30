'use client'

import { BookOpenText, FolderOpen, PenLine, RotateCcw, Settings } from 'lucide-react'
import { Bear } from '@/components/bear'
import { navGroup, type ScreenId } from '@/lib/screens'
import { cn } from '@/lib/utils'

interface TopBarProps {
  screen: ScreenId
  go: (screen: ScreenId) => void
  openSettings: () => void
}

const NAV = [
  { group: 'input', label: '넣기', Icon: PenLine, target: '1-1' },
  { group: 'story', label: '단어와 이야기', Icon: BookOpenText, target: '2-1' },
  { group: 'files', label: '내 파일', Icon: FolderOpen, target: '3-1' },
  { group: 'review', label: '복습하기', Icon: RotateCcw, target: '4-1' },
] as const

export function TopBar({ screen, go, openSettings }: TopBarProps) {
  const group = navGroup(screen)
  const hideNav = group === 'start'

  if (hideNav) {
    return (
      <header className="border-b bg-card">
        <div className="mx-auto flex h-16 w-full max-w-[1080px] items-center gap-3 px-6">
          <Bear className="h-14" />
          <span className="text-xl font-bold">표현노트</span>
        </div>
      </header>
    )
  }
  const item = 'flex w-full flex-col items-center gap-1 rounded-lg px-0.5 py-2 text-center text-sm leading-tight font-bold break-keep transition-colors'
  const quiet = 'text-muted-foreground hover:bg-secondary hover:text-foreground'
  return (
    <header className="fixed inset-y-0 right-0 z-40 flex w-24 flex-col items-center gap-4 overflow-y-auto bg-rail px-1.5 py-4">
      <span className="flex flex-col items-center gap-1">
        <Bear className="bear-calm h-20" />
        <span className="text-sm font-bold">표현노트</span>
      </span>
      <nav aria-label="주 메뉴" className="flex w-full flex-1 flex-col gap-2">
        {NAV.map(({ group: name, label, target, Icon }) => (
          <button key={label} type="button" aria-current={name === group ? 'page' : undefined} onClick={() => go(target)} className={cn(item, name === group ? 'bg-primary text-primary-foreground' : quiet)}>
            <Icon aria-hidden="true" className="size-6" />
            {label}
          </button>
        ))}
        <button type="button" aria-haspopup="dialog" onClick={openSettings} className={cn(item, quiet, 'mt-auto')}>
          <Settings aria-hidden="true" className="size-6" />
          설정
        </button>
      </nav>
    </header>
  )
}
