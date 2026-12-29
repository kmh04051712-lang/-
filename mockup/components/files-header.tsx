'use client'

import { Button } from '@/components/ui/button'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { FOLDER_NAME } from '@/mockup/lib/mock-data'
import type { ScreenId } from '@/mockup/lib/screens'

interface FilesHeaderProps {
  active: 'files' | 'vocab'
  go: (screen: ScreenId) => void
  showNew?: boolean
}

export function FilesHeader({ active, go, showNew = true }: FilesHeaderProps) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-4">
      <Tabs value={active} onValueChange={(value) => go(value === 'files' ? '3-1' : '3-2')}>
        <TabsList aria-label="내 파일 종류">
          <TabsTrigger value="files">자료 3</TabsTrigger>
          <TabsTrigger value="vocab">단어장 3</TabsTrigger>
        </TabsList>
      </Tabs>
      <div className="flex items-center gap-4">
        <span className="text-base text-muted-foreground">{FOLDER_NAME}</span>
        {showNew ? (
          <Button type="button" onClick={() => go('1-1')}>
            새로 읽기
          </Button>
        ) : null}
      </div>
    </div>
  )
}
