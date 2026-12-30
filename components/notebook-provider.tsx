'use client'

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { finishSignIn, signIn, signOut } from '@/lib/auth/client'
import type { SettingsFile } from '@/lib/domain/types'
import { replaceWith, type Backup } from '@/lib/files/backup'
import { SETTINGS } from '@/lib/files/names'
import { readNotebook, toFiles, type Notebook } from '@/lib/files/notebook'
import { NotebookFiles, StorageError } from '@/lib/files/remote'
import { NotebookStore } from '@/lib/files/store'
import { forgetOldItems, loadApiKey, rememberApiKey } from '@/lib/local'

/** 저장소와 거기서 읽은 내용 */
export interface OpenNotebook {
  files: NotebookFiles
  notebook: Notebook
}

/** checking: 로그인과 기록을 확인하는 중, first: 키나 수준이 아직 없음, failed: 기록을 열지 못함 */
export type StartKind = 'checking' | 'signed-out' | 'forbidden' | 'failed' | 'first'

interface NotebookContextValue {
  start: StartKind
  /** 시작 화면에 보일 이유. 로그인이나 읽기에 실패했을 때 있다. */
  startProblem: string | null
  apiKey: string
  /** 읽었지만 아직 시작하지 않은 기록 */
  loaded: OpenNotebook | null
  /** 열린 기록과 그 내용 */
  opened: OpenNotebook | null
  /** 열린 기록을 읽고 쓰는 곳. 로그아웃하거나 기록을 통째로 바꾸기 전까지 같은 것이다. */
  store: NotebookStore | null
  /** 다시 읽지 못한 이유 */
  problem: string | null
  login: () => Promise<void>
  logout: () => Promise<void>
  /** 처음부터 다시 확인한다. */
  restart: () => Promise<void>
  open: (loaded: OpenNotebook, apiKey: string, settings: SettingsFile) => Promise<void>
  /** 지금 기록을 백업의 기록으로 바꾼다. 열려 있었으면 다시 연다. */
  replace: (files: Backup['files']) => Promise<void>
  /** 확인한 키로 바꾼다. */
  changeKey: (apiKey: string) => void
  refresh: () => Promise<void>
}

const NotebookContext = createContext<NotebookContextValue | null>(null)

/** 기록을 읽고 쓰다가 난 오류를 다음 행동이 있는 안내로 바꾼다. */
export function storageErrorText(error: unknown): string {
  if (error instanceof StorageError) {
    if (error.kind === 'offline') return '저장소에 연결하지 못했어요. 인터넷 연결을 확인하고 다시 해 주세요. 계속되면 새로고침해 주세요.'
    if (error.kind === 'signed-out') return '로그인이 풀려서 저장하지 못했어요. 새로고침해서 다시 로그인해 주세요.'
    if (error.kind === 'forbidden') return '이 계정으로는 기록을 열 수 없어요. 로그아웃하고 다른 계정으로 로그인해 주세요.'
    if (error.kind === 'switched') return '다른 탭에서 계정이 바뀌어서 저장하거나 읽지 않았어요. 새로고침하면 지금 계정의 기록이 열려요.'
    if (error.kind === 'too-large') return '한 번에 저장하기에는 기록이 너무 커요. 저장하지 않았어요.'
    if (error.kind === 'full') return '한 사람이 저장할 수 있는 양을 다 써서 저장하지 않았어요. 지금까지의 기록은 그대로 있고, 설정에서 백업 파일로 내보낼 수 있어요.'
    return '저장소에 문제가 생겨서 저장하거나 읽지 못했어요. 잠시 뒤에 다시 해 주세요.'
  }
  const name = error instanceof Error ? error.name : ''
  if (name === 'FileChangedError') return '다른 기기나 탭에서 기록이 바뀌어서 덮어쓰지 않았어요. 다시 해 주세요.'
  if (name === 'BrokenFileError') return '읽을 수 없는 파일이라 덮어쓰지 않았어요. 설정에서 백업을 가져와 되돌릴 수 있어요.'
  return `기록을 읽거나 쓰지 못했어요. 다시 해 주세요. (${error instanceof Error ? error.message : String(error)})`
}

const LOGIN_FAILED = '로그인하지 못했어요. 다시 해 주세요.'

