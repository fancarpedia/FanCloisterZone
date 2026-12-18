// Stand-in for the `electron` module in the UI smoke tests: each spec has
//   vi.mock('electron', () => import('./electron-stub.js'))
// The renderer talks to the main process through these, and in a test nothing answers.
const noop = () => {}

export const ipcRenderer = {
  on: noop,
  once: noop,
  off: noop,
  removeListener: noop,
  removeAllListeners: noop,
  send: noop,
  sendSync: () => null,
  invoke: async () => null
}

export const shell = {
  openExternal: async () => {},
  openPath: async () => '',
  showItemInFolder: noop
}

export const webUtils = {
  getPathForFile: () => ''
}

export const clipboard = {
  writeText: noop,
  readText: () => ''
}

export default { ipcRenderer, shell, webUtils, clipboard }
