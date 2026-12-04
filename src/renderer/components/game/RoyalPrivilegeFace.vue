<template>
  <!-- Royal Privileges: the face of a revealed token — a 5×5 grid, the token cell (gold) in the
       middle, the privileged area in blue. The areas are unbounded; the grid shows the shape.
       Nestable: a standalone <svg> works in HTML and inside another svg (x/y/width/height). -->
  <svg
    class="royal-privilege-face"
    viewBox="0 0 100 100"
    :x="x"
    :y="y"
    :width="width"
    :height="height"
  >
    <title v-if="title">{{ title }}</title>
    <rect x="1" y="1" width="98" height="98" rx="8" fill="#f6edd5" stroke="#d4a72c" stroke-width="2" />
    <rect
      v-for="c in cells"
      :key="c.col + '-' + c.row"
      :x="8 + c.col * 17"
      :y="8 + c.row * 17"
      width="16"
      height="16"
      rx="2"
      :fill="c.token ? '#d4a72c' : (c.area ? '#1f3a6e' : '#e3d7b8')"
    />
  </svg>
</template>

<script>
import { areaGrid } from '@/utils/royal-privileges'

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
    cells () {
      return areaGrid(this.type, this.rotation)
    }
  }
}
</script>
