# Board highlighting — the house style

Follow this whenever something is highlighted on the board: a history event hovered, a scoring,
a choice offered during a turn. Each meaning has **one** look. Reuse it, never invent a new border,
colour or thickness for something these already cover.

Coordinates are tile units (`BASE_SIZE` = 900 per tile, `constants/ui.js`).

## 0. Always join shapes

A feature spread over several tiles is **one** shape to the player. So whenever it is possible,
draw anything that marks a feature (an outline, a tint's border, a dashed line) as **one joined
shape around the whole feature**, never as one piece per tile with seams where the tiles meet.

- Fills that only open the dimming (rule 1) already join by themselves. The pieces touch, so the
  lit area has no seams.
- Every stroke must be joined explicitly. Stroke each tile's piece at **double** width, then mask
  away everything inside the union of the pieces (a white rect, with every piece filled black; see
  `#past-outline-mask` in `EmphasizeLayer`). The seams lie inside the union and vanish. Only the
  outer half of the line is left, which is the usual width.
- Draw a tile-by-tile stroke only where a joined one cannot be made. Say so in a comment.

## 1. The subject: lit, no border

The thing an event is about (a scored feature, a placed tile, a deployed meeple) is shown by
**dimming everything else**. `EmphasizeLayer` draws the lightbox (`emphasize-lightbox-fill`,
70 % white / black by theme) with a mask that **opens** the subject.

- A feature opens in its own shape (`FeatureClip`), a tile as a square, and a meeple, figure or
  token as a circle (`r = BASE_SIZE * 0.3`; a tunnel token is `r = 240` around its own centre
  `-40,-40`, see `transformTunnelEnd`).
- **No outline, no colour.** A lit feature never gets a border, however big (a whole road, a
  whole city).
- Extras that belong to the subject open the same way: `extraPoints`, `extraTiles`, the tunnel
  tokens and Bards notes on a lit road (in their own silhouette), and the little buildings a score
  counted (`emphasis.littleBuildings`: those on the lit tiles, each in its own silhouette with the
  same lit margin as a note, about 30 on the board). A building stands in the middle of its tile,
  often outside the scored feature's shape.

## 2. Counted but not scored: amber tint

Shapes that took part without scoring themselves are tinted amber: `.involved-shapes` in
`EmphasizeLayer`, with fill `rgba(255, 179, 0, 0.42)` (`.involved-fill`, one per piece; the pieces
touch, so there are no seams) and a thin solid border `rgba(255, 143, 0, 0.9)` (`.involved-outline`).
The border is joined around each whole feature (rule 0): a 24-wide stroke masked by
`#involved-outline-mask`, which leaves 12 outside the shape. They are also opened in the dimming, so a shape outside the
scored area is not greyed out under its tint. A meeple uses the same tint as `.involved-ring` in
`EventMeeplesLayer` (stroke 10).

The engine sends these shapes with the points, as `involved` on the score entry (`withInvolved` in
`ScoreEvent.ts`). The client passes them to `emphasis.involved`.

Used by:
- a watchtower's monasteries, roads, cities and coat-of-arms segments, plus the followers of a
  meeple watchtower (`involvedMeeples`);
- a road's **marketplace bonus**: the marketplace square (artwork shape `Marketplace/I`) and the
  other roads joining it, whose tiles the bonus counted (`Road.getMarketplaceInvolved`, attached in
  `ScoreFeature`). The scored road is lit. The square and the bonus roads are tinted as one joined
  shape (rule 0).

- a **wind-rose bonus**: the wind rose it was measured from (the start tile's, or the last blue wind
  rose tile placed) — a whole tile, sent as `involvedTiles` (`withInvolvedTiles`) and passed to
  `emphasis.involvedTiles`: the tile tinted with `.involved-fill`, its border
  (`.involved-tile-outline`, 12 wide) all outside the tile. The placed tile that scored is lit.

A shape the artwork does not define is skipped on its own (`involvedPlaces`); the rest is still
tinted.

A new "this also counted" case uses `involved` too. It never gets a colour of its own.

## 3. Where something WAS (the past): thin grey dashed line

An earlier state, drawn next to the present one:

- stroke: the theme colour `past-outline-stroke` (`themes.scss`): `rgba(80, 80, 80, 0.85)` on the light
  theme, the lighter `rgba(190, 190, 190, 0.85)` on the dark theme. Never hard-code it.
- width `BASE_SIZE * 0.025`;
- dashes `BASE_SIZE * 0.05` / `BASE_SIZE * 0.04`;
- `fill: none`.

Used by:
- `NeutralFigureGhostLayer .origin-ring`: the spot a neutral figure came from (a slowly turning
  ring around a grey, faintly pulsing ghost);
- `EmphasizeLayer .past-outline`: a tunnel token's road as it was when the token was placed. The
  current road is lit (rule 1), and the road of that turn is traced with this line.

A feature spread over several tiles gets one outline around the whole shape (rule 0).

## Stacking order: outlines go below

A shape's border is drawn **below** everything that sits on that shape: tokens (tunnels, notes,
cheese), meeples, figures and buildings. The highlight layer is drawn over the whole board, so
whatever lies on an outlined shape must be drawn again over the outline, the way the board draws it.
For example, `tunnelTokensOnRoad` redraws the road's tunnel tokens (TokenLayer's artwork,
placement and colour) after `.past-outline`. Where redrawing is impractical (meeples, which come in
groups and stacks), cut the line away under the piece instead: `roadMeepleTransforms` puts a black
circle (`r = BASE_SIZE * 0.17`) into the outline's mask at each meeple's feature point. A line must
never cross a piece the player needs to see.

