// The name of a seat turned into an AI player: the lowest AddaN that no other seat of the game
// is called. Counting the AI seats is not enough: once one is released, the count no longer says
// which names are taken (Adda1 released, Adda2 kept -> the next one would be a second Adda2).
// The online server (jczserver.class.php, 1.88) names them the same way.
export function nextAiName (slots, slot) {
  const taken = new Set((slots || [])
    .filter(s => s !== slot && s.number !== (slot && slot.number) && s.name)
    .map(s => s.name))
  for (let i = 1; ; i++) {
    if (!taken.has('Adda' + i)) return 'Adda' + i
  }
}
