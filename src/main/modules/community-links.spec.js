import { describe, it, expect, vi } from 'vitest'

import en from '../../renderer/locales/en.json'
import { COMMUNITY_LINKS, communityMenuItems } from './community-links'

describe('Community menu', () => {
  const $t = key => en.menu[key.replace('menu.', '')]

  it('groups Discord, the official sites, the forums and the wiki, split by separators', () => {
    const items = communityMenuItems($t, () => {})
    expect(items.map(i => i.type === 'separator' ? '---' : i.label)).toEqual([
      'Discord',
      '---',
      'Publisher: Hans im Glück',
      'Official eshop: Carcassonne & Co.',
      '---',
      'Carcassonne Central',
      'German forum: carcassonne-forum.de',
      'Czech forum: carcassonneforum.cz',
      '---',
      'WikiCarpedia'
    ])
  })

  it('a click opens the site in the browser', () => {
    const open = vi.fn()
    communityMenuItems($t, open)[2].click()
    expect(open).toHaveBeenCalledWith('https://www.hans-im-glueck.de/')
  })

  it('every link is https and every prefix is translated', () => {
    for (const link of COMMUNITY_LINKS.filter(Boolean)) {
      expect(link.url.startsWith('https://')).toBe(true)
      if (link.key) expect(en.menu[link.key]).toBeTruthy()
    }
  })
})
