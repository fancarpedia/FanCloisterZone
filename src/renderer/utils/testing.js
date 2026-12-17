import isNil from 'lodash/isNil'

import { ransomStatusOf } from '@/utils/ransom'

const findPlayerIndex = (state, name) => {
  return state.players.findIndex(p => p.name === name)
}

// The scalar fields that identify WHICH thing an action item is about, in precedence order.
// One list covers every action type instead of a per-type switch: `Meeple` carries `meeple`,
// `TilePlacement` a `tileId`, `TowerPiece`/`Tunnel` a `token`, `ReturnMeeple` a `source`, the
// fairy/dragon/donkey actions a `figureId`, and the rest (Confirm, BazaarBid, ...) none at all.
// MUST match ACTION_QUALIFIERS in the engine harness
// (JCloisterZoneEngine src/main/ts/com/jcloisterzone/engine/jcz.test.ts).
const ACTION_QUALIFIERS = ['meeple', 'tileId', 'token', 'source', 'figureId', 'option']

// `Meeple,SmallFollower` / `TilePlacement,BA/L` / `Confirm` — one descriptor per action item.
export const describeActionItem = item => {
  for (const key of ACTION_QUALIFIERS) {
    const value = item[key]
    if (typeof value === 'string' || typeof value === 'number') {
      return `${item.type},${value}`
    }
  }
  return `${item.type}`
}

const parseActionList = body => {
  const text = body.trim()
  if (text === '' || text.toLowerCase() === 'none') {
    return []
  }
  return text.split(';').map(x => x.trim()).filter(x => x !== '')
}

// -------------------- Points Assert --------------------
class PointsAssert {
  constructor (state) {
    this.REGEXP = /(\w+) has (-?\d+) points?/
    this.state = state
  }

  verify (assertion) {
    const m = this.REGEXP.exec(assertion)
    if (m) {
      const player = this.state.players[findPlayerIndex(this.state, m[1])]
      const points = parseInt(m[2])
      return { result: player.points === points }
    }
  }
}

// -------------------- Feature Scored Assert --------------------
// "<player> scored <feature> for <n> points" with an optional scoring-bullet position
// "... at [x,y]" (the position of the meeple the bullet is shown on).
class FeatureScoredAssert {
  constructor (state) {
    this.REGEXP = /(\w+) scored ([\w-]+) for (-?\d+) points?(?: at \[\s*(-?\d+)\s*,\s*(-?\d+)\s*\])?/
    this.state = state
  }

  bulletPosition (ptr) {
    if (!ptr) return null
    // plain FeaturePointer { position, ... } or ScorePositionsFeaturePointer { featurePointer }
    return ptr.position || (ptr.featurePointer && ptr.featurePointer.position) || null
  }

  verify (assertion) {
    const m = this.REGEXP.exec(assertion)
    if (m) {
      const playerIdx = findPlayerIndex(this.state, m[1])
      const feature = m[2]
      const points = parseInt(m[3])
      const expectedPos = m[4] !== undefined ? [parseInt(m[4]), parseInt(m[5])] : null

      if (!this.state.history) return { result: false }

      const result = !!this.state.history
        .flatMap(h => h.events)
        .filter(({ type }) => type === 'points')
        .flatMap(ev => ev.points)
        .find(pts => {
          if (pts.player !== playerIdx || pts.points !== points || pts.name.split('.')[0] !== feature) {
            return false
          }
          if (!expectedPos) return true
          const pos = this.bulletPosition(pts.ptr)
          return !!pos && pos[0] === expectedPos[0] && pos[1] === expectedPos[1]
        })

      return { result }
    }
  }
}

// -------------------- Pass Assert --------------------
class PassAssert {
  constructor (state) {
    this.state = state
  }

  verify (assertion) {
    const isPass = assertion === 'Player can pass'
    const isCant = assertion === "Player can't pass"
    if (!isPass && !isCant) return undefined
    if (this.state.action == null) {
      return { result: false, error: 'PassAssert: state.action is null — no action in current state' }
    }
    return { result: isPass ? this.state.action.canPass : !this.state.action.canPass }
  }
}

// -------------------- Phase Assert --------------------
class PhaseAssert {
  constructor (state) {
    this.REGEXP = /phase is (\w+)/i
    this.state = state
  }

  verify (assertion) {
    const m = this.REGEXP.exec(assertion)
    if (m) {
      if (this.state.phase === m[1]) return { result: true }
      return { result: false, error: `PhaseAssert: phase is ${this.state.phase}` }
    }
  }
}

// -------------------- Turn Player Assert --------------------
// "Turn player is <player>" — the player whose turn it is (state.turnPlayer index).
class TurnPlayerAssert {
  constructor (state) {
    this.REGEXP = /^Turn player is (\w+)$/
    this.state = state
  }

