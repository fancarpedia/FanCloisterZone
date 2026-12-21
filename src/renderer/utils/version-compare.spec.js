import { describe, it, expect } from 'vitest'
import { compare, compareVersions } from './version-compare'

// semver in place of compare-versions: the same answers for the versions the app compares
describe('version-compare', () => {
  it('orders releases and pre-releases as semver', () => {
    expect(compareVersions('7.4.0', '7.4.0-alpha.46')).toBe(1)
    expect(compareVersions('7.4.0-alpha.9', '7.4.0-alpha.46')).toBe(-1)
    expect(compareVersions('7.4.0-beta.1', '7.4.0-alpha.46')).toBe(1)
    expect(compareVersions('5.10.1', '5.9.0')).toBe(1)
    expect(compareVersions('7.4.0', '7.4.0')).toBe(0)
  })

  it('sorts release tags newest first (updater)', () => {
    const tags = ['7.3.0', '7.4.0-alpha.46', '7.4.0', '7.4.0-alpha.9']
    expect([...tags].sort((a, b) => compareVersions(b, a))).toEqual(['7.4.0', '7.4.0-alpha.46', '7.4.0-alpha.9', '7.3.0'])
  })

  it('takes a "v" prefix and short versions like compare-versions did', () => {
    expect(compareVersions('v7.4.0', '7.4.0')).toBe(0)
    expect(compare('6.2', '6.2.0', '=')).toBe(true)
    expect(compare('6.1.9', '6.2', '<')).toBe(true)
    expect(compare('6.2-beta.1', '6.2.0', '<')).toBe(true)
  })

  it('answers every operator', () => {
    expect(compare('7.2.0', '7.3.0-alpha.1', '<')).toBe(true)
    expect(compare('7.3.0-alpha.1', '7.3.0-alpha.1', '<=')).toBe(true)
    expect(compare('7.3.0', '7.3.0-alpha.1', '>')).toBe(true)
    expect(compare('7.3.0-alpha.1', '7.3.0-alpha.1', '>=')).toBe(true)
    expect(compare('7.3.0', '7.3.0-alpha.1', '<')).toBe(false)
  })

  it('throws on something that is no version, or an unknown operator', () => {
    expect(() => compareVersions('dev', '7.4.0')).toThrow(TypeError)
    expect(() => compare('7.4.0', '7.4.0', '~')).toThrow(TypeError)
  })
})
