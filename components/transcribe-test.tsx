'use client'

import { useEffect, useId, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { LinkField } from '@/components/link-field'
import { PrivacyNote } from '@/components/privacy-note'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { AiError, type AiErrorKind } from '@/lib/ai/errors'
import { MAX_RETRIES, MODELS, type ModelId } from '@/lib/ai/gemini'
import { transcribe } from '@/lib/ai/transcribe'
import {
  allSentences,
  countOddTimes,
  detectTimeBase,
  parseTranscript,
  pickEvenly,
  toVideoTime,
  type TimeBase,
  type TranscriptSentence,
} from '@/lib/domain/transcript'
import {
  countMarks,
  MAX_BAD_SPLITS,
  PASS_COUNT,
  readTrial,
  SAMPLE_SIZE,
  type Trial,
  type TrialMark,
} from '@/lib/domain/trial'
import { parseVideoId, videoUrl } from '@/lib/domain/youtube'
import { formatTime, parseTime } from '@/lib/time'
import { cn } from '@/lib/utils'

const ERROR_TEXT: Record<AiErrorKind, string> = {
  busy: '요청이 몰려 2번 다시 해도 안 됐어요. 잠시 뒤에 다시 해 주세요.',
  quota: '오늘 쓸 수 있는 요청을 다 썼어요. 한국 시간 오후 5시(미국 서머타임에는 오후 4시)에 다시 채워져요. 다른 모델을 골라 보세요.',
  key: 'API 키가 맞지 않아요. 키를 확인하고 다시 넣어 주세요.',
  video: '영상을 읽을 수 없어요. 공개 영상인지 확인해 주세요.',
  range: '이 구간에는 영상이 없어요. 영상 길이를 확인해 주세요.',
  silent: '이 구간에서 영어 말소리를 찾지 못했어요. 구간을 바꿔 주세요.',
  skipped: '받아쓰면서 중간을 건너뛰어서 쓰지 않았어요. 다시 해 주세요.',
  nothingLeft: '끊긴 대화를 빼니 남는 내용이 없어요. 구간을 조금 더 길게 잡아 주세요.',
  copyright: '구글이 답을 막았어요. 다시 해 보거나 구간을 바꿔 주세요.',
  blocked: '구글이 답을 막아서 이 영상은 처리할 수 없어요. 구간을 바꾸거나 다른 영상을 넣어 주세요.',
  offline: '구글에 연결하지 못했어요. 인터넷 연결을 확인하고 다시 해 주세요.',
  truncated: '답이 중간에 잘려서 쓰지 않았어요. 다시 하거나 구간을 줄여 주세요.',
  format: '답이 약속한 형식이 아니라서 쓰지 않았어요. 다시 해 주세요.',
  unknown: '알 수 없는 이유로 실패했어요. 아래 내용을 확인해 주세요.',
}

const MAX_RANGE = 12 * 60

type Status =
  | { kind: 'idle' }
  | { kind: 'running'; startedAt: number; received: number; retry: number }
  | { kind: 'failed'; message: string; detail: string; raw?: string }

function rangeProblem(from: number | null, to: number | null): string | null {
  if (from === null || to === null) return '시간은 3:00처럼 분:초로 적어 주세요.'
  if (to <= from) return '끝이 시작보다 늦어야 해요.'
  if (to - from > MAX_RANGE) return '이 시험에서는 12분까지만 읽어요.'
  return null
}

function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }))
  const link = document.createElement('a')
  link.href = url
  link.download = name
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function TranscribeTest() {
  const [apiKey, setApiKey] = useState('')
  const [link, setLink] = useState('')
  const [from, setFrom] = useState('3:00')
  const [to, setTo] = useState('13:00')
  const [model, setModel] = useState<ModelId>(MODELS[0])
  const [status, setStatus] = useState<Status>({ kind: 'idle' })
  const [trial, setTrial] = useState<Trial | null>(null)
  const [unsaved, setUnsaved] = useState(false)
  const [fileError, setFileError] = useState<string | null>(null)
  const controller = useRef<AbortController | null>(null)
  const ids = { key: useId(), from: useId(), to: useId(), model: useId(), file: useId() }

  const running = status.kind === 'running'
  const videoId = parseVideoId(link)
  const range = { from: parseTime(from), to: parseTime(to) }
  const problem =
    rangeProblem(range.from, range.to) ??
    (link.trim() && !videoId ? '유튜브 영상 링크가 아니에요.' : null)
  const missing = [!apiKey.trim() && 'API 키', !link.trim() && '유튜브 링크'].filter(Boolean).join(', ')

  useEffect(() => () => controller.current?.abort(), [])
  useEffect(() => {
    if (!unsaved) return
    const warn = (event: BeforeUnloadEvent) => event.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [unsaved])

  const confirmReplace = () =>
    !unsaved || window.confirm('저장하지 않은 시험 결과가 있어요. 버리고 계속할까요?')

  const run = async (event: FormEvent) => {
    event.preventDefault()
    if (running || problem || missing || !videoId || range.from === null || range.to === null) return
    if (!confirmReplace()) return
    const input = { model, videoId, from: range.from, to: range.to }
    const abort = new AbortController()
    controller.current = abort
    const startedAt = Date.now()
    setTrial(null)
    setUnsaved(false)
    setStatus({ kind: 'running', startedAt, received: 0, retry: 0 })
    const update = (patch: { received?: number; retry?: number }) =>
      setStatus((now) => (now.kind === 'running' ? { ...now, ...patch } : now))

    try {
      const { text, usage } = await transcribe(input, {
        apiKey: apiKey.trim(),
        signal: abort.signal,
        onText: (soFar) => update({ received: soFar.match(/"text"\s*:/g)?.length ?? 0 }),
        onRetry: (retry) => update({ retry, received: 0 }),
      })
      const parsed = parseTranscript(text)
      if (!parsed.ok) {
        setStatus({ kind: 'failed', message: ERROR_TEXT.format, detail: parsed.reason, raw: text })
        return
      }
      setTrial({
        version: 1,
        model,
        videoId,
        range: { from: input.from, to: input.to },
        requestedAt: new Date(startedAt).toISOString(),
        elapsedMs: Date.now() - startedAt,
        usage,
        text,
        marks: {},
        badSplits: [],
      })
      setUnsaved(true)
      setStatus({ kind: 'idle' })
    } catch (error) {
      if (abort.signal.aborted) setStatus({ kind: 'idle' })
      else if (error instanceof AiError) {
        setStatus({ kind: 'failed', message: ERROR_TEXT[error.kind], detail: error.detail })
      } else setStatus({ kind: 'failed', message: ERROR_TEXT.unknown, detail: String(error) })
    }
  }

  const open = async (file: File | undefined) => {
    if (!file || !confirmReplace()) return
    const result = readTrial(await file.text())
    if (!result.ok) {
      setFileError(result.reason)
      return
    }
    setFileError(null)
    setStatus({ kind: 'idle' })
    setTrial(result.trial)
    setUnsaved(false)
  }

  const save = () => {
    if (!trial) return
    const stamp = trial.requestedAt.replace(/[:.]/g, '-').slice(0, 19)
    download(`transcribe_${trial.videoId}_${trial.model}_${stamp}.json`, JSON.stringify(trial, null, 2))
    setUnsaved(false)
  }

  return (
    <main className="mx-auto flex w-full max-w-[880px] flex-col gap-4 px-6 pt-8 pb-32">
      <h1 className="text-[28px] font-semibold">받아쓰기 시험</h1>
      <p className="text-muted-foreground">
        Gemini가 영상을 믿을 만하게 받아쓰는지 보는 화면이에요. 키는 저장하지 않으니 새로고침하면 다시 넣어야 해요.
      </p>

      <form onSubmit={run} className="flex flex-col gap-4 rounded-xl border bg-card p-6">
        <div className="flex flex-col gap-2">
          <label htmlFor={ids.key} className="font-medium">
            Gemini API 키
          </label>
          <Input
            id={ids.key}
            type="password"
            autoComplete="off"
            spellCheck={false}
            value={apiKey}
            onChange={(event) => setApiKey(event.target.value)}
          />
        </div>
        <LinkField value={link} onChange={setLink} />
        <div className="flex flex-wrap gap-4">
          <div className="flex w-32 flex-col gap-2">
            <label htmlFor={ids.from} className="font-medium">
              시작
            </label>
            <Input id={ids.from} value={from} onChange={(event) => setFrom(event.target.value)} />
          </div>
          <div className="flex w-32 flex-col gap-2">
            <label htmlFor={ids.to} className="font-medium">
              끝
            </label>
            <Input id={ids.to} value={to} onChange={(event) => setTo(event.target.value)} />
          </div>
          <div className="flex min-w-60 flex-1 flex-col gap-2">
            <label htmlFor={ids.model} className="font-medium">
              모델
            </label>
            <select
              id={ids.model}
              value={model}
              onChange={(event) => setModel(event.target.value as ModelId)}
              className="h-11 rounded-lg border border-input bg-card px-3"
            >
              {MODELS.map((name) => (
                <option key={name}>{name}</option>
              ))}
            </select>
          </div>
        </div>
        <p className="text-sm text-muted-foreground">
          시간의 기준을 확인하려면 시작을 0:00이 아닌 곳으로 두세요.
        </p>
        <PrivacyNote />
        <div className="flex flex-wrap items-center gap-4">
          <Button type="submit" disabled={running || !!problem || !!missing}>
            받아쓰기 (AI 요청 1번)
          </Button>
          {running ? (
            <Button type="button" variant="outline" onClick={() => controller.current?.abort()}>
              취소
            </Button>
          ) : null}
          {problem ? <span>{problem}</span> : missing ? <span>비어 있는 칸: {missing}</span> : null}
        </div>
      </form>

      <div className="flex flex-wrap items-center gap-4 rounded-xl border bg-card p-6">
        <label htmlFor={ids.file} className="font-medium">
          저장한 시험 열기 (AI 요청 0번)
        </label>
        <input
          id={ids.file}
          type="file"
          accept=".json,application/json"
          disabled={running}
          onChange={(event) => {
            void open(event.target.files?.[0])
            event.target.value = ''
          }}
        />
        {fileError ? <p role="alert">{fileError}</p> : null}
      </div>

      {status.kind === 'running' ? <Running {...status} /> : null}
      {status.kind === 'failed' ? (
        <div role="alert" className="flex flex-col gap-2 rounded-xl border bg-state-form p-6">
          <p className="font-medium">{status.message}</p>
          <p className="text-sm break-words text-muted-foreground">{status.detail}</p>
          {status.raw ? (
            <details>
              <summary className="cursor-pointer">AI의 답 그대로 보기</summary>
              <pre className="mt-2 max-h-80 overflow-auto text-sm whitespace-pre-wrap">{status.raw}</pre>
            </details>
          ) : null}
        </div>
      ) : null}

      {trial ? (
        <Result
          key={trial.requestedAt}
          trial={trial}
          unsaved={unsaved}
          onSave={save}
          onChange={(next) => {
            setTrial(next)
            setUnsaved(true)
          }}
        />
      ) : null}
    </main>
  )
}

function Running({ startedAt, received, retry }: { startedAt: number; received: number; retry: number }) {
  const [now, setNow] = useState(startedAt)
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [])

  return (
    <div className="rounded-xl border bg-card p-6">
      <p role="status" className="font-medium">
        {retry > 0 ? `요청이 몰려 다시 시도하는 중 (${retry}/${MAX_RETRIES})` : '영상을 받아쓰는 중'}
      </p>
      <p className="text-muted-foreground tabular-nums">
        {formatTime((now - startedAt) / 1000)} 지남, 받은 문장 {received}개
      </p>
    </div>
  )
}

