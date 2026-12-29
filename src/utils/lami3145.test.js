// (v1.0.3145) เงินสดเข้าวันนี้ · คาดว่าเดือนนี้จะได้กี่คัน · ขอส่วนลดเกินอำนาจ · แคมเปญใกล้หมด · เป้าเดียวกันทุกคำตอบ
import { describe, it, expect } from 'vitest'
import { normalizeQuery } from './queryNormalize.js'
import { parseOpsSpec } from './opsQuestions.js'
import { parsePromoSpec } from './promoQuestions.js'
import { pickDeliveryTarget } from './deliveryForecast.js'
const p = q => parseOpsSpec(normalizeQuery(q))

describe('v1.0.3145', () => {
  it('routes', () => {
    for (const q of ['เงินสดเข้าวันนี้', 'วันนี้มีเงินเข้าเท่าไหร่', 'รายรับวันนี้']) expect(p(q), q).toMatchObject({ kind: 'cashday' }) // (v1.0.3320) จุดรับเงินจริง + สลิปที่ AI อ่าน
    for (const q of ['ยอดโอนวันนี้'])
      expect(p(q)).toMatchObject({ kind: 'docask', cat: 'payment_slip', day: 'today' })
    expect(p('คาดว่าเดือนนี้จะได้กี่คัน')).toEqual({ kind: 'dlvfc' })
    expect(p('เดือนนี้น่าจะขายได้กี่คัน')).toEqual({ kind: 'dlvfc' })
    expect(p('ลูกค้าที่ขอส่วนลดเกินอำนาจ')).toEqual({ kind: 'approvals', only: 'discount' })
    expect(p('แคมเปญไหนหมดเขตเร็วๆนี้')).toBeNull()
    expect(parsePromoSpec('แคมเปญไหนหมดเขตเร็วๆนี้')).toMatchObject({ ending: true })
    expect(p('แคมเปญไหนได้ผลดีสุด')).toEqual({ kind: 'campaignbest' })
  })
  it('one target for the whole showroom', () => {
    expect(pickDeliveryTarget({ ym: '2026-12', sellerTargets: { a: 4, b: 3, c: 2 } })).toEqual({ target: 9, source: 'sellers' })
    expect(pickDeliveryTarget({ ym: '2026-12', budgetUnits: Array(12).fill(13), sellerTargets: { a: 4 } })).toEqual({ target: 13, source: 'budget' })
    expect(pickDeliveryTarget({ ym: '2026-12' })).toEqual({ target: null, source: '' })
  })
})
