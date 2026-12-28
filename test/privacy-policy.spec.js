// PRIVACY.md is also the first page of the Windows installer (build-scripts/installer/privacy-page.nsh)
import fs from 'fs'
import path from 'path'
import { describe, it, expect } from 'vitest'

const root = path.join(__dirname, '..')
const read = file => fs.readFileSync(path.join(root, file), 'utf8')

describe('the privacy policy', () => {
  it('is plain ASCII, which the installer page shows as it is', () => {
    expect([...read('PRIVACY.md')].filter(c => c.charCodeAt(0) > 126)).toEqual([])
  })

  it('is in the installer', () => {
    const include = require('../builder.config.js').nsis.include
    expect(read(include)).toContain('\\PRIVACY.md')
  })

  it('has nothing left to fill in', () => {
    expect(read('PRIVACY.md')).not.toMatch(/TO FILL IN|TODO/)
  })
})