interface ResultProps {
  trial: Trial
  unsaved: boolean
  onSave: () => void
  onChange: (trial: Trial) => void
}

function Result({ trial, unsaved, onSave, onChange }: ResultProps) {
  const [scene, setScene] = useState<{ seconds: number; count: number } | null>(null)
  const [sampleOnly, setSampleOnly] = useState(true)
  const baseId = useId()

  const transcript = useMemo(() => {
    const parsed = parseTranscript(trial.text)
    return parsed.ok ? parsed.transcript : { dialogues: [] }
  }, [trial.text])
  const sentences = useMemo(() => allSentences(transcript), [transcript])
  const sampleIds = useMemo(() => pickEvenly(sentences, SAMPLE_SIZE).map(({ id }) => id), [sentences])
  const guessed = useMemo(
    () => detectTimeBase(sentences.map(({ time }) => time), trial.range),
    [sentences, trial.range],
  )

  const base: TimeBase = trial.base ?? guessed ?? 'original'
  const at = (sentence: TranscriptSentence) => toVideoTime(sentence.time, base, trial.range)
  const odd = countOddTimes(sentences.map(at), trial.range)
  const text = countMarks(trial.marks, sampleIds, 'text')
  const time = countMarks(trial.marks, sampleIds, 'time')
  const unclear = sentences.filter(({ clear }) => !clear).length

  const mark = (id: number, key: keyof TrialMark, value: boolean) => {
    const current = trial.marks[id] ?? {}
    const next = { ...current, [key]: current[key] === value ? undefined : value }
    onChange({ ...trial, marks: { ...trial.marks, [id]: next } })
  }
  const toggleSplit = (index: number) =>
    onChange({
      ...trial,
      badSplits: trial.badSplits.includes(index)
        ? trial.badSplits.filter((item) => item !== index)
        : [...trial.badSplits, index],
    })
  const play = (seconds: number) => setScene((now) => ({ seconds, count: (now?.count ?? 0) + 1 }))

  return (
    <>
      <section aria-label="요약" className="flex flex-col gap-4 rounded-xl border bg-card p-6">
        <dl className="grid grid-cols-2 gap-x-6 gap-y-2 sm:grid-cols-4">
          <Fact name="걸린 시간" value={`${(trial.elapsedMs / 1000).toFixed(1)}초`} />
          <Fact name="문장" value={`${sentences.length}개`} />
          <Fact name="잘 안 들린 문장" value={`${unclear}개`} />
          <Fact name="대화" value={`${transcript.dialogues.length}개`} />
          <Fact name="구간" value={`${formatTime(trial.range.from)}-${formatTime(trial.range.to)}`} />
          <Fact name="구간 밖 시간" value={`${odd.outside}개`} />
          <Fact name="거꾸로 간 시간" value={`${odd.backward}개`} />
          <Fact
            name="토큰 (넣음/받음)"
            value={`${trial.usage.total_input_tokens ?? '?'} / ${trial.usage.total_output_tokens ?? '?'}`}
          />
        </dl>
        <p className="text-sm text-muted-foreground">{trial.model}</p>
        <div className="flex flex-wrap items-center gap-3">
          <label htmlFor={baseId} className="font-medium">
            AI가 답한 시간의 기준
          </label>
          <select
            id={baseId}
            value={base}
            onChange={(event) => onChange({ ...trial, base: event.target.value as TimeBase })}
            className="h-11 rounded-lg border border-input bg-card px-3"
          >
            <option value="original">원본 영상</option>
            <option value="clip">잘라 낸 구간 (처음이 0:00)</option>
          </select>
          <span className="text-muted-foreground">
            {trial.base
              ? '직접 고름'
              : trial.range.from === 0
                ? '0:00부터 읽어서 두 기준이 같아요'
                : guessed
                  ? '답한 시간들로 짐작함'
                  : '짐작할 수 없어요. 장면을 눌러 보고 골라 주세요'}
          </span>
        </div>
      </section>

      <section aria-label="판정" className="flex flex-col gap-3 rounded-xl border bg-card p-6">
        <h2 className="text-xl font-semibold">통과 기준</h2>
        <Verdict
          name={`받아쓰기: 뜻이 바뀌는 오류 없음 ${PASS_COUNT}개 이상`}
          value={`${text.good}/${sampleIds.length} (확인 ${text.checked}개)`}
          state={judge(text, sampleIds.length)}
        />
        <Verdict
          name={`영상 시간: 앞뒤 3초 안 ${PASS_COUNT}개 이상`}
          value={`${time.good}/${sampleIds.length} (확인 ${time.checked}개)`}
          state={judge(time, sampleIds.length)}
        />
        <Verdict
          name={`주제 구분: 대화 중간에서 나뉜 곳 ${MAX_BAD_SPLITS}곳 이하`}
          value={`${trial.badSplits.length}곳`}
          state={trial.badSplits.length > MAX_BAD_SPLITS ? '통과 못함' : '직접 확인'}
        />
        <div className="flex flex-wrap items-center gap-4">
          <Button onClick={onSave}>시험 결과 저장</Button>
          <span className="text-muted-foreground">
            {unsaved ? '아직 저장하지 않았어요.' : '저장됨.'} 파일에 API 키는 들어가지 않아요.
          </span>
        </div>
      </section>

      <div className="sticky top-0 z-10 flex flex-col gap-3 border-b bg-background py-3">
        {scene ? (
          <iframe
            key={scene.count}
            title="영상 확인"
            src={`https://www.youtube-nocookie.com/embed/${trial.videoId}?start=${Math.floor(scene.seconds)}&autoplay=1`}
            allow="autoplay; encrypted-media; picture-in-picture"
            className="aspect-video w-full max-w-[400px] rounded-lg border"
          />
        ) : (
          <p className="text-muted-foreground">시간을 누르면 여기에서 그 장면이 나와요.</p>
        )}
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={sampleOnly} onChange={(event) => setSampleOnly(event.target.checked)} />
          확인할 {sampleIds.length}문장만 보기 (처음부터 끝까지 고르게 고름)
        </label>
      </div>

      {transcript.dialogues.map((dialogue, index) => {
        const shown = sampleOnly
          ? dialogue.sentences.filter(({ id }) => sampleIds.includes(id))
          : dialogue.sentences
        const first = dialogue.sentences[0]
        return (
          <section key={index} className="flex flex-col gap-3 rounded-xl border bg-card p-6">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <h2 className="text-xl font-semibold">
                {index + 1}. {dialogue.topic}
              </h2>
              <SceneButton seconds={at(first)} onPlay={play} label="대화가 시작하는 장면" />
              {index > 0 ? (
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={trial.badSplits.includes(index)}
                    onChange={() => toggleSplit(index)}
                  />
                  대화 중간에서 나뉨
                </label>
              ) : null}
            </div>
            <ul className="flex flex-col gap-4">
              {shown.map((sentence) => (
                <li key={sentence.id} className="flex flex-col gap-2 border-t pt-3">
                  <div className="flex items-baseline gap-3">
                    <SceneButton seconds={at(sentence)} onPlay={play} label={`문장 ${sentence.id}의 장면`} />
                    <p lang="en" className="min-w-0 text-xl break-words">
                      {sentence.text}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm">
                    {!sentence.clear ? <span className="rounded bg-state-form px-2 py-0.5">잘 안 들림</span> : null}
                    <a
                      href={videoUrl(trial.videoId, at(sentence))}
                      target="_blank"
                      rel="noreferrer"
                      className="text-primary underline underline-offset-4"
                    >
                      유튜브에서 열기
                    </a>
                    {sampleIds.includes(sentence.id) ? (
                      <>
                        <MarkButtons
                          name="받아쓰기"
                          value={trial.marks[sentence.id]?.text}
                          yes="뜻이 맞음"
                          no="뜻이 바뀜"
                          onPick={(value) => mark(sentence.id, 'text', value)}
                        />
                        <MarkButtons
                          name="시간"
                          value={trial.marks[sentence.id]?.time}
                          yes="3초 안"
                          no="3초 넘음"
                          onPick={(value) => mark(sentence.id, 'time', value)}
                        />
                      </>
                    ) : null}
                  </div>
                </li>
              ))}
            </ul>
          </section>
        )
      })}
    </>
  )
}

