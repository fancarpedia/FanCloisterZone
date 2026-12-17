<template>
  <!-- Royal Privileges: the face of a revealed token (artwork assets/figures/royal-privileges/<type>.png),
       turned `rotation` quarter turns clockwise as it lies on the board — the artwork is drawn at
       rotation 0 (utils/royal-privileges inArea). Nestable: a standalone <svg> works in HTML and
       inside another svg (x/y/width/height). -->
  <svg
    class="royal-privilege-face"
    viewBox="0 0 100 100"
    :x="x"
    :y="y"
    :width="width"
    :height="height"
  >
    <title v-if="title">{{ title }}</title>
    <image
      :href="src"
      x="0"
      y="0"
      width="100"
      height="100"
      :transform="`rotate(${quarterTurns * 90} 50 50)`"
    />
  </svg>
</template>

<script>
// the artwork of each face, drawn at rotation 0 (the small square is the token's own cell)
const FACE_SRC = {
  'corner': require('~/assets/figures/royal-privileges/corner.png'),
  'cross': require('~/assets/figures/royal-privileges/cross.png'),
  'band-one-way': require('~/assets/figures/royal-privileges/band-one-way.png'),
  'quadrant': require('~/assets/figures/royal-privileges/quadrant.png'),
  'band-both-ways': require('~/assets/figures/royal-privileges/band-both-ways.png'),
  'whole-board': require('~/assets/figures/royal-privileges/whole-board.png')
}

export default {
  props: {
    type: { type: String, required: true },
    rotation: { type: Number, default: 0 },
    x: { type: [Number, String], default: undefined },
    y: { type: [Number, String], default: undefined },
    width: { type: [Number, String], default: 40 },
    height: { type: [Number, String], default: 40 },
    title: { type: String, default: null }
  },

  computed: {
    src () {
      return FACE_SRC[this.type] || null
    },

    quarterTurns () {
      return (((this.rotation || 0) % 4) + 4) % 4
    }
  }
}
</script>
