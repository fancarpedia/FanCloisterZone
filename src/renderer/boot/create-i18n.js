import VueI18n from 'vue-i18n'

import vueI18nOptions from '@/plugins/vuei18n'

export const DEFAULT_LOCALE = 'en'

/** locale code -> messages, from the locales/*.json glob */
export function localeMessages (files) {
  return Object.fromEntries(Object.entries(files).map(([file, messages]) => [file.replace(/^.*\/|\.json$/g, ''), messages]))
}

/**
 * vue-i18n with every locale bundled and the app's plural rules (plugins/vuei18n.js), plus the
 * two things the app used from @nuxtjs/i18n: `i18n.setLocale(code)` and the
 * `i18n.onLanguageSwitched(old, new)` hook it calls (set by plugins/i18n.js).
 */
export function createI18n (files) {
  const i18n = new VueI18n({ locale: DEFAULT_LOCALE, messages: localeMessages(files), ...vueI18nOptions({}) })
  i18n.onLanguageSwitched = () => {}
  i18n.setLocale = locale => {
    const old = i18n.locale
    if (locale && locale !== old) {
      i18n.locale = locale
      i18n.onLanguageSwitched(old, locale)
    }
    return Promise.resolve()
  }
  return i18n
}
