import { describe, it, expect } from 'vitest'
import { shouldOpen, SKIP_TAP } from './tapCard.js'

const el = closestHit => ({ closest: sel => (sel === SKIP_TAP && closestHit ? {} : null) })
describe('tapCard.shouldOpen', () => {
  it('opens when the tap is on plain card text', () => { expect(shouldOpen(el(false))).toBe(true) })
  it('does not open when the tap is on a button, link or field', () => { expect(shouldOpen(el(true))).toBe(false) })
})
