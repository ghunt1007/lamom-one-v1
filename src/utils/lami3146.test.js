// (v1.0.3146) ใบจองแยกไฟแนนซ์ · งานค้างของฉัน · ปัญหาที่ต้องแก้ด่วน · ครบ N ปี · อัตราลีดเป็นใบจอง · ความเร็วติดต่อลีดรายเซลส์
import { describe, it, expect } from 'vitest'
import { normalizeQuery } from './queryNormalize.js'
import { parseOpsSpec, isOwedQuestion } from './opsQuestions.js'
import { parseBookingListSpec, bookingListLabel, bookingTargets, finCoOf } from './bookingQuestions.js'
import { leadSpeedText } from './leadSpeedText.js'
const p = q => parseOpsSpec(normalizeQuery(q))

describe('v1.0.3146', () => {
  it('booking lists by finance company', () => {
    expect(bookingListLabel(parseBookingListSpec('ลูกค้าที่ผ่อนกับกรุงศรี'))).toBe('ใบจองที่ยังไม่ส่งมอบ · ไฟแนนซ์ กรุงศรี')
    expect(bookingListLabel(parseBookingListSpec(normalizeQuery('ใบจองกรุงศรี')))).toBe('ใบจองที่ยังไม่ส่งมอบ · ไฟแนนซ์ กรุงศรี')
    expect(bookingListLabel(parseBookingListSpec('ใครรอไฟแนนซ์กสิกร'))).toBe('ใบจองสถานะ รอไฟแนนซ์ · ไฟแนนซ์ กสิกร')
    expect(finCoOf('กรุงศรีดอกเท่าไหร่')).toBeNull()
    expect(finCoOf('ไฟแนนซ์ไหนอนุมัติเยอะสุด')).toBeNull()
    const spec = parseBookingListSpec('ลูกค้าที่ผ่อนกับกรุงศรี')
    const customers = [{ id: 'c1', bookingId: 'b1' }, { id: 'c2', bookingId: 'b2' }]
    const bookings = [{ id: 'b1', status: 'รอรถ', financeCo: 'BAY (กรุงศรีออโต้)' }, { id: 'b2', status: 'รอรถ', financeCo: 'KBANK' }]
    expect(bookingTargets({ customers, bookings, today: '2026-12-25', spec }).list.map(x => x.b.id)).toEqual(['b1'])
  })
  it('routes', () => {
    expect(normalizeQuery('งานค้างของฉัน')).toBe('งานที่ฉันต้องทำวันนี้')
    expect(isOwedQuestion('งานค้างของฉัน')).toBe(false)
    expect(isOwedQuestion('ของค้างส่งลูกค้า')).toBe(true)
    expect(p('งานค้าง')).toEqual({ kind: 'overdue' })
    for (const q of ['ปัญหาที่ต้องแก้ด่วน', 'อะไรที่ผิดปกติวันนี้', 'มีอะไรผิดปกติไหม']) expect(normalizeQuery(q)).toBe('ปัญหาที่ต้องรู้')
    expect(p('ลูกค้าเก่าที่ครบ 3 ปี')).toMatchObject({ kind: 'anniv' })
    expect(p('อัตราลีดเป็นใบจอง')).toMatchObject({ kind: 'closerate' })
    expect(p('เซลส์คนไหนตอบลูกค้าช้าสุด')).toEqual({ kind: 'leadspeed' })
    expect(p('ใครโทรหาลีดเร็วสุด')).toEqual({ kind: 'leadspeed' })
    expect(p('โทรเร็วช่วยปิดการขายไหม')).toEqual({ kind: 'speedimpact' })
  })
  it('lead speed text', () => {
    const t = leadSpeedText([{ name: 'กมล', total: 4, fast: 1, slow: 2, none: 1, rate: 25 }, { name: 'วิภา', total: 5, fast: 5, slow: 0, none: 0, rate: 100 }], '2026-12')
    expect(t).toContain('ธ.ค. 2569')
    expect(t).toContain('• กมล — ทันใน 24 ชม. 1/4 (25%) · ช้า 2 · ยังไม่ติดต่อ 1')
    expect(t).toContain('🏆 เร็วสุด วิภา (100%) · ⚠️ ช้าสุด กมล (25%)')
    expect(leadSpeedText([], '2026-12')).toContain('ยังไม่มีลีดใหม่')
  })
})

import { stockLineAnswer, cleanStockQ } from './stockList.js'
describe('v1.0.3147 stock question as a sentence', () => {
  it('drops the question tail before reading the colour', () => {
    expect(cleanStockQ('S07 สีขาวมีในสต็อก')).toBe('S07 สีขาว')
    expect(cleanStockQ('S07 สีขาวมีไหม')).toBe('S07 สีขาว')
    const v = [{ brand: 'DEEPAL', model: 'S07', color: 'ขาว', status: 'available' }]
    expect(stockLineAnswer(v, { q: 'S07 สีขาวมีในสต็อก' })).toContain('พร้อมขาย 1 คัน')
  })
})
