'use client'

import { useEffect } from 'react'
import { Bear } from '@/components/bear'
import { FilesHeader } from '@/components/files-header'
import { useMaterial } from '@/components/material-provider'
import { useNotebook } from '@/components/notebook-provider'
import { Notice } from '@/components/notice'
import { ScreenFrame } from '@/components/screen-frame'
import { Progress } from '@/components/progress'
import { Button } from '@/components/ui/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { TITLES } from '@/lib/copy'
import { materialProgress } from '@/lib/domain/progress'
import type { ScreenProps } from '@/lib/screens'

/** 탭을 열 때마다 폴더를 다시 읽는다. 다른 곳에서 고친 파일도 보이게 한다. */
export function useFreshNotebook() {
  const { opened, problem, refresh, close } = useNotebook()
  useEffect(() => {
    void refresh()
  }, [refresh])
  return { notebook: opened?.notebook, problem, close }
}

export function FolderProblem({ problem, onClose }: { problem: string; onClose: () => void }) {
  return (
    <Notice
      icon={<Bear mood="trouble" />}
      actions={
        <Button type="button" onClick={onClose}>
          폴더 다시 고르기
        </Button>
      }
    >
      <p role="alert">{problem}</p>
    </Notice>
  )
}

export function FilesList({ go }: ScreenProps) {
  const { notebook, problem, close } = useFreshNotebook()
  const { select } = useMaterial()
  const materials = notebook?.materials ?? []
  const broken = notebook?.broken ?? []

  return (
    <ScreenFrame srTitle="내 파일: 자료 목록">
      <FilesHeader active="files" go={go} />
      {problem ? <FolderProblem problem={problem} onClose={close} /> : null}

      {materials.length > 0 ? (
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
              {materials.map(({ fileName, material }) => {
                const progress = materialProgress(material)
                const open = () => {
                  select(fileName)
                  go('2-1')
                }
                return (
                  <TableRow key={fileName} onClick={open} className="cursor-pointer hover:bg-accent">
                    <TableCell className="whitespace-nowrap">{material.source.addedAt}</TableCell>
                    <TableCell>
                      <button
                        type="button"
                        onClick={(event) => {
                          event.stopPropagation()
                          open()
                        }}
                        className="text-left font-bold underline-offset-4 hover:underline"
                      >
                        {material.source.title}
                      </button>
                    </TableCell>
                    <TableCell>{material.source.kind === 'video' ? '영상' : '글'}</TableCell>
                    <TableCell>
                      <span className="flex flex-wrap items-center gap-x-3">
                        <Progress done={progress.done} total={progress.total} />
                        <span className="whitespace-nowrap">{progress.label}</span>
                      </span>
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        </div>
      ) : problem ? null : (
        <Notice
          icon={<Bear mood="curious" />}
          actions={
            <Button type="button" onClick={() => go('1-1')}>
              첫 자료 넣기
            </Button>
          }
        >
          아직 넣은 자료가 없어요.
        </Notice>
      )}

      {broken.length > 0 ? (
        <Notice icon={<Bear mood="trouble" />} title={TITLES.brokenFile}>
          <ul className="flex flex-col gap-2">
            {broken.map(({ path, reason }) => (
              <li key={path} className="break-words">
                {path}. {reason} 파일은 건드리지 않았어요.
              </li>
            ))}
          </ul>
        </Notice>
      ) : null}
    </ScreenFrame>
  )
}
