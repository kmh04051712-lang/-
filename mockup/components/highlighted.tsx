interface HighlightedProps {
  sentence: string
  highlights: string[]
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

export function Highlighted({ sentence, highlights }: HighlightedProps) {
  const pattern = new RegExp(`\\b(${highlights.map(escapeRegExp).join('|')})\\b`, 'g')
  const parts = sentence.split(pattern)

  return (
    <>
      {parts.map((part, index) =>
        index % 2 === 1 ? (
          <strong key={index} className="font-bold">
            {part}
          </strong>
        ) : (
          <span key={index}>{part}</span>
        ),
      )}
    </>
  )
}
