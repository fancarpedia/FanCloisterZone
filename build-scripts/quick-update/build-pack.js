#!/usr/bin/env node
// Builds the quick update pack of this version from the built app (run `yarn build` first):
//
//   build/quick-update/<name>-<version>-pack.zip    the app's code and data, without Electron
//   build/quick-update/<name>-<version>-pack.json   its manifest, to be signed by sign-pack.js
//
// <name> is fancloisterzone or, with FCZ_CHANNEL=alpha, fancloisterzone-alpha: the two are
// separate apps (builder.config.js) and a pack is only for one of them.
// The pack holds what builder.config.js puts into the installed app's resources folder, except
// the loader and Electron itself. See docs/QUICK_UPDATE.md.
const fs = require('fs')
const path = require('path')
const { readTree, buildPack } = require('./pack-lib')

const ROOT = path.join(__dirname, '..', '..')
const OUT = path.join(ROOT, 'build', 'quick-update')

function githubOutput (line) {
  if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, line + '\n')
}

function main () {
  const keys = require(path.join(ROOT, 'src', 'loader', 'keys.js'))
  if (!keys.length) {
    console.log('Quick update is off: src/loader/keys.js lists no public key. No pack built.')
    githubOutput('enabled=false')
    return
  }

  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'))
  const isAlpha = process.env.FCZ_CHANNEL === 'alpha'
  const app = isAlpha ? 'fancloisterzone-alpha' : 'fancloisterzone'
  const electron = JSON.parse(fs.readFileSync(path.join(ROOT, 'node_modules', 'electron', 'package.json'), 'utf8')).version

  for (const needed of ['dist/main/index.js', 'dist/renderer/index.html', 'jcz-engine.js']) {
    if (!fs.existsSync(path.join(ROOT, needed))) {
      throw new Error(`${needed} is missing: run \`yarn build\` before building the pack`)
    }
  }

  // the installed app's package.json, as far as the app needs it
  const packPkg = {
    name: app,
    ...(isAlpha ? { productName: 'FanCloisterZone Alpha' } : {}),
    version: pkg.version,
    description: pkg.description,
    license: pkg.license,
    author: pkg.author,
    main: './dist/main/index.js'
  }

  const files = [
    { path: 'app/package.json', data: Buffer.from(JSON.stringify(packPkg, null, 2) + '\n') },
    ...readTree(path.join(ROOT, 'dist', 'main'), 'app/dist/main'),
    ...readTree(path.join(ROOT, 'dist', 'renderer'), 'app/dist/renderer'),
    { path: 'jcz-engine.js', data: fs.readFileSync(path.join(ROOT, 'jcz-engine.js')) },
    ...readTree(path.join(ROOT, 'icons'), 'icons'),
    ...readTree(path.join(ROOT, 'src', 'extraResources'), '')
  ]
  const { zip, manifestBytes, manifest } = buildPack({ app, version: pkg.version, electron, files })

  const base = `${app}-${pkg.version}-pack`
  fs.mkdirSync(OUT, { recursive: true })
  fs.writeFileSync(path.join(OUT, base + '.zip'), zip)
  fs.writeFileSync(path.join(OUT, base + '.json'), manifestBytes)
  console.log(`Quick update pack ${base}: ${manifest.files.length} files, ` +
    `${(zip.length / 1024 / 1024).toFixed(1)} MB, for Electron ${electron}`)
  githubOutput('enabled=true')
  githubOutput(`base=${base}`)
}

try {
  main()
} catch (err) {
  console.error('Quick update pack not built:', err.message)
  process.exit(1)
}
