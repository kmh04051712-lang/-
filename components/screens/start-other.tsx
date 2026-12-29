'use client'

import { useState } from 'react'
import { Fish, staticFish } from '@/components/fish'
import { useMeme } from '@/components/meme-provider'
import { brokenSettings, folderErrorText, useNotebook } from '@/components/notebook-provider'
import { Notice } from '@/components/notice'
import { ScreenFrame } from '@/components/screen-frame'
import { Button } from '@/components/ui/button'
import type { ScreenProps } from '@/lib/screens'

export function StartReopen({ go }: ScreenProps) {
  const { meme } = useMeme()
  const { lastFolderName, apiKey, choose, open } = useNotebook()
  const [error, setError] = useState<string | null>(null)
  const [emptyFolder, setEmptyFolder] = useState<string | null>(null)

  const reopen = async () => {
    setError(null)
    setEmptyFolder(null)
    try {
      const chosen = await choose()
      if (!chosen) return
      const broken = brokenSettings(chosen)
      const { settings, exists } = chosen.notebook
      if (broken) setError(broken)
      else if (!exists) setEmptyFolder(chosen.folder.name)
      else if (!settings) go('0-1')
      else {
        await open(chosen, apiKey, settings)
        go('1-1')
      }
    } catch (caught) {
      setError(folderErrorText(caught))
    }
  }

  if (emptyFolder !== null) {
    return (
      <ScreenFrame srTitle="다시 열기" narrow className="pt-12">
        <Notice
          fish={<Fish text={staticFish('?')} />}
          actions={
            <>
              <Button type="button" onClick={reopen}>
                폴더 다시 고르기
              </Button>
              <Button type="button" variant="ghost" onClick={() => go('0-1')}>
                여기서 새로 시작하기
              </Button>
            </>
          }
        >
          {emptyFolder} 폴더에는 표현노트의 파일이 없어요. 여기서 새로 시작할까요?
        </Notice>
      </ScreenFrame>
    )
  }

  return (
    <ScreenFrame srTitle="다시 열기" narrow className="pt-12">
      <Notice
        fish={<Fish text={staticFish()} />}
        meme={meme('reopen')}
        actions={
          <>
            <Button type="button" onClick={reopen}>
              이 폴더 다시 열기
            </Button>
            <Button type="button" variant="ghost" onClick={reopen}>
              다른 폴더 고르기
            </Button>
          </>
        }
      >
        지난번 폴더: {lastFolderName}. 기록을 이어 가려면 같은 폴더를 한 번 골라 주세요.
      </Notice>
      {error ? (
        <p role="alert" className="rounded-xl border bg-state-form p-6">
          {error}
        </p>
      ) : null}
    </ScreenFrame>
  )
}

export function StartUnsupported() {
  const { meme } = useMeme()
  const [copied, setCopied] = useState(false)
  const address = window.location.origin

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(address)
    } catch {
      return
    }
    setCopied(true)
  }

  return (
    <ScreenFrame srTitle="지원하지 않는 브라우저" narrow className="pt-12">
      <Notice
        fish={<Fish text={staticFish('x')} />}
        meme={meme('unsupported')}
        actions={
          <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
            <span className="text-base font-medium">{address}</span>
            <Button type="button" variant="outline" onClick={copy}>
              {copied ? '복사했어요' : '주소 복사'}
            </Button>
          </div>
        }
      >
        이 브라우저는 폴더에 저장하는 기능이 없어요. Chrome이나 Edge에서 같은 주소를 열어 주세요.
      </Notice>
    </ScreenFrame>
  )
}
