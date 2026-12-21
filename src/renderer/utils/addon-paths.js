import path from 'path'

// A path named inside an add-on (its manifest's expansions and artworks, an artwork's resources and
// includes) is a file of that add-on. One that is absolute or climbs out with `..` would make the
// app read some other file of the computer (SECURITY_AUDIT C9), so it is not followed.

/** True for a relative path that stays inside its folder. */
export function isInsidePath (relPath) {
  if (typeof relPath !== 'string' || relPath === '' || relPath.length > 500) return false
  if (relPath.includes('\0')) return false
  if (/^[/\\]/.test(relPath) || /^[A-Za-z]:/.test(relPath)) return false // absolute, a drive, a share
  return !relPath.split(/[/\\]/).includes('..')
}

/**
 * The full path of an add-on's own file, or null (with an error in the console) when the name
 * points outside the folder.
 */
export function addonFilePath (folder, relPath) {
  if (!isInsidePath(relPath)) {
    console.error('Add-on path outside its folder, ignored: ' + String(relPath).slice(0, 200))
    return null
  }
  return path.join(folder, relPath)
}
