// The text of an ERROR message ({ type: 'ERROR', payload: { code?, message, params? } }), from the
// engine or the server. A known `code` is shown from the locales (`errors.<code>`, filled with
// `params`); without a code, or with one the current locale has no text for, the English `message`
// that every ERROR carries is shown.
export function errorText (payload, vm) {
  const key = payload?.code ? `errors.${payload.code}` : null
  if (key && vm.$te(key)) {
    return vm.$t(key, payload.params || {})
  }
  return payload?.message || vm.$t('core-messages.engine-error')
}
