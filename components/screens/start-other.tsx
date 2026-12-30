'use client'

import { useId, useState, type FormEvent } from 'react'
import { Bear } from '@/components/bear'
import { useNotebook } from '@/components/notebook-provider'
import { Notice } from '@/components/notice'
import { ScreenFrame } from '@/components/screen-frame'
import { Segmented } from '@/components/segmented'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { AccountError, logIn, signUp, type AccountProblem } from '@/lib/account'
import { cleanLoginId, LOGIN_ID_RULE } from '@/lib/account-id'
import { TITLES } from '@/lib/copy'

const PROBLEMS: Record<AccountProblem, string> = {
  'bad-id': `아이디는 ${LOGIN_ID_RULE}만 쓸 수 있어요.`,
  'unknown-id': '없는 아이디예요. 아이디를 확인하거나 회원가입해 주세요.',
  taken: '이미 있는 아이디예요. 다른 아이디를 넣거나 로그인해 주세요.',
  'too-many': '오늘은 여기서 아이디를 더 만들 수 없어요. 내일 다시 해 주세요.',
  region: '이 지역에서는 아직 가입할 수 없어요.',
  offline: '연결하지 못했어요. 인터넷 연결을 확인하고 다시 해 주세요.',
  server: '문제가 생겼어요. 잠시 뒤에 다시 해 주세요.',
}

type Mode = 'login' | 'signup'
const MODES: { value: Mode; label: string }[] = [
  { value: 'login', label: '로그인' },
  { value: 'signup', label: '회원가입' },
]

/** 로그인하기 전. 비밀번호 없이 아이디만 쓴다 (D47). */
export function StartSignIn() {
  const uid = useId()
  const { restart } = useNotebook()
  const [mode, setMode] = useState<Mode>('login')
  const [loginId, setLoginId] = useState('')
  const [adult, setAdult] = useState(false)
  const [sending, setSending] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const joining = mode === 'signup'

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (sending) return
    if (!cleanLoginId(loginId)) return setProblem(PROBLEMS['bad-id'])
    setSending(true)
    setProblem(null)
    try {
      await (joining ? signUp(loginId, adult) : logIn(loginId))
      await restart()
    } catch (error) {
      setProblem(PROBLEMS[error instanceof AccountError ? error.kind : 'server'])
      setSending(false)
    }
  }

  return (
    <ScreenFrame srTitle={joining ? '회원가입' : '로그인'} narrow className="gap-8 pt-12">
      <div className="flex flex-col gap-1">
        <p className="text-[28px] leading-tight font-bold text-balance">영상과 글에서 만난 영어 표현을 내 것으로 만들어요.</p>
        <p className="text-xl">아이디만 있으면 어느 기기에서든 이어서 공부할 수 있어요.</p>
      </div>
      <form onSubmit={(event) => void submit(event)} className="flex flex-col gap-4 rounded-xl border bg-card p-6">
        <Segmented
          label="로그인 또는 회원가입"
          value={mode}
          options={MODES}
          onChange={(next) => {
            setMode(next)
            setProblem(null)
          }}
        />
        <div className="flex flex-col gap-2">
          <label htmlFor={`${uid}-id`} className="text-base font-bold">
            아이디
          </label>
          <Input
            id={`${uid}-id`}
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            value={loginId}
            aria-describedby={joining ? `${uid}-rule` : undefined}
            onChange={(event) => {
              setLoginId(event.target.value)
              setProblem(null)
            }}
          />
          {joining ? (
            <p id={`${uid}-rule`} className="text-base text-muted-foreground">
              {LOGIN_ID_RULE}. 비밀번호가 없어서 아이디를 아는 사람은 이 기록을 보고 고칠 수 있어요.
            </p>
          ) : null}
        </div>
        {joining ? (
          <label className="flex items-center gap-3 text-base">
            <input type="checkbox" checked={adult} onChange={(event) => setAdult(event.target.checked)} className="size-5 accent-primary" />
            만 18세 이상이에요.
          </label>
        ) : null}
        {problem ? <p role="alert">{problem}</p> : null}
        <Button type="submit" size="lg" className="self-start" disabled={sending || !loginId.trim() || (joining && !adult)}>
          {joining ? '가입하고 시작하기' : '로그인'}
        </Button>
      </form>
    </ScreenFrame>
  )
}

/** 기록을 읽지 못했다. */
export function StartBlocked() {
  const { startProblem, logout, restart } = useNotebook()
  const [error, setError] = useState<string | null>(null)

  const leave = async () => {
    setError(null)
    try {
      await logout()
    } catch {
      setError('로그아웃하지 못했어요. 다시 해 주세요.')
    }
  }

  return (
    <ScreenFrame srTitle="기록을 열지 못함" narrow className="pt-12">
      <Notice
        icon={<Bear mood="trouble" />}
        title={TITLES.notOpened}
        actions={
          <>
            <Button type="button" onClick={() => void restart()}>
              다시 시도
            </Button>
            <Button type="button" variant="ghost" onClick={() => void leave()}>
              다른 아이디로 로그인
            </Button>
          </>
        }
      >
        <p role="alert">{error ?? startProblem}</p>
      </Notice>
    </ScreenFrame>
  )
}
