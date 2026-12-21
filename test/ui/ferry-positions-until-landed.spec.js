// @vitest-environment jsdom
//
// The ferry's possible positions (FerryChangeLayer) stay on the board till the placed ferry has
// landed — not gone the moment it is chosen — and are left alone when another ferry choice has
// shown its own positions meanwhile.

import { describe, it, expect, vi } from 'vitest'

import FerryPhaseAction from '@/components/game/actions/FerryPhaseAction.vue'
import { queueAnimation } from '@/utils/animation-queue'

vi.mock('electron', () => import('./electron-stub.js'))

const storeWith = options => {
  const layers = { FerryChangeLayer: { options } }
  return { state: { board: { layers } }, dispatch: vi.fn() }
}

describe('FerryPhaseAction: the positions till the ferry lands', () => {
  it('hidden only once the flight has ended', async () => {
    const $store = storeWith([[0, 0, 'NS']])
    let land
    queueAnimation(() => new Promise(resolve => { land = resolve })) // the ferry flying
    const hiding = FerryPhaseAction.methods.hideLayer.call({ $store })
    await new Promise(resolve => setTimeout(resolve, 20))
    expect($store.dispatch).not.toHaveBeenCalled()
    land()
    await hiding
    expect($store.dispatch).toHaveBeenCalledWith('board/hideLayer', { layer: 'FerryChangeLayer' })
  })

  it('another ferry choice shown meanwhile: its positions stay', async () => {
    const $store = storeWith([[0, 0, 'NS']])
    const hiding = FerryPhaseAction.methods.hideLayer.call({ $store })
    $store.state.board.layers.FerryChangeLayer.options = [[1, 0, 'WE']]
    await hiding
    expect($store.dispatch).not.toHaveBeenCalled()
  })
})
