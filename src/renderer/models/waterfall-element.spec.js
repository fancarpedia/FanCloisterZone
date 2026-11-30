// @vitest-environment jsdom
import { describe, it, expect } from 'vitest'

import { GameElement } from '@/models/elements'
import { Tiles } from '@/plugins/tiles'
import { isAiElement } from '@/utils/ai-support'

// River flow (Cliffs and Waterfalls): the `waterfall` element is offered as soon as a tile has a river
// with a flow direction, is on by default there (the add-on's <impliesAllowed element="waterfall">)
// and can be switched off. On, the engine's RiverFlowCapability applies the flow rules.

const tileXml = river => new DOMParser()
  .parseFromString(`<tile id="X/1"><field>NL NR EL WR</field>${river}</tile>`, 'application/xml')
  .documentElement

describe('river flow element (waterfall)', () => {
  const selector = GameElement.WATERFALL.selector

  it('matches a tile with a river that has a flow direction, not a plain river', () => {
    expect(tileXml('<river flow="E">W E</river>').querySelector(selector)).not.toBeNull()
    expect(tileXml('<river>W E</river>').querySelector(selector)).toBeNull()
    expect(tileXml('<river end="spring">E</river>').querySelector(selector)).toBeNull()
  })

  const tilesWith = set => {
    const t = new Tiles({})
    t.sets = { 'flow-set': { implies: [], impliesAllowed: [], allows: [], ...set } }
    return t
  }

  it('is on by default while waterfall tiles are in the pack, and can be switched (allowed)', () => {
    const t = tilesWith({ impliesAllowed: ['waterfall'], allows: ['waterfall'] })
    expect(t.getDefaultElements({ 'flow-set': 1 }).waterfall).toBe(true)
    expect(t.isElementEnabled(GameElement.WATERFALL, { 'flow-set': 1 }, {})).toBe(true)
  })

  it('is not offered without a waterfall tile', () => {
    const t = tilesWith({ impliesAllowed: ['waterfall'], allows: [] })
    expect(t.getDefaultElements({ 'flow-set': 1 }).waterfall).toBeUndefined()
    expect(t.isElementEnabled(GameElement.WATERFALL, { 'flow-set': 1 }, {})).toBe(false)
  })

  it('does not stop AI players: it only limits where a tile may go', () => {
    expect(isAiElement('waterfall')).toBe(true)
  })
})
