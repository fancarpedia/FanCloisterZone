import MarkdownIt from 'markdown-it'

// Release notes come from the GitHub Releases API as Markdown (GitHub Flavored) and end up in
// AppUpdateBox through v-html, so the HTML made here must be safe to inject:
//  - html: false — raw HTML in the release body is escaped, never rendered (no <script>, no
//    <img onerror>, no iframes);
//  - markdown-it's own link validation drops javascript:, vbscript:, file: and non-image data:
//    URLs, so such a link stays plain text;
//  - every remaining link opens outside the app (AppUpdateBox hands it to the system browser),
//    and is marked target=_blank / rel=noopener noreferrer as well.
// linkify + breaks match how GitHub shows a release: bare URLs become links and a single newline
// is a line break.
const md = new MarkdownIt({
  html: false,
  linkify: true,
  breaks: true,
  typographer: false
})
// markdown-it 15 (linkify-it 6) no longer links www.example.com or a bare example.com by
// default; GitHub does link www. addresses in a release, and 14 linked both: keep that.
md.linkify.set({ fuzzyLink: true })

const defaultLinkOpen = md.renderer.rules.link_open ||
  ((tokens, idx, options, env, self) => self.renderToken(tokens, idx, options))

md.renderer.rules.link_open = (tokens, idx, options, env, self) => {
  const token = tokens[idx]
  token.attrSet('target', '_blank')
  token.attrSet('rel', 'noopener noreferrer')
  return defaultLinkOpen(tokens, idx, options, env, self)
}

// HTML comments (GitHub's release templates leave `<!-- … -->` hints behind) would otherwise
// show up as escaped text, since raw HTML is not rendered.
const HTML_COMMENT = /<!--[\s\S]*?-->/g

/**
 * Turn a GitHub release body (Markdown) into safe HTML for the update box.
 * @param {string|null|undefined} body - the release body
 * @param {string} [fallback] - shown (escaped) when the body is empty, e.g. the tag name
 * @returns {string} HTML
 */
export function renderReleaseNotes (body, fallback = '') {
  const text = typeof body === 'string' ? body.replace(HTML_COMMENT, '').trim() : ''
  if (!text) {
    return fallback ? md.utils.escapeHtml(String(fallback)) : ''
  }
  return md.render(text)
}

export default renderReleaseNotes
