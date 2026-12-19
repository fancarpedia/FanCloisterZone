// ESLint 10, flat config. The rules are what the old .eslintrc.js (ESLint 8) applied:
//
//   @nuxtjs/eslint-config 12 = eslint-config-standard 17 + import + unicorn + its own rules
//   + eslint-plugin-vue's Vue 2 "recommended" + this project's own rules
//
// rebuilt from the maintained packages: neostandard (standard's successor for flat config, style
// rules from @stylistic), eslint-plugin-import-x (registered as `import`, so `import/...` rule
// names and eslint-disable comments stay), eslint-plugin-unicorn (Nuxt's rules, under their
// current names), eslint-plugin-vue's flat Vue 2 config. Where neostandard relaxed standard 17, the
// standard setting is restored below, so the lint results stay as they were.
import { neostandard } from 'neostandard'
import pluginVue from 'eslint-plugin-vue'
import importX from 'eslint-plugin-import-x'
import unicorn from 'eslint-plugin-unicorn'
import globals from 'globals'

export default [
  {
    // generated and third-party files (node_modules is ignored by ESLint itself)
    ignores: [
      'dist/**',
      'build/**',
      'web-build/dist/**',
      'web-build/site/**',
      'web-build/.vite/**',
      '.yarn/**',
      'src/renderer/static/**',
      'src/extraResources/**'
    ]
  },

  // neostandard's own layers cover only .js/.mjs/.cjs: .vue files get the standard rules too
  ...neostandard({ noJsx: true, env: ['browser', 'node'], files: ['**/*.vue'] }),

  ...pluginVue.configs['flat/vue2-recommended'],

  {
    files: ['**/*.{js,mjs,cjs,vue}'],
    plugins: {
      import: importX,
      unicorn
    },
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
      globals: {
        ...globals.browser,
        ...globals.node,
        __resources: 'readonly',
        $nuxt: 'readonly'
      }
    },
    settings: {
      'import-x/resolver': {
        node: { extensions: ['.js', '.mjs'] }
      }
    },
    rules: {
      // --- eslint-config-standard 17, where neostandard differs ---------------------------
      '@stylistic/comma-dangle': ['error', {
        arrays: 'never',
        objects: 'never',
        imports: 'never',
        exports: 'never',
        functions: 'never'
      }],
      '@stylistic/no-multi-spaces': ['error', { ignoreEOLComments: false }],
      'n/no-deprecated-api': 'error',

      // --- eslint-config-standard 17: the import rules (neostandard dropped them) ----------
      'import/export': 'error',
      'import/first': 'error',
      'import/no-absolute-path': ['error', { esmodule: true, commonjs: true, amd: false }],
      'import/no-duplicates': 'warn', // the import "warnings" set came last
      'import/no-named-default': 'error',
      'import/no-webpack-loader-syntax': 'error',

      // --- @nuxtjs/eslint-config ----------------------------------------------------------
      // eslint-plugin-import's "errors" and "warnings" sets
      'import/named': 'error',
      'import/namespace': 'error',
      'import/default': 'error',
      'import/no-named-as-default': 'warn',
      'import/no-named-as-default-member': 'warn',
      'import/order': 'error',
      'import/no-mutable-exports': 'error',
      'generator-star-spacing': 'off',
      '@stylistic/generator-star-spacing': 'off',
      'prefer-const': ['error', { destructuring: 'any', ignoreReadBeforeAssign: false }],
      'no-lonely-if': 'error',
      'dot-notation': 'error',
      'no-var': 'error',
      'object-shorthand': 'error',
      'no-useless-rename': 'error',
      // Nuxt also listed unicorn/no-array-instanceof, prefer-exponentiation-operator,
      // prefer-starts-ends-with and prefer-text-content: deprecated in unicorn 44, they checked
      // nothing. Their successors (no-instanceof-builtins, core prefer-exponentiation-operator,
      // prefer-string-starts-ends-with, prefer-dom-node-text-content) are left off, as before.
      'unicorn/error-message': 'error',
      'unicorn/escape-case': 'error',
      'unicorn/no-new-buffer': 'error',
      'unicorn/number-literal-case': 'error',
      'unicorn/prefer-includes': 'error',
      'unicorn/prefer-type-error': 'error',
      'unicorn/throw-new-error': 'error',
      'vue/no-parsing-error': ['error', { 'x-invalid-end-tag': false }],
      // what @nuxtjs/eslint-config set for Nuxt 2: Vue 2 has no v-model arguments
      'vue/no-v-model-argument': 'error',

      // --- this project ------------------------------------------------------------------
      // StandardJS — The Rules
      // 2 spaces – for indentation. Only the width was given, so the rule's own defaults applied:
      // `case` not indented under `switch` (the new rule's default is 1)
      '@stylistic/indent': ['error', 2, { SwitchCase: 0 }],
      '@stylistic/max-len': 'off',
      'no-console': 'off',
      '@stylistic/arrow-parens': ['error', 'as-needed'],
      curly: ['error', 'multi-line'],
      'require-await': 'off',
      'no-unused-vars': 'warn',
      '@stylistic/quote-props': ['warn', 'consistent-as-needed'],
      '@stylistic/operator-linebreak': 'off',
      'no-async-promise-executor': 'off',
      'no-underscore-dangle': 'off',
      'no-debugger': process.env.NODE_ENV === 'production' ? 'error' : 'off',

      'vue/max-attributes-per-line': 'off',
      // one-word names like Board, Meeple, Dice are this app's own components
      'vue/multi-word-component-names': 'off',
      'vue/singleline-html-element-content-newline': 'off',
      'vue/no-unused-vars': 'warn',
      'vue/attribute-hyphenation': ['warn', 'always', {
        ignore: ['viewBox', 'patternUnit']
      }]
    }
  }
]
