// The oldest save this app will open: anything written by an EARLIER app version is refused
// (game.js compares with semver `<`). Raised for the same reason as the protocol below - a save
// can now carry ROTATE_TILE in its replay, which an older app cannot apply.
//
// It tracks the app's own version from package.json, prerelease tag included, because semver puts
// 7.1.0-alpha.1 BEFORE 7.1.0: a bare '7.1.0' here would make this build refuse its own saves.
// 7.2.0: the engine plays differently (supply tiles / TileFromSupplyPhase, Kingdom Palace, pre-draw,
// Keep Building, rule fixes) — a 7.1 replay is no longer guaranteed to end in the same state.
// 7.3.0: Watchtowers became an opt-out element (`watchtower`) — a 7.2 save never sets it, so its
// replay would be played without Watchtowers on the 7.3 engine and end in a different state.
// (The network protocol is 7.3.0 too - see below.)
export const SAVED_GAME_COMPATIBILITY = '7.3.0-alpha.1'

// The network protocol version. It is BOTH the current and the minimum accepted version: the
// handshake compares it for exact equality (localServer.js), so a client only talks to a peer
// announcing the very same number and there is no older protocol to fall back to.
//
// 7.1.0 is the first version carrying ROTATE_TILE and the engine's `tileRotation` state - an
// older peer neither sends nor understands either, so 6.2.0 clients are intentionally refused.
// 7.2.0: every client runs its own engine on the same moves, and the 7.2 engine plays some of them
// differently (supply tiles, Kingdom Palace, pre-draw, Keep Building, rule fixes) — a 7.1 peer
// would drift out of sync mid-game, so it is refused.
// 7.3.0: Watchtowers became an opt-out element (the 7.3 engine plays a 7.2 setup differently) and the
// online game gained Ready, turn-based proposals, live setup edits, web seats - a 7.2 peer is refused
// (the server records the creator's protocol with the game and refuses joins that do not fit it).
// 7.4.0: a new game's starting configuration is turned by a random quarter turn (the engine's
// GAME_SETUP `randomStartRotation`), and the owner hands the turned setup (`startRotated`) to the
// server right after the start (UPDATE_GAME_SETUP / GAME_UPDATE during play). A 7.3 peer would
// start from the unturned configuration (its board out of sync) and takes that GAME_UPDATE for a
// setup change, leaving the game for the seats page - so it is refused.
export const NETWORK_PROTOCOL_COMPATIBILITY = '7.4.0'

// The lowest protocol this app can play with, announced in HELLO next to protocolVersion. The
// server passes both on in the online players list, where the client marks incompatible players
// (utils/protocol-compat.js). Equal to the current protocol while nothing older is supported.
export const NETWORK_PROTOCOL_MINIMUM = '7.4.0'
