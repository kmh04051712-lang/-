import { locateParts } from '@/lib/domain/match'

interface HighlightedProps {
  sentence: string
  /** 문장에 나온 순서대로의 조각 */
  highlights: string[]
}

export function Highlighted({ sentence, highlights }: HighlightedProps) {
  const ranges = locateParts(sentence, highlights) ?? []

  return (
    <>
      {ranges.map(({ start, end }, index) => (
        <span key={start}>
          {sentence.slice(ranges[index - 1]?.end ?? 0, start)}
          <strong className="font-bold">{sentence.slice(start, end)}</strong>
        </span>
      ))}
      {sentence.slice(ranges.at(-1)?.end ?? 0)}
    </>
  )
}