## 3b. The majority crown: always on top, lit with a padding

A score whose feature had a majority race crowns the winner meeples. The crown is drawn above the
meeple's head (`.majority-crown`: `#f1c40f`, edge `#b8860b`). A dark outline sits under it
(`.majority-crown-halo`: `rgba(40, 25, 0, 0.9)`, width 2.4 crown units, mitred). It keeps the yellow
crown readable on every background, including the amber tint (rule 2), which the crown alone
blends into.

A mark that can land on a coloured highlight needs a contrasting outline like this one. Never rely
on its fill colour alone.

- **Top level.** The crowns get their own pass, drawn last on the board (`EventMeeplesLayer
  crowns-only`, after `NeutralFigureGhostLayer` in `Board.vue`). No meeple of the stack, ghost,
  outline or token may cover a crown. It ignores the mouse (`pointer-events: none`).
- **Lit with a padding.** The crown sticks out above the meeple's circle, so `EmphasizeLayer`
  opens its own shape in the dimming, grown by a padding: the crown path filled black with a black
  stroke of `CROWN_PADDING * 2` (4 crown units, about 34 on the board). The joins are **mitred**
  (`stroke-linejoin: miter`, `stroke-miterlimit: 10`), so the padding keeps the crown's points
  sharp and follows its shape, not a rounded blob. It never
  sits on the dark lightbox.
- The crown's place comes from one helper, `utils/event-meeples.js` (`eventMeepleGroups`,
  `crownTransform`). The drawing and the opening use it, so they cannot drift apart.

Anything else drawn above a figure (a badge, a mark) follows the same rule: top level, and lit
in its own shape plus a padding.

## 4. Drawn back for the moment: pulsing

A meeple or figure that is no longer on the board, drawn where the event put it, pulses its
opacity (`event-meeple-pulse` 0.45–0.9, `neutral-ghost-pulse` 0.3–1). Destroyed or eaten ones get
the red cross (`.eaten-mark`, `#e0122f`, width 24).

## 5. A choice during a turn: player colour, 0.4 → 1 on hover

What the current player can pick (a feature to place on, a tunnel spot, a meeple to return) is
stroked in the **player's colour** at `stroke-opacity: 0.4`, and 1 on hover:
`.color-stroke` with `stroke-width: 60` (`FeatureSelectLayer`, `TunnelSelectLayer`;
`BASE_SIZE * 0.07` for meeple rings in `MeepleLayer`). **This is for choosing only.** Do not
use it in the history: a coloured bold outline there reads as "pick me".

## 6. Preview / tentative: dashed, translucent

