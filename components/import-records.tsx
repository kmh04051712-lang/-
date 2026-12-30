'use client'

import { useRef, useState, type ChangeEvent } from 'react'
import { storageErrorText, useNotebook } from '@/components/notebook-provider'
import { Button } from '@/components/ui/button'
import { hasRecords, readBackup, readFolder, type Backup } from '@/lib/files/backup'
import { MATERIALS } from '@/lib/files/names'

interface ImportRecordsProps {
  /** 기록을 바꾼 뒤 */
  onDone?: () => void
}

/** 내보낸 백업 파일이나 전에 쓰던 폴더에서 기록을 가져온다. 지금 기록이 있으면 먼저 묻는다. */
export function ImportRecords({ onDone }: ImportRecordsProps) {
  const { opened, loaded, replace } = useNotebook()
  const fileInput = useRef<HTMLInputElement>(null)
  const folderInput = useRef<HTMLInputElement>(null)
  const [waiting, setWaiting] = useState<Backup | null>(null)
  const [working, setWorking] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const notebook = (opened ?? loaded)?.notebook

  const bring = async ({ files, broken }: Backup) => {
    setWaiting(null)
    setWorking(true)
    try {
      await replace(files)
      const materials = files.filter(({ path }) => path.startsWith(`${MATERIALS}/`)).length
      setMessage(
        `자료 ${materials}개와 단어장을 가져왔어요.` +
          (broken.length > 0 ? ` 읽을 수 없는 파일 ${broken.length}개는 뺐어요: ${broken.map(({ path }) => path).join(', ')}` : ''),
      )
      onDone?.()
    } catch (reason) {
      setError(`다 가져오지 못했어요. 같은 것을 다시 가져오면 돼요. ${storageErrorText(reason)}`)
    } finally {
      setWorking(false)
    }
  }

  const choose = async (event: ChangeEvent<HTMLInputElement>, read: (files: File[]) => Promise<Backup | null>) => {
    const files = Array.from(event.target.files ?? [])
    event.target.value = ''
    if (files.length === 0) return
    setMessage(null)
    setError(null)
    setWaiting(null)
    const backup = await read(files).catch(() => null)
    if (!backup || backup.files.length === 0) setError('표현노트의 기록을 찾지 못했어요. 백업 파일이나 전에 쓰던 폴더를 골라 주세요.')
    else if (notebook && hasRecords(notebook)) setWaiting(backup)
    else await bring(backup)
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-3">
        <Button type="button" variant="outline" disabled={working} onClick={() => fileInput.current?.click()}>
          백업 파일 가져오기
        </Button>
        <Button type="button" variant="outline" disabled={working} onClick={() => folderInput.current?.click()}>
          전에 쓰던 폴더 가져오기
        </Button>
      </div>
      <input
        ref={fileInput}
        type="file"
        accept=".json,application/json"
        hidden
        aria-label="백업 파일"
        onChange={(event) => void choose(event, async ([file]) => readBackup(await file.text()))}
      />
      <input
        ref={(element) => {
          folderInput.current = element
          element?.setAttribute('webkitdirectory', '')
        }}
        type="file"
        hidden
        aria-label="전에 쓰던 폴더"
        onChange={(event) => void choose(event, readFolder)}
      />
      {waiting ? (
        <div className="flex flex-col gap-3 rounded-lg border p-4">
          <p>
            지금 있는 자료 {notebook?.materials.length ?? 0}개와 단어 {notebook?.vocab.words.length ?? 0}개가 지워지고 가져온 기록으로 바뀌어요.
            되돌릴 수 없으니 필요하면 먼저 내보내 주세요.
          </p>
          <div className="flex flex-wrap gap-3">
            <Button type="button" onClick={() => void bring(waiting)}>
              지금 기록을 지우고 바꾸기
            </Button>
            <Button type="button" variant="ghost" onClick={() => setWaiting(null)}>
              취소
            </Button>
          </div>
        </div>
      ) : null}
      {working ? <p role="status">가져오는 중이에요. 창을 닫지 마세요.</p> : null}
      {message ? <p role="status">{message}</p> : null}
      {error ? <p role="alert">{error}</p> : null}
    </div>
  )
}
