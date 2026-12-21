import { createHash } from 'crypto'
import { readFileSync } from 'fs'

// sha256 (hex) of a file, synchronously (was the sha256-file package). The web build's fs stub
// serves readFileSync from the bytes of files written in this session (web-build/stubs/fs.js),
// and its crypto stub hashes synchronously too.
export function sha256File (path) {
  return createHash('sha256').update(readFileSync(path)).digest('hex')
}
