'use client'

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { storageErrorText, useNotebook } from '@/components/notebook-provider'
import { AiError, type AiErrorKind } from '@/lib/ai/errors'
import { today } from '@/lib/domain/dates'
import { addBatch } from '@/lib/domain/picking'
import { analyzedMinutes, defaultPart } from '@/lib/domain/parts'
import { continueRange } from '@/lib/domain/cuts'
import type { DialogueCut, MaterialFile, MaterialPart, PickChoice } from '@/lib/domain/types'
import { MAX_PART_SECONDS, type VideoInput } from '@/lib/domain/video'
import { findMaterial, includeInto, processParts, readPart, savePick, saveText, saveVideo } from '@/lib/files/intake'

export interface JobError {
  /** storage: 저장하지 못함, unfinished: 전에 실패해 이유를 모름. 나머지는 AI 요청의 실패 */
  kind: AiErrorKind | 'storage' | 'unfinished'
  message: string
  /** 영상의 일부만 저작권으로 막혔을 때, 몇 분까지 분석했는지 (D26) */
  analyzed?: number
}

/** 저작권으로 3번 막혀 다시 시도하지 않는 것인지. 그전에는 앱이 알리지 않고 다시 읽는다 (D26). */
export const isGivenUp = ({ kind }: JobError): boolean => kind === 'copyright'

/** 넣기 화면에서 시작한 일 */
export type IntakeRequest = { kind: 'text'; text: string } | { kind: 'video'; input: VideoInput }
/** include: 끊긴 대화를 더하는 일 (V6), part: 받아쓰지 못한 부분을 다시 읽는 일 (V2) */
type JobRequest = IntakeRequest | { kind: 'include'; side: DialogueCut['side'] } | { kind: 'part'; no: string }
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
  /** 지금 하는 부분. 문장을 저장하기 전이면 null */
  part: string | null
  /** 받아쓰는 중인지. 아니면 표현을 뽑는 중이다. */
  reading: boolean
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
  /** 화면 2에서 여는 부분 */
  part: MaterialPart | undefined
  selectPart: (no: string) => void
  /** 묶음이나 이야기가 끝나도 지금 자료와 부분에 머문다. */
  stay: () => void
  /** 그 부분만 실패한 이유. 앱을 닫으면 잊는다. */
  failureOf: (no: string) => JobError | null
  pickError: string | null
  /** 자료를 멈춘 곳부터 연다. 표현을 주면 그 표현을 푼 대목부터 보여준다. */
  select: (fileName: string, item?: { id: string; part: string }) => void
  /** 단어장에서 연 표현 (F4). MaterialExpression.id */
  viewing: string | null
  closeView: () => void
  /** 문장을 저장하고 표현을 뽑는다. 끊긴 대화가 있으면 그 안내부터 본다. */
  start: (request: IntakeRequest) => Promise<Finished>
  /** 받아쓰지 못한 부분만 다시 읽는다 (V2). */
  retryPart: (no: string) => Promise<Finished>
  /** 저장된 자료의 남은 부분을 이어서 한다. 끝난 부분은 다시 부르지 않는다 (V3). */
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

export const toJobError = (error: unknown): JobError =>
  error instanceof AiError
    ? { kind: error.kind, message: error.detail }
    : { kind: 'storage', message: storageErrorText(error) }

