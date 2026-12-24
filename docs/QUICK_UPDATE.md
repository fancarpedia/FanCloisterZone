# Quick update

A full installer is 130 MB (Windows, Linux) to 240 MB (macOS, universal), nearly all of it
Electron, which rarely changes. A quick update downloads only the app's own code and data, an
**app pack** of about 10 MB, and starts it after a restart of the app. The same pack serves
Windows, macOS and Linux.

It is **off until two public keys are listed** in `src/loader/keys.js` (see "Setting it up"), and
the release build makes packs **for alpha releases only** until the `if:` line of the `pack` job in
`.github/workflows/build.yaml` is removed.

## How it works

| Part | Where | What it does |
|---|---|---|
| Loader | `src/loader/` | The packaged app's entry point. Starts the newest pack that passes every check, else the installed files. |
| Pack build | `build-scripts/quick-update/` | `build-pack.js` makes the zip and its manifest, `sign-pack.js` signs the manifest, `make-keys.js` creates a key pair. |
| Download | `src/main/modules/quickUpdate.js` | Finds the pack of a release, downloads and unpacks it, tidies old packs. |
| Update box | `src/renderer/components/QuickUpdater.vue` | "Quick update (10 MB)", progress, "Restart now"; the full installer stays one click away. |
| Release build | `.github/workflows/build.yaml` | Jobs `pack` and `sign-pack` add three files to the release. |

A release with a quick update has three more files:

- `<app>-<version>-pack.zip`: `app/` (package.json, `dist/main`, `dist/renderer`), `jcz-engine.js`,
  `icons/`, `addons/`, `expansions/`, laid out like the installed app's `resources` folder;
- `<app>-<version>-pack.json`: the manifest: app (`fancloisterzone` or `fancloisterzone-alpha`),
  version, the exact Electron version, the zip's size and SHA-512, and every file with its size
  and SHA-256;
- `<app>-<version>-pack.json.sig`: the Ed25519 signature of the manifest's bytes.

The app offers the quick update when the manifest is signed by a listed key, is for this app and
**exactly this Electron version**, and is newer than the running version. In every other case
(no pack, a new Electron, a failed check, no loader) it offers the full installer as before.

The pack is unpacked to `<userData>/quick-update/<version>/`, never into the installed app. On the
next start the loader sets the app's version and app path to the pack and loads its main file.
The app's code looks up its data beside the app folder it was started from
(`app.getAppPath()`, `src/renderer/utils/resources-dir.js`), so it works from either place.

### Going back

A new pack is "pending" until a window of it shows the app (`quick-update.app-ready`). A pack that
throws while loading is given up at once and the app starts again; one that was started twice
without ever showing the app is given up on the third start. The app then runs the previous pack
or the installed files, and that version is not tried again: the full installer is offered.

One older pack is kept to go back to. Packs not newer than the installed app, failed packs and
unfinished downloads are removed, but never a pack that another running copy of the app uses.

## Security

The windows run with Node access, so a forged pack could run anything on the player's computer.
The signature is the only reliable gate: the operating system's checks of downloaded programs
do not look at script files an installed app loads.

- **Signature first.** It is checked over the manifest's bytes as downloaded, before they are
  parsed. Version, sizes and hashes are taken only from the signed manifest.
- **Checked on every start.** `userData` is writable by any program of the user, so the loader
  checks the signature and every file's size and SHA-256 again on each start (about 20 to 30 ms
  for the 340 files, measured on Linux), and refuses a folder that holds anything but the listed
  files (the app loads whatever it finds in `expansions` and `addons`) or a symlink.
- **Only what is listed.** The download stops at the signed size; only listed files are unpacked,
  each to its listed size, so a zip cannot grow. File names that could leave the folder or mean
  something else on Windows or macOS are refused with the manifest.
- **Nothing from a window.** The IPC messages carry no address, path or version; the main process
  downloads what it found in the GitHub release of this app.
- **No switch.** No environment variable, setting or argument changes a key, an address or skips
  a check in a packaged app.
- **The state file is not trusted.** `state.json` only chooses among packs that pass the checks; a
  broken one means the installed files for that start.

What this does **not** protect against:

- A program already running as the player can change a file after the start check, as it can
  change the installed app on Windows today.
- The signature says the pack came from the release build, not that it is harmless: a pack built
  from a compromised dependency is signed like any other, as the installers are built from it.

## Setting it up (once)

1. Create two key pairs, each private key in a file **outside the repository**:

   ```
   node build-scripts/quick-update/make-keys.js ~/fcz-quick-update-release.pem
   node build-scripts/quick-update/make-keys.js ~/fcz-quick-update-backup.pem
   ```

   Each run prints a public key. Add both lines to the list in `src/loader/keys.js` and commit it.
2. On GitHub: Settings > Environments > New environment `quick-update-signing`. Under "Deployment
   branches and tags" allow the tag pattern `v*` only. Add the environment secret
   `QUICK_UPDATE_PRIVATE_KEY` with the whole content of the **release** key file.
3. Keep the **backup** key file offline (not on GitHub, not in a cloud folder). It exists because
   the list of public keys is part of the loader, and the loader changes only with a full
   installer: if the release key leaks, replace the secret with the backup key, and installed
   apps go on accepting quick updates. Then ship a full installer with a new list.
4. Delete the release key file from your computer once the secret is saved.

Players get the loader with the next **full** install; from then on that installation can take
quick updates.

## Releasing

Nothing changes: push a `v*` tag. For an alpha tag the `pack` job builds the pack, `sign-pack`
signs it and adds the three files to the draft release, and the release is published only when
the installers and the pack are there. `sign-pack` is the only job that sees the private key: it
installs nothing and runs only `sign-pack.js`, which uses Node's built-ins.

When a release moves to a **new Electron version**, players download the full installer once; the
pack of that release is then for the new Electron.

To try a pack by hand: `FCZ_CHANNEL=alpha yarn build && FCZ_CHANNEL=alpha yarn build-pack`, then
`QUICK_UPDATE_PRIVATE_KEY="$(cat key.pem)" node build-scripts/quick-update/sign-pack.js <pack.json> <pack.zip>`.

## Tests

- `test/quick-update-loader.spec.js`: the loader's checks: signatures, changed, added and removed
  files, symlinks, a broken state file, which pack starts, going back.
- `src/main/modules/quickUpdate.spec.js`: release files, offers, size limits, redirects, unpacking,
  tidying, against a local server and a throw-away key.

The loader is the one part a quick update cannot fix. Change `src/loader/` only with care, and
raise `LOADER_VERSION` in `core.js` (and `minLoader` of the packs that need it) when a pack
comes to depend on a newer loader.
