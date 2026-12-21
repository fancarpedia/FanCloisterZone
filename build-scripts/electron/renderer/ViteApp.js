const path = require('path')

const VITE_CONFIG = path.join(__dirname, '..', '..', '..', 'vite.renderer.config.mjs')

/**
 * The renderer step of the build pipeline (docs/VITE_MIGRATION.md): the Vite dev server on
 * SERVER_PORT (the main process's DEV_SERVER_URL), or a production build into dist/renderer.
 * @implements {IStep} of @xpda-dev/core
 */
class ViteApp {
  constructor (logger) {
    this.logger = logger
  }

  async build (isDev) {
    const { createServer, build } = await import('vite')
    if (isDev) {
      this.server = await createServer({ configFile: VITE_CONFIG })
      await this.server.listen()
      this.server.printUrls()
    } else {
      await build({ configFile: VITE_CONFIG })
    }
  }

  async terminate () {
    if (this.server) await this.server.close()
    this.server = null
  }
}

module.exports = ViteApp
