<template>
  <div v-if="loaded" class="theme-inspector">
    <header>
      <div class="close"> 
        <v-btn color="error closebutton" @click="close">
          <v-icon left>fa-times</v-icon>
          {{ $nuxt.$t('button.close') }}
        </v-btn>
      </div>
      <v-container>
        <div class="expansions">
          <div
            v-for="(r, idx) in releases"
            :key="idx"
            class="set"
            :class="{ selected: selected == r }"
            :title="r.title"
            @click="select(r)"
          >
            <ExpansionSymbol :expansion="r.expansion" />
          </div>
        </div>
        <div class="options">
          <div>
            {{ $nuxt.$t('dev.edition') }}:
            <v-btn-toggle v-model="editionIdx" @change="onEditionChange">
              <v-btn>1st<!-- TRANSLATE --></v-btn>
              <v-btn>2nd<!-- TRANSLATE --></v-btn>
            </v-btn-toggle>
          </div>

          <div>
            {{ $nuxt.$t('dev.size') }}:
            <v-btn-toggle v-model="sizeIdx" @change="onSizeChange">
              <v-btn v-for="s in sizes" :key="s">
                {{ s }}
              </v-btn>
            </v-btn-toggle>
          </div>

          <div>
			{{ $nuxt.$t('dev.mode') }}:
            <v-btn-toggle v-model="modeIdx" @change="onModeChange">
              <v-btn>{{ $nuxt.$t('dev.tiles') }}</v-btn>
              <v-btn>{{ $nuxt.$t('dev.strokes') }}</v-btn>
              <v-btn>{{ $nuxt.$t('dev.shapes') }}</v-btn>
              <v-btn>{{ $nuxt.$t('dev.meeples') }}</v-btn>
            </v-btn-toggle>
          </div>
        </div>
      </v-container>
    </header>
    <template v-if="artworksLoaded">
      <h2>{{ selected.title }}</h2>
      <template v-if="selected === 'count'">
        <div class="tile-row">
          <CountMiniboard :size="size" />
        </div>
      </template>
      <template v-else>
        <div
          v-for="tile in tiles"
          :key="tile.id + '@' + reloads"
          class="tile-row"
        >
          <div class="tile-id">{{ tile.id }}</div>
          <StandaloneTileImage
            v-for="n in 4" :key="n"
            :tile-id="tile.id"
            :size="size"
            :padding="[0, 73]"
            :rotation="(n - 1) * 90"
          >
            <template v-if="modeIdx > 0" #default="{ tileSize, artwork }">
              <ThemeInspectorFeatures
                v-if="artwork"
                :tile-id="tile.id"
                :tile-size="tileSize"
                :rotation="(n - 1) * 90"
                :mode="[null, 'strokes', 'shapes', 'meeples'][modeIdx]"
                :artwork="artwork"
                @tooltip="ev => location = ev"
              />
            </template>
          </StandaloneTileImage>
        </div>
        <div v-show="location" class="location">{{ location }}</div>
      </template>
    </template>
  </div>
</template>

<script>
import { mapGetters, mapState } from 'vuex'
import isNil from 'lodash/isNil'
import { Expansion } from '@/models/expansions'
import ExpansionSymbol from '@/components/ExpansionSymbol'
import StandaloneTileImage from '@/components/game/StandaloneTileImage'
import CountMiniboard from '@/components/game-setup/details/CountMiniboard'
import ThemeInspectorFeatures from '@/components/dev/ThemeInspectorFeatures'
import { homeRoute } from '@/store/networking'
import AddonsReloadObserverMixin from '@/components/AddonsReloadObserverMixin'

// every release of every expansion — add-on (fan) ones included once they are registered
const allReleases = vm => {
  const releases = []
  for (const expansion of Expansion.all()) {
    for (const release of expansion.releases) {
      release.title = vm.expansionTitle(release.title, !isNil(release.id) ? release.id : release.expansion.name.toLowerCase())
      releases.push(release)
    }
  }
  return releases
}

