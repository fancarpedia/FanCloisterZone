// @vitest-environment jsdom
//
// A revealed Royal Privilege token, shown on its tile a while, is not hidden: its face flies back
// to the common supply (TokenLayer.returnRevealed, utils/token-flight flyBack).

import { describe, it, expect, vi } from 'vitest'

vi.mock('electron', () => import('./electron-stub.js'))
vi.mock('@/utils/token-flight', async importOriginal => ({ ...(await importOriginal()), flyBack: vi.fn(() => Promise.resolve()) }))

const { flyBack } = await import('@/utils/token-flight')
const { royalPrivilegeSupply } = await import('@/utils/royal-privileges-flight')
const TokenLayer = (await import('@/components/game/layers/TokenLayer.vue')).default

describe('TokenLayer: a revealed Royal Privilege goes back to the common supply', () => {
  it('its face flies from its tile to the common supply; the board drops it at once', () => {
    const svgNs = 'http://www.w3.org/2000/svg'
    const el = document.createElementNS(svgNs, 'g')
    const anchor = document.createElementNS(svgNs, 'rect')
    anchor.setAttribute('data-reveal', 'k1')
    const face = document.createElementNS(svgNs, 'svg')
    face.setAttribute('data-reveal-face', 'k1')
    el.append(anchor, face)
    const shown = { key: 'k1', position: [1, 2] }
    const ctx = { $el: el, revealing: [shown, { key: 'other' }] }
    TokenLayer.methods.returnRevealed.call(ctx, shown)
    expect(ctx.revealing).toEqual([{ key: 'other' }])
    expect(flyBack).toHaveBeenCalledTimes(1)
    const [from, to, content] = flyBack.mock.calls[0]
    expect(from).toBe(anchor)
    // to the Royal Privileges' own stack in the common supply
    expect(to).toBe(royalPrivilegeSupply)
    // a copy of the face, in an svg of its own
    expect(content.tagName).toBe('svg')
    expect(content.firstChild.getAttribute('data-reveal-face')).toBe('k1')
    expect(content.firstChild).not.toBe(face)
  })
})
