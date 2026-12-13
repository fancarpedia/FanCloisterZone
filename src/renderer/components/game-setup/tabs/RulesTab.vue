<template>
  <div :class="{'valid-only': showValidRulesOnly}">
    <div class="checkbox-wrapper">
      <v-switch
        v-model="showValidRulesOnly"
        dense
        hide-details
        :label="$t('core-messages.show-available-only')"
      />
    </div>

    <!-- the optional elements, grouped: Features (new places on the tiles to occupy and score),
         Mechanics (new actions / decisions during play), Modifiers (change how an existing
         feature scores) -->
    <ConfigSection :title="$t('game-setup.rules.features')">
      <div class="rules-section game-mechanics">
        <!-- the base features of every game: always on, nothing to switch -->
        <GameMechanicsBox fixed-feature="road">
          <template #icon>
            <StandaloneTileImage tile-id="BA/Rr" :size="55" />
          </template>
        </GameMechanicsBox>

        <GameMechanicsBox fixed-feature="city">
          <template #icon>
            <StandaloneTileImage tile-id="BA/Cccc+" :size="55" />
          </template>
        </GameMechanicsBox>

        <GameMechanicsBox fixed-feature="monastery">
          <template #icon>
            <StandaloneTileImage tile-id="BA/L" :size="55" />
          </template>
        </GameMechanicsBox>

        <!-- farmers are forced off in the Keep Building coop variant -->
        <GameMechanicsBox v-if="!coopVariant" :item="GameElement.FARMERS">
          <template #icon>
            <div class="farmers">
              <StandaloneTileImage tile-id="GQ/F" :size="55" />
              <svg class="meeple" :width="55" :height="55">
                <g transform="translate(27 27) scale(0.6) rotate(90) translate(-27 -27)">
                  <use :href="`${MEEPLES_SVG}#small-follower`" />
                </g>
              </svg>
            </div>
          </template>
          <template #description>{{ $t('game-setup.rules.farmers-description') }}</template>
        </GameMechanicsBox>

        <GameMechanicsBox v-if="!ai" :item="GameElement.GARDEN">
          <template #icon>
            <img src="~/assets/features/C1/garden.png" width="80" height="55">
          </template>
          <template #description>{{ $t('game-setup.rules.garden-description') }}</template>
          <template #disabled>{{ $t('game-setup.rules.garden-disabled') }}</template>
        </GameMechanicsBox>

        <GameMechanicsBox v-if="!ai" :item="GameElement.SHRINE">
          <template #icon>
            <img src="~/assets/features/C1/shrine-challenge.png" height="55">
          </template>
          <template #description>{{ $t('game-setup.rules.shrine-description') }}</template>
          <template #disabled>{{ $t('game-setup.rules.shrine-disabled') }}</template>
        </GameMechanicsBox>

        <GameMechanicsBox v-if="!ai" :item="GameElement.ACROBATS">
          <template #icon>
            <svg class="meeple" width="55" height="55">
              <g transform="scale(0.55)">
                <use :href="`${MEEPLES_SVG}#small-follower`" x="22" y="0" />
                <use :href="`${MEEPLES_SVG}#small-follower`" x="-1" y="41" />
                <use :href="`${MEEPLES_SVG}#small-follower`" x="46" y="41" />
              </g>
            </svg>
          </template>
          <template #description>{{ $t('game-setup.rules.acrobats-description') }}</template>
          <template #disabled>{{ $t('game-setup.rules.acrobats-disabled') }}</template>
        </GameMechanicsBox>

        <GameMechanicsBox v-if="!ai" :item="GameElement.FISHERMEN">
          <template #icon>
            <img src="~/assets/features/C1/fishermen.png" height="55">
          </template>
          <template #description>{{ $t('game-setup.rules.fishermen-description') }}</template>
          <template #disabled>{{ $t('game-setup.rules.fishermen-disabled') }}</template>
        </GameMechanicsBox>

        <GameMechanicsBox v-if="!ai" :item="GameElement.FISHHUT">
          <template #icon>
            <img src="~/assets/features/C1/fishhut.png" height="55">
          </template>
          <template #description>{{ $t('game-setup.rules.fishhut-description') }}</template>
          <template #disabled>{{ $t('game-setup.rules.fishhut-disabled') }}</template>
        </GameMechanicsBox>
      </div>
    </ConfigSection>

    <ConfigSection :title="$t('game-setup.rules.mechanics')">
      <div class="rules-section game-mechanics">
        <GameMechanicsBox v-if="!ai" :item="GameElement.PRINCESS">
          <template #icon>
            <img src="~/assets/features/C1/princess.png" height="55">
          </template>
          <template #description>{{ $t('game-setup.rules.princess-description') }}</template>
          <template #disabled>{{ $t('game-setup.rules.princess-disabled') }}</template>
        </GameMechanicsBox>

        <GameMechanicsBox v-if="!ai" :item="GameElement.PORTAL">
          <template #icon>
            <img src="~/assets/features/C1/magic_portal.png" height="55">
          </template>
          <template #description>{{ $t('game-setup.rules.portal-description') }}</template>
          <template #disabled>{{ $t('game-setup.rules.portal-disabled') }}</template>
        </GameMechanicsBox>

        <GameMechanicsBox v-if="!ai" :item="GameElement.BAZAAR">
          <template #icon>
            <img src="~/assets/features/C1/bazaar.png" height="55">
          </template>
          <template #description>{{ $t('game-setup.rules.bazaar-description') }}</template>
          <template #disabled>{{ $t('game-setup.rules.bazaar-disabled') }}</template>
        </GameMechanicsBox>

        <GameMechanicsBox v-if="!ai" :item="GameElement.FESTIVAL">
          <template #icon>
            <img src="~/assets/features/C1/festival.png" height="55">
          </template>
          <template #description>{{ $t('game-setup.rules.festival-description') }}</template>
          <template #disabled>{{ $t('game-setup.rules.festival-disabled') }}</template>
        </GameMechanicsBox>

        <GameMechanicsBox v-if="!ai" :item="GameElement.ESCAPE">
          <template #icon>
            <img src="~/assets/features/C1/escape.png" height="55">
          </template>
          <template #description>{{ $t('game-setup.rules.escape-description') }}</template>
          <template #disabled>{{ $t('game-setup.rules.escape-disabled') }}</template>
        </GameMechanicsBox>

        <GameMechanicsBox v-if="!ai" :item="GameElement.FAMILIES">
          <template #icon>
            <img src="~/assets/features/C1/families.png" height="55">
          </template>
          <template #description>{{ $t('game-setup.rules.families-description') }}</template>
          <template #disabled>{{ $t('game-setup.rules.families-disabled') }}</template>
        </GameMechanicsBox>

        <GameMechanicsBox v-if="!ai" :item="GameElement.ROBBERS_SON">
          <template #icon>
            <img src="~/assets/features/C1/robbers-son.png" height="55">
          </template>
          <template #description>{{ $t('game-setup.rules.robbers-son-description') }}</template>
          <template #disabled>{{ $t('game-setup.rules.robbers-son-disabled') }}</template>
        </GameMechanicsBox>

        <GameMechanicsBox v-if="!ai" :item="GameElement.LA_PORXADA">
          <template #icon>
            <StandaloneTileImage tile-id="la-porxada/Cccc+" :size="55" />
          </template>
          <template #description>{{ $t('game-setup.rules.la-porxada-description') }}</template>
          <template #disabled>{{ $t('game-setup.rules.la-porxada-disabled') }}</template>
        </GameMechanicsBox>

        <GameMechanicsBox v-if="!ai" :item="GameElement.MARKETPLACE">
          <template #icon>
            <img src="~/assets/features/C1/marketplace.png" height="55">
          </template>
          <template #description>{{ $t('game-setup.rules.marketplace-description') }}</template>
          <template #disabled>{{ $t('game-setup.rules.marketplace-disabled') }}</template>
        </GameMechanicsBox>

        <GameMechanicsBox v-if="!ai" :item="GameElement.METEORITE">
          <template #icon>
            <img src="~/assets/features/C1/crater.png" height="55">
          </template>
          <template #description>{{ $t('game-setup.rules.meteorite-description') }}</template>
          <template #disabled>{{ $t('game-setup.rules.meteorite-disabled') }}</template>
        </GameMechanicsBox>

        <GameMechanicsBox v-if="!ai" :item="GameElement.WATCHTOWER">
          <template #icon>
            <img src="~/assets/features/C1/watchtower.png" height="55">
          </template>
          <template #description>{{ $t('game-setup.rules.watchtower-description') }}</template>
          <template #disabled>{{ $t('game-setup.rules.watchtower-disabled') }}</template>
        </GameMechanicsBox>

        <!-- river flow: offered when a tile in the pack has a river with a flow direction (a waterfall);
             its icon is the shared element icon (models/elements.js) -->
        <GameMechanicsBox :item="GameElement.WATERFALL">
          <template #description>{{ $t('game-setup.rules.waterfall-description') }}</template>
          <template #disabled>{{ $t('game-setup.rules.waterfall-disabled') }}</template>
        </GameMechanicsBox>
      </div>
    </ConfigSection>

    <ConfigSection :title="$t('game-setup.rules.modifiers')">
      <div class="rules-section game-mechanics">
        <GameMechanicsBox :item="GameElement.CATHEDRAL">
          <template #icon>
            <img src="~/assets/features/C1/cathedral.png" height="55">
          </template>
          <template #description>{{ $t('game-setup.rules.cathedral-description') }}</template>
          <template #disabled>{{ $t('game-setup.rules.cathedral-disabled') }}</template>
        </GameMechanicsBox>

        <GameMechanicsBox :item="GameElement.INN">
          <template #icon>
            <img src="~/assets/features/C1/inn.png" height="55">
          </template>
          <template #description>{{ $t('game-setup.rules.inn-description') }}</template>
          <template #disabled>{{ $t('game-setup.rules.inn-disabled') }}</template>
        </GameMechanicsBox>

        <GameMechanicsBox v-if="!ai" :item="GameElement.HILL">
          <template #icon>
            <img src="~/assets/features/C1/hill.png" height="55">
          </template>
          <template #description>{{ $t('game-setup.rules.hill-description') }}</template>
          <template #disabled>{{ $t('game-setup.rules.hill-disabled') }}</template>
        </GameMechanicsBox>

        <GameMechanicsBox v-if="!ai" :item="GameElement.VINEYARD">
          <template #icon>
            <img src="~/assets/features/C1/vineyard.png" height="55">
          </template>
          <template #description>{{ $t('game-setup.rules.vineyard-description') }}</template>
          <template #disabled>{{ $t('game-setup.rules.vineyard-disabled') }}</template>
        </GameMechanicsBox>

        <GameMechanicsBox v-if="!ai" :item="GameElement.PIG_HERD">
          <template #icon>
            <img src="~/assets/features/C1/pig_herd.jpg" height="55">
          </template>
          <template #description>{{ $t('game-setup.rules.pig-herd-description') }}</template>
          <template #disabled>{{ $t('game-setup.rules.pig-herd-disabled') }}</template>
        </GameMechanicsBox>

        <GameMechanicsBox v-if="!ai" :item="GameElement.SIEGE">
          <template #icon>
            <img src="~/assets/features/C1/siege.png" height="55">
          </template>
          <template #description>{{ $t('game-setup.rules.siege-description') }}</template>
          <template #disabled>{{ $t('game-setup.rules.siege-disabled') }}</template>
        </GameMechanicsBox>

        <GameMechanicsBox v-if="!ai" :item="GameElement.WELL">
          <template #icon>
            <img src="~/assets/features/C2/well.png" height="55">
          </template>
          <template #description>{{ $t('game-setup.rules.well-description') }}</template>
          <template #disabled>{{ $t('game-setup.rules.well-disabled') }}</template>
        </GameMechanicsBox>

        <GameMechanicsBox v-if="!ai" :item="GameElement.FLOWERS">
          <template #icon>
            <img src="~/assets/features/C1/flowers-yellow.png" height="55">
          </template>
          <template #description>{{ $t('game-setup.rules.flowers-description') }}</template>
          <template #disabled>{{ $t('game-setup.rules.flowers-disabled') }}</template>
        </GameMechanicsBox>
      </div>
    </ConfigSection>

    <ConfigSection :title="$t('game-setup.rules.gameplay-variants')">
      <GameplayVariants
        :setup="setup"
        class="rules-section other-rules"
        :show="showValidRulesOnly ? 'available' : 'all'"
      />
    </ConfigSection>

    <ConfigSection :title="$t('game-setup.rules.scoring-variants')">
      <ScoringVariants
        :setup="setup"
        class="rules-section other-rules"
        :show="showValidRulesOnly ? 'available' : 'all'"
      />
    </ConfigSection>

  </div>
