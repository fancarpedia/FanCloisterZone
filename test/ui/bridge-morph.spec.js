// @vitest-environment jsdom
//
// A bridge flying onto the board turns, near the end of its flight, from the supply's piece into
// the bridge as the board draws it (utils/piece-flights bridgeMorph); a tower piece does not.

import { describe, it, expect, vi } from 'vitest'

vi.mock('electron', () => import('./electron-stub.js'))

const flyToken = vi.fn(() => Promise.resolve())
vi.mock('@/utils/token-flight', async importOriginal => ({ ...(await importOriginal()), flyToken }))

const { bridgeMorph, flyPlacedPieces } = await import('@/utils/piece-flights')

const SVG_NS = 'http://www.w3.org/2000/svg'

describe('a bridge comes down as the board draws it', () => {
  it("the board's bridge shape, without its own turn: the flight turns it as it lies there", () => {
    const content = document.createElement('div')
    const piece = document.createElement('img')
    content.appendChild(piece)
    const path = document.createElementNS(SVG_NS, 'path')
    path.setAttribute('d', 'M 0 540 L 900 540 Z')
    path.setAttribute('fill', 'red')
    path.setAttribute('transform', 'rotate(90 450 450)')
    path.setAttribute('data-place-anchor', 'bridge-1,2-NS')
    bridgeMorph(content, path, 500)
    const svg = content.querySelector('svg.bridge-morph')
    expect(svg.getAttribute('viewBox')).toBe('-10 350 920 200')
    const shape = svg.querySelector('path')
    expect(shape.getAttribute('fill')).toBe('red')
    expect(shape.getAttribute('transform')).toBe(null)
    expect(shape.getAttribute('data-place-anchor')).toBe(null)
    // no Web Animations here: the end state at once — the piece gone, the bridge shown
    expect(svg.style.opacity).toBe('1')
    expect(piece.style.opacity).toBe('0')
    // the board's own stays as it is
    expect(path.getAttribute('transform')).toBe('rotate(90 450 450)')
  })

  it('nothing to turn into: nothing done', () => {
    const content = document.createElement('div')
    expect(() => bridgeMorph(content, null, 500)).not.toThrow()
    expect(content.children.length).toBe(0)
  })

  it('a bridge placed flies with it; a tower piece without', () => {
    document.body.innerHTML = '<div data-token-anchor="0-BRIDGE"><span class="token-image"></span></div><div data-token-anchor="0-TOWER_PIECE"><span class="token-image"></span></div>'
    const before = { history: [{ turn: 1, player: 0, events: [] }] }
    const after = {
      history: [{
        turn: 1,
        player: 0,
        events: [
          { type: 'token-placed', token: 'BRIDGE', player: 0, to: { position: [1, 2], location: 'NS' } },
          { type: 'token-placed', token: 'TOWER_PIECE', player: 0, to: { position: [3, 4] } }
        ]
      }]
    }
    flyPlacedPieces(before, after, () => 'color-0', true)
    expect(flyToken).toHaveBeenCalledTimes(2)
    expect(flyToken.mock.calls[0][3].morph).toBe(bridgeMorph)
    expect(flyToken.mock.calls[1][3].morph).toBe(undefined)
  })
})
