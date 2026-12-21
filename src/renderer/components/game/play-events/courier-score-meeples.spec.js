import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { describe, it, expect } from 'vitest'

import { courierGhosts } from '@/utils/courier-ghosts'

// Courier points (name "courier.<feature>") now carry the followers of the scored feature, like a
// regular score event. Hovering the bullet highlights the feature and draws every scored meeple back
// where it stood, with the amber "counted" ring (EventMeeplesLayer `involved`). No component
// harness here, so the branch is pinned at source level (as castle-score-source.spec.js does).
const DIR = path.dirname(fileURLToPath(import.meta.url))
const CR = String.fromCharCode(13)
const src = fs.readFileSync(path.join(DIR, 'PointsEvent.vue'), 'utf8').split(CR).join('')
const branch = src.slice(src.indexOf("if (name === 'courier' || name.startsWith('courier.')) {"))
const branchBody = branch.slice(0, branch.indexOf('return\n') + 'return'.length)

describe('the PointsEvent courier hover branch', () => {
  it('exists', () => {
    expect(src).toContain("if (name === 'courier' || name.startsWith('courier.')) {")
  })

  it('runs before the generic branch that draws every listed meeple', () => {
    expect(src.indexOf("name === 'courier' || name.startsWith('courier.')")).toBeLessThan(src.indexOf('if (meeples && meeples.length) {'))
  })

  it('highlights the scored feature', () => {
    expect(branchBody).toContain('this.showFeature(feature, extraPoints)')
  })

  it('draws every scored meeple, ringed as counted', () => {
    expect(branchBody).toContain("layer: 'EventMeeplesLayer'")
    expect(branchBody).toContain('props: { meeples: meeples.map(m => ({ ...m, involved: true })), winners: [] }')
  })

  it('draws the courier ghost only when it has moved on since, not over the courier still there', () => {
    expect(branchBody).toContain("courierGhosts(null, at, p => !this.isFairyRemoved('courier', p))")
    expect(courierGhosts(null, { position: [0, 0], feature: 'City', location: 'N' }, () => true)).toEqual([])
    expect(courierGhosts(null, { position: [0, 0], feature: 'City', location: 'N' }, () => false)).toHaveLength(1)
  })

  it('still shows the points breakdown and stops there', () => {
    expect(branchBody).toContain("this.$store.commit('board/pointsExpression', points)")
    expect(branchBody.trim().endsWith('return')).toBe(true)
  })
})
