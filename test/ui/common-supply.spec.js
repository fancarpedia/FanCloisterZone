// @vitest-environment jsdom
//
// The common supply of the animations (utils/award-flight COMMON_SUPPLY): today the tile pack
// counter (components/game/TilePackSize.vue) carries its anchor, in the light and the dark theme.

import { describe, it, expect, vi } from 'vitest'

import { mountUi, settle, takeVueProblems } from './mount-ui.js'
import TilePackSize from '@/components/game/TilePackSize.vue'
import { COMMON_SUPPLY, commonSupplyElement } from '@/utils/award-flight'

vi.mock('electron', () => import('./electron-stub.js'))

const THEMES = [['light', false], ['dark', true]]

describe.each(THEMES)('Common supply, %s theme', (name, dark) => {
  it('is the tile pack counter', async () => {
    const wrapper = mountUi(TilePackSize, { dark, propsData: { size: 42 } })
    await settle()
    expect(wrapper.attributes('data-award-from')).toBe(COMMON_SUPPLY)
    expect(commonSupplyElement()).toBe(wrapper.element)
    wrapper.destroy()
    expect(commonSupplyElement()).toBe(null)
    expect(takeVueProblems()).toEqual([])
  })
})
