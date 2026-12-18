// @vitest-environment jsdom
//
// The two tile pictures that clip an artwork background (components/game/StandaloneTileImage.vue
// and components/game-setup/Miniboard.vue), in the light and the dark theme: each instance gets
// its own clip-path id (uuidv4 from utils/random, which replaced the uuid package) and its image
// points at it, with no Vue warning or error.

import { describe, it, expect, vi } from 'vitest'

import StandaloneTileImage from '@/components/game/StandaloneTileImage.vue'
import Miniboard from '@/components/game-setup/Miniboard.vue'

import { mountUi, serviceStub, settle, takeVueProblems } from './mount-ui.js'

vi.mock('electron', () => import('./electron-stub.js'))

const THEMES = [['light', false], ['dark', true]]

const noop = () => {}

// an artwork with a background image, so the clip-path is used
const $theme = () => serviceStub({
  on: noop,
  off: noop,
  artworks: {},
  getTileArtwork: () => ({ tileSize: 1000, background: { image: 'bg.png' } }),
  getTileLayers: () => ({ layers: [{ tag: 'rect', props: { width: 10, height: 10 } }] })
})

const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}'

async function clipIds (component, propsData, dark) {
  const wrappers = [0, 1].map(() => mountUi(component, { propsData, dark, mocks: { $theme: $theme() } }))
  await settle()
  const ids = wrappers.map(w => {
    const id = w.find('clipPath').attributes('id')
    expect(id).toMatch(new RegExp(`^clip-${UUID}$`))
    expect(w.find('image').attributes('clip-path')).toBe(`url(#${id})`)
    return id
  })
  for (const w of wrappers) w.destroy()
  expect(takeVueProblems()).toEqual([])
  return ids
}

describe.each(THEMES)('tile images, %s theme', (_name, dark) => {
  it('StandaloneTileImage: a clip-path id of its own per instance', async () => {
    const [a, b] = await clipIds(StandaloneTileImage, { tileId: 'BA/RCr', size: 80 }, dark)
    expect(a).not.toBe(b)
  })

  it('Miniboard: a clip-path id of its own per instance', async () => {
    const tiles = [{ x: 0, y: 0, tile: 'BA/RCr', rotation: 0 }, { x: 1, y: 0, tile: 'BA/C', rotation: 90 }]
    const [a, b] = await clipIds(Miniboard, { tiles, size: 100 }, dark)
    expect(a).not.toBe(b)
  })
})
