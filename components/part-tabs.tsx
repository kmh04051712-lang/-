import { CUT_END_FISH, Fish } from '@/components/fish'
import type { MaterialFile } from '@/lib/domain/types'
import { cn } from '@/lib/utils'

interface PartTabsProps {
  material: MaterialFile
  selected: string
  /** 지금 처리하는 부분 */
  working: string | null
  onSelect: (no: string) => void
}

/** 긴 영상의 부분들. 아직 읽지 않은 부분은 점 세 개로 표시하고 눌리지 않는다. */
export function PartTabs({ material, selected, working, onSelect }: PartTabsProps) {
  const cutAtEnd = material.cuts?.some(({ side }) => side === 'end')
  return (
    <div role="group" aria-label="영상의 부분" className="flex flex-wrap gap-2">
      {material.parts.map(({ no, status, topic }, index) => {
        const waiting = status === 'waiting' || no === working
        const cut = cutAtEnd && index === material.parts.length - 1
        return (
          <button
            key={no}
            type="button"
            disabled={waiting}
            aria-pressed={no === selected}
            title={topic}
            onClick={() => onSelect(no)}
            className={cn(
              'flex min-h-11 items-center gap-2 rounded-lg border bg-card px-4 text-base disabled:text-muted-foreground',
              no === selected ? 'border-primary bg-accent font-medium' : 'enabled:hover:bg-accent',
            )}
          >
            부분 {no}
            {waiting ? (
              <>
                <span aria-hidden="true">. . .</span>
                <span className="sr-only">기다리는 중</span>
              </>
            ) : status === 'failed' ? (
              <span>실패</span>
            ) : status === 'transcribed' ? (
              <span>표현 뽑기 전</span>
            ) : null}
            {cut ? (
              <>
                <Fish text={CUT_END_FISH} />
                <span className="sr-only">끝에서 대화가 끊김</span>
              </>
            ) : null}
          </button>
        )
      })}
    </div>
  )
}
