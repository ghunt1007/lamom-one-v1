import { describe, it, expect } from 'vitest'
import { nextFocusIndex } from './focusTrap.js'
describe('nextFocusIndex', () => {
  it('wraps forward and backward', () => {
    expect(nextFocusIndex(3, 2, false)).toBe(0)
    expect(nextFocusIndex(3, 0, true)).toBe(2)
    expect(nextFocusIndex(3, 1, false)).toBe(2)
  })
  it('enters from outside at the right end', () => {
    expect(nextFocusIndex(4, -1, false)).toBe(0)
    expect(nextFocusIndex(4, -1, true)).toBe(3)
    expect(nextFocusIndex(0, -1, false)).toBe(-1)
  })
})