type Judgement = '통과' | '통과 못함' | '확인 중' | '문장이 모자람'

function judge({ good, checked }: { good: number; checked: number }, total: number): Judgement {
  if (total < SAMPLE_SIZE) return '문장이 모자람'
  if (good >= PASS_COUNT) return '통과'
  return checked - good > total - PASS_COUNT ? '통과 못함' : '확인 중'
}

function Fact({ name, value }: { name: string; value: ReactNode }) {
  return (
    <div>
      <dt className="text-sm text-muted-foreground">{name}</dt>
      <dd className="font-medium tabular-nums">{value}</dd>
    </div>
  )
}

function Verdict({ name, value, state }: { name: string; value: string; state: Judgement | '직접 확인' }) {
  return (
    <p className="flex flex-wrap items-center gap-x-4 gap-y-1">
      <span>{name}</span>
      <span className="font-medium tabular-nums">{value}</span>
      <span
        className={cn(
          'rounded border px-2 py-0.5 text-sm',
          state === '통과' && 'bg-state-correct',
          state === '통과 못함' && 'bg-state-form',
        )}
      >
        {state}
      </span>
    </p>
  )
}

function SceneButton({ seconds, label, onPlay }: { seconds: number; label: string; onPlay: (seconds: number) => void }) {
  return (
    <Button
      variant="link"
      className="tabular-nums"
      aria-label={`${formatTime(seconds)} ${label} 보기`}
      onClick={() => onPlay(seconds)}
    >
      {formatTime(seconds)}
    </Button>
  )
}

interface MarkButtonsProps {
  name: string
  value: boolean | undefined
  yes: string
  no: string
  onPick: (value: boolean) => void
}

function MarkButtons({ name, value, yes, no, onPick }: MarkButtonsProps) {
  return (
    <span role="group" aria-label={name} className="flex gap-2">
      {[true, false].map((option) => (
        <Button
          key={String(option)}
          size="sm"
          variant="outline"
          aria-pressed={value === option}
          className={cn(value === option && 'border-2 border-primary bg-accent')}
          onClick={() => onPick(option)}
        >
          {option ? yes : no}
        </Button>
      ))}
    </span>
  )
}
