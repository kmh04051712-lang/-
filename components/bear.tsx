import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

/** 평소, 신남, 한 번 더, 궁금, 반가움, 쉼, 곤란, 기다림. 쓰는 때는 docs/07-design.md 7장에 있다. */
export type BearMood = 'idle' | 'happy' | 'almost' | 'curious' | 'hello' | 'rest' | 'trouble' | 'waiting'

const MOVE: Record<BearMood, string> = {
  idle: 'groove',
  happy: 'dance',
  almost: 'cheers',
  curious: 'think',
  hello: 'wave',
  rest: 'sleep',
  trouble: 'panic',
  waiting: 'drink',
}

const INK = '#2f3a4a'
const FUR = '#f4f9ff'
const SHADE = '#d5e4f3'
const EDGE = '#b4cbe2'
const round = { strokeLinejoin: 'round', strokeLinecap: 'round' } as const
const line = { ...round, fill: 'none', stroke: INK } as const

const Side = ({ side, children }: { side: 'l' | 'r'; children: ReactNode }) => (
  <g transform={side === 'r' ? 'matrix(-1 0 0 1 200 0)' : undefined}>{children}</g>
)
const SIDES = ['l', 'r'] as const

function Eyes({ mood }: { mood: BearMood }) {
  if (mood === 'happy' || mood === 'waiting') return <path d="M69 74q7-9 14 0M117 74q7-9 14 0" {...line} strokeWidth="4" />
  if (mood === 'rest') return <path d="M69 71q7 7 14 0M117 71q7 7 14 0" {...line} strokeWidth="4" />
  if (mood === 'trouble') return <path d="M70 65l10 6-10 6M130 65l-10 6 10 6" {...line} strokeWidth="4" />
  const [x, y] = mood === 'curious' ? [2, -2] : [0, 0]
  const r = mood === 'hello' ? 7 : 6
  return (
    <g className="bear-blink">
      {[76, 124].map((cx) => (
        <g key={cx}>
          <circle cx={cx + x} cy={71 + y} r={r} fill={INK} />
          <circle cx={cx + x + 2} cy={68.5 + y} r="2.2" fill="#fff" />
        </g>
      ))}
      {mood === 'curious' ? <path d="M68 58q7-3 13 0M117 53q7-5 14-1" {...line} strokeWidth="3" /> : null}
    </g>
  )
}

function Mouth({ mood }: { mood: BearMood }) {
  if (mood === 'happy' || mood === 'hello' || mood === 'almost')
    return (
      <>
        <path d="M89 95q11 4 22 0-1 14-11 14T89 95z" fill="#a8424b" />
        <path d="M93.5 104q6.5-4 13 0-2 5-6.5 5t-6.5-5z" fill="#ff9c9c" />
      </>
    )
  if (mood === 'trouble') return <path d="M90 101q3.5-5 7 0t7 0 6 0" {...line} strokeWidth="3" />
  if (mood === 'curious' || mood === 'waiting') return <ellipse cx="101" cy="99" rx="3.5" ry="4" fill="#a8424b" />
  return <path d="M100 88v6M90 95q5 6 10 0 5 6 10 0" {...line} strokeWidth="3" />
}

/** 빨대를 꽂은 콜라 병. 손의 가운데가 원점이다. */
const Cola = () => (
  <g className="bear-cola">
    <g transform="matrix(-1.4 0 0 1.4 7 -14)">
      <path d="M1-14L3-35" stroke="#fff" strokeWidth="5" strokeLinecap="round" />
      <path d="M1-14L3-35" stroke="#1fae9b" strokeWidth="5" strokeDasharray="4 4" />
      <path d="M-5.5-24h11c0 9 6.5 11 6.5 19 0 4-1.5 6-1.5 9s1.5 5 1.5 9v6c0 4-2 6-6 6H-6c-4 0-6-2-6-6v-6c0-4 1.5-6 1.5-9s-1.5-5-1.5-9c0-8 6.5-10 6.5-19z" fill="#d5ecf2" stroke="#8fb9c9" strokeWidth="1.5" />
      <path d="M-6.5-15h13c1 3 4 5.5 4 10 0 4-1.5 6-1.5 9s1.5 5 1.5 9v6c0 3-1.5 4.5-4.5 4.500H-6c-3 0-4.5-1.5-4.5-4.500v-6c0-4 1.5-6 1.5-9s-1.5-5-1.5-9c0-4.5 3-7 4-10z" fill="#4a2215" />
      <circle cx="-3" cy="-11" r="1.3" fill="#c98256" />
      <circle cx="4" cy="-8" r="1" fill="#c98256" />
      <path d="M-12-5h24c0 4-1 6-1 9h-22c0-3-1-5-1-9z" fill="#fff" />
      <text y="2.3" textAnchor="middle" fontSize="7.5" fontWeight="700" fill="#4a2215">COLA</text>
      <rect x="-7" y="-26" width="14" height="4" rx="2" fill="#8fb9c9" />
    </g>
  </g>
)

function Arm({ side }: { side: 'l' | 'r' }) {
  const upper = 'M62 128L50 146'
  const lower = 'M50 146L44 162'
  return (
    <Side side={side}>
      <g className={`bear-arm bear-arm-${side}`}>
        <path d={upper} stroke={EDGE} strokeWidth="27" strokeLinecap="round" />
        <g className={`bear-hand bear-hand-${side}`}>
          {side === 'r' ? <g transform="translate(42 164)"><Cola /></g> : null}
          <path d={lower} stroke={EDGE} strokeWidth="25" strokeLinecap="round" />
          <path d={lower} stroke={FUR} strokeWidth="22" strokeLinecap="round" />
          <path d="M38 168l-1 4M44 170v4" stroke={EDGE} strokeWidth="2.4" {...round} />
        </g>
        <path d={upper} stroke={FUR} strokeWidth="24" strokeLinecap="round" />
      </g>
    </Side>
  )
}

