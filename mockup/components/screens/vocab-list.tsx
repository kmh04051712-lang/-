'use client'

import { Fragment, useState } from 'react'
import { FilesHeader } from '@/mockup/components/files-header'
import { Highlighted } from '@/mockup/components/highlighted'
import { ScreenFrame } from '@/mockup/components/screen-frame'
import { Segmented } from '@/mockup/components/segmented'
import { TimeLink } from '@/mockup/components/time-link'
import { Button } from '@/components/ui/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { TODAY, VOCAB, type VocabItem, type VocabState } from '@/mockup/lib/mock-data'
import type { ScreenProps } from '@/mockup/lib/screens'

type Filter = 'all' | VocabState

const FILTERS: { value: Filter; label: string }[] = [
  { value: 'all', label: '전체' },
  { value: 'learning', label: '배우는 중' },
  { value: 'known', label: '이미 앎' },
]

const STATES: { value: VocabState; label: string }[] = [
  { value: 'learning', label: '배우는 중' },
  { value: 'known', label: '이미 앎' },
]

export function VocabList({ go }: ScreenProps) {
  const [items, setItems] = useState<VocabItem[]>(VOCAB)
  const [filter, setFilter] = useState<Filter>('all')
  const [open, setOpen] = useState<string[]>(['v3'])

  const visible = items.filter((item) => filter === 'all' || item.state === filter)

  const changeState = (id: string, state: VocabState) => {
    setItems((current) =>
      current.map((item) => {
        if (item.id !== id) return item
        const wasKnown = item.state === 'known'
        return {
          ...item,
          state,
          learnedAt: state === 'learning' && wasKnown ? TODAY : item.learnedAt,
        }
      }),
    )
  }

  const toggle = (id: string) =>
    setOpen((current) => (current.includes(id) ? current.filter((value) => value !== id) : [...current, id]))

  return (
    <ScreenFrame srTitle="내 파일: 단어장">
      <FilesHeader active="vocab" go={go} />
      <Segmented label="단어 거르기" value={filter} options={FILTERS} onChange={setFilter} className="self-start" />

      <div className="rounded-xl border bg-card px-3 py-2">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>표현</TableHead>
              <TableHead>뜻</TableHead>
              <TableHead>상태</TableHead>
              <TableHead>배운 날</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {visible.map((item) => {
              const expanded = open.includes(item.id)
              return (
                <Fragment key={item.id}>
                  <TableRow onClick={() => toggle(item.id)} className="cursor-pointer hover:bg-accent">
                    <TableCell>
                      <button
                        type="button"
                        aria-expanded={expanded}
                        onClick={(event) => {
                          event.stopPropagation()
                          toggle(item.id)
                        }}
                        className="text-left text-xl font-bold"
                      >
                        {item.phrase}
                      </button>
                    </TableCell>
                    <TableCell>{item.meaning}</TableCell>
                    <TableCell onClick={(event) => event.stopPropagation()}>
                      <Segmented
                        label={`${item.phrase} ${item.meaning} 상태`}
                        size="sm"
                        value={item.state}
                        options={STATES}
                        onChange={(state) => changeState(item.id, state)}
                      />
                    </TableCell>
                    <TableCell className="whitespace-nowrap">{item.learnedAt}</TableCell>
                  </TableRow>
                  {expanded ? (
                    <TableRow>
                      <TableCell colSpan={4} className="bg-muted">
                        <div className="flex flex-col gap-2 px-1 py-2">
                          <p className="text-xl">
                            <Highlighted sentence={item.sentence} highlights={item.highlights} />
                          </p>
                          <p className="text-base text-muted-foreground">{item.translation}</p>
                          {item.source ? (
                            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                              <span className="text-base">
                                {item.source.title} <TimeLink time={item.source.time} />
                              </span>
                              <Button type="button" variant="outline" onClick={() => go('2-1')}>
                                이야기 열기
                              </Button>
                            </div>
                          ) : (
                            <p className="text-base">원래 자료를 찾을 수 없어요. 문장과 해석은 여기 남아 있어요.</p>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  ) : null}
                </Fragment>
              )
            })}
          </TableBody>
        </Table>
      </div>
    </ScreenFrame>
  )
}
