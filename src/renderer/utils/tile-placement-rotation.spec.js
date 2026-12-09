import { describe, it, expect } from 'vitest'

import { preferredRotation } from './tile-placement-rotation'

const BRIDGE = { position: [0, 0], location: 'NS', feature: 'Bridge' }

describe('default rotation of a tile entering a placement square', () => {
  it('keeps a legal rotation that needs no bridge', () => {
    expect(preferredRotation(90, [0, 90, 180], {})).toBe(90)
    expect(preferredRotation(90, [0, 90, 180], undefined)).toBe(90)
  })

  it('turns an illegal rotation to the first legal one going clockwise', () => {
    expect(preferredRotation(90, [0, 270], undefined)).toBe(270)
    expect(preferredRotation(270, [0, 180], {})).toBe(0)
  })

  it('turns away from a rotation that needs a bridge when a bridge-free one exists', () => {
    expect(preferredRotation(0, [0, 90, 180, 270], { 0: BRIDGE })).toBe(90)
    expect(preferredRotation(0, [0, 180], { 0: BRIDGE })).toBe(180)
    // clockwise from the shown rotation, wrapping round
    expect(preferredRotation(270, [0, 90, 270], { 270: BRIDGE, 0: BRIDGE })).toBe(90)
  })

  it('skips illegal and bridge rotations alike', () => {
    expect(preferredRotation(90, [0, 90, 180], { 90: BRIDGE, 180: BRIDGE })).toBe(0)
  })

  it('keeps a bridge rotation when every rotation needs a bridge', () => {
    expect(preferredRotation(90, [0, 90], { 0: BRIDGE, 90: BRIDGE })).toBe(90)
    expect(preferredRotation(180, [0, 90], { 0: BRIDGE, 90: BRIDGE })).toBe(0)
  })

  it('reads bridges keyed by rotation strings (JSON object keys)', () => {
    expect(preferredRotation(0, [0, 90], { '0': BRIDGE })).toBe(90)
  })

  it('without options keeps the shown rotation', () => {
    expect(preferredRotation(180, [], {})).toBe(180)
  })
})
