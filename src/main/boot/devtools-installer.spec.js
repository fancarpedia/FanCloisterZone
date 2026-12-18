import { createRequire } from 'node:module'

import { describe, it, expect, vi } from 'vitest'

// What `yarn dev` (src/main/boot/index.dev.js) takes from electron-devtools-installer, checked
// against the installed package: the Vue 2 devtools id and the download-only helper (the
// extension is then loaded through session.extensions, not the package's deprecated
// session.loadExtension).

vi.mock('electron', () => ({ app: {}, session: {}, net: {} }))

const require = createRequire(import.meta.url)

describe('electron-devtools-installer (yarn dev)', () => {
  it('has the Vue devtools extension id', async () => {
    const { VUEJS_DEVTOOLS } = await import('electron-devtools-installer')
    expect(VUEJS_DEVTOOLS.id).toBe('nhdogjmejiglipccpnnnanhbledajbpd')
  })

  it('exports downloadChromeExtension(id, { forceDownload }) by name', () => {
    const { downloadChromeExtension } = require('electron-devtools-installer/dist/downloadChromeExtension')
    expect(typeof downloadChromeExtension).toBe('function')
    expect(downloadChromeExtension.length).toBe(1) // (id, options = {})
  })
})
