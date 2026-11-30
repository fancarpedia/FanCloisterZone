// Natural, language-aware sorting of displayed names (fan expansions, add-ons):
// - the current language's alphabet (Intl.Collator): Czech / Slovak "Ch" after "H", Č after C, …
// - case and accents ignored where the language treats them as the same letter
// - numbers compared as numbers ("… Machines 2" before "… Machines 10")
// - a leading article is skipped ("The Courier" sorts under C, like "Courier, The")

// Leading articles per language (lowercase). Elided forms ("l'") attach to the next word.
// Languages whose articles are suffixes or that have none (cs, sk, pl, ru, uk, lt, sl, ro) need none.
const ARTICLES = {
  en: ['the', 'a', 'an'],
  de: ['der', 'die', 'das', 'den', 'dem', 'des'],
  fr: ['le', 'la', 'les', "l'"],
  es: ['el', 'la', 'los', 'las'],
  ca: ['el', 'la', 'els', 'les', "l'"],
  nl: ['de', 'het']
}

const baseLang = locale => String(locale || 'en').split(/[-_]/)[0].toLowerCase()

/** The name without its leading article (in the given language), for comparing. */
export function sortKey (name, locale) {
  const text = String(name ?? '').trim()
  const lower = text.toLowerCase()
  for (const article of ARTICLES[baseLang(locale)] || []) {
    if (article.endsWith("'")) {
      // l'Abbaye, l’Abbaye
      for (const a of [article, article.replace("'", '’')]) {
        if (lower.startsWith(a) && lower.length > a.length) return text.slice(a.length).trim()
      }
    } else if (lower.startsWith(article + ' ') && lower.length > article.length + 1) {
      return text.slice(article.length + 1).trim()
    }
  }
  return text
}

const collators = new Map()
function collator (locale, sensitivity) {
  const key = String(locale || 'en') + '|' + sensitivity
  if (!collators.has(key)) {
    let c
    try {
      c = new Intl.Collator(String(locale || 'en'), { numeric: true, sensitivity })
    } catch (e) {
      c = new Intl.Collator('en', { numeric: true, sensitivity })
    }
    collators.set(key, c)
  }
  return collators.get(key)
}

/** Compare two names naturally in the given language: articles skipped, case and accents ignored —
 *  only names equal that way are then ordered by their accents / case, so the order is stable. */
export function compareNames (a, b, locale) {
  return collator(locale, 'base').compare(sortKey(a, locale), sortKey(b, locale)) ||
    collator(locale, 'variant').compare(String(a ?? ''), String(b ?? ''))
}

/** A sorted copy of `items` by the name `nameOf(item)` shows, in the given language. */
export function sortByName (items, nameOf, locale) {
  return [...items].sort((x, y) => compareNames(nameOf(x), nameOf(y), locale))
}
