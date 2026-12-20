import { describe, it, expect } from 'vitest'

// (v1.0.2481)
import { afterCallMessage as _acm } from './afterCallMsg.js'
describe('afterCallMessage with promo', () => {
  it('appends promo for interested/thinking only', () => {
    const c = { firstName: 'วิภา', interestedModel: 'S07' }
    const promo = { lines: ['ส่วนลดรวม 30,000 บาท'], until: '2026-12-31' }
    expect(_acm('interested', c, { promo })).toContain('🎁 โปร S07ตอนนี้ (ถึง 31/12/2569)')
    expect(_acm('noanswer', c, { promo })).not.toContain('🎁')
  })
})
