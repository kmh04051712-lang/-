'use client'

import { Fragment, useState } from 'react'
import { FilesHeader } from '@/components/files-header'
import { Highlighted } from '@/components/highlighted'
import { ScreenFrame } from '@/components/screen-frame'
import { FolderProblem, useFreshNotebook } from '@/components/screens/files-list'
import { Segmented } from '@/components/segmented'
import { SpeakButton } from '@/components/speak-button'
import { TimeLink } from '@/components/time-link'
import { useMaterial } from '@/components/material-provider'
import { folderErrorText, useNotebook } from '@/components/notebook-provider'
import { Button } from '@/components/ui/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import type { WordStatus } from '@/lib/domain/types'
import { today } from '@/lib/domain/dates'
import { sceneUrl } from '@/lib/domain/video'
import { expressionOf } from '@/lib/domain/words'
import { saveStatus } from '@/lib/files/intake'
import type { ScreenProps } from '@/lib/screens'

type Filter = 'all' | WordStatus

const FILTERS: { value: Filter; label: string }[] = [
  { value: 'all', label: '전체' },
  { value: 'learning', label: '배우는 중' },
  { value: 'known', label: '이미 앎' },
]

const STATUSES = FILTERS.filter((option): option is { value: WordStatus; label: string } => option.value !== 'all')

export function VocabList({ go }: ScreenProps) {
  const { store } = useNotebook()
  const { select } = useMaterial()
  const [error, setError] = useState<string | null>(null)
  const { notebook, problem, close } = useFreshNotebook()
  const [filter, setFilter] = useState<Filter>('all')
  const [open, setOpen] = useState<string[]>([])

  const words = notebook?.vocab.words ?? []
  const visible = words.filter((word) => filter === 'all' || word.status === filter)
  const materials = new Map(notebook?.materials.map(({ fileName, material }) => [fileName, material]))

  const change = async (wordId: string, status: WordStatus) => {
    if (!store) return
    setError(null)
    try {
      await saveStatus(store, wordId, status, today())
    } catch (reason) {
      setError(folderErrorText(reason))
    }
  }

  const toggle = (id: string) =>
    setOpen((current) => (current.includes(id) ? current.filter((value) => value !== id) : [...current, id]))

  return (
    <ScreenFrame srTitle="내 파일: 단어장">
      <FilesHeader active="vocab" go={go} />
      {problem ? <FolderProblem problem={problem} onClose={close} /> : null}
      {error ? <p role="alert">{error}</p> : null}
      <Segmented label="단어 거르기" value={filter} options={FILTERS} onChange={setFilter} className="self-start" />

      {visible.length === 0 ? (
        <p className="rounded-xl border bg-card p-6">
          {words.length === 0 ? '아직 단어장에 표현이 없어요.' : '여기에 맞는 표현이 없어요.'}
        </p>
      ) : (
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
              {visible.map((word) => {
                const expanded = open.includes(word.wordId)
                return (
                  <Fragment key={word.wordId}>
                    <TableRow onClick={() => toggle(word.wordId)} className="cursor-pointer hover:bg-accent">
                      <TableCell>
                        <button
                          type="button"
                          aria-expanded={expanded}
                          onClick={(event) => {
                            event.stopPropagation()
                            toggle(word.wordId)
                          }}
                          className="text-left text-xl font-bold"
                        >
                          {word.text}
                        </button>
                        <span className="ml-2 inline-flex" onClick={(event) => event.stopPropagation()}>
                          <SpeakButton text={word.text} />
                        </span>
                      </TableCell>
                      <TableCell>{word.meaning}</TableCell>
                      <TableCell onClick={(event) => event.stopPropagation()} className="cursor-default">
                        <Segmented
                          label={`${word.text} 상태`}
                          value={word.status}
                          options={STATUSES}
                          size="sm"
                          onChange={(status) => void change(word.wordId, status)}
                        />
                      </TableCell>
                      <TableCell className="whitespace-nowrap">{word.learnedAt ?? '-'}</TableCell>
                    </TableRow>
                    {expanded ? (
                      <TableRow>
                        <TableCell colSpan={4} className="bg-muted">
                          {word.sentences.map((sentence, index) => {
                            const material = sentence.source && materials.get(sentence.source.file)
                            return (
                              <div key={index} className="flex flex-col gap-2 px-1 py-2">
                                <p lang="en" className="text-xl">
                                  <Highlighted sentence={sentence.text} highlights={sentence.parts} />
                                </p>
                                <p className="text-base text-muted-foreground">{sentence.ko}</p>
                                <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-base">
                                  {material ? material.source.title : '원래 자료를 찾을 수 없어요. 문장과 해석은 여기 남아 있어요.'}
                                  {material && sentence.source?.time ? (
                                    <TimeLink
                                      time={sentence.source.time}
                                      href={sceneUrl(material.source.url, sentence.source.time)}
                                    />
                                  ) : null}
                                  {material && sentence.source ? (
                                    <Button
                                      type="button"
                                      variant="outline"
                                      size="sm"
                                      onClick={() => {
                                        select(sentence.source!.file, expressionOf(material, word.wordId, sentence.source))
                                        go('2-1')
                                      }}
                                    >
                                      이야기 열기
                                    </Button>
                                  ) : null}
                                </div>
                              </div>
                            )
                          })}
                        </TableCell>
                      </TableRow>
                    ) : null}
                  </Fragment>
                )
              })}
            </TableBody>
          </Table>
        </div>
      )}
    </ScreenFrame>
  )
}
