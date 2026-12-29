'use client'

import { Fish, progressFish } from '@/components/fish'
import { Highlighted } from '@/components/highlighted'
import { HalfDone, JobFailed, JobRunning } from '@/components/job-notice'
import { useMaterial } from '@/components/material-provider'
import { useMeme } from '@/components/meme-provider'
import { Notice } from '@/components/notice'
import { CutList } from '@/components/cut-list'
import { sentenceCounts } from '@/components/part-card'
import { PartTabs } from '@/components/part-tabs'
import { ResumeNotice } from '@/components/resume-notice'
import { ScreenFrame } from '@/components/screen-frame'
import { Segmented } from '@/components/segmented'
import { TimeLink } from '@/components/time-link'
import { StoryEnd, StoryPlay, useCurrentStory } from '@/components/screens/story-play'
import { useStory } from '@/components/story-provider'
import { Button } from '@/components/ui/button'
import { analyzedMinutes, hasUnfinished, MAX_COPYRIGHT_BLOCKS } from '@/lib/domain/parts'
import { currentBatch, metExpressions, partSentences, remainingItems } from '@/lib/domain/picking'
import type { ExpressionKind, MaterialExpression, MaterialFile, MaterialSentence, PickChoice } from '@/lib/domain/types'
import { batchPhase, isUnfinished, metOf, pendingMet } from '@/lib/domain/story'
import { sceneUrl } from '@/lib/domain/video'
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
function NothingToPick({ material, go, openSettings }: ScreenProps & { material: MaterialFile | undefined }) {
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
    <Notice fish={<Fish text="><(o>" />} meme={meme('starving')} actions={newMaterial}>
      이 {long ? '부분' : '자료'}에서는 {metExpressions(material).some((item) => item.part === part.no) ? '새로 ' : ''}배울 만한 표현을 찾지 못했어요. 더 긴 글이나 다른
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
    <li className="flex flex-col gap-3 rounded-xl border bg-card p-6">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h3 lang="en" className="text-xl font-bold">
          {item.text}
        </h3>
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
  const { material, fileName, part, selectPart, job, running, pickError, pick, more } = useMaterial()
  const { meme } = useMeme()

  const long = (material?.parts.length ?? 0) > 1
  const { graded, begin, saving, error: storyError } = useStory()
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
  const met = material ? metExpressions(material).filter((item) => item.part === part?.no) : []
  const sentences = material && part ? partSentences(material, part.no) : []
  const range = long ? part : material?.range
  // 긴 영상은 시작이 끊긴 것은 첫 부분에, 끝이 끊긴 것은 마지막 부분에 알린다 (D6).
  const cuts = (material?.cuts ?? []).filter(
    ({ side }) => !long || part === (side === 'start' ? material?.parts[0] : material?.parts.at(-1)),
  )
  const mine = job?.fileName === fileName && job?.request?.kind !== 'include' ? job : null
  const nextPart = material?.parts.find(({ no }) => {
    const other = no === part?.no ? undefined : currentBatch(material, no)
    return other && isUnfinished(batchPhase(material, other))
  })
  const choices = batch?.choices ?? {}
  const learnCount = items.filter(({ id }) => choices[id] === 'learn').length
  const knownCount = items.filter(({ id }) => choices[id] === 'known').length
  const total = items.length
  const done = learnCount + knownCount
  const left = material && batch ? remainingItems(material, batch.part).length : 0
  const footer = meme('pickFooter')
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

        {picking && met.length > 0 ? (
          <p className="rounded-xl border bg-card px-6 py-4">
            배우는 중인 표현을 다시 만났어요: <strong lang="en">{met.map(({ text }) => text).join(', ')}</strong>. 새 문장을
            단어장에 더했고, 고르지 않아도 이야기에서 함께 풀어요.
          </p>
        ) : null}

        {material && batch && current ? (
          <StoryPlay material={material} current={current} />
        ) : material && batch && phase === 'done' ? (
          <StoryEnd material={material} batch={batch} actions={nextStep} />
        ) : total === 0 && phase === 'ready' ? (
          <p>새로 고를 표현은 없어요. 다시 만난 표현을 새 이야기에서 풀어 보세요.</p>
        ) : total === 0 ? (
          <NothingToPick material={material} go={go} openSettings={openSettings} />
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border bg-card px-6 py-4">
              <Fish text={progressFish(done, total)} />
              <span className="text-base font-medium">
                {done}/{total}
              </span>
              <span className="text-base">배우기 {learnCount}</span>
              <span className="text-base">이미 알아요 {knownCount}</span>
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
