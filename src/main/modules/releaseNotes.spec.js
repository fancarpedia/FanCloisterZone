import { describe, it, expect } from 'vitest'

import { renderReleaseNotes } from './releaseNotes'

describe('renderReleaseNotes', () => {
  it('renders headings, lists and emphasis', () => {
    const html = renderReleaseNotes('## What\'s Changed\n\n- **New** expansion\n- _Fixed_ scoring')
    expect(html).toContain('<h2>What\'s Changed</h2>')
    expect(html).toContain('<ul>')
    expect(html).toContain('<li><strong>New</strong> expansion</li>')
    expect(html).toContain('<li><em>Fixed</em> scoring</li>')
  })

  it('renders GitHub flavoured tables and strikethrough', () => {
    const html = renderReleaseNotes('| a | b |\n|---|---|\n| 1 | 2 |\n\n~~old~~')
    expect(html).toContain('<table>')
    expect(html).toContain('<th>a</th>')
    expect(html).toContain('<td>2</td>')
    expect(html).toContain('<s>old</s>')
  })

  it('turns a single newline into a line break, like GitHub releases', () => {
    expect(renderReleaseNotes('first line\nsecond line')).toContain('first line<br>\nsecond line')
  })

  it('links bare URLs and opens every link outside the app', () => {
    const html = renderReleaseNotes('See https://github.com/fancarpedia/FanCloisterZone and [wiki](https://wikicarpedia.com)')
    expect(html).toContain('<a href="https://github.com/fancarpedia/FanCloisterZone" target="_blank" rel="noopener noreferrer">')
    expect(html).toContain('<a href="https://wikicarpedia.com" target="_blank" rel="noopener noreferrer">wiki</a>')
  })

  it('links www. addresses and bare domains too (markdown-it 15 needs fuzzyLink for it)', () => {
    const html = renderReleaseNotes('Rules at www.wikicarpedia.com/car/Main_Page or wikicarpedia.com')
    expect(html).toContain('<a href="http://www.wikicarpedia.com/car/Main_Page" target="_blank" rel="noopener noreferrer">www.wikicarpedia.com/car/Main_Page</a>')
    expect(html).toContain('<a href="http://wikicarpedia.com" target="_blank" rel="noopener noreferrer">wikicarpedia.com</a>')
  })

  it('escapes raw HTML instead of rendering it', () => {
    const html = renderReleaseNotes('<script>alert(1)</script>\n\n<img src=x onerror="alert(1)">')
    expect(html).not.toContain('<script')
    expect(html).not.toContain('<img')
    expect(html).toContain('&lt;script&gt;')
  })

  it('does not make links of unsafe URLs', () => {
    const html = renderReleaseNotes('[click](javascript:alert(1)) [file](file:///etc/passwd)')
    expect(html).not.toContain('href="javascript:')
    expect(html).not.toContain('href="file:')
  })

  it('drops HTML comments left by release templates', () => {
    const html = renderReleaseNotes('<!-- hidden hint -->\nVisible text')
    expect(html).not.toContain('hidden hint')
    expect(html).not.toContain('&lt;!--')
    expect(html).toContain('Visible text')
  })

  it('falls back (escaped) when the body is empty', () => {
    expect(renderReleaseNotes('', 'v7.3.6')).toBe('v7.3.6')
    expect(renderReleaseNotes(null, 'v7.3.6')).toBe('v7.3.6')
    expect(renderReleaseNotes('  <!-- only a comment -->  ', 'v7.3.6')).toBe('v7.3.6')
    expect(renderReleaseNotes(undefined, '<b>v1</b>')).toBe('&lt;b&gt;v1&lt;/b&gt;')
    expect(renderReleaseNotes(undefined)).toBe('')
  })

  it('renders a typical GitHub release body', () => {
    const body = [
      '## What\'s Changed',
      '* Royal Privileges by @someone in https://github.com/fancarpedia/FanCloisterZone/pull/123',
      '',
      '**Full Changelog**: https://github.com/fancarpedia/FanCloisterZone/compare/v7.3.5...v7.3.6'
    ].join('\r\n')
    const html = renderReleaseNotes(body)
    expect(html).toContain('<h2>What\'s Changed</h2>')
    expect(html).toContain('href="https://github.com/fancarpedia/FanCloisterZone/pull/123"')
    expect(html).toContain('<strong>Full Changelog</strong>')
    expect(html).toContain('href="https://github.com/fancarpedia/FanCloisterZone/compare/v7.3.5...v7.3.6"')
  })
})
