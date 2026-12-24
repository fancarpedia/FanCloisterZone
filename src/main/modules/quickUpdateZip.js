import zlib from 'zlib'

// Reading the quick update pack (a zip made by build-scripts/quick-update/zip-writer.js), with
// Node's zlib only. The zip is read from memory after its SHA-512 matched the signed manifest;
// even so nothing here trusts it: every offset is checked against the buffer, and a file is
// inflated only up to the size the caller expects (so a "zip bomb" cannot grow).
// Not supported, and refused: zip64, encryption, methods other than stored and deflate.

const END_SIG = 0x06054B50
const CENTRAL_SIG = 0x02014B50
const LOCAL_SIG = 0x04034B50

function bad (what) {
  const err = new Error(`The pack is not a readable zip: ${what}`)
  err.code = 'bad-zip'
  return err
}

/** The entries of a zip buffer: Map name -> { method, compressedSize, size, dataStart } */
export function readZipDirectory (zip) {
  if (!Buffer.isBuffer(zip) || zip.length < 22) throw bad('too short')
  // the end record, searched from the back (it may be followed by a comment of up to 64 KB)
  let end = -1
  for (let i = zip.length - 22; i >= Math.max(0, zip.length - 22 - 0xFFFF); i--) {
    if (zip.readUInt32LE(i) === END_SIG) {
      end = i
      break
    }
  }
  if (end < 0) throw bad('no end record')
  const count = zip.readUInt16LE(end + 10)
  const dirSize = zip.readUInt32LE(end + 12)
  const dirStart = zip.readUInt32LE(end + 16)
  if (zip.readUInt16LE(end + 4) !== 0 || zip.readUInt16LE(end + 8) !== count) throw bad('more than one disk')
  if (count === 0xFFFF || dirStart === 0xFFFFFFFF || dirSize === 0xFFFFFFFF) throw bad('zip64')
  if (dirStart + dirSize > end) throw bad('directory out of range')

  const entries = new Map()
  let pos = dirStart
  for (let i = 0; i < count; i++) {
    if (pos + 46 > dirStart + dirSize || zip.readUInt32LE(pos) !== CENTRAL_SIG) throw bad('directory entry')
    const flags = zip.readUInt16LE(pos + 8)
    const method = zip.readUInt16LE(pos + 10)
    const compressedSize = zip.readUInt32LE(pos + 20)
    const size = zip.readUInt32LE(pos + 24)
    const nameLength = zip.readUInt16LE(pos + 28)
    const extraLength = zip.readUInt16LE(pos + 30)
    const commentLength = zip.readUInt16LE(pos + 32)
    const localStart = zip.readUInt32LE(pos + 42)
    if (pos + 46 + nameLength + extraLength + commentLength > dirStart + dirSize) throw bad('directory entry')
    const name = zip.toString('utf8', pos + 46, pos + 46 + nameLength)
    pos += 46 + nameLength + extraLength + commentLength

    if (flags & 0x1) throw bad('encrypted')
    if (method !== 0 && method !== 8) throw bad('compression method')
    if (compressedSize === 0xFFFFFFFF || size === 0xFFFFFFFF || localStart === 0xFFFFFFFF) throw bad('zip64')
    if (localStart + 30 > dirStart || zip.readUInt32LE(localStart) !== LOCAL_SIG) throw bad('file header')
    const dataStart = localStart + 30 + zip.readUInt16LE(localStart + 26) + zip.readUInt16LE(localStart + 28)
    if (dataStart + compressedSize > dirStart) throw bad('file data out of range')
    if (entries.has(name)) throw bad('a name twice')
    entries.set(name, { method, compressedSize, size, dataStart })
  }
  return entries
}

/** One entry's content, which must be exactly `expectedSize` bytes long. */
export function readZipEntry (zip, entry, expectedSize) {
  if (entry.size !== expectedSize) throw bad('a file of another size')
  const raw = zip.subarray(entry.dataStart, entry.dataStart + entry.compressedSize)
  if (entry.method === 0) {
    if (raw.length !== expectedSize) throw bad('a file of another size')
    return raw
  }
  let data
  try {
    // never more than expected: a larger result is an error, not memory
    data = zlib.inflateRawSync(raw, { maxOutputLength: Math.max(expectedSize, 1) })
  } catch (e) {
    throw bad('a file that does not inflate to its size')
  }
  if (data.length !== expectedSize) throw bad('a file of another size')
  return data
}
