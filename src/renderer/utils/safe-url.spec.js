import { describe, it, expect, vi, beforeEach } from 'vitest'

import { shell } from 'electron'
import { isSafeExternalUrl, openExternal } from './safe-url'

vi.mock('electron', () => ({ shell: { openExternal: vi.fn() } }))

describe('links that leave the app', () => {
  beforeEach(() => {
    shell.openExternal.mockClear()
    vi.spyOn(console, 'warn').mockImplementation(() => {})
  })

  it('accepts web addresses', () => {
    expect(isSafeExternalUrl('https://wikicarpedia.com/car/Main_Page')).toBe(true)
    expect(isSafeExternalUrl('http://example.com/rules?x=1#top')).toBe(true)
    expect(isSafeExternalUrl('  HTTPS://Example.com ')).toBe(true)
  })

  it('refuses everything that is not a web address', () => {
    const refused = [
      'file:///C:/Windows/System32/calc.exe',
      '\\\\server\\share\\run.bat',
      'javascript:alert(1)',
      'data:text/html,<script>1</script>',
      'ms-msdt:/id PCWDiagnostic',
      'smb://server/share',
      'mailto:someone@example.com',
      'app://./index.html',
      'https://user:password@example.com/',
      '/relative/path',
      'example.com',
      '',
      null,
      undefined,
      42,
      { href: 'https://example.com' },
      'https://example.com/' + 'a'.repeat(3000)
    ]
    refused.forEach(url => expect(isSafeExternalUrl(url), String(url).slice(0, 40)).toBe(false))
  })

  it('opens a web address and nothing else', () => {
    expect(openExternal('https://example.com/a')).toBe(true)
    expect(shell.openExternal).toHaveBeenCalledWith('https://example.com/a')
    expect(openExternal('file:///etc/passwd')).toBe(false)
    expect(openExternal(null)).toBe(false)
    expect(shell.openExternal).toHaveBeenCalledTimes(1)
  })
})
