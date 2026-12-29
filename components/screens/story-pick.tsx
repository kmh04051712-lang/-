'use client'

import { Fish, progressFish } from '@/components/fish'
import { Highlighted } from '@/components/highlighted'
import { HalfDone, JobFailed, JobRunning } from '@/components/job-notice'
import { useMaterial } from '@/components/material-provider'
import { useMeme } from '@/components/meme-provider'
import { Notice } from '@/components/notice'
import { CutList } from '@/components/cut-list'
import { sentenceCounts } from '@/components/part-card'
import { ScreenFrame } from '@/components/screen-frame'
import { Segmented } from '@/components/segmented'
import { TimeLink } from '@/components/time-link'
import { Button } from '@/components/ui/button'
import { currentBatch, metExpressions, remainingItems } from '@/lib/domain/picking'
import type { ExpressionKind, MaterialExpression, MaterialFile, MaterialSentence, PickChoice } from '@/lib/domain/types'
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
  const { fileName, job, running, extractAgain } = useMaterial()
  const newMaterial = (
    <Button type="button" onClick={() => go('1-1')}>
      새 자료 넣기
    </Button>
  )

  if (!material || !fileName) {
    return (
      <Notice fish={<Fish text="><o>" />} meme={meme('emptyTank')} actions={newMaterial}>
        아직 넣은 자료가 없어요.
      </Notice>
    )
  }
  const mine = job?.fileName === fileName ? job : null
  if (mine && running) return <JobRunning job={mine} />
  if (material.parts.some(({ status }) => status === 'transcribed')) {
    return (
      <>
        {mine?.error ? (
          <JobFailed error={mine.error} openSettings={openSettings} onOther={() => go('1-1')} />
        ) : null}
        <HalfDone
          failed={Boolean(mine?.error)}
          video={material.source.kind === 'video'}
          disabled={running}
          onRetry={() => void extractAgain(fileName)}
        />
      </>
    )
  }
  if (material.parts.some(({ status }) => status !== 'done')) {
    return (
      <Notice fish={<Fish text="><(o>" />} actions={newMaterial}>
        아직 받아쓰지 않은 영상이에요.
      </Notice>
    )
  }
  return (
    <Notice fish={<Fish text="><(o>" />} meme={meme('starving')} actions={newMaterial}>
      이 자료에서는 {metExpressions(material).length > 0 ? '새로 ' : ''}배울 만한 표현을 찾지 못했어요. 더 긴 글이나 다른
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
  const { material, pickError, pick, more } = useMaterial()
  const { meme } = useMeme()

  const batch = material && currentBatch(material)
  const items = (batch?.items ?? [])
    .map((id) => material?.expressions.find((item) => item.id === id))
    .filter((item) => item !== undefined)
  const met = material ? metExpressions(material) : []
  const choices = batch?.choices ?? {}
  const learnCount = items.filter(({ id }) => choices[id] === 'learn').length
  const knownCount = items.filter(({ id }) => choices[id] === 'known').length
  const total = items.length
  const done = learnCount + knownCount
  const left = material && batch ? remainingItems(material, batch.part).length : 0
  const footer = meme('pickFooter')

  return (
    <>
      <ScreenFrame srTitle="단어와 이야기: 단어 고르기">
        {material ? <h2 className="text-[28px] leading-tight font-bold">{material.source.title}</h2> : null}

        {material?.source.kind === 'video' && material.sentences.length > 0 ? (
          <p className="text-muted-foreground">
            {material.range ? `${material.range.from} ~ ${material.range.to}, ` : ''}
            {sentenceCounts(material.sentences)}
          </p>
        ) : null}

        {material?.cuts?.length ? (
          <details className="rounded-xl border bg-card px-6 py-4">
            <summary className="cursor-pointer">끊긴 대화 {material.cuts.length}개를 퀴즈에서 뺐어요</summary>
            <div className="mt-4 flex flex-col gap-4">
              <CutList go={go} openSettings={openSettings} />
            </div>
          </details>
        ) : null}

        {met.length > 0 ? (
          <p className="rounded-xl border bg-card px-6 py-4">
            배우는 중인 표현을 다시 만났어요: <strong lang="en">{met.map(({ text }) => text).join(', ')}</strong>. 새 문장을
            단어장에 더했어요.
          </p>
        ) : null}

        {total === 0 ? (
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

      {batch && total > 0 ? (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t bg-card">
          <div className="mx-auto flex min-h-16 w-full max-w-[880px] flex-col gap-2 px-6 py-3">
            {pickError ? <p role="alert">{pickError}</p> : null}
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
              {done < total ? (
                <>
                  {footer ? <FooterLine text={footer} /> : <span />}
                  <p className="text-base font-medium">고를 것 {total - done}개 남음</p>
                </>
              ) : (
                <>
                  {/* 이야기 빈칸은 스프린트 7에서 붙인다. */}
                  <p className="text-base">고른 표현을 단어장에 저장했어요. 이야기 빈칸은 아직 준비 중이에요.</p>
                  <div className="flex gap-3">
                    <Button type="button" variant="outline" onClick={() => go('3-2')}>
                      단어장 보기
                    </Button>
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
                    ) : (
                      <Button type="button" onClick={() => go('1-1')}>
                        새 자료 넣기
                      </Button>
                    )}
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      ) : null}
    </>
  )
}
