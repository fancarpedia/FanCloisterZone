// @vitest-environment jsdom
import { describe, it, expect } from 'vitest'

import { sanitizeSvg, safeViewBox, escapeAttribute } from './svg-sanitize'

const parse = markup => new DOMParser().parseFromString(markup, 'image/svg+xml').documentElement
const clean = markup => sanitizeSvg(parse(markup)).outerHTML

describe('SVG of an add-on is cleaned before it is inserted', () => {
  it('keeps drawing as it is', () => {
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 10 10">' +
      '<defs><linearGradient id="g"><stop offset="0" stop-color="#fff"/></linearGradient></defs>' +
      '<symbol id="s" viewBox="0 0 5 5"><path d="M0 0L5 5" fill="url(#g)" style="stroke: red"/></symbol>' +
      '<g transform="scale(2)"><use href="#s" xlink:href="#s"/><image href="tiles/a.png" width="5" height="5"/>' +
      '<circle cx="1" cy="1" r="1"><animate attributeName="r" values="1;2;1" dur="1s"/></circle><text>Abbey</text></g>' +
      '<style>.a { fill: blue }</style></svg>'
    const out = clean(svg)
    ;['linearGradient', '<symbol id="s"', 'd="M0 0L5 5"', 'style="stroke: red"', 'href="#s"', 'tiles/a.png',
      'attributeName="r"', 'Abbey', '.a { fill: blue }'].forEach(part => expect(out).toContain(part))
  })

  it.each([
    ['an event attribute', '<svg xmlns="http://www.w3.org/2000/svg"><image href="x" onerror="require(\'child_process\').exec(\'calc\')"/></svg>', 'onerror'],
    ['an event attribute in capitals', '<svg xmlns="http://www.w3.org/2000/svg"><g ONLOAD="alert(1)"/></svg>', 'alert'],
    ['an event attribute on the root', '<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"><g/></svg>', 'onload'],
    ['a script', '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>', 'script'],
    ['a script that loads a file', '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"><script xlink:href="evil.js"/></svg>', 'evil.js'],
    ['a foreign object', '<svg xmlns="http://www.w3.org/2000/svg"><foreignObject><iframe xmlns="http://www.w3.org/1999/xhtml" src="https://evil.example"/></foreignObject></svg>', 'evil.example'],
    ['a script link', '<svg xmlns="http://www.w3.org/2000/svg"><a href="javascript:alert(1)"><text>x</text></a></svg>', 'javascript'],
    ['a script link with a line break', '<svg xmlns="http://www.w3.org/2000/svg"><a href="java&#10;script:alert(1)"><text>x</text></a></svg>', 'alert'],
    ['an old-style script link', '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"><a xlink:href=" JavaScript:alert(1)"><text>x</text></a></svg>', 'alert'],
    ['a page as a data address', '<svg xmlns="http://www.w3.org/2000/svg"><use href="data:text/html,&lt;script&gt;alert(1)&lt;/script&gt;"/></svg>', 'data:text'],
    ['an animated link', '<svg xmlns="http://www.w3.org/2000/svg"><a><animate attributeName="href" to="javascript:alert(1)"/><text>x</text></a></svg>', 'animate'],
    ['a set of an event attribute', '<svg xmlns="http://www.w3.org/2000/svg"><set attributeName="onmouseover" to="alert(1)"/></svg>', 'alert'],
    ['a style that imports', '<svg xmlns="http://www.w3.org/2000/svg"><style>@import url(https://evil.example/x.css);</style></svg>', 'evil.example'],
    ['a style attribute that scripts', '<svg xmlns="http://www.w3.org/2000/svg"><g style="background: url(javascript:alert(1))"/></svg>', 'alert']
  ])('removes %s', (label, markup, gone) => {
    expect(clean(markup)).not.toContain(gone)
  })

  it('keeps an embedded picture', () => {
    expect(clean('<svg xmlns="http://www.w3.org/2000/svg"><image href="data:image/png;base64,AAAA"/></svg>')).toContain('data:image/png;base64,AAAA')
  })

  it('takes anything that is no element as it is', () => {
    expect(sanitizeSvg(null)).toBe(null)
  })

  it('a viewBox is four numbers', () => {
    expect(safeViewBox('0 0 64 64')).toBe('0 0 64 64')
    expect(safeViewBox('-1.5,0, 10 20.25')).toBe('-1.5,0, 10 20.25')
    expect(safeViewBox('0 0 1 1"><script>alert(1)</script>')).toBe('0 0 100 100')
    expect(safeViewBox(null)).toBe('0 0 100 100')
  })

  it('an attribute value cannot end its attribute', () => {
    expect(escapeAttribute('x" onload="alert(1)')).toBe('x&quot; onload=&quot;alert(1)')
    expect(escapeAttribute('<a>&\'')).toBe('&lt;a&gt;&amp;&#39;')
  })
})
