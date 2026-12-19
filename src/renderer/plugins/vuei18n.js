// http://docs.translatehouse.org/projects/localization-guide/en/latest/l10n/pluralforms.html
function getPluralCode (locale, n, choicesLength) {
  // vue-i18n passes the count as given ($tc(key, '3') too): compare it as a number
  n = Number(n)
  // the number of forms per language: the page above (a locale string has one more: slot 0 is
  // never used)
  let plural = 0
  switch (locale) {
  case 'ca':
    plural = (n !== 1)
    break
  case 'cs':
    plural = (n === 1) ? 0 : (n >= 2 && n <= 4) ? 1 : 2
    break
  case 'de':
    plural = (n !== 1)
    break
  case 'en':
    plural = (n !== 1)
    break
  case 'es':
    plural = (n !== 1)
    break
  case 'fr':
    plural = (n > 1)
    break
  case 'lt':
    plural = (n % 10 === 1 && n % 100 !== 11 ? 0 : n % 10 >= 2 && (n % 100 < 10 || n % 100 >= 20) ? 1 : 2)
    break
  case 'nl':
    plural = (n !== 1)
    break
  case 'pl':
    plural = (n === 1 ? 0 : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20) ? 1 : 2)
    break
  case 'ro':
    plural = (n === 1 ? 0 : (n === 0 || (n % 100 > 0 && n % 100 < 20)) ? 1 : 2)
    break
  case 'ru':
    plural = (n % 10 === 1 && n % 100 !== 11 ? 0 : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20) ? 1 : 2)
    break
  case 'sk':
    plural = (n === 1) ? 0 : (n >= 2 && n <= 4) ? 1 : 2
    break
  case 'sl':
    plural = (n % 100 === 1 ? 0 : n % 100 === 2 ? 1 : n % 100 === 3 || n % 100 === 4 ? 2 : 3)
    break
  case 'uk':
    plural = (n % 10 === 1 && n % 100 !== 11 ? 0 : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20) ? 1 : 2)
    break
  }
  plural++
  return (choicesLength < plural) ? choicesLength : plural
}
function pluralCa (choice, choicesLength) {
  return getPluralCode('ca', choice, choicesLength)
}
function pluralCs (choice, choicesLength) {
  return getPluralCode('cs', choice, choicesLength)
}
function pluralDe (choice, choicesLength) {
  return getPluralCode('de', choice, choicesLength)
}
function pluralEn (choice, choicesLength) {
  return getPluralCode('en', choice, choicesLength)
}
function pluralEs (choice, choicesLength) {
  return getPluralCode('es', choice, choicesLength)
}
function pluralFr (choice, choicesLength) {
  return getPluralCode('fr', choice, choicesLength)
}
function pluralLt (choice, choicesLength) {
  return getPluralCode('lt', choice, choicesLength)
}
function pluralNl (choice, choicesLength) {
  return getPluralCode('nl', choice, choicesLength)
}
function pluralPl (choice, choicesLength) {
  return getPluralCode('pl', choice, choicesLength)
}
function pluralRo (choice, choicesLength) {
  return getPluralCode('ro', choice, choicesLength)
}
function pluralRu (choice, choicesLength) {
  return getPluralCode('ru', choice, choicesLength)
}
function pluralSk (choice, choicesLength) {
  return getPluralCode('sk', choice, choicesLength)
}
function pluralSl (choice, choicesLength) {
  return getPluralCode('sl', choice, choicesLength)
}
function pluralUk (choice, choicesLength) {
  return getPluralCode('uk', choice, choicesLength)
}

export default context => {
  return {
    pluralizationRules: {
      ca: pluralCa,
      cs: pluralCs,
      de: pluralDe,
      en: pluralEn,
      es: pluralEs,
      fr: pluralFr,
      lt: pluralLt,
      nl: pluralNl,
      pl: pluralPl,
      ro: pluralRo,
      ru: pluralRu,
      sk: pluralSk,
      sl: pluralSl,
      uk: pluralUk
    }
  }
}
