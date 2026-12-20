// The Community menu (menu.js, between Game and Help): the Carcassonne community outside the app,
// in groups split by separators — the Fan Edition's own Discord, the official sites (publisher,
// official eshop), the forums, the wiki. Each entry: { name (the site's own name, shown as it is,
// not translated), url }; null: a separator.

export const COMMUNITY_LINKS = [
  { name: 'FCZ Discord', url: 'https://discord.gg/CswNeVg3eS' },
  null,
  { name: 'Hans im Glück', url: 'https://www.hans-im-glueck.de/' },
  { name: 'Carcassonne & Co.', url: 'https://cundco.de/' },
  null,
  { name: 'Carcassonne Central', url: 'https://www.carcassonnecentral.com/community/' },
  { name: 'Carcassonne-Forum.de', url: 'https://www.carcassonne-forum.de/' },
  { name: 'CarcassonneForum.cz', url: 'https://www.carcassonneforum.cz/' },
  null,
  { name: 'WikiCarpedia', url: 'https://wikicarpedia.com/' }
]

/** The menu items of the links. `open(url)`: opens the site in the browser. */
export function communityMenuItems (open) {
  return COMMUNITY_LINKS.map(link => link
    ? { label: link.name, click () { open(link.url) } }
    : { type: 'separator' })
}
