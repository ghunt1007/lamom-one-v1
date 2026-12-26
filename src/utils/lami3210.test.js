import { describe, it, expect } from 'vitest'
import { parseOpsSpec, depositsAnswer, addonSalesAnswer } from './opsQuestions.js'
import { normalizeQuery } from './queryNormalize.js'
const ask = q => parseOpsSpec(normalizeQuery(q))
const today = '2026-12-26'
describe('v1.0.3210', () => {
  it('route', () => {
    expect(ask('มัดจำวันนี้เท่าไหร่')).toMatchObject({ kind: 'deposits', month: 'today' })
    expect(ask('ยอดเงินจองเมื่อวาน')).toMatchObject({ kind: 'deposits', month: 'yesterday' })
    expect(ask('ของแต่งเดือนที่แล้ว')).toMatchObject({ kind: 'addonsales', period: 'prev', focus: 'acc' })
    expect(ask('ใครขายประกันได้เยอะสุด')).toMatchObject({ kind: 'addonsales', focus: 'ins' })
    expect(ask('ใครขายของแต่งเก่งสุด')).toMatchObject({ kind: 'addonsales', focus: 'acc' })
    expect(ask('ลูกค้าที่ยังไม่ได้ซื้อของแต่ง')).toMatchObject({ kind: 'addonsales', missing: true })
    expect(ask('รถลงวันนี้')).toMatchObject({ kind: 'arrived' })
    expect(ask('ถอนจองเดือนนี้เพราะอะไร')).toMatchObject({ kind: 'withdrawn', reasons: true })
    expect(ask('ใบจองที่น่าจะหลุด')).toMatchObject({ kind: 'cancelrisk' })
    expect(normalizeQuery('ลูกค้าโอนมัดจำแล้วยัง')).toBe('ใบจองที่ยังไม่ได้มัดจำ')
  })
  it('answers', () => {
    const l = [{ custName: 'มาลี', bookingDate: today, status: 'รอรถ', bookingDeposit: 5000, salesName: 'วิภา' }, { custName: 'สมพร', bookingDate: today, status: 'รอรถ', deliveryDate: '2026-12-30' }, { custName: 'ชาติ', bookingDate: '2026-12-01', status: 'รอรถ', accessoryAmount: 9000, deliveryDate: '2026-12-28' }, { custName: 'เก่า', bookingDate: '2026-11-01', status: 'รอรถ', deliveryDate: '2026-12-20' }]
    const d = depositsAnswer(l, { today, month: 'today' }).text
    expect(d).toContain('฿5,000 · 1/2 ใบ'); expect(d).toContain('สมพร · ยังไม่กรอกยอด')
    expect(depositsAnswer(l, { today, month: 'yesterday' }).text).toContain('ยังไม่มีใบจองใหม่')
    const m = addonSalesAnswer(l, { today, missing: true }).text
    expect(m).toContain('3 ใบ'); expect(m).not.toContain('ชาติ'); expect(m.indexOf('สมพร')).toBeLessThan(m.indexOf('เก่า'))
  })
})