export default {
  components: {
    ExpansionSymbol,
    StandaloneTileImage,
    CountMiniboard,
    ThemeInspectorFeatures
  },

  mixins: [AddonsReloadObserverMixin],

  data () {
    const releases = allReleases(this)
    const r = localStorage.getItem('themeInspector.r')
    const selected = releases.find(release => release.title === r)

    const editionIdx = localStorage.getItem('themeInspector.edition')
    const modeIdx = localStorage.getItem('themeInspector.mode')
    const sizeIdx = localStorage.getItem('themeInspector.size')

    return {
      selected: selected || Expansion.BASIC.releases[0],
      editionIdx: editionIdx === null ? 1 : ~~editionIdx,
      sizeIdx: sizeIdx === null ? 4 : ~~sizeIdx,
      modeIdx: modeIdx === null ? 2 : ~~modeIdx,
      sizes: [40, 100, 140, 180, 240, 300],
      releases,
      // bumped when add-ons, their expansions or artworks (re)load: the tile rows are drawn again
      reloads: 0,
      location: null
    }
  },

  computed: {
    ...mapGetters({
      loaded: 'loaded'
    }),

    ...mapState({
      artworksLoaded: state => state.loaded.artworks
    }),

    size () {
      return this.sizes[this.sizeIdx]
    },

    tiles () {
      // $tiles / $theme are not reactive: re-read once they (re)load
      void this.reloads // eslint-disable-line no-void
      const sets = {}
      this.selected.sets.forEach(set => {
        sets[set] = 1
      })
      const counts = this.$tiles.getTilesCounts(sets, {}, this.editionIdx + 1)
      const tiles = Object.keys(counts).map(id => ({ id, ...this.$tiles.tiles[id] }))
      tiles.sort(this.$tiles.sortByEdge)

      return tiles.map(t => {
        const themeTile = this.$theme.getTile(t.id)
        return {
          id: t.id,
          count: counts[t.id],
          rotation: themeTile ? themeTile.rotation : 0
        }
      })
    }
  },

  watch: {
    // add-on expansions register after this page was created (its own window opens before they
    // load) and again after an add-on install: list them, and pick the stored one again
    '$store.state.tilesVersion' () {
      this.refreshReleases()
    },

    artworksLoaded (val) {
      if (val && !this.selected) {
        this.selected = Expansion.BASIC.releases[0]
      }
    }
  },

  methods: {
    // back home: the online lobby in the lobby window (not the old landing page, index.vue)
    close () {
      // in its own window (the desktop app): Close closes that window
      if (this.$windows && this.$windows.role === 'tool') {
        this.$windows.closeSelf()
        return
      }
      this.$router.push(homeRoute(this.$windows))
    },

    showTooltip (loc) {
      this.location = loc
    },

    expansionTitle (originalTitle, id) {
      const langId = ['expansion', id].join('.')
      if (this.$te(langId)) {
        return this.$t(langId)
      }
      const langId_ = langId.replaceAll('_','-')
      if (this.$te(langId_)) {
        return this.$t(langId_)
      }
      return originalTitle
    },

    // add-ons, expansions or artworks (re)loaded (AddonsReloadObserverMixin)
    afterAddonsReloaded () {
      this.refreshReleases()
      this.reloads++
    },

    // the releases again (add-on expansions are new objects after a reload); the selection is
    // kept by its title, as stored
    refreshReleases () {
      this.releases = allReleases(this)
      if (this.selected === 'count') return
      const title = (this.selected && this.selected.title) || localStorage.getItem('themeInspector.r')
      this.selected = this.releases.find(r => r.title === title) ||
        this.releases.find(r => r.title === localStorage.getItem('themeInspector.r')) ||
        Expansion.BASIC.releases[0]
    },

    select (release) {
      this.selected = release
      localStorage.setItem('themeInspector.r', release.title)
    },

    onEditionChange () {
      localStorage.setItem('themeInspector.edition', this.editionIdx)
    },

    onSizeChange () {
      localStorage.setItem('themeInspector.size', this.sizeIdx)
    },

    onModeChange () {
      localStorage.setItem('themeInspector.mode', this.modeIdx)
    }
  }
}
</script>

<style lang="sass" scoped>
header
  position: sticky
  top: 0

  +theme using ($theme)
    background: map-get($theme, 'cards-bg')
    border-bottom: 1px solid map-get($theme, 'line-color')

.close
  position: absolute
  top: 10px
  right: 10px
      
.expansions
  max-width: calc(100% - 60px)
  display: flex
  flex-wrap: wrap
  justify-content: center

  svg
    cursor: pointer
    width: 40px
    height: 40px
    margin: 2px

    +theme using ($theme)
      fill: map-get($theme, 'text-color')

  .selected svg
    // use theme to be more specific then ordinary color
    +theme using ($theme)
      fill: var(--v-primary-base)

.options
  margin-top: 10px
  display: flex
  justify-content: center
  gap: 40px

hr
  margin: 10px 0

h2
  margin-top: 10px
  text-align: center
  font-weight: 300

  +theme using ($theme)
    color: map-get($theme, 'text-color')

.theme-inspector
  padding-bottom: 40px

.tile-id
  width: 160px
  font-size: 20px
  text-align: right
  padding-right: 30px
  color: gray

.tile-row
  display: flex
  justify-content: center
  align-items: center
  margin-bottom: 15px

  svg
    margin: 0 5px

.location
  position: fixed
  left: 2px
  bottom: 2px

.v-btn.closebutton
  padding-left: 12px
  padding-right: 12px
  min-width: inherit
   
@media (max-width: 1024px)
  .closebutton
    text-indent: -9999px
    margin: 0
    min-width: 0
	
    .v-icon
      font-size: 24px
      margin: 0

</style>
