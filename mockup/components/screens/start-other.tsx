'use client'

import { useState } from 'react'
import { Fish, staticFish } from '@/mockup/components/fish'
import { useMeme } from '@/mockup/components/meme-provider'
import { Notice } from '@/mockup/components/notice'
import { ScreenFrame } from '@/mockup/components/screen-frame'
import { Button } from '@/components/ui/button'
import { FOLDER_NAME } from '@/mockup/lib/mock-data'
import type { ScreenProps } from '@/mockup/lib/screens'

const APP_ADDRESS = 'https://앱이름.vercel.app'

export function StartReopen({ go }: ScreenProps) {
  const { meme } = useMeme()

  return (
    <ScreenFrame srTitle="다시 열기" narrow className="pt-12">
      <Notice
        fish={<Fish text={staticFish()} />}
        meme={meme('reopen')}
        actions={
          <>
            <Button type="button" onClick={() => go('1-1')}>
              이 폴더 다시 열기
            </Button>
            <Button type="button" variant="ghost" onClick={() => go('0-1')}>
              다른 폴더 고르기
            </Button>
          </>
        }
      >
        지난번 폴더: {FOLDER_NAME}. 기록을 이어 가려면 같은 폴더를 한 번 골라 주세요.
      </Notice>
    </ScreenFrame>
  )
}

export function StartUnsupported() {
  const { meme } = useMeme()
  const [copied, setCopied] = useState(false)

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(APP_ADDRESS)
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
            <span className="text-base font-medium">{APP_ADDRESS}</span>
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
