// What the app may do over the network by itself (PRIVACY.md). On its first start the app asks
// (components/FirstStartDialog.vue) and does none of it until the player has answered; later the
// same switches are in Settings > System > Privacy. The classic artwork has no switch: the game
// needs it, so it is downloaded as soon as the player has answered.

export const NETWORK_SWITCHES = ['autoConnectOnline', 'checkForUpdates', 'autoDownloadAddons', 'discordStatus']

/** Has the player answered the first-start question? Missing settings: not asked yet. */
export function isAnswered (settings) {
  return !!settings && settings.privacyAsked !== false
}

/** May the app do `key` (one of NETWORK_SWITCHES) by itself? */
export function isAllowed (settings, key) {
  return isAnswered(settings) && settings[key] !== false
}
