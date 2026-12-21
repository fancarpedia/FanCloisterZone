// SVG from an add-on (an expansion's icon, an artwork's resources and elements) is inserted into the
// page as markup, where an event attribute or a script would run with everything the app may do -
// on desktop that is any program (SECURITY_AUDIT C2). So before it is inserted it is cleaned: what
// can run code or load a page is removed, drawing stays as it is.

// elements that run code, embed a document or play media
const FORBIDDEN_ELEMENTS = new Set([
  'script', 'foreignobject', 'iframe', 'object', 'embed', 'audio', 'video', 'canvas', 'handler',
  'listener', 'meta', 'link', 'base', 'form', 'input', 'button', 'textarea', 'html', 'body', 'head'
])
// SMIL: only these may not be animated (an animated href becomes a javascript: link)
const ANIMATION_ELEMENTS = new Set(['animate', 'set', 'animatetransform', 'animatemotion', 'discard'])
const LINK_ATTRIBUTES = new Set(['href', 'xlink:href', 'src', 'action', 'formaction', 'data', 'ping'])

const isScriptUrl = value => {
  // whitespace and control characters are ignored by the URL parser: java\nscript: is javascript:
  // eslint-disable-next-line no-control-regex
  const compact = String(value).replace(/[\u0000-\u0020\u007F-\u009F]/g, '').toLowerCase()
  return /^(javascript|vbscript|livescript):/.test(compact) ||
    (compact.startsWith('data:') && !/^data:image\/(png|jpe?g|gif|webp|avif);/.test(compact) && !compact.startsWith('data:image/svg+xml'))
}

const isUnsafeCss = value => /@import|expression\s*\(|javascript:|vbscript:|behavior\s*:|-moz-binding/i.test(String(value))

/**
 * Cleans an SVG element tree in place and returns it. Removed: scripts and everything that embeds
 * a document, every event attribute (on...), links and references that are a script, animations of
 * a link or an event attribute, and style text that imports or scripts.
 */
export function sanitizeSvg (root) {
  if (!root || typeof root.querySelectorAll !== 'function') return root
  const elements = [root, ...root.querySelectorAll('*')]
  elements.forEach(el => {
    const tag = (el.localName || '').toLowerCase()
    if (el !== root && FORBIDDEN_ELEMENTS.has(tag)) {
      el.remove()
      return
    }
    Array.from(el.attributes || []).forEach(attr => {
      const name = attr.name.toLowerCase()
      const local = (attr.localName || name).toLowerCase()
      if (name.startsWith('on') || local.startsWith('on')) {
        el.removeAttributeNode(attr)
      } else if ((LINK_ATTRIBUTES.has(name) || local === 'href') && isScriptUrl(attr.value)) {
        el.removeAttributeNode(attr)
      } else if (name === 'style' && isUnsafeCss(attr.value)) {
        el.removeAttributeNode(attr)
      }
    })
    if (ANIMATION_ELEMENTS.has(tag)) {
      const target = (el.getAttribute('attributeName') || '').toLowerCase()
      if (target.startsWith('on') || target.endsWith('href') || target === 'src') {
        el.remove()
        return
      }
      ;['to', 'from', 'by', 'values'].forEach(a => {
        if (el.hasAttribute(a) && isScriptUrl(el.getAttribute(a).split(';').find(isScriptUrl) || '')) el.remove()
      })
    }
    if (tag === 'style' && isUnsafeCss(el.textContent)) {
      el.remove()
    }
  })
  return root
}

/** A viewBox as four numbers, or the default when the value is anything else. */
export function safeViewBox (value, fallback = '0 0 100 100') {
  const text = String(value == null ? '' : value).trim()
  return /^-?[\d.]+([\s,]+-?[\d.]+){3}$/.test(text) ? text : fallback
}

/** Text for an attribute value written into markup. */
export function escapeAttribute (value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/'/g, '&#39;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}