What a hovered option *would* do (e.g. the bridge a rotation would place,
`TilePlacementLayer .preview-bridge`) is dashed (`55 40`) and translucent. An optional cost badge
is dashed (`42 30`); a required one is solid.

## 7. A range: red frame

A move range around a tile (the wagon's, `emphasis.frame`): a 3×3 polygon, red, width 40,
opacity 0.4.

## 8. Player colours on the theme's background: an outline when they would vanish

A mark in a player's colour must stay readable on the background it sits on. On the **dark
theme**, the **black** player (slot 8, `#302f2b`) vanishes on the dark panels. On the **light
theme**, the **white** player (slot 7) vanishes on the light ones. Such a mark gets a thin, soft
outline in the opposite tone. Its colour stays the player's own.

Black on the dark theme (`#app.theme--dark`, `player-colors.scss`). One tone, `rgba(225, 225, 225, …)`:

| Mark | How |
| --- | --- |
| UI meeples (`svg.meeple`) | `filter: drop-shadow(0 0 1px …0.95) drop-shadow(0 0 1px …0.6)` |
| Corner triangle (`.active-player-marker`) | `polygon` stroke `…0.55`, width 1.5, mitred. The polygon is inset 1.5 in its svg, so the border is not clipped. |
| Colour bullet before "Player must …" (`.active-player-bullet`) | `box-shadow: 0 0 0 1px …0.55` |
| Score pill and history score bullets (`div.points`) | `box-shadow: 0 0 0 1px …0.55` |

White on the light theme: `.color-7 div.points` has `border: 1px solid rgba(0, 0, 0, 0.15)`.

Rules:
- **Subtle.** The outline is 1 px (1.5 px for the triangle) at about 55 % opacity. It is there so
  the mark can be found, not to stand out. Never thicker or stronger than this.
- **A ring, not a border, on boxes.** Use `box-shadow: 0 0 0 1px`. It does not change the
  element's size, so nothing shifts.
- **Never a drop-shadow on a shape that touches its svg's edge.** The shadow is clipped there. A
  corner triangle showed only its diagonal. Stroke the shape instead, and inset it by half the
  stroke width.
- **Only the colour that needs it, only on the theme where it vanishes.** Other colours and the
  other theme stay unchanged.
- **The board is not affected.** It is drawn on light tiles, where the black meeple's own artwork
  outline is enough.

A new mark in a player's colour (badge, bullet, marker) adds its selector to the same
`#app.theme--dark` block in `player-colors.scss`, with the same values.

## 9. Every history event: a panel and the board as it happened

Every event the history shows explains itself when hovered, in two parts, never one without the
other:

- **The panel**: the placement panel (`board/placementPanel`, `PlacementPanel.vue`) says what
  happened, who did it (`byKey`, e.g. `game.placement.received-by`) and why (`noteText`: the
  numbers behind it, e.g. "for a farm of 3 cities", "taken from Bob").
- **The board as it was then**: the situation when the event happened, not the board as it is now.
  A feature that has grown since is shown at its size then (the places saved with the event, e.g. a
  Serf's farm as it was established); a figure that has left since is drawn back where it stood
  (`EventMeeplesLayer`, pulsing, rule 4); what the event counted is tinted amber (rule 2).

- **All the meeples of that situation**: every meeple and figure related to the event, as it stood
  then, not only the one the event is about. For example: all the followers on a scored feature
  (the majority crowned, rule 3b, the others too); the farmers a barn removed; the followers a
  dragon, tower or wolf took; the figures whose presence decided the outcome (a tie, a blocked move).
  If one has left the board since, draw it back (`EventMeeplesLayer`, rule 4). If one counted
  without being the subject, ring it as involved (rule 2).

If the engine does not record what the situation was, record it on the event (TS-only fields,
serialized in `StateGsonBuilder`). Never rebuild it from today's board.

## 10. Something received: what it came from

An award, piece or figure a player receives (King, Robber Baron, Cleric, Serf, a cloister token,
gold, a curd cheese…) shows, with its panel (rule 9), **what generated it**: the city that won the
King, the cloisters that won the Cleric, the barn and the farmers it removed that won the Serf, the
tiles the gold came from.

- **In the history**: the award event, hovered (rule 9).
- **In the player's supply** (`PlayerPanel`, token hovered): what the player holds it for now. This
  can be later than the award. The holder may have beaten their own record since (the Serf's larger
  farm), so take it from the token's own data (`fp`, `size`, `positions`, `places`, `involved`,
  `barn`, `meeples`), not from the last award in the history.
- A number beside the token in the supply (the King's city size, the Cleric's cloisters, the Serf's
  farm or barn) is what another player must beat. Its hover shows where that number comes from.

The subject (the feature or figure that generated it) is lit (rule 1). What it counted is tinted
amber (rule 2), and figures it counted are ringed as involved. A figure that only marks the place
(the barn beside the farmers it removed) is lit or drawn plainly, not ringed.

## 11. Received live: it flies to where it is kept

Animations are not highlights, but they follow one rule too. A token, piece or figure that appears
**during play** flies from **where it came from** to **where it is kept**, so the player sees both
ends:

- **Up**: it grows from its source to the middle of the window (a third of the smaller side), with
  a warm glow and a little overshoot (`GROW_MS` 650). The source is the spot on the board it comes
  from (a sheep token: its shepherd; a revealed Royal Privilege: its tile; a die: the rolled tile;
  a La Porxada token: the receiver's follower in the completed city). With no spot on the board
  (King, Robber Baron, Cleric, Serf, a cloister token), it grows out of nothing in the middle.
- **Shown**: about a second (`SHOWN_MS`) to look at it, with its sound when sounds are on (the
  `beep` setting: the fanfare for awards, the bleat or howl for sheep).
- **Down**: a fast dive (`FLY_MS` / `RETURN_MS`) to where it stays: back onto the board (a sheep in
  its flock, a token on its tile), or **into the player's supply** in their player panel
  (`data-token-anchor`) for anything the player now holds. The supply's count goes up only when it
  lands (`award-flight` `inFlight`), and the next turn waits for the flight (at most `HOLD_MAX_MS`).

One flight at a time, queued. **Only in live play**: a game loaded, replayed or stepped through
shows none (`inPlay`, `newAwards`). Reduced motion (`prefers-reduced-motion`) shows none either.
The flight is not the explanation: the token's history event and its hover in the supply still
show what it came from (rules 9, 10).

Reuse the existing flights: `TokenLayer` `flyReveal` for things that land back on the board,
`AwardTokenFlight` for things that land in the supply. A board spot a supply flight starts from is
an invisible anchor (`data-award-from`) drawn in `TokenLayer`.

Things that go back to a supply shared by everyone fly straight there, with no stop in the middle:
**re-dealt Royal Privileges** fly face down from the tile pack counter (`data-award-from="tile-pack"`)
to their piles on the scoring board (`data-award-to="rp-pile-<place>"`), one after another in deal
order, on a curve, with one whoosh (`utils/royal-privileges-flight`). A pile's count goes up only
when its token lands; with the scoring board hidden there is no flight.

A revealed Royal Privilege turns over along the axis its player chose: end over end when it points
up/down on the screen, sideways when it points left/right (`revealAxis`).

## Checklist for a new highlight

0. Does a line or border go around a feature? Join it into one shape (rule 0).
1. What is the event about? Open it in the dimming (rule 1). That is usually all.
2. Something else took part? Amber tint (2).
3. Show an earlier state as well? Thin grey dashed line (3) on the earlier one; the present one
   stays lit with no border. Draw one outline around the whole shape, not one per tile.
4. Does anything lie on an outlined shape? Redraw it over the outline (stacking order).
5. A figure that is gone? Draw it back pulsing (4).
   A mark above a figure (crown, badge)? Draw it on top, and light it with a padding (3b).
6. Never reuse the choice style (5) outside the action itself.
7. A mark in a player's colour? Check black on the dark theme and white on the light theme. Give
   the one that vanishes the subtle outline (8).
8. A history event? Give it a panel and show the board as it was then, with every meeple related
   to it (9).
9. Something received? Show what generated it, in the history and in the player's supply (10).
10. Received live? Fly it from its source to where it is kept, the board or the supply (11).
