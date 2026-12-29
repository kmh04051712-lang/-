'use client'

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { SettingsFile } from '@/lib/domain/types'
import { canUseFolders, loadLocal, pickFolder, rememberApiKey, rememberFolderName } from '@/lib/files/browser'
import type { NotebookFolder } from '@/lib/files/folder'
import { SETTINGS } from '@/lib/files/names'
import { readNotebook, saveSettings, type Notebook } from '@/lib/files/notebook'
import { NotebookStore } from '@/lib/files/store'

/** 골랐지만 아직 열지 않은 폴더 */
export interface ChosenFolder {
  folder: NotebookFolder
  notebook: Notebook
}

/** checking: 브라우저와 로컬 저장소를 보기 전 */
export type StartKind = 'checking' | 'unsupported' | 'first' | 'reopen'

interface NotebookContextValue {
  start: StartKind
  /** 지난번에 연 폴더의 이름 */
  lastFolderName: string
  apiKey: string
  /** 고른 폴더. 처음 설정으로 넘어가도 다시 고르지 않게 들고 있는다. */
  chosen: ChosenFolder | null
  /** 열린 폴더와 그 내용 */
  opened: ChosenFolder | null
  /** 열린 폴더를 읽고 쓰는 곳. 폴더를 바꾸기 전까지 같은 것이다. */
  store: NotebookStore | null
  /** 폴더를 다시 읽지 못한 이유 */
  problem: string | null
  choose: () => Promise<ChosenFolder | null>
  open: (chosen: ChosenFolder, apiKey: string, settings: SettingsFile) => Promise<void>
  /** 확인한 키로 바꾼다. */
  changeKey: (apiKey: string) => void
  refresh: () => Promise<void>
  close: () => void
}

const NotebookContext = createContext<NotebookContextValue | null>(null)

/** 폴더를 고르거나 읽고 쓰다가 난 오류를 다음 행동이 있는 안내로 바꾼다. */
export function folderErrorText(error: unknown): string {
  const name = error instanceof Error ? error.name : ''
  if (name === 'NotAllowedError') return '폴더를 쓸 수 있게 허용해 주세요. 폴더를 다시 고르면 브라우저가 한 번 더 물어봐요.'
  if (name === 'NotFoundError') return '폴더를 찾을 수 없어요. 옮기거나 지웠다면 폴더를 다시 골라 주세요.'
  if (name === 'QuotaExceededError') return '저장할 공간이 모자라요. 디스크의 빈 공간을 확인해 주세요.'
  if (name === 'FileChangedError') return '다른 탭이나 편집기에서 파일이 바뀌어서 덮어쓰지 않았어요. 폴더를 다시 골라 주세요.'
  if (name === 'BrokenFileError') return '읽을 수 없는 파일이라 덮어쓰지 않았어요. 파일을 고친 뒤 다시 읽어 주세요.'
  return `폴더를 읽거나 쓰지 못했어요. 폴더를 다시 골라 주세요. (${error instanceof Error ? error.message : String(error)})`
}

export function NotebookProvider({ children }: { children: ReactNode }) {
  const [start, setStart] = useState<StartKind>('checking')
  const [lastFolderName, setLastFolderName] = useState('')
  const [apiKey, setApiKey] = useState('')
  const [chosen, setChosen] = useState<ChosenFolder | null>(null)
  const [opened, setOpened] = useState<ChosenFolder | null>(null)
  const [store, setStore] = useState<NotebookStore | null>(null)
  const [problem, setProblem] = useState<string | null>(null)

  useEffect(() => {
    const local = loadLocal()
    setLastFolderName(local.folderName)
    setApiKey(local.apiKey)
    if (!canUseFolders()) setStart('unsupported')
    else setStart(local.folderName && local.apiKey ? 'reopen' : 'first')
  }, [])

  const choose = useCallback(async () => {
    const folder = await pickFolder()
    if (!folder) return null
    const next = { folder, notebook: await readNotebook(folder) }
    setChosen(next)
    return next
  }, [])

  const open = useCallback(async ({ folder, notebook }: ChosenFolder, key: string, settings: SettingsFile) => {
    if (settings !== notebook.settings) await saveSettings(folder, settings)
    rememberApiKey(key)
    rememberFolderName(folder.name)
    setApiKey(key)
    setLastFolderName(folder.name)
    setProblem(null)
    setChosen(null)
    const ready = { ...notebook, exists: true, settings }
    setStore(
      new NotebookStore(folder, ready, (next) =>
        setOpened((now) => (now?.folder === folder ? { folder, notebook: next } : now)),
      ),
    )
    setOpened({ folder, notebook: ready })
  }, [])

  const changeKey = useCallback((key: string) => {
    rememberApiKey(key)
    setApiKey(key)
  }, [])

  const refresh = useCallback(async () => {
    if (!store) return
    try {
      await store.refresh()
      setProblem(null)
    } catch (error) {
      setProblem(folderErrorText(error))
    }
  }, [store])

  const close = useCallback(() => {
    setOpened(null)
    setStore(null)
    setChosen(null)
    setProblem(null)
    setStart('reopen')
  }, [])

  const value = useMemo<NotebookContextValue>(
    () => ({ start, lastFolderName, apiKey, chosen, opened, store, problem, choose, open, changeKey, refresh, close }),
    [start, lastFolderName, apiKey, chosen, opened, store, problem, choose, open, changeKey, refresh, close],
  )

  return <NotebookContext.Provider value={value}>{children}</NotebookContext.Provider>
}

export function useNotebook(): NotebookContextValue {
  const value = useContext(NotebookContext)
  if (!value) throw new Error('useNotebook must be used inside NotebookProvider')
  return value
}

/** 설정이 깨졌으면 새로 쓸 수 없으므로 열지 않는다. 그 이유를 돌려준다. */
export function brokenSettings({ notebook }: ChosenFolder): string | null {
  const broken = notebook.broken.find(({ path }) => path === SETTINGS)
  return broken
    ? `${SETTINGS}: ${broken.reason} 파일은 건드리지 않았어요. 파일을 고치거나 다른 곳으로 옮긴 뒤 폴더를 다시 골라 주세요.`
    : null
}
