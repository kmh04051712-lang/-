'use client'

import { Fish, staticFish } from '@/mockup/components/fish'
import { navGroup, type ScreenId } from '@/mockup/lib/screens'
import { cn } from '@/lib/utils'

interface TopBarProps {
  screen: ScreenId
  go: (screen: ScreenId) => void
  openSettings: () => void
}

const NAV = [
  { group: 'input', label: '넣기', target: '1-1' },
  { group: 'story', label: '단어와 이야기', target: '2-1' },
  { group: 'files', label: '내 파일', target: '3-1' },
  { group: 'review', label: '복습하기', target: '4-1' },
] as const

export function TopBar({ screen, go, openSettings }: TopBarProps) {
  const group = navGroup(screen)
  const hideNav = group === 'start'

  return (
    <header className="border-b bg-card">
      <div className="mx-auto flex h-16 w-full max-w-[1080px] items-center justify-between gap-4 px-6">
        <div className="flex items-center gap-3">
          <Fish text={staticFish()} />
          <span className="text-xl font-bold">표현노트</span>
        </div>
        {hideNav ? null : (
          <nav aria-label="주 메뉴" className="flex h-full items-stretch gap-1">
            {NAV.map((item) => {
              const active = item.group === group
              return (
                <button
                  key={item.label}
                  type="button"
                  aria-current={active ? 'page' : undefined}
                  onClick={() => go(item.target)}
                  className={cn(
                    'relative px-3 text-base font-medium transition-colors',
                    active ? 'text-primary' : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  {item.label}
                  {active ? (
                    <span className="absolute inset-x-3 bottom-0 h-0.5 bg-primary" aria-hidden="true" />
                  ) : null}
                </button>
              )
            })}
            <button
              type="button"
              aria-haspopup="dialog"
              onClick={openSettings}
              className="px-3 text-base font-medium text-muted-foreground transition-colors hover:text-foreground"
            >
              설정
            </button>
          </nav>
        )}
      </div>
    </header>
  )
}
