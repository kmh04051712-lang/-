import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const css = readFileSync('app/globals.css', 'utf8')

const color = (name: string) => {
  const hex = css.match(new RegExp(`--${name}: (#[0-9a-f]{6});`))?.[1]
  if (!hex) throw new Error(`${name} 색이 없다`)
  return [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16) / 255)
}
const luminance = (rgb: number[]) => {
  const [r, g, b] = rgb.map((value) => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
const contrast = (a: number[], b: number[]) => {
  const [dark, light] = [luminance(a), luminance(b)].sort((x, y) => x - y)
  return (light + 0.05) / (dark + 0.05)
}

const SURFACES = ['background', 'rail', 'card', 'accent', 'state-correct', 'state-form', 'state-diff']

describe('색의 명암비 (docs/07-design.md)', () => {
  it.each(SURFACES)('%s 위의 글자는 4.5:1 이상이다', (surface) => {
    for (const ink of ['foreground', 'muted-foreground', 'primary']) {
      expect(contrast(color(ink), color(surface)), ink).toBeGreaterThanOrEqual(4.5)
    }
  })

  it.each(SURFACES)('%s 위의 입력 칸 테두리는 3:1 이상이다', (surface) => {
    expect(contrast(color('input'), color(surface))).toBeGreaterThanOrEqual(3)
  })

  it('보조 버튼과 고르기 막대의 글자는 가장 진할 때도 4.5:1 이상이다', () => {
    const alpha = Number(css.match(/--secondary-hover: rgb\(0 0 0 \/ ([\d.]+)\);/)?.[1])
    const rest = Number(css.match(/--secondary: rgb\(0 0 0 \/ ([\d.]+)\);/)?.[1])
    const over = (surface: string, by: number) => color(surface).map((value) => value * (1 - by))
    for (const surface of SURFACES) {
      expect(contrast(color('foreground'), over(surface, alpha)), surface).toBeGreaterThanOrEqual(4.5)
      expect(contrast(color('muted-foreground'), over(surface, rest)), surface).toBeGreaterThanOrEqual(4.5)
    }
  })

  it('채운 버튼, 판정 이름표, 힌트 색 위의 글자도 4.5:1 이상이다', () => {
    const pairs = [
      ['primary-foreground', 'primary'],
      ['primary-foreground', 'primary-hover'],
      ['state-correct-strong', 'state-correct'],
      ['state-form-strong', 'state-form'],
      ['state-diff-strong', 'state-diff'],
      ['foreground', 'hint-1'],
      ['foreground', 'hint-2'],
      ['foreground', 'hint-3'],
    ]
    for (const [ink, surface] of pairs) {
      expect(contrast(color(ink), color(surface)), `${ink} / ${surface}`).toBeGreaterThanOrEqual(4.5)
    }
  })
})
