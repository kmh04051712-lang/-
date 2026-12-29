'use client'

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { folderErrorText, useNotebook } from '@/components/notebook-provider'
import { AiError, type AiErrorKind } from '@/lib/ai/errors'
import { today } from '@/lib/domain/dates'
import { addBatch } from '@/lib/domain/picking'
import { continueRange } from '@/lib/domain/cuts'
import type { DialogueCut, MaterialFile, PickChoice } from '@/lib/domain/types'
import { MAX_PART_SECONDS, type VideoInput } from '@/lib/domain/video'
import { extractInto, findMaterial, includeInto, savePick, saveText, saveVideo } from '@/lib/files/intake'

export interface JobError {
  /** folder: 폴더에 쓰지 못함. 나머지는 AI 요청의 실패 */
  kind: AiErrorKind | 'folder'
  message: string
}

/** 넣기 화면에서 시작한 일 */
export type IntakeRequest = { kind: 'text'; text: string } | { kind: 'video'; input: VideoInput }
/** include: 끊긴 대화를 더하는 일 (V6) */
type JobRequest = IntakeRequest | { kind: 'include'; side: DialogueCut['side'] }
/** 끝난 뒤에 보여줄 것. null이면 끝까지 되지 않았다. */
export type Finished = 'pick' | 'cuts' | null

export interface VideoDraft {
  link: string
  start: string
  end: string
}

/** 처음 값은 0:00 ~ 10:00 (I2) */
const EMPTY_VIDEO: VideoDraft = { link: '', start: '0:00', end: '10:00' }

/** 받아쓰고 표현을 뽑는 일. 한 번에 하나만 한다. */
export interface Job {
  /** 문장을 저장하기 전이면 null. 영상이면 아직 받아쓰는 중이다. */
  fileName: string | null
  /** 저장된 자료에서 다시 하면 null */
  request: JobRequest | null
  /** 지금까지 받아쓴 문장 수 */
  received: number
  /** 몇 번째 다시 시도인지 */
  retry: number
  error: JobError | null
}

interface MaterialContextValue {
  /** 넣기 화면에 쓰던 글. 다른 화면에 다녀와도 남는다. */
  draft: string
  setDraft: (text: string) => void
  video: VideoDraft
  setVideo: (change: Partial<VideoDraft>) => void
  job: Job | null
  running: boolean
  /** 화면 2에서 여는 자료 */
  fileName: string | null
  material: MaterialFile | undefined
  pickError: string | null
  select: (fileName: string) => void
  /** 문장을 저장하고 표현을 뽑는다. 끊긴 대화가 있으면 그 안내부터 본다. */
  start: (request: IntakeRequest) => Promise<Finished>
  /** 저장된 문장에서 표현만 다시 뽑는다. */
  extractAgain: (fileName: string) => Promise<Finished>
  /** 끊긴 대화도 퀴즈에 넣는다. AI 요청 1번 (V6) */
  include: (side: DialogueCut['side']) => Promise<Finished>
  /** 끊긴 대화부터 10분을 영상 넣기 칸에 채운다 (V7). AI는 부르지 않는다. */
  prepareNext: (cut: DialogueCut) => void
  /** 실패 안내를 닫는다. 저장된 문장은 그대로 있다. */
  dismiss: () => void
  /** 기다리는 요청을 멈춘다. 이미 저장한 문장은 그대로 있다. */
  cancel: () => void
  pick: (id: string, choice: PickChoice) => Promise<void>
  more: (part: string) => Promise<void>
}

const MaterialContext = createContext<MaterialContextValue | null>(null)

const isAbort = (error: unknown) => error instanceof DOMException && error.name === 'AbortError'

const toJobError = (error: unknown): JobError =>
  error instanceof AiError
    ? { kind: error.kind, message: error.detail }
    : { kind: 'folder', message: folderErrorText(error) }