const EXTRA: Partial<Record<BearMood, ReactNode>> = {
  happy: [[16, 60, 0], [186, 34, 0.3], [12, 150, 0.6], [190, 120, 0.9]].map(([x, y, delay]) => (
    <path key={y} className="bear-spark" style={{ animationDelay: `${delay}s` }} d={`M${x} ${y - 11}q2 9 10 11-8 2-10 11-2-9-10-11 8-2 10-11z`} fill="#ffc53d" />
  )),
  curious: <path className="bear-pop" d="M168 26c0-14 20-13 20 0 0 8-10 8-10 16M178 52v1" fill="none" stroke="currentColor" strokeWidth="6" strokeLinecap="round" />,
  hello: <path className="bear-pop" d="M20 62l-12-6M27 46l-7-12M17 80H4" fill="none" stroke="#ffab2e" strokeWidth="5" strokeLinecap="round" />,
  rest: (
    <g fill="none" stroke="currentColor" strokeWidth="4.5" {...round}>
      <path className="bear-z" d="M158 40h13l-13 15h13" />
      <path className="bear-z" style={{ animationDelay: '1s' }} d="M178 14h10l-10 12h10" />
    </g>
  ),
  trouble: (
    <path className="bear-pop" d="M158 40c8 9 9 17 2 19s-10-8-2-19zM40 44c-8 8-10 16-3 18s11-7 3-18z" fill="#63b6f5" />
  ),
  waiting: (
    <g fill="none" stroke="#c98256" strokeWidth="2.5">
      {[[172, 60, 4], [184, 44, 5.5], [170, 30, 3]].map(([cx, cy, r], index) => (
        <circle key={cy} className="bear-fizz" style={{ animationDelay: `${index * 0.4}s` }} cx={cx} cy={cy} r={r} />
      ))}
    </g>
  ),
}

/** 콜라를 든 북극곰. 기분마다 표정과 몸짓이 함께 바뀐다. */
export function Bear({ mood = 'idle', face = false, className }: { mood?: BearMood; face?: boolean; className?: string }) {
  const head = (
    <g className="bear-head">
      {SIDES.map((side) => (
        <Side key={side} side={side}>
          <g className="bear-ear">
            <circle cx="60" cy="36" r="17" fill={FUR} stroke={EDGE} strokeWidth="2.5" />
            <circle cx="61" cy="38" r="9" fill="#f7c3c3" />
          </g>
        </Side>
      ))}
      <path d="M44 74C44 42 68 24 100 24s56 18 56 50-24 46-56 46-56-14-56-46z" fill={FUR} stroke={EDGE} strokeWidth="2.5" />
      <path d="M49 88c8 20 28 29.5 51 29.500S143 108 151 88c-10 11-28 17-51 17S59 99 49 88z" fill={SHADE} />
      <ellipse cx="66" cy="88" rx="8" ry="5" fill="#ff9c9c" opacity=".55" />
      <ellipse cx="134" cy="88" rx="8" ry="5" fill="#ff9c9c" opacity=".55" />
      <ellipse cx="100" cy="94" rx="25" ry="18.5" fill="#fff" />
      <path d="M89 82c0-6 22-6 22 0 0 5-6 9-11 9s-11-4-11-9z" fill={INK} />
      <path d="M95 81.500q3-1.5 6-.5" stroke="#fff" strokeWidth="2" opacity=".7" {...round} fill="none" />
      <Mouth mood={mood} />
      <Eyes mood={mood} />
    </g>
  )
  if (face)
    return (
      <svg aria-hidden="true" viewBox="0 0 124 110" data-move="groove" className={cn('bear h-10 w-auto shrink-0', className)}>
        <g transform="translate(-38 -14)">{head}</g>
      </svg>
    )
  return (
    <svg aria-hidden="true" viewBox="0 0 200 212" data-move={MOVE[mood]} className={cn('bear h-20 w-auto shrink-0', className)}>
      <ellipse className="bear-shadow" cx="100" cy="206" rx="54" ry="5" fill="#000" opacity=".12" />
      <g className="bear-root">
        <g className="bear-spin">
          {SIDES.map((side) => (
            <Side key={side} side={side}>
              <g className={`bear-leg bear-leg-${side}`}>
                <path d="M54 172C48 188 46 198 52 203 60 207 82 207 90 203 95 198 94 184 92 172z" fill={FUR} stroke={EDGE} strokeWidth="2.5" />
                <path d="M51 199q18 6 41 0-1 3-3 4-17 4-35 0-2-1-3-4z" fill={SHADE} />
                <path d="M62 198v4M70 199v4" stroke={EDGE} strokeWidth="2.4" {...round} />
              </g>
            </Side>
          ))}
          <g className="bear-body">
            <path d="M70 104C48 124 42 158 52 180 66 194 134 194 148 180 158 158 152 124 130 104z" fill={FUR} stroke={EDGE} strokeWidth="2.5" />
            <path d="M53 178c14 14 80 14 94 0 2-5 3.5-9 4-14-16 12-86 12-102 0 .5 5 2 9 4 14z" fill={SHADE} />
            <ellipse cx="100" cy="150" rx="30" ry="29" fill="#fff" />
            {head}
            {SIDES.map((side) => <Arm key={side} side={side} />)}
          </g>
        </g>
      </g>
      {EXTRA[mood] ?? null}
    </svg>
  )
}
