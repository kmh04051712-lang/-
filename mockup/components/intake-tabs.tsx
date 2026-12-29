'use client'

import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import type { ScreenId } from '@/mockup/lib/screens'

interface IntakeTabsProps {
  active: 'text' | 'video'
  go: (screen: ScreenId) => void
}

export function IntakeTabs({ active, go }: IntakeTabsProps) {
  return (
    <Tabs value={active} onValueChange={(value) => go(value === 'text' ? '1-1' : '1-2')}>
      <TabsList aria-label="넣을 자료 종류">
        <TabsTrigger value="text">문장</TabsTrigger>
        <TabsTrigger value="video">영상</TabsTrigger>
      </TabsList>
    </Tabs>
  )
}