  verify (assertion) {
    const m = this.REGEXP.exec(assertion)
    if (m) {
      const idx = this.state.turnPlayer
      if (isNil(idx) || !this.state.players[idx]) {
        return { result: false, error: 'TurnPlayerAssert: no turn player in current state' }
      }
      return { result: this.state.players[idx].name === m[1] }
    }
  }
}

// -------------------- Active Player Assert --------------------
// "Active player is <player>" — the player who must act now (state.action.player index).
class ActivePlayerAssert {
  constructor (state) {
    this.REGEXP = /^Active player is (\w+)$/
    this.state = state
  }

  verify (assertion) {
    const m = this.REGEXP.exec(assertion)
    if (m) {
      if (this.state.action == null) {
        return { result: false, error: 'ActivePlayerAssert: state.action is null — no active player' }
      }
      const idx = this.state.action.player
      if (isNil(idx) || !this.state.players[idx]) {
        return { result: false, error: 'ActivePlayerAssert: no active player in current action' }
      }
      return { result: this.state.players[idx].name === m[1] }
    }
  }
}

// -------------------- Bazaar No Auction Assert --------------------
class BazaarNoAuctionAssert {
  constructor (state) {
    this.REGEXP = /Bazaar noAuction: (\w+)/i
    this.state = state
  }

  verify (assertion) {
    const m = this.REGEXP.exec(assertion)
    if (m) {
      const value = (m[1] === 'true')
      if (this.state.action == null) {
        return { result: false, error: 'BazaarNoAuctionAssert: state.action is null' }
      }
      return { result: this.state.action.items[0].noAuction === value }
    }
  }
}

// -------------------- Available Actions Assert --------------------
// `Available actions: Meeple,SmallFollower; Meeple,MiniFollower` — the EXHAUSTIVE set of
// offered action items. Unlike AvailableActionAssert (which only checks that one action is
// present) this also fails on an action that should NOT be offered, which is what catches a
// figure wrongly made deployable. `none` asserts that nothing is offered.
class AvailableActionsAssert {
  constructor (state) {
    this.state = state
    this.REGEXP = /^Available actions:(.*)$/i
  }

  verify (assertion) {
    const m = this.REGEXP.exec(assertion)
    if (!m) return

    const expected = parseActionList(m[1]).sort()
    const items = this.state.action?.items
    if (isNil(items)) {
      return expected.length === 0
        ? { result: true }
        : { result: false, error: `AvailableActionsAssert: state.action is null — nothing offered, expected [${expected.join('; ')}]` }
    }

    const actual = items.map(describeActionItem).sort()
    if (actual.length === expected.length && actual.every((x, i) => x === expected[i])) {
      return { result: true }
    }

    const missing = expected.filter(x => !actual.includes(x))
    const unexpected = actual.filter(x => !expected.includes(x))
    const detail = [
      missing.length ? `missing: ${missing.join('; ')}` : null,
      unexpected.length ? `unexpected: ${unexpected.join('; ')}` : null
    ].filter(x => x !== null).join(', ')
    return {
      result: false,
      error: `AvailableActionsAssert: expected [${expected.join('; ')}] but got [${actual.join('; ')}]${detail ? ` (${detail})` : ''}`
    }
  }
}

// -------------------- Available Action Assert --------------------
class AvailableActionAssert {
  constructor (state) {
    this.state = state
    this.REGEXP = /^Available action\s+(\S+)(?:\s+for\s+(\S+))?$/
  }

  verify (assertion) {
    const m = this.REGEXP.exec(assertion)
    if (!m) return

    const actionType = m[1]
    const forId = m[2]

    if (this.state.action == null) {
      return { result: false, error: `AvailableActionAssert: state.action is null — no action in current state (looking for "${actionType}")` }
    }

    // Find items of this action type
    const items = this.state.action.items.filter(a => a.type === actionType)
    if (!items.length) return { result: false }

    if (forId) {
      // Try to match 'tileId', 'token', or 'meeple' properties
      const match = items.find(
        a => (actionType === 'TilePlacement' && a.tileId === forId)
     ||
       ((actionType === 'TowerPiece' || actionType === 'Tunnel') && a.token === forId)
     ||
       (actionType === 'Meeple' && a.meeple === forId)
     ||
       (actionType === 'ReturnMeeple' && a.source === forId)
      )
      return { result: !!match }
    }

    // No 'forId' needed, just check if action exists
    return { result: true }
  }
}

// -------------------- Tile Placement Options Assert --------------------
class TilePlacementOptionsAssert {
  constructor (state) {
    // Capture tileId (\S+ = any non-space) and everything after "options:"
    this.REGEXP = /^TilePlacement (\S+) options: (.*)$/
    this.state = state
  }

