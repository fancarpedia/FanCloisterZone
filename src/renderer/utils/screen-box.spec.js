// A place's screen box. An SVG line is measured without its stroke: a north–south ferry (a vertical
// line) is 0 wide, yet a place — its flight lands there (and flies back from there on undo), not
// in the middle of the window. Only an element not drawn at all (0 × 0) is no place.
import { describe, it, expect } from 'vitest'

import { screenBox } from '@/utils/dragon-flight'

const el = (left, top, width, height) => ({ getBoundingClientRect: () => ({ left, top, width, height }) })

describe('screenBox', () => {
  it('a vertical line (a north–south ferry): 0 wide, still a place', () => {
    expect(screenBox(el(100, 50, 0, 480))).toEqual({ x: 100, y: 290, w: 0, h: 480 })
  })

  it('a horizontal line (a west–east ferry): 0 high, a place', () => {
    expect(screenBox(el(100, 50, 480, 0))).toEqual({ x: 340, y: 50, w: 480, h: 0 })
  })

  it('nothing drawn: no place', () => {
    expect(screenBox(el(0, 0, 0, 0))).toBe(null)
    expect(screenBox(null)).toBe(null)
  })
})
