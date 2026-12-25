const https = require('https')
const fs = require('fs')

const ENGINE_VERSION = 'v7.4.0-alpha.28'
const ENGINE_FILE = 'jcz-engine.js'
const VERSION_MARKER = '.engine-version'
const RELEASE_URL = `https://github.com/fancarpedia/JCloisterZoneEngine/releases/download/${ENGINE_VERSION}/`
const ENGINE_URL = RELEASE_URL + ENGINE_FILE
// What the AI of that engine plays (its AiCapabilities), released beside the bundle. The client
// keeps the file of the pinned engine in the repository (utils/ai-support.js reads it), and this
// script refreshes it with the engine: after raising ENGINE_VERSION, commit the changed file.
// An engine release from before the AiCapabilities has no such asset: the file is then kept.
const AI_MANIFEST_FILE = 'ai-capabilities.json'
const AI_MANIFEST_DEST = 'src/renderer/utils/' + AI_MANIFEST_FILE

function download (url, dest) {
  return new Promise((resolve, reject) => {
    https
      .get(url, res1 => {
        // GitHub redirects release-asset URLs to the actual storage location. No redirect means
        // no asset — typically the release does not exist because that engine version was never
        // built and published. Report it instead of calling https.get(undefined), which throws.
        if (!res1.headers.location) {
          reject(new Error(
            `HTTP ${res1.statusCode} and no redirect for ${url}\n` +
            `  The release asset does not exist — is engine ${ENGINE_VERSION} built and published?`
          ))
          return
        }
        https
          .get(res1.headers.location, res2 => {
            if (res2.statusCode !== 200) {
              reject(new Error(`HTTP ${res2.statusCode} for ${url}`))
              return
            }
            const w = fs.createWriteStream(dest)
            res2.pipe(w)
            w.on('finish', () => w.close(resolve))
            w.on('error', reject)
            res2.on('error', reject)
          })
          .on('error', reject)
      })
      .on('error', reject)
  })
}

const haveCurrent =
  fs.existsSync(ENGINE_FILE) &&
  fs.existsSync(VERSION_MARKER) &&
  fs.readFileSync(VERSION_MARKER, 'utf8').trim() === ENGINE_VERSION

if (haveCurrent) {
  console.log(`Engine ${ENGINE_VERSION} already present (${ENGINE_FILE}).`)
} else {
  console.log(`Downloading engine ${ENGINE_VERSION} -> ${ENGINE_FILE} ...`)
  download(ENGINE_URL, ENGINE_FILE)
    .then(() => {
      fs.writeFileSync(VERSION_MARKER, ENGINE_VERSION)
      console.log('Engine downloaded.')
      const tmp = AI_MANIFEST_DEST + '.download'
      return download(RELEASE_URL + AI_MANIFEST_FILE, tmp)
        .then(() => {
          // a broken file must not replace a good one
          const { engine, levels, elements, rules } = JSON.parse(fs.readFileSync(tmp, 'utf8'))
          if (!Array.isArray(levels) || !Array.isArray(elements) || !Array.isArray(rules)) throw new TypeError('not an AI manifest')
          // only what the client reads: engines up to v7.4.0-alpha.27 also list the levels of each
          // AiCapability, which are the engine's own business
          fs.writeFileSync(AI_MANIFEST_DEST, JSON.stringify({ engine, levels, elements, rules }, null, 2) + '\n')
          fs.unlinkSync(tmp)
          console.log(`AI capabilities of engine ${ENGINE_VERSION} -> ${AI_MANIFEST_DEST}`)
        })
        .catch(err => {
          if (fs.existsSync(tmp)) fs.unlinkSync(tmp)
          console.warn(
            `No ${AI_MANIFEST_FILE} for engine ${ENGINE_VERSION} (${err.message.split('\n')[0]}); ` +
            `keeping ${AI_MANIFEST_DEST}.`
          )
        })
    })
    .catch(err => {
      console.error('Engine download failed:', err.message)
      process.exit(1)
    })
}