  posKey ([x, y]) {
    return `${x},${y}`
  }

  arraysEqualUnordered (a, b) {
    if (!a || !b) return false
    if (a.length !== b.length) return false

    const map = new Map()
    for (const v of a) map.set(v, (map.get(v) || 0) + 1)
    for (const v of b) {
      if (!map.has(v)) return false
      map.set(v, map.get(v) - 1)
      if (map.get(v) === 0) map.delete(v)
    }
    return map.size === 0
  }

  indexByPosition (arr) {
    const map = new Map()
    for (const item of arr) map.set(this.posKey(item.position), item)
    return map
  }

  compareOptions (expected, actual) {
    const errors = []

    const expectedMap = this.indexByPosition(expected)
    const actualMap = this.indexByPosition(actual)

    for (const [key, exp] of expectedMap) {
      if (!actualMap.has(key)) {
        errors.push({ type: 'missing', position: exp.position, expectedRotations: exp.rotations })
        continue
      }

      const act = actualMap.get(key)
      if (!this.arraysEqualUnordered(exp.rotations, act.rotations)) {
        errors.push({
          type: 'rotation-mismatch',
          position: exp.position,
          expectedRotations: exp.rotations,
          actualRotations: act.rotations
        })
      }
    }

    for (const [key, act] of actualMap) {
      if (!expectedMap.has(key)) {
        errors.push({ type: 'extra', position: act.position, actualRotations: act.rotations })
      }
    }

    return errors
  }

  verify (assertion) {
    const m = this.REGEXP.exec(assertion)
    if (!m) return

    const tileId = m[1]
    const positionsStr = m[2]

    // Parse expected positions and rotations
    const ENTRY = /\[\s*(-?\d+)\s*,\s*(-?\d+)\s*\]\s*-\s*\[\s*([-\d,\s]+?)\s*\]/g
    const expected = []

    for (const match of positionsStr.matchAll(ENTRY)) {
      expected.push({
        position: [Number(match[1]), Number(match[2])],
        rotations: match[3].split(',').map(v => Number(v.trim()))
      })
    }

    if (this.state.action == null) {
      return { result: false, error: 'TilePlacementOptionsAssert: state.action is null' }
    }

    // Find the TilePlacement item for this tileId
    const tilePlacement = this.state.action.items.find(
      a => a.type === 'TilePlacement' && a.tileId === tileId
    )

    if (!tilePlacement || !Array.isArray(tilePlacement.options)) {
      return { result: false }
    }

    const errors = this.compareOptions(expected, tilePlacement.options)

    if (errors.length === 0) return { result: true }

    console.log('Tile placement assert errors:', errors)
    return { result: false }
  }
}

// -------------------- Undo Assert --------------------
class UndoAssert {
  constructor (state) {
    this.state = state
  }

  verify (assertion) {
    if (assertion === 'Undo is not allowed') return { result: !this.state.undo.allowed }
    if (assertion === 'Undo is allowed') return { result: this.state.undo.allowed }
  }
}

// -------------------- Tunnel Token Placement Options --------------------
class TunnelTokenPlacementOptionsAssert {
  constructor (state) {
    this.state = state
    this.REGEXP = /^Tunnel token (\w+) options: (.*)$/
  }

  optionsEqual (a, b) {
    return (
      a.feature === b.feature &&
      a.location === b.location &&
      a.position.length === b.position.length &&
      a.position.every((v, i) => v === b.position[i])
    )
  }

  arraysEqualUnordered (a, b) {
    if (a.length !== b.length) return false
    const used = new Array(b.length).fill(false)
    for (const optionA of a) {
      let found = false
      for (let i = 0; i < b.length; i++) {
        if (!used[i] && this.optionsEqual(optionA, b[i])) {
          used[i] = true
          found = true
          break
        }
      }
      if (!found) return false
    }
    return true
  }

  verify (assertion) {
    const m = this.REGEXP.exec(assertion)
    if (!m) return

    const token = m[1]
    const optionsStr = m[2]

    const optionRegex = /\{([^,]+),([^,]+),\[\s*([^\]]*?)\s*\]\}/g
    const expectedOptions = []

    for (const match of optionsStr.matchAll(optionRegex)) {
      expectedOptions.push({
        feature: match[1].trim(),
        location: match[2].trim(),
        position: match[3].split(',').map(v => Number(v.trim()))
      })
    }

    if (this.state.action == null) {
      return { result: false, error: 'TunnelTokenPlacementOptionsAssert: state.action is null' }
    }

    const actual = this.state.action.items.find(item => item.token === token)
    if (!actual) return { result: false }