</template>

<script>
import { mapState } from 'vuex'
import { GameElement } from '@/models/elements'
import { Expansion } from '@/models/expansions'
import { Rule } from '@/models/rules'
import ConfigSection from '@/components/game-setup/ConfigSection'
import GameMechanicsBox from '@/components/game-setup/GameMechanicsBox'
import GameplayVariants from '@/components/game-setup/rules/GameplayVariants'
import ScoringVariants from '@/components/game-setup/rules/ScoringVariants'
import StandaloneTileImage from '@/components/game/StandaloneTileImage'

const MEEPLES_SVG = require('~/assets/meeples.svg')

export default {
  components: {
    ConfigSection,
    GameMechanicsBox,
    GameplayVariants,
    StandaloneTileImage,
    ScoringVariants
  },

  data () {
    return {
      MEEPLES_SVG,
      Expansion,
      GameElement,
      Rule
    }
  },

  computed: {
    ...mapState({
      setup: state => state.gameSetup,
      ai: state => !!state.gameSetup.ai,
      detail: state => state.gameSetup.detail,
      figures: state => state.gameSetup.figures,
      coopVariant: state => !!(state.gameSetup.elements || {})['keep-building']
    }),

    showValidRulesOnly: {
      get () { return this.$store.state.settings.showValidRulesOnly },
      set (val) { this.$store.dispatch('settings/update', { showValidRulesOnly: val }) }
    }
  }
}
</script>

