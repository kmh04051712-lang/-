'use client'

import { useEffect, type ReactNode } from 'react'
import { Fish, progressFish } from '@/components/fish'
import { Highlighted } from '@/components/highlighted'
import { HalfDone, JobFailed, JobRunning } from '@/components/job-notice'
import { useMaterial } from '@/components/material-provider'
import { useMeme } from '@/components/meme-provider'
import { Notice } from '@/components/notice'
import { CutList } from '@/components/cut-list'
import { sentenceCounts } from '@/components/part-card'
import { PartTabs } from '@/components/part-tabs'
import { useNotebook } from '@/components/notebook-provider'
import { ReturnedWords } from '@/components/returned-words'
import { ResumeNotice } from '@/components/resume-notice'
import { ScreenFrame } from '@/components/screen-frame'
import { Segmented } from '@/components/segmented'
import { SpeakButton } from '@/components/speak-button'
import { TimeLink } from '@/components/time-link'
import { StoryEnd, StoryPlay, StoryView, useCurrentStory } from '@/components/screens/story-play'
import { useStory } from '@/components/story-provider'
import { Button } from '@/components/ui/button'
import { analyzedMinutes, hasUnfinished, MAX_COPYRIGHT_BLOCKS } from '@/lib/domain/parts'
import { currentBatch, partSentences, remainingItems } from '@/lib/domain/picking'
import type { ExpressionKind, MaterialExpression, MaterialFile, MaterialSentence, PickChoice } from '@/lib/domain/types'
import { batchPhase, isUnfinished, metOf, pendingMet, solvedStory } from '@/lib/domain/story'
import { sceneUrl } from '@/lib/domain/video'
import { returnedWords } from '@/lib/domain/words'
import type { ScreenProps } from '@/lib/screens'

const CHOICES: { value: PickChoice; label: string }[] = [
  { value: 'learn', label: '배우기' },
  { value: 'known', label: '이미 알아요' },
]

const KIND_LABEL: Record<ExpressionKind, string> = { word: '단어', phrasal: '구동사', idiom: '관용구' }

function FooterLine({ text }: { text: string }) {
  const parts = text.split('배우기')
  return (
    <p className="text-base">
      {parts.map((part, index) => (
        <span key={index}>
          {part}
          {index < parts.length - 1 ? <strong className="font-bold">배우기</strong> : null}
        </span>
      ))}
    </p>
  )
}

/** 고를 것이 없을 때의 안내. 다음에 누를 것이 늘 있다. */
interface NothingToPickProps extends ScreenProps {
  material: MaterialFile | undefined
  /** 이 부분에 표현이 없을 때 이어서 할 일 (W9) */
  nextStep: ReactNode
}

function NothingToPick({ material, nextStep, go, openSettings }: NothingToPickProps) {
  const { meme } = useMeme()
  const { fileName, part, job, running, extractAgain, retryPart, failureOf, setVideo, dismiss } = useMaterial()
  const newMaterial = (
    <Button type="button" onClick={() => go('1-1')}>
      새 자료 넣기
    </Button>
  )

  if (!material || !fileName || !part) {
    return (
      <Notice fish={<Fish text="><o>" />} meme={meme('emptyTank')} actions={newMaterial}>
        아직 넣은 자료가 없어요.
      </Notice>
    )
  }
  const mine = job?.fileName === fileName ? job : null
  const long = material.parts.length > 1
  // 긴 영상은 하는 일을 화면 위에서 알린다.
  if (mine && running) return long ? null : <JobRunning job={mine} />
  const error = long ? failureOf(part.no) : (mine?.error ?? null)
  if (part.status === 'transcribed') {
    return (
      <>
        {error ? <JobFailed error={error} openSettings={openSettings} onOther={() => go('1-1')} /> : null}
        <HalfDone
          failed={Boolean(error)}
          video={material.source.kind === 'video'}
          disabled={running}
          onRetry={() => void extractAgain(fileName)}
        />
      </>
    )
  }
  if (part.status === 'failed') {
    const latest = (mine?.part === part.no ? mine.error : null) ?? error
    // 저작권으로 막힌 횟수는 파일에 있어, 닫았다 열어도 같은 안내가 나온다 (D26).
    const shown =
      (part.copyrightBlocks ?? 0) >= MAX_COPYRIGHT_BLOCKS
        ? { kind: 'copyright' as const, message: '', analyzed: analyzedMinutes(material) }
        : (latest ?? { kind: 'unfinished' as const, message: '' })
    const edit = () => {
      dismiss()
      setVideo({ link: material.source.url ?? '', start: part.from ?? '0:00', end: part.to ?? '10:00' })
      go('1-2')
    }
    return (
      <JobFailed
        error={shown}
        onEdit={running ? undefined : edit}
        openSettings={openSettings}
        onOther={() => go('1-1')}
        disabled={running}
        onRetry={() => void retryPart(part.no)}
      />
    )
  }
  if (part.status !== 'done') {
    return (
      <Notice fish={<Fish text="><(o>" />} actions={newMaterial}>
        아직 받아쓰지 않은 영상이에요.
      </Notice>
    )
  }
  return (
    <Notice fish={<Fish text="><(o>" />} meme={meme('starving')} actions={nextStep ?? newMaterial}>
      이 {long ? '부분' : '자료'}에서는 배울 만한 표현을 찾지 못했어요. 더 긴 글이나 다른
      자료를 넣어 보세요.
    </Notice>
  )
}

