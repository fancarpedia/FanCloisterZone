// @vitest-environment jsdom
//
// A six-sided die rolled, in History (components/game/play-events/DiceSixRollEvent.vue), in the
// light and the dark theme: a plain roll shows the die's value; a Gambler's Luck roll shows only
// its outcome, the city's shield token, not the die.

import { describe, it, expect, vi } from 'vitest'

import { mountUi, settle, takeVueProblems } from './mount-ui.js'
import DiceSixRollEvent from '@/components/game/play-events/DiceSixRollEvent.vue'

vi.mock('electron', () => import('./electron-stub.js'))

const THEMES = [['light', false], ['dark', true]]

describe.each(THEMES)('Die roll in History, %s theme', (name, dark) => {
  it('a plain roll shows the die', async () => {
    const wrapper = mountUi(DiceSixRollEvent, { dark, propsData: { ev: { type: 'dice-six-roll', value: 4, positions: [] } } })
    await settle()
    expect(wrapper.findAll('svg circle')).toHaveLength(4)
    expect(wrapper.find('.result').exists()).toBe(false)
    wrapper.destroy()
    expect(takeVueProblems()).toEqual([])
  })

  it("Gambler's Luck shows only the shield it gave", async () => {
    const ev = { type: 'dice-six-roll', value: 4, action: 'gamblers-luck-dice.GAMBLERSLUCKSHIELD_2', positions: [] }
    const wrapper = mountUi(DiceSixRollEvent, { dark, propsData: { ev } })
    await settle()
    expect(wrapper.find('svg').exists()).toBe(false)
    expect(wrapper.find('.result').exists()).toBe(true)
    wrapper.destroy()
    expect(takeVueProblems()).toEqual([])
  })
})
