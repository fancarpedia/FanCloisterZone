/**
 * By default, Nuxt.js is configured to cover most use cases.
 * This default configuration can be overwritten in this file
 * @link {https://nuxtjs.org/guide/configuration/}
 */

const path = require('path')

const isDev = process.env.NODE_ENV === 'development'

// Sass deprecations this stack cannot act on (see build.loaders.sass below)
const SASS_SILENCED = ['legacy-js-api', 'import', 'global-builtin', 'slash-div', 'color-functions', 'function-units', 'abs-percent', 'strict-unary', 'if-function']

module.exports = {
  ssr: false,
  head: {
    title: 'FanCloisterZone Edition', /* Fan Edition */
    meta: [
      { charset: 'utf-8' }
    ]
  },
  loading: false,
  plugins: [
    // '~/plugins/portal-vue',
    '~/plugins/engine',
    '~/plugins/server',
    '~/plugins/connection',
    '~/plugins/windowing',
    '~/plugins/addons',
    '~/plugins/tiles',
    '~/plugins/theme',
    { ssr: true, src: '@/plugins/icons.js' },
    '~/plugins/router-patch',
    '~/plugins/date-format',
    '~/plugins/i18n.js',
    '~/plugins/vuei18n.js'
  ],
  buildModules: [
    '@nuxtjs/style-resources'
  ],
  modules: [
    '@nuxtjs/vuetify',
    '@nuxtjs/i18n'
  ],

  styleResources: {
    sass: './assets/styles/shared.sass'
  },

  i18n: {
    vueI18n: '~/plugins/vuei18n.js',
    strategy: 'no_prefix',
    detectBrowserLanguage: false,
    locales: [
      {
        code: 'ca',
        file: 'ca.json'
      },
      {
        code: 'cs',
        file: 'cs.json'
      },
      {
        code: 'de',
        file: 'de.json'
      },
      {
        code: 'en',
        file: 'en.json'
      },
      {
        code: 'es',
        file: 'es.json'
      },
      {
        code: 'fr',
        file: 'fr.json'
      },
      {
        code: 'lt',
        file: 'lt.json'
      },
      {
        code: 'nl',
        file: 'nl.json'
      },
      {
        code: 'pl',
        file: 'pl.json'
      },
      {
        code: 'ro',
        file: 'ro.json'
      },
      {
        code: 'ru',
        file: 'ru.json'
      },
      {
        code: 'sk',
        file: 'sk.json'
      },
      {
        code: 'sl',
        file: 'sl.json'
      },
      {
        code: 'uk',
        file: 'uk.json'
      }
    ],
    // lazy: true,
    langDir: 'locales/',
    defaultLocale: 'en'
  },

  vuetify: {
    // https://medium.com/untitled-factory/changing-default-font-in-vuetify-js-and-nuxt-js-3894e726ff10
    // uncomment to change font
    // customVariables: ['~/assets/variables.scss'],
    // treeShake: true,

    defaultAssets: {
      font: false,
      // no Font Awesome <link> to cdn.jsdelivr.net/.../fontawesome-free@latest: the app bundles its
      // own pinned copy (plugins/icons.js). The CDN one also loaded whatever FA was newest (FA 7
      // CSS over the bundled FA 6), and nothing at all offline.
      icons: false
    },
    // ...and `icons: false` would switch Vuetify's own icons (checkbox, radio, chevrons) to MDI,
    // which is not loaded: keep them on Font Awesome
    icons: {
      iconfont: 'fa'
    },

    theme: {
      options: { customProperties: true },
      themes: {
        light: {
          primary: '#5dc4ff' // /* Fan Edition */
        },
        dark: {
          primary: '#148bd0' // /* Fan Edition */
        }
      }
    }
  },

  // Nuxt emits <link rel="preload"> for the client manifest. In dev that manifest picks up the
  // incremental `*.hot-update.js` chunks, so every page load preloads files the HMR runtime never
  // asks for on a cold start — the browser downloads them and then warns "preloaded using link
  // preload but not used". Noise, and wasted fetches, on every forced reload. Production keeps
  // its hints; only the dev server drops them.
  render: isDev ? { resourceHints: false } : {},

  build: {
    loaders: {
      // Dart Sass 1.109 still compiles Vuetify 2's sass and runs under sass-loader 10 (its legacy
      // render() API), but warns about both on every file: Vuetify's `/` division, @import, the
      // global built-in functions, the legacy API itself. None of it can be fixed in this stack
      // (Vuetify 2 and sass-loader 10 are final), so those deprecations are silenced; a new kind
      // of warning still shows.
      sass: { sassOptions: { indentedSyntax: true, quietDeps: true, silenceDeprecations: SASS_SILENCED } },
      scss: { sassOptions: { quietDeps: true, silenceDeprecations: SASS_SILENCED } },
      vue: {
        transformAssetUrls: {
          audio: 'src'
        }
      }
    },

    extend (config, ctx) {
      config.module.rules.push({
        test: /\.(ogg|mp3|wav|mpe?g)$/i,
        loader: 'file-loader',
        options: {
          name: '[path][name].[ext]'
        }
      })

      config.module.rules.push({
        test: /\.ohm$/i,
        loader: 'raw-loader'
      })

      // https://github.com/yan-foto/electron-reload/issues/71
      // unzipper requires the AWS SDK only inside Open.s3_v3, which the add-ons never call
      config.externals = {
        'fsevents': "require('fsevents')",
        '@aws-sdk/client-s3': "require('@aws-sdk/client-s3')"
      }
      const babelRequiredPaths = [
        path.resolve(require.resolve('megajs'), '..', '..'),
        path.resolve(require.resolve('fs-extra'), '..', '..')
      ]
      config.module.rules.push({
        test: /\.js$/,
        include: babelRequiredPaths, // only transpile to requested paths
        use: {
          loader: 'babel-loader',
          options: {
            presets: [
              ['@babel/preset-env', {
                targets: {
                  node: '16'
                },
                modules: 'commonjs'
              }]
            ],
            plugins: [
              '@babel/plugin-proposal-nullish-coalescing-operator',
              '@babel/plugin-proposal-optional-chaining',
              '@babel/plugin-transform-logical-assignment-operators' // ??= (was needed by uuid 11; harmless for the paths above)
            ]
          }
        }
      })
    }
  },

  watch: isDev
    ? [
      path.resolve(__dirname, 'package.json'),
      path.resolve(__dirname, 'src/render/store/board.js'),
      path.resolve(__dirname, 'src/render/store/game.js'),
      path.resolve(__dirname, 'src/render/store/gameSetup.js'),
      path.resolve(__dirname, 'src/render/store/index.js'),
      path.resolve(__dirname, 'src/render/store/networking.js'),
      path.resolve(__dirname, 'src/render/store/online.js'),
      path.resolve(__dirname, 'src/render/store/settings.js')
    ]
    : []
}