interface ExpressionCardProps {
  item: MaterialExpression
  sentence: MaterialSentence | undefined
  /** 영상의 주소. 글이면 없다. */
  url: string | undefined
  choice: PickChoice | null
  onChoose: (choice: PickChoice) => void
}

function ExpressionCard({ item, sentence, url, choice, onChoose }: ExpressionCardProps) {
  return (
    <li id={`pick-${item.id}`} className="flex flex-col gap-3 rounded-xl border bg-card p-6">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h3 lang="en" className="text-xl font-bold">
          {item.text}
        </h3>
        <SpeakButton text={item.text} />
        <span className="text-base text-muted-foreground">{KIND_LABEL[item.kind]}</span>
        {sentence?.time ? <TimeLink time={sentence.time} href={sceneUrl(url, sentence.time)} /> : null}
      </div>
      <p className="text-base">{item.meaning}</p>
      <p lang="en" className="text-xl">
        <Highlighted sentence={sentence?.text ?? ''} highlights={item.parts} />
      </p>
      <p className="text-base text-muted-foreground">{sentence?.ko}</p>
      <Segmented
        label={`${item.text} 고르기`}
        value={choice}
        options={CHOICES}
        onChange={onChoose}
        className="grid grid-cols-2 self-start"
      />
    </li>
  )
}

