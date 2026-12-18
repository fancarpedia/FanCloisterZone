<template>
  <!-- Test fixture: every Vuetify component the app uses, written the way the app writes it
       (activator slots, v-model, props). vuetify-patterns.spec.js mounts it, opens the menu,
       tooltip, dialog and snackbar, and fails on any Vue warning — so a Vuetify upgrade that
       drops a prop or changes a slot shows up here. -->
  <v-card class="patterns">
    <v-card-title>Title</v-card-title>
    <v-card-text>
      <v-container>
        <v-row>
          <!-- menu: pages/online.vue, pages/game.vue -->
          <v-menu v-model="menu" offset-y left content-class="patterns-menu-content">
            <template #activator="{ on, attrs }">
              <div class="menu-activator" v-bind="attrs" v-on="on">Menu</div>
            </template>
            <v-list>
              <v-list-item-group v-model="listValue" mandatory>
                <v-list-item :value="0">
                  <v-list-item-icon><v-icon>fas fa-cog</v-icon></v-list-item-icon>
                  <v-list-item-title>First</v-list-item-title>
                </v-list-item>
                <v-list-item :value="1">
                  <v-list-item-title>Second</v-list-item-title>
                </v-list-item>
              </v-list-item-group>
            </v-list>
          </v-menu>

          <!-- tooltip: components/game-setup/AiSupportBadge.vue -->
          <v-tooltip v-model="tooltip" bottom max-width="420">
            <template #activator="{ on }">
              <div class="tooltip-activator" v-on="on"><v-icon>fa-solid fa-robot</v-icon></div>
            </template>
            <div class="tooltip-text">Tooltip text</div>
          </v-tooltip>
        </v-row>

        <!-- tabs: pages/game-setup.vue -->
        <v-tabs v-model="tab">
          <v-tab><v-icon small>far fa-heart</v-icon></v-tab>
          <v-tab>Second</v-tab>
          <v-tab disabled>Third</v-tab>
        </v-tabs>

        <!-- form controls: settings, game setup -->
        <v-text-field v-model="text" label="Name" dense hide-details />
        <v-select v-model="selectValue" :items="items" dense hide-details />
        <v-autocomplete v-model="autocomplete" :items="items" multiple chips small-chips />
        <v-checkbox v-model="checkbox" label="Check" hide-details />
        <v-switch v-model="switchValue" label="Switch" hide-details />
        <v-radio-group v-model="radio">
          <v-radio label="Light" value="light" />
          <v-radio label="Dark" value="dark" />
        </v-radio-group>
        <v-btn-toggle v-model="range" mandatory dense>
          <v-btn small value="month">Month</v-btn>
          <v-btn small value="year">Year</v-btn>
        </v-btn-toggle>

        <v-alert type="warning" dense outlined>Alert</v-alert>
        <v-progress-linear indeterminate />
        <v-progress-circular indeterminate size="20" />
        <v-chip small>Chip</v-chip>
        <v-divider />
        <v-sheet class="pa-2">Sheet</v-sheet>
        <v-simple-table dense>
          <template #default>
            <tbody>
              <tr><td>Cell</td></tr>
            </tbody>
          </template>
        </v-simple-table>
      </v-container>
    </v-card-text>
    <v-card-actions>
      <v-spacer />
      <v-btn text class="open-dialog" @click="dialog = true">Open</v-btn>
      <v-btn icon small><v-icon>fas fa-times</v-icon></v-btn>
    </v-card-actions>

    <!-- dialog: layouts/default.vue (settings, about, ...) -->
    <v-dialog v-model="dialog" max-width="400" content-class="patterns-dialog-content">
      <v-card>
        <v-card-title>Dialog</v-card-title>
        <v-card-text class="dialog-text">Dialog text</v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn text @click="dialog = false">Close</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>

    <!-- snackbar: components/game/DiscardedTileNotice.vue -->
    <v-snackbar v-model="snackbar" top :timeout="-1">
      <span class="snackbar-text">Snackbar text</span>
    </v-snackbar>
  </v-card>
</template>

<script>
export default {
  data () {
    return {
      menu: false,
      tooltip: false,
      dialog: false,
      snackbar: false,
      listValue: 0,
      tab: 0,
      text: 'Player',
      items: [{ text: 'One', value: 1 }, { text: 'Two', value: 2 }],
      selectValue: 1,
      autocomplete: [1],
      checkbox: true,
      switchValue: false,
      radio: 'light',
      range: 'month'
    }
  }
}
</script>