    return { result: this.arraysEqualUnordered(expectedOptions, actual.options) }
  }
}

// -------------------- Ferries Placement Options --------------------
class FerriesPlacementOptionsAssert {
  constructor (state) {
    this.state = state
    this.REGEXP = /^Ferries options:\s*(.*)$/
  }

  optionsEqual (a, b) {
    return (
      a.feature === b.feature &&
      a.location === b.location &&
      a.position.length === b.position.length &&
      a.position.every((v, i) => v === b.position[i])
    )
  }

  arraysEqualUnordered (a, b) {
    if (a.length !== b.length) return false
    const used = new Array(b.length).fill(false)
    for (const optionA of a) {
      let found = false
      for (let i = 0; i < b.length; i++) {
        if (!used[i] && this.optionsEqual(optionA, b[i])) {
          used[i] = true
          found = true
          break
        }
      }
      if (!found) return false
    }
    return true
  }

  verify (assertion) {
    const m = this.REGEXP.exec(assertion)
    if (!m) return

    const optionRegex = /\{([^,]+),([^,]+),\[\s*([^\]]*?)\s*\]\}/g
    const expectedOptions = []

    for (const match of m[1].matchAll(optionRegex)) {
      expectedOptions.push({
        feature: match[1].trim(),
        location: match[2].trim(),
        position: match[3].split(',').map(v => Number(v.trim()))
      })
    }

    if (this.state.action == null) {
      return { result: false, error: 'FerriesPlacementOptionsAssert: state.action is null' }
    }

    const actual = this.state.action.items.find(item => item.type === 'Ferries')
    if (!actual) return { result: false }

    return { result: this.arraysEqualUnordered(expectedOptions, actual.options) }
  }
}

// -------------------- Meeple Placement Options --------------------
class MeeplePlacementOptionsAssert {
  constructor (state) {
    this.state = state
    this.REGEXP = /^Meeple (\w+) options: (.*)$/
  }

  optionsEqual (a, b) {
    return (
      a.feature === b.feature &&
      a.location === b.location &&
      a.position.length === b.position.length &&
      a.position.every((v, i) => v === b.position[i])
    )
  }

  arraysEqualUnordered (a, b) {
    if (a.length !== b.length) return false
    const used = new Array(b.length).fill(false)
    for (const optionA of a) {
      let found = false
      for (let i = 0; i < b.length; i++) {
        if (!used[i] && this.optionsEqual(optionA, b[i])) {
          used[i] = true
          found = true
          break
        }
      }
      if (!found) return false
    }
    return true
  }

  verify (assertion) {
    const m = this.REGEXP.exec(assertion)
    if (!m) return

    const meeple = m[1]
    const optionsStr = m[2]

    const optionRegex = /\{([^,]+),([^,]+),\[\s*([^\]]*?)\s*\]\}/g
    const expectedOptions = []

    for (const match of optionsStr.matchAll(optionRegex)) {
      expectedOptions.push({
        feature: match[1].trim(),
        location: match[2].trim(),
        position: match[3].split(',').map(v => Number(v.trim()))
      })
    }

    if (this.state.action == null) {
      return { result: false, error: `MeeplePlacementOptionsAssert: state.action is null — no action in current state (looking for meeple "${meeple}")` }
    }

    const actual = this.state.action.items.find(item => item.meeple === meeple)
    if (!actual) return { result: false }

    return { result: this.arraysEqualUnordered(expectedOptions, actual.options) }
  }
}

// -------------------- ReturnMeeple Options --------------------
class ReturnMeepleOptionsAssert {
  constructor (state) {
    this.state = state
    this.REGEXP = /^ReturnMeeple (\w+) options: (.*)$/
  }

  optionsEqual (a, b) {
    return (
      a.meepleId === b.meepleId &&
      a.featurePointer.feature === b.featurePointer.feature &&
      a.featurePointer.location === b.featurePointer.location &&
      a.featurePointer.position.length === b.featurePointer.position.length &&
      a.featurePointer.position.every((v, i) => v === b.featurePointer.position[i])
    )
  }

  arraysEqualUnordered (a, b) {
    if (a.length !== b.length) return false
    const used = new Array(b.length).fill(false)
    for (const optionA of a) {
      let found = false
      for (let i = 0; i < b.length; i++) {
        if (!used[i] && this.optionsEqual(optionA, b[i])) {
          used[i] = true
          found = true
          break
        }
      }
      if (!found) return false
    }
    return true
  }

  verify (assertion) {
    const m = this.REGEXP.exec(assertion)
    if (!m) return

    const source = m[1]
    const optionsStr = m[2]

    const optionRegex = /\{([^,]+),([^,]+),([^,]+),\[\s*([^\]]*?)\s*\]\}/g
    const expectedOptions = []

