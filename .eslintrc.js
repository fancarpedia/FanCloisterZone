const path = require('path')
const vuePlugin = require('eslint-plugin-vue')

// @nuxtjs/eslint-config picks eslint-plugin-vue's Vue 2 rules only when Nuxt 2 is installed, and
// the Vue 3 set otherwise. This app is Vue 2 without Nuxt (docs/VITE_MIGRATION.md): add the Vue 2
// set and switch off the rules that only the Vue 3 set has (destroyed, .native, slot-scope... are
// right in Vue 2). Computed from the plugin's own configs, so it follows plugin updates.
const vueConfigRules = name => {
  const config = vuePlugin.configs[name] || {}
  const inherited = [].concat(config.extends || []).map(file => vueConfigRules(path.basename(file, '.js').replace(/^vue2-/, '')))
  return Object.assign({}, ...inherited, config.rules)
}
const vue2Rules = vueConfigRules('recommended')
const VUE3_ONLY_OFF = Object.fromEntries(Object.keys(vueConfigRules('vue3-recommended')).filter(rule => !(rule in vue2Rules)).map(rule => [rule, 'off']))

module.exports = {
  root: true,
  env: {
    browser: true,
    node: true
  },
  globals: {
    __resources: true,
    $nuxt: true
  },
  parserOptions: {
    sourceType: 'module',
    parser: '@babel/eslint-parser',
    requireConfigFile: false
  },
  extends: [
    '@nuxtjs',
    'plugin:vue/recommended'
  ],
  // add your custom rules here
  rules: {
    ...VUE3_ONLY_OFF,
    // what @nuxtjs/eslint-config sets for Nuxt 2: Vue 2 has no v-model arguments
    'vue/no-v-model-argument': 'error',
    // StandardJS — The Rules
    'indent': ['error', 2], // 2 spaces – for indentation
    'max-len': 'off',
    'no-console': 'off',
    'arrow-parens': ['error', 'as-needed'],
    'curly': ['error', 'multi-line'],
    'import/no-extraneous-dependencies': 'off',
    'require-await': 0,
    'no-unused-vars': 'warn',
    'quote-props': [1, 'consistent-as-needed'],
    'operator-linebreak': 0,
    'no-async-promise-executor': 0,

    'global-require': 0,
    'import/no-unresolved': 0,
    'import/newline-after-import': 0,
    'no-underscore-dangle': 0,

    'no-debugger': process.env.NODE_ENV === 'production' ? 2 : 0,

    'vue/max-attributes-per-line': 'off',
    // eslint-plugin-vue 9 (with eslint 8): one-word names like Board, Meeple, Dice are this app's own components
    'vue/multi-word-component-names': 'off',
    'vue/singleline-html-element-content-newline': 0,
    'vue/no-unused-vars': 'warn',
    'vue/attribute-hyphenation': ['warn', 'always', {
      ignore: ['viewBox', 'patternUnit']
    }]
  }
}
