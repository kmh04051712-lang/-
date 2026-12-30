'use client'

import { useState } from 'react'
import { Bear } from '@/components/bear'
import { useNotebook } from '@/components/notebook-provider'
import { Notice } from '@/components/notice'
import { ScreenFrame } from '@/components/screen-frame'
import { Button } from '@/components/ui/button'
import { TITLES } from '@/lib/copy'

/** 로그인하기 전 */
export function StartSignIn() {
  const { startProblem, login } = useNotebook()
  const [leaving, setLeaving] = useState(false)

  const go = async () => {
    setLeaving(true)
    await login()
    setLeaving(false)
  }

  return (
    <ScreenFrame srTitle="로그인" narrow className="gap-8 pt-12">
      <div className="flex flex-col gap-1">
        <p className="text-[28px] leading-tight font-bold text-balance">영상과 글에서 만난 영어 표현을 내 것으로 만들어요.</p>
        <p className="text-xl">로그인하면 어느 기기에서든 이어서 공부할 수 있어요.</p>
      </div>
      <Notice
        icon={<Bear mood="hello" />}
        actions={
          <Button type="button" size="lg" disabled={leaving} onClick={() => void go()}>
            Google로 로그인
          </Button>
        }
      >
        {startProblem ? <p role="alert">{startProblem}</p> : '기록은 Google 계정마다 따로 저장돼요.'}
      </Notice>
    </ScreenFrame>
  )
}

/** 로그인은 했지만 내 계정이 아니거나, 기록을 읽지 못했다. */
export function StartBlocked() {
  const { start, startProblem, logout, restart } = useNotebook()
  const [error, setError] = useState<string | null>(null)
  const forbidden = start === 'forbidden'

  const leave = async () => {
    setError(null)
    try {
      await logout()
    } catch {
      setError('로그아웃하지 못했어요. 다시 해 주세요.')
    }
  }

  return (
    <ScreenFrame srTitle={forbidden ? '쓸 수 없는 계정' : '기록을 열지 못함'} narrow className="pt-12">
      <Notice
        icon={<Bear mood="trouble" />}
        title={forbidden ? TITLES.forbidden : TITLES.notOpened}
        actions={
          <>
            {forbidden ? null : (
              <Button type="button" onClick={() => void restart()}>
                다시 시도
              </Button>
            )}
            <Button type="button" variant={forbidden ? 'default' : 'ghost'} onClick={() => void leave()}>
              다른 계정으로 로그인
            </Button>
          </>
        }
      >
        <p role="alert">{error ?? startProblem ?? '이 앱을 쓰도록 허용된 계정이 아니에요. 허용된 Google 계정으로 다시 로그인해 주세요.'}</p>
      </Notice>
    </ScreenFrame>
  )
}
