# Code signing policy

**Status:** FanCloisterZone is applying to the SignPath Foundation. Until a release says otherwise,
its Windows installer is not signed.

Once the application is approved: free code signing provided by [SignPath.io](https://signpath.io/),
certificate by [SignPath Foundation](https://signpath.org/). Windows will then show
"SignPath Foundation" as the publisher.

## What is signed

- Only the Windows installer and program of FanCloisterZone, built from the public repository
  [fancarpedia/FanCloisterZone](https://github.com/fancarpedia/FanCloisterZone).
- Releases are built by GitHub Actions from a version tag
  ([build.yaml](https://github.com/fancarpedia/FanCloisterZone/blob/typescriptengine/.github/workflows/build.yaml)).
- The game engine inside the app is built from the public repository
  [fancarpedia/JCloisterZoneEngine](https://github.com/fancarpedia/JCloisterZoneEngine).
- Every signing request is approved by hand by an approver listed below.
- Third-party programs are not signed as if they were FanCloisterZone.

## Team roles

- Committers and reviewers: [stanolacko](https://github.com/stanolacko)
- Approvers: [stanolacko](https://github.com/stanolacko)

Changes from anyone else are reviewed by a committer before they are merged. Everyone listed here
uses multi-factor authentication for GitHub and for SignPath.

## Privacy

See the [privacy policy](PRIVACY.md).

## Uninstalling

Windows: Settings > Apps > Installed apps > FanCloisterZone > Uninstall.

## Reporting a problem

Report a suspicious file or a problem with a signature on
[Discord](https://discord.gg/CswNeVg3eS).
