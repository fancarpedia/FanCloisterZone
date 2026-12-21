const path = require('path')

const PROJECT_ROOT = path.join(__dirname, '..', '..')
const SRC_DIR = path.join(PROJECT_ROOT, 'src')

const config = {
  ELECTRON_RELAUNCH_CODE: 250, // valid range in unix system: <1,255>
  ELECTRON_INSPECTION_PORT: 5858,
  SERVER_PORT: 8900,
  SERVER_HOST: 'http://localhost',

  PROJECT_ROOT,
  RESOURCES_DIR: path.join(SRC_DIR, 'extraResources'),
  DIST_DIR: path.join(PROJECT_ROOT, 'dist')
}

module.exports = Object.freeze(config)