export function NotebookProvider({ children }: { children: ReactNode }) {
  const [start, setStart] = useState<StartKind>('checking')
  const [startProblem, setStartProblem] = useState<string | null>(null)
  const [apiKey, setApiKey] = useState('')
  const [loaded, setLoaded] = useState<OpenNotebook | null>(null)
  const [opened, setOpened] = useState<OpenNotebook | null>(null)
  const [store, setStore] = useState<NotebookStore | null>(null)
  const [problem, setProblem] = useState<string | null>(null)

  const show = useCallback((files: NotebookFiles, notebook: Notebook) => {
    setProblem(null)
    setLoaded(null)
    setStore(
      new NotebookStore(files, notebook, (next) =>
        setOpened((now) => (now?.files === files ? { files, notebook: next } : now)),
      ),
    )
    setOpened({ files, notebook })
  }, [])

  const restart = useCallback(async () => {
    setStart('checking')
    setStartProblem(null)
    setLoaded(null)
    setOpened(null)
    setStore(null)
    setApiKey('')
    try {
      if (!(await finishSignIn())) setStartProblem(LOGIN_FAILED)
      const files = new NotebookFiles()
      const notebook = await readNotebook(files)
      const key = loadApiKey(files.userId)
      setApiKey(key)
      setStartProblem(null)
      if (notebook.settings && key) return show(files, notebook)
      setLoaded({ files, notebook })
      setStart('first')
    } catch (error) {
      const kind = error instanceof StorageError ? error.kind : null
      if (kind === 'signed-out' || kind === 'forbidden') return setStart(kind)
      setStartProblem(storageErrorText(error))
      setStart('failed')
    }
  }, [show])

  useEffect(() => {
    forgetOldItems()
    void restart()
  }, [restart])

  const login = useCallback(async () => {
    setStartProblem(null)
    try {
      await signIn()
    } catch {
      setStartProblem(LOGIN_FAILED)
    }
  }, [])

  const logout = useCallback(async () => {
    await signOut()
    await restart()
  }, [restart])

  const open = useCallback(
    async ({ files, notebook }: OpenNotebook, key: string, settings: SettingsFile) => {
      if (settings !== notebook.settings) await files.write(toFiles({ settings }))
      rememberApiKey(files.userId, key)
      setApiKey(key)
      show(files, { ...notebook, exists: true, settings })
    },
    [show],
  )

  const replace = useCallback(
    async (incoming: Backup['files']) => {
      const current = opened ?? loaded
      if (!current) return
      const { files } = current
      try {
        await replaceWith(files, incoming)
      } finally {
        // 도중에 끊겨도 화면은 저장된 내용과 같아야 한다.
        const notebook = await readNotebook(files)
        if (opened && notebook.settings) show(files, notebook)
        else setLoaded({ files, notebook })
      }
    },
    [opened, loaded, show],
  )

  const changeKey = useCallback(
    (key: string) => {
      if (!opened) return
      rememberApiKey(opened.files.userId, key)
      setApiKey(key)
    },
    [opened],
  )

  const refresh = useCallback(async () => {
    if (!store) return
    try {
      await store.refresh()
      setProblem(null)
    } catch (error) {
      setProblem(storageErrorText(error))
    }
  }, [store])

  const value = useMemo<NotebookContextValue>(
    () => ({ start, startProblem, apiKey, loaded, opened, store, problem, login, logout, restart, open, replace, changeKey, refresh }),
    [start, startProblem, apiKey, loaded, opened, store, problem, login, logout, restart, open, replace, changeKey, refresh],
  )

  return <NotebookContext.Provider value={value}>{children}</NotebookContext.Provider>
}

export function useNotebook(): NotebookContextValue {
  const value = useContext(NotebookContext)
  if (!value) throw new Error('useNotebook must be used inside NotebookProvider')
  return value
}

/** 설정이 깨졌으면 새로 쓸 수 없다. 그 이유를 돌려준다. */
export function brokenSettings({ broken }: Notebook): string | null {
  const found = broken.find(({ path }) => path === SETTINGS)
  return found ? `${SETTINGS}: ${found.reason} 파일은 건드리지 않았어요. 백업이 있으면 아래에서 가져와 주세요.` : null
}
