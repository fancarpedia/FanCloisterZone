// A small, deterministic zip writer for the quick update pack (build-pack.js): the same input
// gives the same bytes (sorted names, a fixed date), so a pack can be rebuilt and compared.
// No zip64: a pack is far below 4 GB and 65,535 files. Read by src/main/modules/quickUpdateZip.js
// and by any zip tool.
const zlib = require('zlib')

const DOS_TIME = 0
const DOS_DATE = (0 << 9) | (1 << 5) | 1 // 1980-01-01
const FLAG_UTF8 = 0x0800
const VERSION = 20
const MADE_BY_UNIX = (3 << 8) | VERSION
const MODE_FILE = (0o100644 << 16) >>> 0

/** files: [{ path: 'a/b.txt', data: Buffer }] -> the zip as one Buffer */
function createZip (files) {
  const sorted = [...files].sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0))
  if (sorted.length > 0xFFFF) throw new Error('Too many files for a zip without zip64')
  const parts = []
  const central = []
  let offset = 0
  for (const { path, data } of sorted) {
    const name = Buffer.from(path, 'utf8')
    const deflated = zlib.deflateRawSync(data, { level: 9 })
    const stored = deflated.length >= data.length
    const body = stored ? data : deflated
    const method = stored ? 0 : 8
    const crc = zlib.crc32(data)

    const local = Buffer.alloc(30)
    local.writeUInt32LE(0x04034B50, 0)
    local.writeUInt16LE(VERSION, 4)
    local.writeUInt16LE(FLAG_UTF8, 6)
    local.writeUInt16LE(method, 8)
    local.writeUInt16LE(DOS_TIME, 10)
    local.writeUInt16LE(DOS_DATE, 12)
    local.writeUInt32LE(crc, 14)
    local.writeUInt32LE(body.length, 18)
    local.writeUInt32LE(data.length, 22)
    local.writeUInt16LE(name.length, 26)
    local.writeUInt16LE(0, 28)

    const entry = Buffer.alloc(46)
    entry.writeUInt32LE(0x02014B50, 0)
    entry.writeUInt16LE(MADE_BY_UNIX, 4)
    entry.writeUInt16LE(VERSION, 6)
    entry.writeUInt16LE(FLAG_UTF8, 8)
    entry.writeUInt16LE(method, 10)
    entry.writeUInt16LE(DOS_TIME, 12)
    entry.writeUInt16LE(DOS_DATE, 14)
    entry.writeUInt32LE(crc, 16)
    entry.writeUInt32LE(body.length, 20)
    entry.writeUInt32LE(data.length, 24)
    entry.writeUInt16LE(name.length, 28)
    entry.writeUInt32LE(MODE_FILE, 38)
    entry.writeUInt32LE(offset, 42)

    parts.push(local, name, body)
    central.push(entry, name)
    offset += local.length + name.length + body.length
    if (offset > 0xFFFFFFFF) throw new Error('Too large for a zip without zip64')
  }
  const directory = Buffer.concat(central)
  const end = Buffer.alloc(22)
  end.writeUInt32LE(0x06054B50, 0)
  end.writeUInt16LE(sorted.length, 8)
  end.writeUInt16LE(sorted.length, 10)
  end.writeUInt32LE(directory.length, 12)
  end.writeUInt32LE(offset, 16)
  return Buffer.concat([...parts, directory, end])
}

module.exports = { createZip }