    for (const match of optionsStr.matchAll(optionRegex)) {
      expectedOptions.push({
        meepleId: match[1].trim(),
        featurePointer: {
          feature: match[2].trim(),
          location: match[3].trim(),
          position: match[4].split(',').map(v => Number(v.trim()))
        }
      })
    }
    if (this.state.action == null) {
      return { result: false, error: `${this.constructor.name}: state.action is null — no action in current state (looking for "${source}")` }
    }

    const actual = this.findItem(source)
    if (!actual) return { result: false }

    return { result: this.arraysEqualUnordered(expectedOptions, actual.options) }
  }

  findItem (source) {
    return this.state.action.items.find(item => item.type === 'ReturnMeeple' && item.source === source)
  }
}

// -------------------- Token Size Assert --------------------
class TokenSizeAssert {
  constructor (state) {
    this.REGEXP = /(\w+) has (\w+) token with (size|count) (\d+)/
    this.state = state
  }

  verify (assertion) {
    const m = this.REGEXP.exec(assertion)
    if (m) {
      const player = this.state.players[findPlayerIndex(this.state, m[1])]
      const value = parseInt(m[4])
      switch (m[3]) {
      case 'size':
        return { result: (player.tokens[m[2]]?.size ?? 0) === value }
      case 'count':
        return { result: (player.tokens[m[2]]?.count ?? 0) === value }
      default:
        return { result: false }
      }
    }
  }
}

// -------------------- Tower Piece Placement Options Assert --------------------
class TowerPiecePlacementOptionsAssert {
  constructor (state) {
    // Capture piece type (\S+ = any non-space) and everything after "options:"
    this.REGEXP = /^Tower piece (\S+) options: (.*)$/
    this.state = state
  }

  posKey ([x, y]) {
    return `${x},${y}`
  }

  indexByPosition (arr) {
    const map = new Map()
    for (const item of arr) {
      // item is the position itself: [x, y]
      const key = this.posKey(item)
      map.set(key, item)
    }
    return map
  }

  compareOptions (expected, actual) {
    const errors = []

    const expectedMap = this.indexByPosition(expected)
    const actualMap = this.indexByPosition(actual)

    for (const [key, exp] of expectedMap) {
      if (!actualMap.has(key)) {
        errors.push({ type: 'extra', position: exp })
        continue
      }
    }

    for (const [key, act] of actualMap) {
      if (!expectedMap.has(key)) {
        errors.push({ type: 'missing', position: act })
      }
    }

    return errors
  }

  verify (assertion) {
    const m = this.REGEXP.exec(assertion)
    if (!m) return

    const token = m[1]
    const positionsStr = m[2]

    // Parse expected positions
    const ENTRY = /\[\s*(-?\d+)\s*,\s*(-?\d+)\s*\]/g
    const expected = []

    for (const match of positionsStr.matchAll(ENTRY)) {
      expected.push([Number(match[1]), Number(match[2])])
    }

    if (this.state.action == null) {
      return { result: false, error: 'TowerPiecePlacementOptionsAssert: state.action is null' }
    }

    // Find the Tower piece item for this token
    const towerPiece = this.state.action.items.find(
      a => a.type === 'TowerPiece' && a.token === token
    )

    if (!towerPiece || !Array.isArray(towerPiece.options)) {
      console.error('Tower piece not found or options not an array:', towerPiece)
      return { result: false }
    }

    const errors = this.compareOptions(expected, towerPiece.options)

    if (errors.length === 0) return { result: true }

    console.log('Tower piece assert errors:', errors)
    return { result: false }
  }
}

// -------------------- Capture Follower Options --------------------
class CaptureFollowerOptionsAssert {
  constructor (state) {
    this.state = state
    this.REGEXP = /^CaptureFollower options: (.*)$/
  }

  optionsEqual (a, b) {
    return (
      a.meepleId === b.meepleId &&
      a.featurePointer.feature === b.featurePointer.feature &&
      a.featurePointer.location === b.featurePointer.location &&
      a.featurePointer.position.length === b.featurePointer.position.length &&
      a.featurePointer.position.every((v, i) => v === b.featurePointer.position[i])
    )
  }

  arraysEqualUnordered (a, b) {
    if (a.length !== b.length) return false
    const used = new Array(b.length).fill(false)
    for (const optionA of a) {
      let found = false
      for (let i = 0; i < b.length; i++) {
        if (!used[i] && this.optionsEqual(optionA, b[i])) {
          used[i] = true
          found = true
          break
        }
      }
      if (!found) return false
    }
    return true
  }