export function MaterialProvider({ children }: { children: ReactNode }) {
  const { opened, store, apiKey } = useNotebook()
  const [draft, setDraft] = useState('')
  const [video, changeVideo] = useState(EMPTY_VIDEO)
  const [job, setJob] = useState<Job | null>(null)
  const [selected, setSelected] = useState<string | null>(null)
  const [pickError, setPickError] = useState<string | null>(null)
  const active = useRef<AbortController | null>(null)

  // 폴더를 닫으면 하던 요청을 멈춘다. 문장은 이미 저장돼 있다.
  useEffect(
    () => () => {
      active.current?.abort()
      active.current = null
      setJob(null)
      setSelected(null)
      setPickError(null)
    },
    [store],
  )

  const run = useCallback(
    async (request: JobRequest | null, savedName: string | null): Promise<Finished> => {
      if (!store || active.current) return null
      const controller = new AbortController()
      active.current = controller
      let fileName = savedName
      const show = (change: Partial<Job>) => {
        if (active.current === controller) {
          setJob({ fileName, request, received: 0, retry: 0, error: null, ...change })
        }
      }

      const options = { apiKey, signal: controller.signal, onRetry: (retry: number) => show({ retry }) }

      show({})
      try {
        if (fileName === null && request?.kind === 'text') fileName = await saveText(store, request.text, today())
        if (fileName === null && request?.kind === 'video') {
          let received = 0
          fileName = await saveVideo(store, request.input, today(), {
            ...options,
            onText: (text) => {
              const count = text.match(/"text"\s*:/g)?.length ?? 0
              if (count !== received) show({ received: (received = count) })
            },
          })
        }
        if (fileName === null) return null
        show({})
        if (request?.kind === 'include') await includeInto(store, fileName, request.side, today(), options)
        else await extractInto(store, fileName, today(), options)
        if (active.current !== controller) return null
        setJob(null)
        setSelected(fileName)
        setPickError(null)
        // 그사이 새로 쓴 글은 지우지 않는다.
        if (request?.kind === 'text') setDraft((now) => (now.trim() === request.text ? '' : now))
        if (request?.kind === 'video') changeVideo(EMPTY_VIDEO)
        return findMaterial(store.notebook, fileName)?.cuts?.length ? 'cuts' : 'pick'
      } catch (error) {
        if (!isAbort(error)) show({ error: toJobError(error) })
        return null
      } finally {
        if (active.current === controller) active.current = null
      }
    },
    [store, apiKey],
  )

  const start = useCallback((request: IntakeRequest) => run(request, null), [run])
  const extractAgain = useCallback(
    (fileName: string) => run(job?.fileName === fileName ? job.request : null, fileName),
    [run, job],
  )

  const setVideo = useCallback((change: Partial<VideoDraft>) => changeVideo((now) => ({ ...now, ...change })), [])
  const dismiss = useCallback(() => {
    if (!active.current) setJob(null)
  }, [])

  const cancel = useCallback(() => {
    active.current?.abort()
    active.current = null
    setJob(null)
  }, [])

  const select = useCallback((fileName: string) => {
    setSelected(fileName)
    setPickError(null)
  }, [])

  const notebook = opened?.notebook
  // 고른 자료가 없으면 가장 최근 자료를 연다.
  const fileName = notebook && findMaterial(notebook, selected) ? selected : (notebook?.materials[0]?.fileName ?? null)
  const material = notebook ? findMaterial(notebook, fileName) : undefined

  const include = useCallback(
    (side: DialogueCut['side']) => (fileName ? run({ kind: 'include', side }, fileName) : Promise.resolve(null)),
    [run, fileName],
  )
  const prepareNext = useCallback(
    (cut: DialogueCut) => {
      if (!material?.source.url || !material.range) return
      const { from, to } = continueRange(cut, material.range, MAX_PART_SECONDS)
      setVideo({ link: material.source.url, start: from, end: to })
      dismiss()
    },
    [material, setVideo, dismiss],
  )

  const saving = useCallback(async (work: () => Promise<void> | undefined) => {
    setPickError(null)
    try {
      await work()
    } catch (error) {
      setPickError(folderErrorText(error))
    }
  }, [])

  const pick = useCallback(
    (id: string, choice: PickChoice) =>
      saving(() => {
        if (!store || !fileName) return
        setSelected(fileName)
        return savePick(store, fileName, id, choice, today())
      }),
    [saving, store, fileName],
  )

  const more = useCallback(
    (part: string) =>
      saving(() =>
        store?.update((now) => {
          const current = findMaterial(now, fileName)
          return current && fileName ? { material: { fileName, material: addBatch(current, part) } } : {}
        }),
      ),
    [saving, store, fileName],
  )

  const running = job !== null && job.error === null
  const value = useMemo<MaterialContextValue>(
    () => ({
      draft,
      setDraft,
      video,
      setVideo,
      job,
      running,
      fileName,
      material,
      pickError,
      select,
      start,
      extractAgain,
      include,
      prepareNext,
      dismiss,
      cancel,
      pick,
      more,
    }),
    [
      draft,
      video,
      setVideo,
      job,
      running,
      fileName,
      material,
      pickError,
      select,
      start,
      extractAgain,
      include,
      prepareNext,
      dismiss,
      cancel,
      pick,
      more,
    ],
  )

  return <MaterialContext.Provider value={value}>{children}</MaterialContext.Provider>
}

export function useMaterial(): MaterialContextValue {
  const value = useContext(MaterialContext)
  if (!value) throw new Error('useMaterial must be used inside MaterialProvider')
  return value
}
