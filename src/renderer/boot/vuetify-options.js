// The app's Vuetify options (main.js; test/ui/mount-ui.js mounts components with the same)
export const vuetifyOptions = {
  // Vuetify's own icons (checkbox, radio, chevrons) from Font Awesome, bundled by plugins/icons.js
  icons: { iconfont: 'fa' },
  theme: {
    options: { customProperties: true },
    themes: {
      light: { primary: '#5dc4ff' }, // /* Fan Edition */
      dark: { primary: '#148bd0' } // /* Fan Edition */
    }
  }
}
