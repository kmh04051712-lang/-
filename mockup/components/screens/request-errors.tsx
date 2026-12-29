'use client'

import type { ReactNode } from 'react'
import { Fish, FishBubbles, staticFish } from '@/mockup/components/fish'
import { LinkField } from '@/mockup/components/link-field'
import { useMeme } from '@/mockup/components/meme-provider'
import { Notice } from '@/mockup/components/notice'
import { ScreenFrame } from '@/mockup/components/screen-frame'
import { Button } from '@/components/ui/button'
import { SAMPLE_VIDEO_URL } from '@/mockup/lib/mock-data'
import type { MemeKey } from '@/mockup/lib/meme-copy'
import type { ScreenProps } from '@/mockup/lib/screens'

interface ErrorCase {
  id: string
  fish: ReactNode
  memeKey?: MemeKey
  text: string
  actions?: { label: string; target: 'settings' | '1-2' | '1-1' | '1-3' | '2-1'; quiet?: boolean }[]
}

const CASES: ErrorCase[] = [
  {
    id: 'retry',
    fish: <FishBubbles text={staticFish()} bubbles={['.', 'o']} />,
    memeKey: 'reading',
    text: '요청이 잠시 몰려서 기다리고 있어요. 다시 시도 1/2',
  },
  {
    id: 'limit',
    fish: <Fish text="><(((-> zZ" />,
    memeKey: 'rateLimited',
    text: '오늘 쓸 수 있는 요청을 다 썼어요. 오후 5시에 풀려요.',
    actions: [{ label: '다른 모델 고르기', target: 'settings' }],
  },
  {
    id: 'private',
    fish: <Fish text={staticFish('x')} />,
    memeKey: 'noInvite',
    text: '공개 영상만 읽을 수 있어요.',
    actions: [{ label: '다른 링크 넣기', target: '1-2' }],
  },
  {
    id: 'key',
    fish: <Fish text={staticFish('x')} />,
    text: 'API 키가 맞지 않아요. 키를 확인해 주세요.',
    actions: [{ label: '키 다시 입력하기', target: 'settings' }],
  },
  {
    id: 'rejected',
    fish: <Fish text={staticFish('x')} />,
    memeKey: 'rejected',
    text: '이 자료는 처리할 수 없어요.',
    actions: [
      { label: '구간 바꾸기', target: '1-2' },
      { label: '다른 자료 넣기', target: '1-1', quiet: true },
    ],
  },
  {
    id: 'offline',
    fish: <Fish text={staticFish('x')} />,
    memeKey: 'offline',
    text: '인터넷 연결을 확인해 주세요.',
    actions: [{ label: '다시 시도', target: '1-3' }],
  },
  {
    id: 'half',
    fish: <Fish text="><(((^> x" />,
    memeKey: 'halfDone',
    text: '받아쓴 문장은 저장돼 있고, 표현 고르기만 실패했어요. 영상은 다시 안 읽어요.',
    actions: [{ label: '표현 다시 고르기', target: '2-1' }],
  },
]

export function RequestErrors({ go, openSettings }: ScreenProps) {
  const { meme } = useMeme()

  return (
    <ScreenFrame srTitle="넣기: 요청 실패" className="gap-8">
      {CASES.map((item) => (
        <section key={item.id} className="flex flex-col gap-3">
          <LinkField value={SAMPLE_VIDEO_URL} readOnly />
          <Notice
            fish={item.fish}
            meme={item.memeKey ? meme(item.memeKey) : null}
            actions={
              item.actions?.map((action, index) => (
                <Button
                  key={action.label}
                  type="button"
                  variant={index === 0 ? 'default' : 'outline'}
                  onClick={() => (action.target === 'settings' ? openSettings() : go(action.target))}
                >
                  {action.label}
                </Button>
              ))
            }
          >
            {item.text}
          </Notice>
        </section>
      ))}
    </ScreenFrame>
  )
}
