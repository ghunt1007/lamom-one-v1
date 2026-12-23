import { describe, it, expect } from 'vitest'
import { newBookingNo } from './bookingNo.js'
describe('newBookingNo skips used numbers (v1.0.2771)', () => {
  it('next free number, wraps around', () => {
    expect(newBookingNo('2026-12-22', () => 0)).toBe('SK261222100')
    expect(newBookingNo('2026-12-22', () => 0, ['SK261222100', 'SK261222101'])).toBe('SK261222102')
    expect(newBookingNo('2026-12-22', () => 0.9999, ['SK261222999'])).toBe('SK261222100')
  })
  it('all 900 used → still a new number', () => {
    const all = Array.from({ length: 900 }, (_, i) => 'SK261222' + (i + 100))
    expect(all).not.toContain(newBookingNo('2026-12-22', () => 0.5, all))
  })
})
