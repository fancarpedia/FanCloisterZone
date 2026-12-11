import { composeStart } from '@/utils/starting-tiles'

export function getSelectedEdition (elements) {
  if (!elements) return null
  return elements.garden ? 2 : 1
}

// The starting configuration is composed from parts (utils/starting-tiles.js); the setup keeps the
// choice ({ spring, springPlacement }), a started game its actual placements.

/** The selected starting configuration: { id, value: [{ tile, x, y, rotation }], spring, … }. */
export function getSelectedStartingTiles (elements, sets, start) {
  return composeStart(elements, sets, start)
}
