'use client'

import { Fish, progressFish, staticFish } from '@/mockup/components/fish'
import { FilesHeader } from '@/mockup/components/files-header'
import { useMeme } from '@/mockup/components/meme-provider'
import { Notice } from '@/mockup/components/notice'
import { ScreenFrame } from '@/mockup/components/screen-frame'
import { Button } from '@/components/ui/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { BROKEN_FILE, FILE_ROWS, type FileRow } from '@/mockup/lib/mock-data'
import type { ScreenId, ScreenProps } from '@/mockup/lib/screens'

function openTarget(row: FileRow): ScreenId {
  return row.target === 'pick' ? '2-1' : '2-5'
}

export function FilesList({ go }: ScreenProps) {
  const { meme } = useMeme()

  return (
    <ScreenFrame srTitle="내 파일: 자료 목록">
      <FilesHeader active="files" go={go} />

      <div className="rounded-xl border bg-card px-3 py-2">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>날짜</TableHead>
              <TableHead>제목</TableHead>
              <TableHead>종류</TableHead>
              <TableHead>진행</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {FILE_ROWS.map((row) => (
              <TableRow
                key={`${row.date}-${row.title}`}
                onClick={() => go(openTarget(row))}
                className="cursor-pointer hover:bg-accent"
              >
                <TableCell className="whitespace-nowrap">{row.date}</TableCell>
                <TableCell>
                  <button
                    type="button"
                    onClick={(event) => {
                      event.stopPropagation()
                      go(openTarget(row))
                    }}
                    className="text-left font-medium underline-offset-4 hover:underline"
                  >
                    {row.title}
                  </button>
                </TableCell>
                <TableCell>{row.kind}</TableCell>
                <TableCell>
                  <span className="flex flex-wrap items-center gap-x-3">
                    <Fish text={progressFish(row.progress.scales, row.progress.total, row.progress.eye)} />
                    <span className="whitespace-nowrap">{row.progress.label}</span>
                  </span>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      <Notice fish={<Fish text={staticFish('x')} />} meme={meme('brokenFile')}>
        {BROKEN_FILE.name}. {BROKEN_FILE.message}
      </Notice>
    </ScreenFrame>
  )
}

export function FilesEmpty({ go }: ScreenProps) {
  const { meme } = useMeme()

  return (
    <ScreenFrame srTitle="내 파일: 자료가 없을 때">
      <FilesHeader active="files" go={go} showNew={false} />
      <Notice
        fish={<Fish text="><o>" />}
        meme={meme('emptyTank')}
        actions={
          <Button type="button" onClick={() => go('1-1')}>
            첫 자료 넣기
          </Button>
        }
      />
    </ScreenFrame>
  )
}
