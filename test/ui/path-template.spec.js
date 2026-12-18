// @vitest-environment jsdom
//
// The artwork path expressions (plugins/ohm/path-template.js) that paper.js evaluates for every
// tile feature: union, difference, intersection, the transforms and refs to other features. The
// result is checked by its geometry (area, bounds), not its text, because paper may write the
// same outline from another starting point.

import { describe, it, expect, beforeAll } from 'vitest'

let paper
let grammar
let createSemantics

beforeAll(async () => {
  // jsdom has no 2D canvas; paper needs one to exist, the geometry never draws on it
  const fakeCtx = canvas => new Proxy({ canvas }, {
    get: (t, k) => (k in t ? t[k] : () => {}),
    set: (t, k, v) => { t[k] = v; return true }
  })
  HTMLCanvasElement.prototype.getContext = function () { return (this._ctx ||= fakeCtx(this)) }
  paper = await import('paper/dist/paper-core')
  new paper.PaperScope().setup(document.createElement('canvas'))
  ;({ grammar, createSemantics } = await import('@/plugins/ohm/path-template'))
})

const square = (x, y, s) => `M${x},${y} h${s} v${s} h-${s} Z`

function evaluate (template, { vars = {}, features = {} } = {}) {
  const loader = { vars, features }
  const match = grammar.match(template)
  expect(match.succeeded()).toBe(true)
  return createSemantics(loader, { tileSize: 1000 })(match).eval()
}

function shape (d) {
  const p = new paper.CompoundPath(d.trim())
  const b = p.bounds
  return { area: Math.round(Math.abs(p.area)), bounds: [b.x, b.y, b.width, b.height].map(Math.round) }
}

describe('artwork path expressions (paper.js)', () => {
  it('a plain path stays as written', () => {
    expect(evaluate('M0,0 L10,0 Z')).toBe('M0,0 L10,0 Z')
  })

  it('union, difference and intersection of two squares', () => {
    const vars = { a: square(0, 0, 600), b: square(400, 400, 600) }
    expect(shape(evaluate('${a+b}', { vars }))).toEqual({ area: 680000, bounds: [0, 0, 1000, 1000] })
    expect(shape(evaluate('${a-b}', { vars }))).toEqual({ area: 320000, bounds: [0, 0, 600, 600] })
    expect(shape(evaluate('${a&b}', { vars }))).toEqual({ area: 40000, bounds: [400, 400, 200, 200] })
  })

  it('rotate, mirror and translate move the shape around the tile', () => {
    const vars = { a: square(0, 0, 200) }
    expect(shape(evaluate('${a|rotate(90)}', { vars }))).toEqual({ area: 40000, bounds: [800, 0, 200, 200] })
    expect(shape(evaluate('${a|mirror(x)}', { vars }))).toEqual({ area: 40000, bounds: [800, 0, 200, 200] })
    expect(shape(evaluate('${a|mirror(y)}', { vars }))).toEqual({ area: 40000, bounds: [0, 800, 200, 200] })
    expect(shape(evaluate('${a|translate(100,50)}', { vars }))).toEqual({ area: 40000, bounds: [100, 50, 200, 200] })
  })

  it('a ref to another feature, and to a circle clip', () => {
    const features = {
      'city.N': { clip: square(0, 0, 1000) },
      well: { clip: { shape: 'circle', cx: 500, cy: 500, r: 100 } }
    }
    const holed = shape(evaluate('${city.N-well}', { features }))
    expect(holed.bounds).toEqual([0, 0, 1000, 1000])
    // the circle is drawn with Bezier arcs, a hair larger than pi r^2
    expect(Math.abs(holed.area - (1000000 - Math.PI * 100 * 100))).toBeLessThan(20)
  })

  it('a template mixes plain path data with an expression', () => {
    const out = evaluate('M0,0 L1,1 ${(M0,0 h10 v10 h-10 Z)+(M5,0 h10 v10 h-10 Z)} L2,2', {})
    expect(out.startsWith('M0,0 L1,1 ')).toBe(true)
    expect(out.endsWith(' L2,2')).toBe(true)
  })
})
