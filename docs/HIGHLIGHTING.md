# Board highlighting — the house style

Follow this whenever something is highlighted on the board: a history event hovered, a scoring,
a choice offered during a turn. Each meaning has **one** look. Reuse it, never invent a new border,
colour or thickness for something these already cover.

Coordinates are tile units (`BASE_SIZE` = 900 per tile, `constants/ui.js`).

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
  tokens and Bards notes on a lit road (in their own silhouette).

## 2. Counted but not scored: amber tint

Shapes that took part without scoring themselves (a watchtower's monasteries, coat-of-arms
segments) are tinted on top of the lit area: `.involved-shapes` in `EmphasizeLayer`, with fill
`rgba(255, 179, 0, 0.42)` and a thin solid stroke `rgba(255, 143, 0, 0.9)`, width 12. A meeple
uses the same tint as `.involved-ring` in `EventMeeplesLayer` (stroke 10).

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

**A feature spread over several tiles gets one outline around the whole shape**, never one per
tile. Stroke each tile's piece at **double** width, then mask away everything inside the union of
the pieces (`#past-outline-mask`: a white rect, with every piece filled black). The seams between
tiles lie inside the union and vanish. Only the outer half of the line is left, which is the usual
width.

## Stacking order: outlines go below

A shape's border is drawn **below** everything that sits on that shape: tokens (tunnels, notes,
cheese), meeples, figures and buildings. The highlight layer is drawn over the whole board, so
whatever lies on an outlined shape must be drawn again over the outline, the way the board draws it.
For example, `tunnelTokensOnRoad` redraws the road's tunnel tokens (TokenLayer's artwork,
placement and colour) after `.past-outline`. Where redrawing is impractical (meeples, which come in
groups and stacks), cut the line away under the piece instead: `roadMeepleTransforms` puts a black
circle (`r = BASE_SIZE * 0.17`) into the outline's mask at each meeple's feature point. A line must
never cross a piece the player needs to see.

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

## Checklist for a new highlight

1. What is the event about? Open it in the dimming (rule 1). That is usually all.
2. Something else took part? Amber tint (2).
3. Show an earlier state as well? Thin grey dashed line (3) on the earlier one; the present one
   stays lit with no border. Draw one outline around the whole shape, not one per tile.
4. Does anything lie on an outlined shape? Redraw it over the outline (stacking order).
5. A figure that is gone? Draw it back pulsing (4).
6. Never reuse the choice style (5) outside the action itself.
