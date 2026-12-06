// Is no meeple standing any more at the spot a history event names (a scored follower, the
// builder that granted a second turn, …)? Then the event draws it back, pulsing (EventMeeplesLayer),
// so the player sees what it was about even after it left — returned, captured or moved.
// `deployedMeeples` is the game state's list ({ position, feature, location, … });
// `spot` is { position: [x, y], feature, location }.
export function isMeepleOffSpot (deployedMeeples, spot) {
  if (!spot) return false
  return !(deployedMeeples || []).some(m =>
    m.position && spot.position &&
    m.position[0] === spot.position[0] && m.position[1] === spot.position[1] &&
    m.feature === spot.feature && m.location === spot.location
  )
}
