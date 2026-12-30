import type { ReactNode } from 'react'
import { Bear, type BearMood } from '@/components/bear'
import { Progress } from '@/components/progress'

interface ActionBarProps {
  done: number
  total: number
  mood?: BearMood
  children: ReactNode
}

/** 화면 아래에 늘 보이는 진행 상황과 다음 행동 */
export function ActionBar({ done, total, mood, children }: ActionBarProps) {
  return (
    <div className="fixed right-(--side) bottom-0 left-0 z-30 bg-card px-6 pb-5">
      <div className="mx-auto flex w-full max-w-[832px] flex-wrap items-center justify-between gap-x-6 gap-y-2 rounded-xl bg-popover py-1.5 pr-3 pl-4 shadow-high">
        <div className="flex flex-wrap items-center gap-x-4">
          <Bear mood={mood} />
          <Progress done={done} total={total} className="w-40" />
          <span className="font-bold">
            빈칸 {done}/{total}
          </span>
        </div>
        {children}
      </div>
    </div>
  )
}
