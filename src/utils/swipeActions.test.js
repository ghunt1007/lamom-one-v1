import { describe, it, expect } from 'vitest'
import { swipeDecision, SWIPE_MIN } from './swipeActions.js'

describe('swipeDecision', () => {
  it('needs enough horizontal distance', () => {
    expect(swipeDecision(SWIPE_MIN - 1, 0)).toBeNull()
    expect(swipeDecision(SWIPE_MIN, 0)).toBe('right')
    expect(swipeDecision(-SWIPE_MIN - 5, 3)).toBe('left')
  })
  it('ignores mostly-vertical drags (scrolling)', () => {
    expect(swipeDecision(90, 70)).toBeNull()
    expect(swipeDecision(-120, 100)).toBeNull()
  })
})