  verify (assertion) {
    const m = this.REGEXP.exec(assertion)
    if (!m) return

    const optionsStr = m[1]

    const optionRegex = /\{([^,]+),([^,]+),([^,]+),\[\s*([^\]]*?)\s*\]\}/g
    const expectedOptions = []

    for (const match of optionsStr.matchAll(optionRegex)) {
      expectedOptions.push({
        meepleId: match[1].trim(),
        featurePointer: {
          feature: match[2].trim(),
          location: match[3].trim(),
          position: match[4].split(',').map(v => Number(v.trim()))
        }
      })
    }
    if (this.state.action == null) {
      return { result: false, error: 'CaptureFollowerOptionsAssert: state.action is null' }
    }

    const actual = this.state.action.items.find(item => item.type === 'CaptureFollower')
    if (!actual) return { result: false }

    return { result: this.arraysEqualUnordered(expectedOptions, actual.options) }
  }
}

// -------------------- Move Fairy Next To Options --------------------
// Fairy / Black Fairy: WHICH meeples the figure may be moved next to — one meeple pointer each,
// written like the CaptureFollower options:
//   "MoveFairyNextTo black-fairy.1 options: {0.small.1,Road,WE,[1,0]}; {0.small.2,Field,NL.NR,[0,1]}"
// The order does not matter; the list must match exactly (so a builder / pig offered by mistake
// fails it).
export const describeMeeplePointers = options => (options || [])
  .map(o => `{${o.meepleId},${o.featurePointer.feature},${o.featurePointer.location},[${o.featurePointer.position.join(',')}]}`)
  .join('; ')

class MoveFairyNextToOptionsAssert extends CaptureFollowerOptionsAssert {
  constructor (state) {
    super(state)
    this.REGEXP = /^MoveFairyNextTo (\S+) options: (.*)$/
  }

  verify (assertion) {
    const m = this.REGEXP.exec(assertion)
    if (!m) return

    const figureId = m[1]
    const optionRegex = /\{([^,]+),([^,]+),([^,]+),\[\s*([^\]]*?)\s*\]\}/g
    const expected = [...m[2].matchAll(optionRegex)].map(match => ({
      meepleId: match[1].trim(),
      featurePointer: {
        feature: match[2].trim(),
        location: match[3].trim(),
        position: match[4].split(',').map(v => Number(v.trim()))
      }
    }))
    if (this.state.action == null) {
      return { result: false, error: 'MoveFairyNextToOptionsAssert: state.action is null' }
    }
    const item = this.state.action.items.find(i => i.type === 'MoveFairyNextTo' && i.figureId === figureId)
    if (!item) {
      return { result: false, error: `MoveFairyNextToOptionsAssert: no MoveFairyNextTo action for ${figureId}` }
    }
    const actual = item.options || []
    return this.arraysEqualUnordered(expected, actual)
      ? { result: true }
      : { result: false, error: 'options: ' + (describeMeeplePointers(actual) || 'none') }
  }
}

// -------------------- Select Prisoner To Exchange Options --------------------
// Tower: a captured follower can be swapped for one of the capturer's own followers held in the
// other player's tower; this checks WHICH followers are offered for that exchange.
//   "SelectPrisonerToExchange options: {1.mayor.1,Mayor}, {1.small.1,SmallFollower}"
// Each option is {meepleId,MeepleType}; the order does not matter, the list must match exactly.
class SelectPrisonerToExchangeOptionsAssert {
  constructor (state) {
    this.state = state
    this.REGEXP = /^SelectPrisonerToExchange options: (.*)$/
  }

  verify (assertion) {
    const m = this.REGEXP.exec(assertion)
    if (!m) return

    const expected = [...m[1].matchAll(/\{\s*([^,}]+?)\s*,\s*([^,}]+?)\s*\}/g)]
      .map(match => match[1] + '/' + match[2])
      .sort()
    if (this.state.action == null) {
      return { result: false, error: 'SelectPrisonerToExchangeOptionsAssert: state.action is null' }
    }
    const item = this.state.action.items.find(i => i.type === 'SelectPrisonerToExchange')
    if (!item) {
      return { result: false, error: 'SelectPrisonerToExchangeOptionsAssert: no SelectPrisonerToExchange action' }
    }
    const actual = (item.options || []).map(o => o.id + '/' + o.type).sort()
    const result = expected.length === actual.length && expected.every((v, i) => v === actual[i])
    return result
      ? { result: true }
      : { result: false, error: 'options: ' + actual.map(v => '{' + v.replace('/', ',') + '}').join(', ') }
  }
}

