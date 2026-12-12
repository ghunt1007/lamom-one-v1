import { describe, it, expect } from 'vitest'
import { isNewer, isBusy } from './appUpdate.js'

describe('appUpdate (v1.0.2188)', () => {
  it('compares versions numerically', () => {
    expect(isNewer('1.0.2189', '1.0.2188')).toBe(true)
    expect(isNewer('1.0.2188', '1.0.2188')).toBe(false)
    expect(isNewer('1.0.999', '1.0.2188')).toBe(false)
    expect(isNewer('1.1.0', '1.0.2188')).toBe(true)
    expect(isNewer('', '1.0.1')).toBe(false)
  })
  it('busy when a window is open or typing', () => {
    const doc = (open, active) => ({ querySelector: () => (open ? {} : null), activeElement: active })
    expect(isBusy(doc(true, null))).toBe(true)
    expect(isBusy(doc(false, { tagName: 'TEXTAREA' }))).toBe(true)
    expect(isBusy(doc(false, { tagName: 'INPUT', type: 'text' }))).toBe(true)
    expect(isBusy(doc(false, { tagName: 'INPUT', type: 'checkbox' }))).toBe(false)
    expect(isBusy(doc(false, { tagName: 'BODY' }))).toBe(false)
  })
})
