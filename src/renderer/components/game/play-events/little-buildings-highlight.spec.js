import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { describe, it, expect } from 'vitest'

const dir = path.dirname(fileURLToPath(import.meta.url))
const read = f => fs.readFileSync(path.join(dir, f), 'utf8')

describe('a score that counted little buildings, hovered in the history', () => {
  it('tells the highlight when the points counted little buildings', () => {
    const ev = read('PointsEvent.vue')
    expect(ev).toContain("this.littleBuildings = (points.items || []).some(it => (it.name || '').startsWith('little-buildings'))")
    // every highlight shape a score uses passes it on (the Royal Privilege highlight too)
    expect(ev.match(/littleBuildings: this\.littleBuildings/g)).toHaveLength(4)
  })

  it('opens each counted building in its own silhouette, with the margin a Bards note gets', () => {
    const layer = read('../layers/EmphasizeLayer.vue')
    expect(layer).toContain('<filter id="emphasis-silhouette-lb"')
    expect(layer).toContain('<feMorphology operator="dilate" radius="25" />')
    expect(layer).toContain('filter="url(#emphasis-silhouette-lb)"')
    expect(layer).toContain('if (!this.emphasis.littleBuildings) return []')
  })

  it('places the buildings as the board draws them', () => {
    const tokens = read('../layers/TokenLayer.vue')
    const layer = read('../layers/EmphasizeLayer.vue')
    expect(tokens).toContain("upright(180, 180)")
    expect(tokens).toContain("upright(132, 270)")
    expect(layer).toContain("LB_TOWER: { src: require('~/assets/figures/lb_tower.png'), w: 220, h: 450, cx: 132, cy: 270 }")
    // an <image> without a size opens nothing in the mask
    expect(layer).toContain(':href="b.src" :width="b.w" :height="b.h"')
    expect(layer).toContain("'translate(500 400) ' + this.transformPosition(pos) + ' ' + this.upright(art.cx, art.cy)")
  })

  it('lights a placed little building the same way, when its placement is hovered', () => {
    expect(read('TokenPlacedEvent.vue')).toContain("littleBuildings: this.ev.token.startsWith('LB_')")
  })
})