// -------------------- Prisoners Assert --------------------
// Tower: the followers a player holds in their prison (their aside panel), from the engine's
// players[i].captured — grouped by type and owner, the id is the first of the group:
//   "Betty holds prisoners: {0.small.1,SmallFollower}; {0.phantom.1,Phantom}"
//   "Betty holds prisoners: {0.small.1,SmallFollower,x2}"      (two of that type)
//   "John holds prisoners: none"
// The order does not matter; the list must match exactly.
const prisonerKey = c => `{${c.id},${c.type}${c.count > 1 ? ',x' + c.count : ''}}`

export const describePrisoners = captured => {
  const keys = (captured || []).map(prisonerKey).sort()
  return keys.length ? keys.join('; ') : 'none'
}

class PrisonersAssert {
  constructor (state) {
    this.REGEXP = /^(\w+) holds prisoners: (.*)$/
    this.state = state
  }

  verify (assertion) {
    const m = this.REGEXP.exec(assertion)
    if (!m) return
    const player = (this.state.players || [])[findPlayerIndex(this.state, m[1])]
    if (!player) return { result: false, error: `PrisonersAssert: no player ${m[1]}` }
    const body = m[2].trim()
    const expected = body.toLowerCase() === 'none' ? [] : (body.match(/\{[^}]*\}/g) || []).map(s => s.replace(/\s+/g, '')).sort()
    const actual = (player.captured || []).map(prisonerKey).sort()
    const ok = expected.length === actual.length && expected.every((v, i) => v === actual[i])
    return ok ? { result: true } : { result: false, error: `PrisonersAssert: ${m[1]} holds ${describePrisoners(player.captured)}` }
  }
}

// -------------------- Ransom Assert --------------------
// Tower: may the player buy a captured follower back right now (the ransom click in the aside)?
//   "Ransom: Ariel can pay"
//   "Ransom: Ariel cannot pay (already-paid)"   — or not-enough-points / not-their-action
// Rules only (ransomStatusOf), without the app's seat check.
class RansomAssert {
  constructor (state) {
    this.REGEXP = /^Ransom: (\w+) (can pay|cannot pay \(([\w-]+)\))$/
    this.state = state
  }

  verify (assertion) {
    const m = this.REGEXP.exec(assertion)
    if (!m) return
    const idx = findPlayerIndex(this.state, m[1])
    if (idx < 0) return { result: false, error: `RansomAssert: no player ${m[1]}` }
    const expected = m[3] || 'can'
    const actual = ransomStatusOf(this.state, idx)
    return actual === expected
      ? { result: true }
      : { result: false, error: `RansomAssert: ${m[1]} ${actual === 'can' ? 'can pay' : 'cannot pay (' + actual + ')'}` }
  }
}

// -------------------- Main verification function --------------------
// -------------------- Rejected Assert --------------------
// "Rejected: <tileId> <message>" — the engine REFUSED a recorded move, and the test expects it
// (e.g. "Rejected: AM/A Invalid placement [5,-2],R0": the abbey may not go into a river gap).
// The engine lists every refused move in the state's `rejected` (engine 7.1+); the text is the
// refused message's tile id (when it had one) followed by the engine's error message.
export const rejectionText = r => (r.tileId ? r.tileId + ' ' : '') + r.message

class RejectedAssert {
  constructor (state) {
    this.REGEXP = /^Rejected: (.+)$/
    this.state = state
  }

  verify (assertion) {
    const m = this.REGEXP.exec(assertion)
    if (m) {
      const rejected = (this.state.rejected || []).map(rejectionText)
      if (rejected.includes(m[1])) return { result: true }
      return {
        result: false,
        error: rejected.length ? `RejectedAssert: refused instead: ${rejected.join('; ')}` : 'RejectedAssert: the engine refused nothing'
      }
    }
  }
}

// -------------------- Meeple Supply Assert --------------------
// "<player> has <N> <MeepleType> in supply" — how many meeples of a type the player holds (not on
// the board), e.g. "Alice has 1 MiniFollower in supply" after a Mini Meeple was awarded.
class MeepleSupplyAssert {
  constructor (state) {
    this.REGEXP = /^(\w+) has (\d+) (\w+) in supply$/
    this.state = state
  }

  verify (assertion) {
    const m = this.REGEXP.exec(assertion)
    if (m) {
      const player = (this.state.players || [])[findPlayerIndex(this.state, m[1])]
      if (!player) return { result: false, error: `MeepleSupplyAssert: no player ${m[1]}` }
      const entry = (player.meeples || {})[m[3]]
      const actual = Array.isArray(entry) ? entry[0] : (entry || 0)
      if (actual === parseInt(m[2], 10)) return { result: true }
      return { result: false, error: `MeepleSupplyAssert: ${m[1]} has ${actual} ${m[3]} in supply` }
    }
  }
}

