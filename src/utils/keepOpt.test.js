import { describe, it, expect } from 'vitest'
import { keepOpt } from './keepOpt.js'
describe('keepOpt', () => {
  it('keeps a value the list does not have, and a blank one', () => {
    expect(keepOpt('KTB', ['BAY', 'TTB'])).toBe('<option value="KTB" selected>KTB</option>')
    expect(keepOpt('a"<b>', ['x'])).not.toMatch(/a"|<b>/)
    expect(keepOpt('', ['BAY'], { id: 1 })).toContain('value="" selected')
  })
  it('adds nothing when not needed', () => {
    expect(keepOpt('BAY', ['BAY'], {})).toBe('')
    expect(keepOpt(60, ['60'])).toBe('')
    expect(keepOpt('', ['BAY'])).toBe('')
    expect(keepOpt(undefined, ['', 'BAY'], {})).toBe('')
    expect(keepOpt(null, undefined, null)).toBe('')
  })
})
