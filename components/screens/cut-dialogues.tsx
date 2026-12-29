'use client'

import { CutList } from '@/components/cut-list'
import { useMaterial } from '@/components/material-provider'
import { ScreenFrame } from '@/components/screen-frame'
import { Button } from '@/components/ui/button'
import type { ScreenProps } from '@/lib/screens'

/** 영상을 넣은 뒤 끊긴 대화가 있으면 단어를 고르기 전에 보여준다 (1-4, 1-5). */
export function CutDialogues({ go, openSettings }: ScreenProps) {
  const { material } = useMaterial()
  const cuts = material?.cuts ?? []
  const left = cuts.length

  return (
    <ScreenFrame srTitle="넣기: 끊긴 대화">
      {material ? <h2 className="text-[28px] leading-tight font-bold">{material.source.title}</h2> : null}
      {left === 0 ? (
        <p role="status" className="rounded-xl border bg-card p-6">
          끊긴 대화가 없어요. 이제 단어를 고르면 돼요.
        </p>
      ) : (
        <CutList go={go} openSettings={openSettings} cuts={cuts} />
      )}
      <Button type="button" size="lg" className="self-end" onClick={() => go('2-1')}>
        {left === 0 ? '단어 보러 가기' : '이대로 단어 보러 가기'}
      </Button>
    </ScreenFrame>
  )
}
