import { shell } from 'electron'

// Links that leave the app: from an add-on's XML, from a server message, from a page of the app.
// Only a web address is opened, and always in the player's browser - never a file, a network share
// or another program's protocol, which the operating system would start (SECURITY_AUDIT C4, C7).

/** True for an absolute http(s) address with a host and without a user name or password. */
export function isSafeExternalUrl (url) {
  if (typeof url !== 'string' || url.length > 2000) return false
  let parsed
  try {
    parsed = new URL(url.trim())
  } catch (e) {
    return false
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false
  return !!parsed.hostname && !parsed.username && !parsed.password
}

/** Opens a web address in the player's browser; anything else is refused. Returns whether it opened. */
export function openExternal (url) {
  if (!isSafeExternalUrl(url)) {
    console.warn('Refused to open a link that is not a web address:', String(url).slice(0, 200))
    return false
  }
  shell.openExternal(url.trim())
  return true
}
