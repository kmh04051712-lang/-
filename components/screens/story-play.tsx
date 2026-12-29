'use client'

import type { ReactNode } from 'react'
import { Fish, progressFish } from '@/components/fish'
import { useStory } from '@/components/story-provider'
import { BlanksView, GradeView, StoryResults } from '@/components/story-views'
import { storiesOf, storyItems } from '@/lib/domain/story'
import type { AnswerResult, MaterialExpression, MaterialFile, PickBatch, Story } from '@/lib/domain/types'

/** 한 묶음의 이야기에서 지금 보여줄 대목. 방금 채점한 것이 있으면 그것, 없으면 아직 풀지 않은 첫 대목이다. */
export function useCurrentStory(material: MaterialFile | undefined, batch: PickBatch | undefined) {
  const { graded } = useStory()
  if (!material || !batch) return null
  const stories = storiesOf(material, batch)
  const first = (story: Story) => storyItems(material, story)[0].id
  const shown = stories.find((story) => story.done && first(story) === graded)
  const story = shown ?? stories.find(({ done }) => !done)
  return story ? { story, first: first(story), stories, graded: story === shown } : null
}

const passage = (material: MaterialFile, story: Story) => ({
  items: storyItems(material, story),
  isMet: ({ id }: MaterialExpression) => material.batches.some(({ met }) => met?.includes(id)),
  sentences: material.sentences.filter(({ id }) => story.sentences.includes(id)),
})

interface StoryPlayProps {
  material: MaterialFile
  current: NonNullable<ReturnType<typeof useCurrentStory>>
}

/** 이야기 빈칸과 채점 (2-2, 2-3) */
export function StoryPlay({ material, current: { story, first, stories, graded } }: StoryPlayProps) {
  const { draftOf, setDraft, check, next, saving, error } = useStory()
  const pieces = passage(material, story)
  const view = {
    items: pieces.items,
    sentences: pieces.sentences,
    heading: `이야기 대목 ${stories.indexOf(story) + 1}/${stories.length}`,
    done: stories.reduce((sum, { answers }) => sum + Object.keys(answers).length, 0),
    total: stories.reduce((sum, { blanks }) => sum + blanks.length, 0),
  }

  if (graded) {
    const last = stories.every(({ done }) => done)
    return (
      <GradeView
        {...view}
        isMet={pieces.isMet}
        answerOf={({ wordId }) => story.answers[wordId ?? '']}
        nextLabel={last ? '이야기 끝내기' : '다음 대목'}
        onNext={next}
      />
    )
  }
  return (
    <BlanksView
      key={first}
      {...view}
      draft={draftOf(first)}
      setDraft={(change) => setDraft(first, change)}
      onCheck={() => void check(first)}
      busy={saving}
      error={error}
    />
  )
}

/** 이야기 끝 (2-5). 푼 대목은 접어 두고 다시 볼 수 있다. */
export function StoryEnd({ material, batch, actions }: { material: MaterialFile; batch: PickBatch; actions: ReactNode }) {
  const stories = storiesOf(material, batch)
  const results = stories.flatMap(({ answers }) => Object.values(answers).map(({ result }) => result))
  const count = (wanted: AnswerResult) => results.filter((result) => result === wanted).length
  const solved = material.stories.filter(
    (story) => story.done && storyItems(material, story).some(({ part }) => part === batch.part),
  )

  return (
    <>
      <section className="flex flex-col gap-4 rounded-xl border bg-card p-6">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <Fish text={progressFish(results.length, results.length, '^')} />
          <h2 className="text-xl font-bold">
            {results.length}/{results.length}&nbsp; 이야기 끝!
          </h2>
        </div>
        <p className="flex flex-wrap gap-x-4">
          <span>맞음 {count('correct')}</span>
          <span>형태만 확인 {count('form')}</span>
          <span>원문과 다름 {count('different')}</span>
        </p>
        <div className="flex flex-wrap items-center gap-3">{actions}</div>
      </section>

      {solved.map((story) => {
        const { items, sentences, isMet } = passage(material, story)
        return (
          <details key={items[0].id} className="rounded-xl border bg-card px-6 py-4">
            <summary className="cursor-pointer">
              푼 대목 다시 보기: <span lang="en">{items.map(({ text }) => text).join(', ')}</span>
            </summary>
            <div className="mt-4 flex flex-col gap-4">
              <StoryResults
                items={items}
                sentences={sentences}
                isMet={isMet}
                answerOf={({ wordId }) => story.answers[wordId ?? '']}
              />
            </div>
          </details>
        )
      })}
    </>
  )
}