export function StoryPick({ go, openSettings }: ScreenProps) {
  const { material, fileName, part, selectPart, job, running, pickError, pick, more, viewing, closeView } = useMaterial()
  const { opened } = useNotebook()
  const { meme } = useMeme()

  const long = (material?.parts.length ?? 0) > 1
  const { graded, begin, saving, error: storyError, usageOf, askUsage } = useStory()
  // 채점 결과를 보는 동안에는 그 대목의 묶음에 머문다.
  const batch =
    material && part
      ? (material.batches.find((item) => item.part === part.no && graded !== null && [...item.items, ...(item.met ?? [])].includes(graded)) ??
        currentBatch(material, part.no))
      : undefined
  const phase = material && batch ? batchPhase(material, batch) : null
  // 다시 만난 표현은 고르지 않고 이번 이야기에서 함께 푼다 (D22).
  const metCount = material && batch ? metOf(material, batch).length : 0
  const current = useCurrentStory(material, batch)
  const picking = phase !== 'story' && phase !== 'done'
  const items = (batch?.items ?? [])
    .map((id) => material?.expressions.find((item) => item.id === id))
    .filter((item) => item !== undefined)
  const returned =
    material && fileName && part && opened
      ? returnedWords(material, fileName, part.no, opened.notebook.vocab, opened.notebook.studyLog)
      : []
  const sentences = material && part ? partSentences(material, part.no) : []
  const range = long ? part : material?.range
  // 긴 영상은 시작이 끊긴 것은 첫 부분에, 끝이 끊긴 것은 마지막 부분에 알린다 (D6).
  const cuts = (material?.cuts ?? []).filter(
    ({ side }) => !long || part === (side === 'start' ? material?.parts[0] : material?.parts.at(-1)),
  )
  const mine = job?.fileName === fileName && job?.request?.kind !== 'include' ? job : null
  // 뒤의 부분부터 찾고, 없으면 건너뛴 앞 부분을 권한다.
  const parts = material?.parts ?? []
  const here = parts.findIndex(({ no }) => no === part?.no)
  const nextPart = [...parts.slice(here + 1), ...parts.slice(0, Math.max(0, here))].find(({ no }) => {
    const other = material && currentBatch(material, no)
    return other && isUnfinished(batchPhase(material, other))
  })
  const waiting = Boolean(material && hasUnfinished(material) && mine && running)
  const choices = batch?.choices ?? {}
  const learnCount = items.filter(({ id }) => choices[id] === 'learn').length
  const knownCount = items.filter(({ id }) => choices[id] === 'known').length
  const total = items.length
  const done = learnCount + knownCount
  const left = material && batch ? remainingItems(material, batch.part).length : 0
  const footer = meme('pickFooter')

  // 고르다 멈춘 자료를 열면 아직 고르지 않은 첫 표현으로 간다 (W10).
  const firstLeft = done > 0 && picking ? items.find(({ id }) => !(id in choices))?.id : undefined
  useEffect(() => {
    if (firstLeft) document.getElementById(`pick-${firstLeft}`)?.scrollIntoView({ block: 'center' })
    // 고를 때마다 움직이지 않게, 자료나 부분을 열 때만 한다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fileName, part?.no])

  // 고르기 시작할 때부터 "왜 이 표현?"을 준비해, 첫 채점에서 바로 보이게 한다 (D30).
  const firstItem = phase && isUnfinished(phase) ? batch?.items[0] : undefined
  const usageRequest = firstItem ? usageOf(firstItem) : undefined
  useEffect(() => {
    // 실패한 적이 있으면 화면을 오갈 때마다 다시 부르지 않고, 버튼을 누를 때만 다시 한다.
    if (firstItem && !usageRequest) void askUsage(firstItem)
    // 고를 때마다 다시 묻지 않게, 묶음이 바뀔 때만 한다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fileName, firstItem])

  if (material && viewing && solvedStory(material, viewing)) {
    return (
      <ScreenFrame srTitle="단어와 이야기: 푼 대목 다시 보기">
        <h2 className="text-[28px] leading-tight font-bold">{material.source.title}</h2>
        <StoryView material={material} id={viewing} onClose={closeView} go={go} openSettings={openSettings} />
      </ScreenFrame>
    )
  }
  // 남은 표현, 다음 부분, 새 자료 순서로 권한다 (W7).
  const nextStep = batch ? (
    <>
      {left > 0 ? (
        <Button
          type="button"
          onClick={() => {
            void more(batch.part)
            window.scrollTo({ top: 0 })
          }}
        >
          {Math.min(left, 10)}개 더
        </Button>
      ) : phase === 'done' && material && pendingMet(material, batch.part).length > 0 ? (
        <Button
          type="button"
          onClick={() => {
            void more(batch.part)
            window.scrollTo({ top: 0 })
          }}
        >
          다시 만난 표현 {pendingMet(material, batch.part).length}개 풀기
        </Button>
      ) : nextPart ? (
        <Button
          type="button"
          onClick={() => {
            selectPart(nextPart.no)
            window.scrollTo({ top: 0 })
          }}
        >
          다음 부분 {nextPart.no}
        </Button>
      ) : waiting ? (
        <p role="status">다음 부분을 기다리는 중이에요. 다 되면 여기에 버튼이 나와요.</p>
      ) : (
        <Button type="button" onClick={() => go('1-1')}>
          새 자료 넣기
        </Button>
      )}
      <Button type="button" variant="outline" onClick={() => go('3-1')}>
        내 파일로 가기
      </Button>
    </>
  ) : null

  return (
    <>
      <ScreenFrame srTitle="단어와 이야기: 단어 고르기">
        {material ? <h2 className="text-[28px] leading-tight font-bold">{material.source.title}</h2> : null}

        {long && mine && running ? <JobRunning job={mine} /> : null}
        {long && material && fileName && hasUnfinished(material) && !(mine && running) ? (
          <ResumeNotice fileName={fileName} material={material} go={go} openSettings={openSettings} />
        ) : null}
        {long && material && part ? (
          <PartTabs material={material} selected={part.no} working={mine && running ? mine.part : null} onSelect={selectPart} />
        ) : null}

        {picking && material?.source.kind === 'video' && sentences.length > 0 ? (
          <p className="text-muted-foreground">
            {long && part?.topic ? `${part.topic}, ` : ''}
            {range?.from && range.to ? `${range.from} ~ ${range.to}, ` : ''}
            {sentenceCounts(sentences)}
          </p>
        ) : null}

        {picking && cuts.length > 0 ? (
          <details key={part?.no} open={long} className="rounded-xl border bg-card px-6 py-4">
            <summary className="cursor-pointer">끊긴 대화 {cuts.length}개를 퀴즈에서 뺐어요</summary>
            <div className="mt-4 flex flex-col gap-4">
              <CutList go={go} openSettings={openSettings} cuts={cuts} />
            </div>
          </details>
        ) : null}

        {material && batch && current ? (
          <StoryPlay material={material} current={current} go={go} openSettings={openSettings} />
        ) : material && batch && phase === 'done' ? (
          <StoryEnd material={material} batch={batch} actions={nextStep} go={go} openSettings={openSettings}>
            <ReturnedWords words={returned} material={material}>
              새 문장을 단어장에 더했어요.
            </ReturnedWords>
          </StoryEnd>
        ) : total === 0 && phase === 'ready' ? (
          <p>새로 고를 표현은 없어요. 다시 만난 표현을 새 이야기에서 풀어 보세요.</p>
        ) : total === 0 ? (
          <NothingToPick material={material} nextStep={nextStep} go={go} openSettings={openSettings} />
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border bg-card px-6 py-4">
              <Fish text={progressFish(done, total)} />
              <span className="text-base font-medium">
                {done}/{total}
              </span>
              <span className="text-base">배우기 {learnCount}</span>
              <span className="text-base">이미 알아요 {knownCount}</span>
              {usageRequest ? (
                <span role="status" className="text-base text-muted-foreground">
                  {usageRequest.error
                    ? '"왜 이 표현?"을 준비하지 못했어요. 이야기를 시작하면 다시 해 볼게요.'
                    : '"왜 이 표현?"을 미리 준비하는 중이에요. AI 요청 2번'}
                </span>
              ) : null}
            </div>

            <ul className="flex flex-col gap-4">
              {items.map((item) => (
                <ExpressionCard
                  key={item.id}
                  item={item}
                  sentence={material?.sentences.find(({ id }) => id === item.sentence)}
                  url={material?.source.url}
                  choice={choices[item.id] ?? null}
                  onChoose={(choice) => void pick(item.id, choice)}
                />
              ))}
            </ul>
          </>
        )}

        {picking && material ? (
          <ReturnedWords words={returned} material={material}>
            새 문장을 단어장에 더했고, 고르지 않아도 이야기에서 함께 풀어요.
          </ReturnedWords>
        ) : null}
      </ScreenFrame>

      {batch && picking && (total > 0 || phase === 'ready') ? (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t bg-card">
          <div className="mx-auto flex min-h-16 w-full max-w-[880px] flex-col gap-2 px-6 py-3">
            {(pickError ?? storyError) ? <p role="alert">{pickError ?? storyError}</p> : null}
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
              {done < total ? (
                <>
                  {footer ? <FooterLine text={footer} /> : <span />}
                  <p className="text-base font-medium">고를 것 {total - done}개 남음</p>
                </>
              ) : phase === 'ready' ? (
                <>
                  <p className="text-base">
                    {[learnCount > 0 ? `배우기 ${learnCount}개` : '', metCount > 0 ? `다시 만난 표현 ${metCount}개` : '']
                      .filter(Boolean)
                      .join(', ')}
                    를 이야기에서 풀어요. 시작하면 고른 것을 바꿀 수 없어요.
                  </p>
                  <Button
                    type="button"
                    disabled={saving}
                    onClick={() => {
                      void begin(batch.part)
                      window.scrollTo({ top: 0 })
                    }}
                  >
                    이야기 풀기
                  </Button>
                </>
              ) : (
                <>
                  <div>
                    {meme('allKnown') ? <p className="font-semibold">{meme('allKnown')}</p> : null}
                    <p>{total}개 모두 아는 표현이라 이야기는 건너뛸게요.</p>
                  </div>
                  <div className="flex flex-wrap gap-3">{nextStep}</div>
                </>
              )}
            </div>
          </div>
        </div>
      ) : null}
    </>
  )
}
