// The Community menu (menu.js, between Game and Help): the Carcassonne community outside the app,
// in groups split by separators — the Fan Edition's own Discord, the official sites (publisher,
// official eshop), the forums, the wiki. Each entry: { key (menu.<key>, prefixed to the name),
// name (the site's own name, not translated), url }; null: a separator.

export const COMMUNITY_LINKS = [
  { key: null, name: 'Discord', url: 'https://discord.gg/CswNeVg3eS' },
  null,
  { key: 'community-publisher', name: 'Hans im Glück', url: 'https://www.hans-im-glueck.de/' },
  { key: 'community-eshop', name: 'Carcassonne & Co.', url: 'https://cundco.de/' },
  null,
  { key: null, name: 'Carcassonne Central', url: 'https://www.carcassonnecentral.com/community/' },
  { key: 'community-forum-german', name: 'carcassonne-forum.de', url: 'https://www.carcassonne-forum.de/' },
  { key: 'community-forum-czech', name: 'carcassonneforum.cz', url: 'https://www.carcassonneforum.cz/' },
  null,
  { key: null, name: 'WikiCarpedia', url: 'https://wikicarpedia.com/' }
]

/**
 * The menu items of the links. `$t(key)`: the translated prefix ("Publisher", "German forum");
 * `open(url)`: opens the site in the browser.
 */
export function communityMenuItems ($t, open) {
  return COMMUNITY_LINKS.map(link => {
    if (!link) return { type: 'separator' }
    const prefix = link.key ? $t('menu.' + link.key) : null
    return { label: prefix ? `${prefix}: ${link.name}` : link.name, click () { open(link.url) } }
  })
}
