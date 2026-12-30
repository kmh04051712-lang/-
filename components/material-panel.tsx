'use client'

import { useMaterial } from '@/components/material-provider'
import { useNotebook } from '@/components/notebook-provider'
import { defaultPart } from '@/lib/domain/parts'
import { currentBatch } from '@/lib/domain/picking'
import { materialProgress } from '@/lib/domain/progress'
import { batchPhase } from '@/lib/domain/story'
import type { MaterialFile } from '@/lib/domain/types'
import { cn } from '@/lib/utils'

function status(material: MaterialFile): { text: string; dot: string } {
  const batch = currentBatch(material, defaultPart(material)?.no)
  const phase = batch && batchPhase(material, batch)
  if (phase === 'pick') return { text: '단어 고를 차례', dot: 'bg-state-form-strong' }
  if (phase === 'ready' || phase === 'story') return { text: '이야기 풀 차례', dot: 'bg-primary' }
  const { label, done, total, finished } = materialProgress(material)
  return { text: finished && done === total ? '다 풀었어요' : label, dot: finished ? 'bg-state-correct-strong' : 'bg-input' }
}

/** 자료를 바로 바꿔 여는 목록 */
export function MaterialPanel() {
  const { opened } = useNotebook()
  const { fileName, select } = useMaterial()
  return (
    <aside aria-label="자료 목록" className="fixed inset-y-0 right-24 z-20 hidden w-[280px] flex-col gap-3 overflow-y-auto border-l bg-background px-3 py-5 lg:flex">
      <h2 className="px-3 text-xl font-bold">자료 {opened?.notebook.materials.length}</h2>
      <ul className="flex flex-col gap-1">
        {opened?.notebook.materials.map((item) => {
          const { text, dot } = status(item.material)
          const active = item.fileName === fileName
          return (
            <li key={item.fileName}>
              <button
                type="button"
                aria-current={active ? 'true' : undefined}
                onClick={() => select(item.fileName)}
                className={cn(
                  'flex w-full flex-col gap-0.5 rounded-lg px-3 py-2.5 text-left transition-colors',
                  active ? 'bg-accent' : 'hover:bg-secondary',
                )}
              >
                <span className={cn('w-full truncate font-bold', active && 'text-primary')}>{item.material.source.title}</span>
                <span className="flex items-center gap-2 text-sm text-muted-foreground">
                  <span aria-hidden="true" className={cn('size-2 rounded-full', dot)} />
                  {text}
                </span>
              </button>
            </li>
          )
        })}
      </ul>
    </aside>
  )
}
