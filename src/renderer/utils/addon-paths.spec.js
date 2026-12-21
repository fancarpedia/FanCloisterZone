import path from 'path'
import { describe, it, expect, vi, beforeEach } from 'vitest'

import { isInsidePath, addonFilePath } from './addon-paths'

describe('paths named inside an add-on', () => {
  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
  })

  it.each(['classic', 'expansions/bards.xml', 'artwork/tiles/a.svg', 'a\\b.json', './x.json', 'name..with..dots.xml', 'a/./b'])(
    '%s stays inside', relPath => {
      expect(isInsidePath(relPath)).toBe(true)
      expect(addonFilePath('/addons/x', relPath)).toBe(path.join('/addons/x', relPath))
    })

  it.each([
    '../other/x.xml', 'a/../../x.xml', '..', 'a\\..\\..\\x', '/etc/passwd', '\\\\server\\share\\x',
    'C:\\Windows\\win.ini', 'c:/x', 'C:x', '', 'a\0b', 'x'.repeat(501), null, undefined, 42, ['a'], {}
  ])('%j is not followed', relPath => {
    expect(isInsidePath(relPath)).toBe(false)
    expect(addonFilePath('/addons/x', relPath)).toBe(null)
  })
})
