<template>
  <div>
    <h4>{{ $t('settings.player.nickname') }}</h4>
    <em>{{ $t('settings.player.nickname-description') }}</em>
    <v-text-field
      :value="nickname"
      outlined dense
      hide-details
      @input="$emit('update:nickname', $event)"
    />

    <h4>{{ $t('settings.player.preferred-color') }}</h4>
    <em>{{ $t('settings.player.preferred-color-description') }}</em>
    <div class="preferred-color">
      <v-btn small :depressed="preferredColor !== null" @click="$emit('update:preferredColor', null)">{{ $t('settings.player.none') }}</v-btn>
      <v-btn
        v-for="(n, i) in 9"
        :key="i"
        :class="`color color-${i} color-bg-important color-overlay`"
        small
        :depressed="preferredColor !== i"
        @click="$emit('update:preferredColor', i)"
      >
        <template v-if="preferredColor === i">x</template>
      </v-btn>
    </div>
  </div>
</template>

<script>
// The player's name and preferred colour: Settings > Player and the first-start question.
export default {
  props: {
    nickname: { type: String, default: '' },
    preferredColor: { type: Number, default: null }
  }
}
</script>

<style lang="sass" scoped>
.preferred-color
  display: flex

  .v-btn
    margin-right: 3px

    &.color
      padding: 0 !important
      min-width: 30px !important
</style>
