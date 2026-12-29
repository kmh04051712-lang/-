'use client'

import { useState } from 'react'
import { folderErrorText } from '@/components/notebook-provider'
import { Button } from '@/components/ui/button'
import { canUseFolders, pickFolder } from '@/lib/files/browser'
import { EXAMPLE_FILES } from '@/lib/files/examples'
import type { NotebookFolder } from '@/lib/files/folder'
import { readNotebook } from '@/lib/files/notebook'

interface Row {
  path: string
  same: boolean
}

export function StorageTest() {
  const [folder, setFolder] = useState<NotebookFolder | null>(null)
  const [rows, setRows] = useState<Row[]>([])
  const [message, setMessage] = useState('')
  const [browser, setBrowser] = useState<string[]>([])

  const attempt = async (work: () => Promise<void>) => {
    setMessage('')
    try {
      await work()
    } catch (error) {
      setMessage(folderErrorText(error))
    }
  }

  const pick = () =>
    attempt(async () => {
      if (!canUseFolders()) {
        setMessage('이 브라우저는 폴더에 저장하는 기능이 없어요. Chrome이나 Edge에서 열어 주세요.')
        return
      }
      const next = await pickFolder()
      if (!next) return
      setFolder(next)
      setRows([])
    })

  const write = () =>
    attempt(async () => {
      if (!folder) return
      // 진짜 기록을 덮어쓰지 않도록 표현노트의 파일이 없는 폴더에만 쓴다.
      if ((await readNotebook(folder)).exists) {
        setMessage('이 폴더에는 이미 표현노트의 파일이 있어서 쓰지 않았어요. 빈 폴더를 골라 주세요.')
        return
      }
      for (const { path, text } of EXAMPLE_FILES) await folder.write(path, text)
      setMessage(`예시 파일 ${EXAMPLE_FILES.length}개를 썼어요. 브라우저를 껐다 켜고 같은 폴더를 골라 비교해 보세요.`)
    })

  const compare = () =>
    attempt(async () => {
      if (!folder) return
      setRows(
        await Promise.all(
          EXAMPLE_FILES.map(async ({ path, text }) => ({ path, same: (await folder.read(path)) === text })),
        ),
      )
    })

  const inspect = () =>
    attempt(async () => {
      const databases = await indexedDB.databases()
      setBrowser([
        `IndexedDB: ${databases.length === 0 ? '없음' : databases.map(({ name }) => name).join(', ')}`,
        `로컬 저장소: ${Object.keys(localStorage).join(', ') || '비어 있음'}`,
      ])
    })

  return (
    <main className="mx-auto flex w-full max-w-[880px] flex-col gap-4 px-6 pt-8 pb-32">
      <h1 className="text-[28px] font-semibold">저장 시험</h1>
      <p className="text-muted-foreground">
        폴더에 쓰고 다시 읽히는지 보는 화면이에요. 시험용 빈 폴더를 하나 만들어 골라 주세요. AI는 부르지 않아요.
      </p>
      <section className="flex flex-col gap-4 rounded-xl border bg-card p-6">
        <div className="flex flex-wrap items-center gap-3">
          <Button onClick={pick}>1. 폴더 고르기</Button>
          <Button variant="outline" disabled={!folder} onClick={write}>
            2. 예시 파일 쓰기
          </Button>
          <Button variant="outline" disabled={!folder} onClick={compare}>
            3. 다시 읽어 비교
          </Button>
          <Button variant="outline" onClick={inspect}>
            브라우저 저장소 보기
          </Button>
        </div>
        {folder ? <p>고른 폴더: {folder.name}</p> : null}
        {message ? <p role="status">{message}</p> : null}
        {rows.length > 0 ? (
          <ul aria-label="비교 결과">
            {rows.map(({ path, same }) => (
              <li key={path}>
                {path}: <strong>{same ? '같음' : '다름'}</strong>
              </li>
            ))}
          </ul>
        ) : null}
        {browser.map((line) => (
          <p key={line}>{line}</p>
        ))}
      </section>
      <p className="text-muted-foreground">
        쓴 뒤에 앱에서 같은 폴더를 열면 자료 2개와 깨진 파일 1개가 보여야 해요. 깨진 파일은 일부러 넣은 것이에요.
      </p>
    </main>
  )
}
