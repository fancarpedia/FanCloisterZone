// Where EventMeeplesLayer draws the meeples of a history event, and the majority crowns above the
// winners' heads — shared with EmphasizeLayer, which opens the crowns (with a padding) in its
// dimming, and with the crowns' own top-level pass (EventMeeplesLayer crowns-only).
import groupBy from 'lodash/groupBy'

import { BASE_SIZE } from '@/constants/ui'

export const MEEPLE_SIZE = BASE_SIZE * 0.32

// figures that stand on a tile corner, not inside a feature (see MeepleLayer.cornerMeeples)
export const CORNER_MEEPLES = ['Barn', 'Obelisk']

// 3-peak crown in a 0..24 wide / 0..18 tall box, drawn above the meeple's head.
export const CROWN_PATH = 'M1 17 L1 5 L6.5 9.5 L12 1 L17.5 9.5 L23 5 L23 17 Z'

// the crown centred above the meeple's head (crown box is 24 wide / 18 tall)
export const crownTransform = () => {
  const cw = MEEPLE_SIZE * 0.7
  const s = cw / 24
  const x = -12 * s
  const y = -MEEPLE_SIZE / 2 - 18 * s - MEEPLE_SIZE * 0.08
  return `translate(${x} ${y}) scale(${s})`
}

// the meeples grouped by spot, each with its offset in the stack, size and crown flag
export const eventMeepleGroups = (meeples, winners = []) => {
  const getGroupKey = ptr => `${ptr.position[0]},${ptr.position[1]},${ptr.feature}/${ptr.location}`
  const groupped = groupBy(meeples || [], getGroupKey)
  return Object.entries(groupped).map(([key, list]) => {
    const sample = list[0]
    const deployedOnFarm = sample.feature === 'Field'
    // a barn or obelisk stands upright on the corner where four tiles meet — drawn there, as
    // on the board (MeepleLayer's corner meeples), not lying on the field like a farmer
    const corner = CORNER_MEEPLES.includes(sample.type)
    let x = 0
    let y = 0
    return {
      key,
      corner,
      position: sample.position,
      feature: sample.feature,
      location: sample.location,
      meeples: list.map(m => {
        const mapped = {
          ...m,
          x,
          y,
          winner: winners.includes(m.player),
          // the board's corner-meeple sizes: an obelisk is drawn 1.5×
          size: m.type === 'Obelisk' ? 1.5 : 1,
          rotate90: !corner && (m.location === 'AS_ABBOT' ||
            (deployedOnFarm && !['Shepherd', 'Pig', 'DecinskySneznik', 'Windmill'].includes(m.type)))
        }
        x += m.type === 'SmallFollower' ? BASE_SIZE * 0.1 : BASE_SIZE * 0.14
        y += BASE_SIZE * 0.02
        return mapped
      })
    }
  })
}