<style lang="sass" scoped>
.rules-section
  flex: 1
  width: 100%
  padding-top: $panel-gap

  svg.meeple
    +theme using ($theme)
      fill: map-get($theme, 'disabled-rules-fill')

  .selected
    svg.meeple
      +theme using ($theme)
        fill: map-get($theme, 'cards-selected-meeple')
        color: map-get($theme, 'cards-selected-meeple-overlay')

.game-mechanics
  display: grid
  width: 100%
  justify-content: center
  gap: $panel-gap
  grid-template-columns: repeat(auto-fill, 162px)
  grid-auto-flow: row

  .farmers, .fishermen
    position: relative
    height: 55px

    svg
      top: 0
      left: calc(50% - 27px)
      position: absolute

.other-rules
  display: grid
  gap: $panel-gap
  justify-content: center
  grid-template-columns: repeat(auto-fill, 670px)
  grid-auto-flow: row

  .selected
    svg.meeple, svg.tunnel-token
      +theme using ($theme)
        fill: map-get($theme, 'cards-selected-meeple')
        color: map-get($theme, 'cards-selected-meeple-overlay')

    svg.fairy
      position: relative
      top: -7px

    svg.exp-symbol
      fill: #333

  .unselected
    img
      filter: grayscale(100%)

.checkbox-wrapper
  display: flex
  justify-content: flex-end
  padding-right: 22px

.valid-only ::v-deep
  .game-mechanics-box.disabled:not(.available)
    display: none
</style>
