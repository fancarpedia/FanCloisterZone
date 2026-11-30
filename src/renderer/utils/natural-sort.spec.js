import { describe, it, expect } from 'vitest'

import { compareNames, sortByName, sortKey } from './natural-sort'
import { addonTitle, expansionTitle } from './display-names'

const names = list => sortByName(list, n => n, 'en')

describe('natural-sort', () => {
  it('ignores a leading article: "The Courier" sorts under C', () => {
    expect(names(['The Wells', 'Butterfly Tiles', 'The Courier', 'Meteorites', 'The City Gates']))
      .toEqual(['Butterfly Tiles', 'The City Gates', 'The Courier', 'Meteorites', 'The Wells'])
    expect(sortKey('The Courier', 'en')).toBe('Courier')
    // only a whole leading word: "Theatre" keeps its "The"
    expect(sortKey('Theatre', 'en')).toBe('Theatre')
  })

  it('uses the articles of the current language', () => {
    expect(sortKey('Die Mauer', 'de')).toBe('Mauer')
    expect(sortKey("L'Abbaye", 'fr')).toBe('Abbaye')
    expect(sortKey('Les Puits', 'fr')).toBe('Puits')
    expect(sortKey('El Mensajero', 'es')).toBe('Mensajero')
    // an English article in a German name is just a word
    expect(sortKey('The Courier', 'de')).toBe('The Courier')
    // languages without articles keep the name as it is
    expect(sortKey('The Courier', 'cs')).toBe('The Courier')
  })

  it('sorts numbers naturally', () => {
    expect(names(['Flying Machines 10', 'Flying Machines 2', 'Flying Machines 1']))
      .toEqual(['Flying Machines 1', 'Flying Machines 2', 'Flying Machines 10'])
  })

  it('ignores case and follows the language alphabet (Czech: Č after C, Ch after H)', () => {
    const cs = sortByName(['Chata', 'Hrad', 'Čarodějnice', 'Cesta', 'Ivan', 'cibule'], n => n, 'cs')
    expect(cs).toEqual(['Cesta', 'cibule', 'Čarodějnice', 'Hrad', 'Chata', 'Ivan'])
  })

  it('treats accents as the same letter where the language does', () => {
    expect(compareNames('Décinsky', 'Decinsky', 'en')).not.toBe(0) // tie broken as written…
    expect(names(['Ébène', 'Echo', 'Dune'])).toEqual(['Dune', 'Ébène', 'Echo']) // …but sorted as E
  })

  it('re-sorts for another language (the same items, different order)', () => {
    const items = ['Hrad', 'Chata']
    expect(sortByName(items, n => n, 'en')).toEqual(['Chata', 'Hrad'])
    expect(sortByName(items, n => n, 'cs')).toEqual(['Hrad', 'Chata'])
  })
})

describe('display-names: the name a box shows is the name a list sorts by', () => {
  const vm = {
    $te: key => key === 'expansion.the-courier' || key === 'expansion.cliffs-and-waterfalls',
    $t: key => ({ 'expansion.the-courier': 'Kurýr', 'expansion.cliffs-and-waterfalls': 'Útesy a vodopády' })[key]
  }

  it('expansion: translated by its lower-kebab name, else its own title', () => {
    expect(expansionTitle(vm, { name: 'THE-COURIER', title: 'The Courier' })).toBe('Kurýr')
    expect(expansionTitle(vm, { name: 'MY_OWN', title: 'My Own' })).toBe('My Own')
  })

  it('add-on: translated by its id, else its own title, else the id', () => {
    expect(addonTitle(vm, { id: 'cliffs-and-waterfalls', title: 'Cliffs and Waterfalls' })).toBe('Útesy a vodopády')
    expect(addonTitle(vm, { id: 'homebrew', title: 'Homebrew Tiles' })).toBe('Homebrew Tiles')
    expect(addonTitle(vm, { id: 'homebrew' })).toBe('homebrew')
  })

  it('sorts translated add-on names in the current language, not by id', () => {
    const addons = [{ id: 'the-courier' }, { id: 'cliffs-and-waterfalls' }, { id: 'homebrew', title: 'Ananas' }]
    expect(sortByName(addons, a => addonTitle(vm, a), 'cs').map(a => a.id))
      .toEqual(['homebrew', 'the-courier', 'cliffs-and-waterfalls']) // Ananas, Kurýr, Útesy
  })
})
