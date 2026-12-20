import { describe, it, expect, vi } from 'vitest'

import { COMMUNITY_LINKS, communityMenuItems } from './community-links'

describe('Community menu', () => {
  it('groups Discord, the official sites, the forums and the wiki, split by separators', () => {
    const items = communityMenuItems(() => {})
    expect(items.map(i => i.type === 'separator' ? '---' : i.label)).toEqual([
      'FCZ Discord',
      '---',
      'Hans im Glück',
      'Carcassonne & Co.',
      '---',
      'Carcassonne Central',
      'Carcassonne-Forum.de',
      'CarcassonneForum.cz',
      '---',
      'WikiCarpedia'
    ])
  })

  it('a click opens the site in the browser', () => {
    const open = vi.fn()
    communityMenuItems(open)[2].click()
    expect(open).toHaveBeenCalledWith('https://www.hans-im-glueck.de/')
  })

  it('every link is https', () => {
    for (const link of COMMUNITY_LINKS.filter(Boolean)) expect(link.url.startsWith('https://')).toBe(true)
  })
})