// -------------------- Tile Pack Assert --------------------
// "Tile pack has <N> tiles" — the tiles still to be drawn (engine tilePack.size, incl. any hidden
// under hills); the engine fixture runner (jcz.test.ts) checks the same line.
// "Game pack has <N> tiles" — the whole pack of the game as the client counts it (sets + the
// per-tile overrides, start tile included): what the tile counts / progress are measured against.
class TilePackAssert {
  constructor (state) {
    this.REGEXP = /^(Tile|Game) pack has (\d+) tiles?$/
    this.state = state
  }

  verify (assertion) {
    const m = this.REGEXP.exec(assertion)
    if (m) {
      const expected = parseInt(m[2], 10)
      const actual = m[1] === 'Tile' ? this.state.tilePack?.size : this.state.packSize
      if (isNil(actual)) {
        return { result: false, error: `TilePackAssert: no ${m[1] === 'Tile' ? 'tile pack' : 'pack size'} in current state` }
      }
      if (actual === expected) return { result: true }
      return { result: false, error: `TilePackAssert: ${m[1].toLowerCase()} pack has ${actual} tiles` }
    }
  }
}

// -------------------- Dragon Blocked Assert --------------------
// "Fairy blocked the dragon after <N> steps" — the history has a `dragon-blocked` event (the
// dragon's move ended early because the Fairy stood where it could still go) with N steps; the
// LAST one counts. "Fairy did not block the dragon" — the history has none. The engine fixture
// runner (jcz.test.ts) checks the same lines.
class DragonBlockedAssert {
  constructor (state) {
    this.REGEXP = /^Fairy (?:blocked the dragon after (\d+) steps?|did not block the dragon)\.?$/i
    this.state = state
  }

  verify (assertion) {
    const m = this.REGEXP.exec(assertion)
    if (m) {
      const events = (this.state.history || []).flatMap(t => t.events || []).filter(e => e.type === 'dragon-blocked')
      const last = events.length ? events[events.length - 1] : null
      if (m[1] === undefined) {
        if (!last) return { result: true }
        return { result: false, error: `DragonBlockedAssert: the Fairy blocked the dragon after ${last.steps} steps` }
      }
      if (!last) return { result: false, error: 'DragonBlockedAssert: the Fairy did not block the dragon' }
      if (last.steps === parseInt(m[1], 10)) return { result: true }
      return { result: false, error: `DragonBlockedAssert: the Fairy blocked the dragon after ${last.steps} steps` }
    }
  }
}

export function verifyScenario (state, { description, assertions }) {
  const result = { description, assertions: [] }

  const rules = [
    new PointsAssert(state),
    new FeatureScoredAssert(state),
    new PassAssert(state),
    new PhaseAssert(state),
    new TurnPlayerAssert(state),
    new ActivePlayerAssert(state),
    new BazaarNoAuctionAssert(state),
    new AvailableActionsAssert(state),
    new AvailableActionAssert(state),
    new TilePlacementOptionsAssert(state),
    new UndoAssert(state),
    new TunnelTokenPlacementOptionsAssert(state),
    new FerriesPlacementOptionsAssert(state),
    new MeeplePlacementOptionsAssert(state),
    new ReturnMeepleOptionsAssert(state),
    new TokenSizeAssert(state),
    new TowerPiecePlacementOptionsAssert(state),
    new CaptureFollowerOptionsAssert(state),
    new MoveFairyNextToOptionsAssert(state),
    new SelectPrisonerToExchangeOptionsAssert(state),
    new PrisonersAssert(state),
    new RansomAssert(state),
    new TilePackAssert(state),
    new MeepleSupplyAssert(state),
    new DragonBlockedAssert(state),
    new RejectedAssert(state)
  ]

  for (const assertion of assertions) {
    let assertionResult = null

    for (const rule of rules) {
      const ruleResult = rule.verify(assertion)
      if (!isNil(ruleResult)) {
        assertionResult = { assertion, ...ruleResult }
        break
      }
    }

    if (assertionResult === null) {
      assertionResult = { assertion, error: 'Unknown assertion', result: false }
    }

    result.assertions.push(assertionResult)
  }

  // Strict: a move the engine refused that no "Rejected:" assertion expects fails the scenario —
  // the replay went on from a different state than recorded, so passing assertions prove nothing.
  const expected = new Set(assertions.map(a => /^Rejected: (.+)$/.exec(a)).filter(Boolean).map(m => m[1]))
  for (const r of (state.rejected || [])) {
    const text = rejectionText(r)
    if (!expected.has(text)) {
      result.assertions.push({
        assertion: `Rejected: ${text}`,
        result: false,
        error: `Unexpected: the engine refused a recorded ${r.type} — expect it with this assertion, or fix the replay`
      })
    }
  }

  return result
}
