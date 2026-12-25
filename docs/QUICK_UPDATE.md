# Quick update

A full installer is 130 MB (Windows, Linux) to 240 MB (macOS, universal), nearly all of it
Electron, which rarely changes. A quick update downloads only the app's own code and data, an
**app pack** of about 10 MB, and starts it after a restart of the app. The same pack serves
Windows, macOS and Linux.

It is **off until two public keys are listed** in `src/loader/keys.js` (see "Setting it up"), and
the release build makes packs **for alpha releases only** until `QUICK_UPDATE_CHANNELS` at the top
of `.github/workflows/build.yaml` is set to `all`.

## How it works

| Part | Where | What it does |
|---|---|---|
| Loader | `src/loader/` | The packaged app's entry point. Starts the newest pack that passes every check, else the installed files. |
| Pack build | `build-scripts/quick-update/` | `build-pack.js` makes the zip and its manifest, `sign-pack.js` signs the manifest, `make-keys.js` creates a key pair. |
| Download | `src/main/modules/quickUpdate.js` | Finds the pack of a release, downloads and unpacks it, tidies old packs. |
| Update box | `src/renderer/components/QuickUpdater.vue` | "Quick update (10 MB)", progress, "Restart now"; the full installer stays one click away. |
| Release build | `.github/workflows/build.yaml` | Job `plan` decides whether installers are needed; `pack` and `sign-pack` add three files to the release. |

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

Nothing changes in what you do: push a `v*` tag. The `plan` job
(`build-scripts/quick-update/plan-release.js`) then decides what the release needs and prints why:

- **Quick-only release**: the pack alone, no installers, done in a few minutes and without a
  macOS runner. Chosen when an earlier release of the same app (alpha or not) and the same x.y
  is published with the Windows and Linux installers and a pack (the macOS installer may still
  be on its way), its app knows releases without installers,
  and nothing of the "shell" changed since: Electron, electron-builder, `src/loader/`,
  `builder.config.js`, `build/icons/`. That release is the **base**.
- **Full release**: installers and the pack. Everything else: the first release of an x.y, a new
  Electron, a changed loader or key list, a release while quick updates are off for its channel,
  and whenever the job cannot decide. It becomes the new base.

To get installers no matter what, put `[full build]` into the message of the tagged commit.

The `plan` job also creates the draft release (for a quick-only release with a note that points
new players to the base release). `sign-pack` signs the pack and adds its three files a few
minutes after the tag, without waiting for the installers. It is
the only job that sees the private key: it installs nothing and runs only `sign-pack.js`, which
uses Node's built-ins. An alpha release is published once the Windows and Linux
installers and the pack are there (see below).

What the app does with it (`src/main/modules/updater.js`):

- It looks at the newest release of its channel, with or without installers. If this
  installation can take it as a quick update, that is offered. The newest release that has an
  installer for the platform, if it is newer than the app, stays available as "Download the full
  installer instead".
- If it cannot (another Electron version, no loader, a pack that failed here), the newest release
  **with** an installer is offered, as before quick updates. After installing it the app finds
  the quick update to the newest release by itself.
- A new player installs the base release and gets the rest as a quick update on the first start.

Things to know:

- An app from before this change (v7.4.0-alpha.100 and older) only looks at releases with
  installers. So the first release after it is a full one (the `plan` job sees to that), and
  players on older versions reach quick-only releases in two steps: the base first.
- On Linux, versions older than v7.4.0-alpha.100 update through electron-updater, which reads
  GitHub's newest release. While that is a quick-only release their in-app update fails, and they
  have to download the AppImage of the base release by hand once.
- GitHub's "latest release" can be one without installers. Its notes link to the base release;
  link the download page of a website to the base as well.
- An alpha release does not wait for its macOS build. The macOS installer is a job of its own
  (`release-mac`), and `name-release` titles and **publishes the release once the Windows and
  Linux installers and the pack are there**. The macOS job adds its files to the published
  release when it ends (electron-builder itself uploads only into a draft, so each installer job
  has a step that adds what the release lacks). Until then Mac players with the loader take the
  quick update; a new Mac installation has to wait for the .dmg.
- When the Windows or Linux build fails, or the pack cannot be signed, the release stays a draft
  to fix and publish by hand. A failed macOS build does not hold the release back: rerun that
  job, and its files are added.
- Stable and beta releases are not published by the build: they stay drafts, as before.

To try a pack by hand: `FCZ_CHANNEL=alpha yarn build && FCZ_CHANNEL=alpha yarn build-pack`, then
`QUICK_UPDATE_PRIVATE_KEY="$(cat key.pem)" node build-scripts/quick-update/sign-pack.js <pack.json> <pack.zip>`.

## Tests

- `test/quick-update-loader.spec.js`: the loader's checks: signatures, changed, added and removed
  files, symlinks, a broken state file, which pack starts, going back.
- `src/main/modules/quickUpdate.spec.js`: release files, offers, size limits, redirects, unpacking,
  tidying, against a local server and a throw-away key.
- `test/quick-update-plan.spec.js`: installers or the pack alone, for the release build.
- `src/main/modules/updater.spec.js`: which release is offered when the newest has no installers.

The loader is the one part a quick update cannot fix. Change `src/loader/` only with care, and
raise `LOADER_VERSION` in `core.js` (and `minLoader` of the packs that need it) when a pack
comes to depend on a newer loader.
