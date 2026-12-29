import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { describe, it, expect } from 'vitest'

import { isAllowed } from '@/utils/privacy'

// Settings > System > Privacy > "Connect to the Fan server automatically"
const DIR = path.dirname(fileURLToPath(import.meta.url))
const page = fs.readFileSync(path.join(DIR, 'online.vue'), 'utf8')
const body = /\n {4}maybeAutoConnect \(\) \{\n([\s\S]*?)\n {4}\},\n/.exec(page.split('\r').join(''))[1]
// eslint-disable-next-line no-new-func
const maybeAutoConnect = new Function('isAllowed', body)

function connects (settings) {
  const sent = []
  maybeAutoConnect.call({
    autoConnectTried: false,
    settingsLoaded: true,
    engine: {},
    $store: {
      state: { settings: { nickname: 'Anna', ...settings }, networking: {} },
      dispatch: action => sent.push(action)
    }
  }, isAllowed)
  return sent
}

describe('the automatic connection to the Fan server', () => {
  it('on, or not in an older settings file: connects', () => {
    expect(connects({ autoConnectOnline: true })).toEqual(['networking/connectPlayOnlineFan'])
    expect(connects({})).toEqual(['networking/connectPlayOnlineFan'])
  })

  it('off, or not asked yet: stays offline', () => {
    expect(connects({ privacyAsked: false })).toEqual([])
    expect(connects({ autoConnectOnline: false })).toEqual([])
  })
})
