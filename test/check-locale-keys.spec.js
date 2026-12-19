// dev-utils/check-locale-keys.js (`yarn run extract`): how it reads translation keys in the code
// (the source snippets are plain strings holding `${…}`: that is what the checker reads)
/* eslint no-template-curly-in-string: 0 */

import { describe, it, expect } from 'vitest'

import { analyze, flattenKeys, scanSource } from '../dev-utils/check-locale-keys.js'

describe('check-locale-keys', () => {
  it('flattens a locale file, leaving out the @ meta keys', () => {
    const keys = flattenKeys({ '@version': '1', 'button': { ok: 'OK', menu: { open: 'Open' } }, 'top': 'Top' })
    expect(keys).toEqual(['button.ok', 'button.menu.open', 'top'])
  })

  it('finds literal keys in every kind of translation call, with their lines', () => {
    const { calls } = scanSource([
      "{{ $t('a.one') }}",
      'this.$tc("a.two", 2)',
      'i18n.t(`a.three`)',
      "lines.push(t('a.four'))",
      '<i18n tag="span" path="a.five">',
      "x.format('a.not-a-call')"
    ].join('\n'))
    expect(calls.map(c => [c.fn, c.key, c.line])).toEqual([
      ['$t', 'a.one', 1],
      ['$tc', 'a.two', 2],
      ['i18n.t', 'a.three', 3],
      ['t', 'a.four', 4],
      ['<i18n path>', 'a.five', 5]
    ])
  })

  it('reads the prefixes keys are built from', () => {
    const { prefixes } = scanSource([
      '$t(`expansion.${name}`)',
      "$t('game.feature.' + id)",
      "const langId = ['tile-set', id].join('.')",
      '$t(`game-setup.ai.level-${level}`)'
    ].join('\n'))
    expect([...prefixes].sort()).toEqual(['expansion.', 'game-setup.ai.level-', 'game.feature.', 'tile-set.'])
  })

  it('reports missing and unused keys; tables, prefixes, $te and -move markers are not', () => {
    const en = ['a.used', 'a.in-table', 'expansion.basic', 'a.unused', 'a.unused-move', 'a.checked']
    const sources = [
      { file: 'x.vue', text: "{{ $t('a.used') }} {{ $t('a.absent') }} {{ $t(`expansion.${n}`) }} {{ $te('a.maybe') }}" },
      { file: 'y.js', text: "const TITLES = { x: 'a.in-table' }\n$t('game.' + x)\n$te('a.checked')" }
    ]
    const { missing, unused } = analyze(sources, en)
    expect(missing).toEqual([{ key: 'a.absent', file: 'x.vue', line: 1 }])
    expect(unused).toEqual(['a.unused'])
  })

  it('knows the @ meta keys the about dialog reads', () => {
    const { missing } = analyze([{ file: 'a.vue', text: "$t('@version')" }], [], ['@version'])
    expect(missing).toEqual([])
  })
})
