'use client'

import { useNotebook } from '@/components/notebook-provider'
import { Button } from '@/components/ui/button'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import type { ScreenId } from '@/lib/screens'

interface FilesHeaderProps {
  active: 'files' | 'vocab'
  go: (screen: ScreenId) => void
}

export function FilesHeader({ active, go }: FilesHeaderProps) {
  const { opened, refresh } = useNotebook()

  return (
    <div className="flex flex-wrap items-center justify-between gap-4">
      <Tabs value={active} onValueChange={(value) => go(value === 'files' ? '3-1' : '3-2')}>
        <TabsList aria-label="내 파일 종류">
          <TabsTrigger value="files">자료 {opened?.notebook.materials.length ?? 0}</TabsTrigger>
          <TabsTrigger value="vocab">단어장 {opened?.notebook.vocab.words.length ?? 0}</TabsTrigger>
        </TabsList>
      </Tabs>
      <div className="flex items-center gap-4">
        <span className="text-base text-muted-foreground">{opened?.folder.name}</span>
        <Button type="button" variant="outline" onClick={() => void refresh()}>
          새로 읽기
        </Button>
      </div>
    </div>
  )
}
