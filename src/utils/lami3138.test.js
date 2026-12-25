// (v1.0.3138) ใบจองเก่าสุด · S07 ทดลองขับคันไหนว่าง · ผลทดลองขับมาลี
import { describe, it, expect } from 'vitest'
import { parseBookingListSpec } from './bookingQuestions.js'
import { isDemoFleetAsk } from './stockCountAsk.js'
import { custAsk } from './custAsk.js'
import { parseOpsSpec } from './opsQuestions.js'

describe('v1.0.3138', () => {
  it('routes', () => {
    expect(parseBookingListSpec('ใบจองเก่าสุด')).toBeTruthy()
    expect(isDemoFleetAsk('S07 ทดลองขับคันไหนว่าง')).toBe(true)
    expect(parseOpsSpec('S07 ทดลองขับคันไหนว่าง')).toEqual({ kind: 'demofleet' })
    expect(custAsk('ผลทดลองขับมาลี')).toEqual({ who: 'มาลี', topic: 'td' })
    expect(custAsk('ผลทดลองขับวันนี้')).toBeNull()
  })
})
