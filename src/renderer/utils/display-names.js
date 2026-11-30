// The names expansions and add-ons are SHOWN under — one place, so a list sorted by name
// (utils/natural-sort.js) sorts by exactly what its boxes display.
// `vm` is any component (for $t / $te).

/** A translated title (`expansion.<id>`) when the language pack has it, else the given fallback. */
export function expansionTitleById (vm, id, fallback) {
  const key = `expansion.${id}`
  return vm.$te(key) ? vm.$t(key) : fallback
}

/** The title an expansion box shows (ExpansionBox): `expansion.<name in lower-kebab-case>`. */
export function expansionTitle (vm, exp) {
  const id = String(exp.name).toLowerCase().replaceAll('_', '-')
  return expansionTitleById(vm, id, exp.title || exp.name)
}

/** The title an installed add-on shows (AddonBox): `expansion.<add-on id>`, else its own title. */
export function addonTitle (vm, addon) {
  return expansionTitleById(vm, addon.id, addon.title || addon.id)
}
