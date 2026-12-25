// The public keys a quick update must be signed with (docs/QUICK_UPDATE.md).
//
// Each entry is the base64 text of an Ed25519 public key, as printed by
//   node build-scripts/quick-update/make-keys.js <file for the private key>
// A pack signed by ANY of them is accepted, so list two: the key the release build signs with
// (its private half is the GitHub secret QUICK_UPDATE_PRIVATE_KEY) and a backup key whose private
// half is kept offline. The loader, and so this list, changes only with a full installer: the
// backup key is the only quick way out if the first one leaks.
//
// An empty list turns quick updates off: no pack is built, offered or loaded.
//
// Never put a private key here.
module.exports = [
  'Sp5/bYc5AUWdgXkm+1m4xNLlO6/+q84qomRe2pzDkhc=',
  '1vjTC7fm0uP0V00euOjIv3m9nMSI1qjWedS/X0OiasU='
]