export function MaterialProvider({ children }: { children: ReactNode }) {
  const { opened, store, apiKey } = useNotebook()
  const [draft, setDraft] = useState('')
  const [video, changeVideo] = useState(EMPTY_VIDEO)
  const [job, setJob] = useState<Job | null>(null)
  const [selected, setSelected] = useState<string | null>(null)
  const [chosenPart, setChosenPart] = useState<string | null>(null)
  const [view, setView] = useState<{ fileName: string; id: string } | null>(null)
  const [failures, setFailures] = useState<Record<string, JobError>>({})
  const [pickError, setPickError] = useState<string | null>(null)
  const active = useRef<AbortController | null>(null)
  /** 첫 부분부터 막히면 저장된 자료가 없어, 앱이 열려 있는 동안만 여기에 적어 둔다. */
  const givenUp = useRef(new Set<string>())

  // 기록을 닫으면 하던 요청을 멈춘다. 문장은 이미 저장돼 있다.
  useEffect(
    () => () => {
      active.current?.abort()
      active.current = null
      setJob(null)
      setSelected(null)
      setChosenPart(null)
      setView(null)
      setFailures({})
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
      let part: string | null = null
      let reading = request?.kind === 'video' || request?.kind === 'part'
      let received = 0
      const show = (change: Partial<Job> = {}) => {
        if (active.current === controller) {
          setJob({ fileName, request, part, reading, received, retry: 0, error: null, ...change })
        }
      }

      const options = {
        apiKey,
        signal: controller.signal,
        onRetry: (retry: number) => show({ retry }),
        onText: (text: string) => {
          if (!reading) return
          const count = text.match(/"text"\s*:/g)?.length ?? 0
          if (count === received) return
          received = count
          show()
        },
      }
      const onPart = (no: string) => {
        part = no
        const parts = fileName ? findMaterial(store.notebook, fileName)?.parts : undefined
        reading = parts?.find((item) => item.no === no)?.status !== 'transcribed'
        received = 0
        setFailures(({ [`${fileName}/${no}`]: _old, ...rest }) => rest)
        show()
      }

      const input = request?.kind === 'video' ? request.input : null
      const videoKey = input ? `${input.videoId} ${input.from}-${input.to}` : ''

      show()
      try {
        if (fileName === null && givenUp.current.has(videoKey)) {
          throw new AiError('copyright', '저작권을 이유로 거듭 막힌 영상이에요.')
        }
        if (fileName === null && request?.kind === 'text') fileName = await saveText(store, request.text, today())
        if (fileName === null && request?.kind === 'video') {
          fileName = await saveVideo(store, request.input, today(), options)
        }
        if (fileName === null) return null
        const name = fileName
        const long = () => (findMaterial(store.notebook, name)?.parts.length ?? 0) > 1
        // 긴 영상은 첫 부분이 끝나면 바로 공부하므로, 다 끝나기 전에 연다 (V2).
        if (savedName === null && active.current === controller && long()) {
          setSelected(name)
          setChosenPart(null)
        }
        reading = false
        show()
        if (request?.kind === 'include') await includeInto(store, name, request.side, today(), options)
        else {
          if (request?.kind === 'part') {
            onPart(request.no)
            await readPart(store, name, request.no, options)
          }
          await processParts(store, name, today(), options, {
            onPart,
            onFailure: (no, error) => {
              if (active.current === controller) {
                setFailures((now) => ({ ...now, [`${name}/${no}`]: toJobError(error) }))
              }
            },
          })
        }
        if (active.current !== controller) return null
        setJob(null)
        // 기다리는 동안 다른 자료를 공부하고 있으면 바꾸지 않는다.
        if (!long()) {
          setSelected(name)
          setChosenPart(null)
          setPickError(null)
        }
        // 그사이 새로 쓴 글은 지우지 않는다.
        if (request?.kind === 'text') setDraft((now) => (now.trim() === request.text ? '' : now))
        if (request?.kind === 'video') changeVideo(EMPTY_VIDEO)
        // 긴 영상의 끊긴 대화는 그 부분의 단어 고르기 위에 알린다 (D6).
        return !long() && findMaterial(store.notebook, name)?.cuts?.length ? 'cuts' : 'pick'
      } catch (error) {
        if (isAbort(error)) return null
        const problem = toJobError(error)
        if (problem.kind === 'copyright') {
          const saved = fileName ? findMaterial(store.notebook, fileName) : undefined
          if (saved) problem.analyzed = analyzedMinutes(saved)
          else givenUp.current.add(videoKey)
        }
        show({ error: problem })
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

  const select = useCallback((fileName: string, item?: { id: string; part: string }) => {
    setSelected(fileName)
    setChosenPart(item?.part ?? null)
    setView(item ? { fileName, id: item.id } : null)
    setPickError(null)
  }, [])

  const notebook = opened?.notebook
  // 고른 자료가 없으면 가장 최근 자료를 연다.
  const fileName = notebook && findMaterial(notebook, selected) ? selected : (notebook?.materials[0]?.fileName ?? null)
  const material = notebook ? findMaterial(notebook, fileName) : undefined
  const part = material && (material.parts.find(({ no }) => no === chosenPart) ?? defaultPart(material))
  const partNo = part?.no ?? null

  const viewing = view?.fileName === fileName ? view.id : null
  const closeView = useCallback(() => setView(null), [])
  const selectPart = useCallback((no: string) => {
    setChosenPart(no)
    setView(null)
  }, [])

  const failureOf = useCallback((no: string) => failures[`${fileName}/${no}`] ?? null, [failures, fileName])
  const retryPart = useCallback(
    (no: string) => (fileName ? run({ kind: 'part', no }, fileName) : Promise.resolve(null)),
    [run, fileName],
  )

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
      setPickError(storageErrorText(error))
    }
  }, [])

  const stay = useCallback(() => {
    setSelected(fileName)
    setChosenPart(partNo)
  }, [fileName, partNo])

  const pick = useCallback(
    (id: string, choice: PickChoice) =>
      saving(() => {
        if (!store || !fileName) return
        stay()
        return savePick(store, fileName, id, choice, today())
      }),
    [saving, store, fileName, stay],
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
      part,
      selectPart,
      viewing,
      closeView,
      stay,
      failureOf,
      pickError,
      select,
      start,
      retryPart,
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
      part,
      selectPart,
      viewing,
      closeView,
      stay,
      failureOf,
      pickError,
      select,
      start,
      retryPart,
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
