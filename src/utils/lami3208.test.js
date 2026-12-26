import { describe, it, expect } from 'vitest'
import { parseOpsSpec, depositsAnswer, addonSalesAnswer } from './opsQuestions.js'
import { normalizeQuery } from './queryNormalize.js'
import { isMonthQuestion } from './monthBrief.js'
const ask = q => parseOpsSpec(normalizeQuery(q))
const today = '2026-12-26'
const bk = (d, o = {}) => ({ bookingDate: d, status: 'รอรถ', salesName: 'วิภา', ...o })

describe('v1.0.3208 คำถามที่เคยต้องถาม AI', () => {
  it('route', () => {
    expect(ask('ป้ายแดงคืนหรือยัง')).toMatchObject({ kind: 'plate' })
    expect(ask('ใครยังไม่คืนป้ายแดง')).toMatchObject({ kind: 'plate' })
    expect(ask('มัดจำรวมเดือนนี้')).toMatchObject({ kind: 'deposits', month: 'this' })
    expect(ask('ยอดมัดจำเดือนที่แล้ว')).toMatchObject({ kind: 'deposits', month: 'prev' })
    expect(ask('เงินจองรวมที่ถืออยู่')).toEqual({ kind: 'deposits' })
    expect(ask('รถมาเดือนหน้ากี่คัน')).toMatchObject({ kind: 'incoming' })
    expect(ask('ลูกค้ายกเลิกเพราะอะไรมากสุด')).toMatchObject({ kind: 'withdrawn', reasons: true })
    expect(ask('ราคารับซื้อรถเก่าเฉลี่ย')).toMatchObject({ kind: 'tradein' })
    expect(ask('อัตราลูกค้ามาโชว์รูมแล้วจอง')).toMatchObject({ kind: 'closerate' })
    expect(ask('ของแต่งขายได้เท่าไหร่เดือนนี้')).toMatchObject({ kind: 'addonsales', focus: 'acc', period: 'month' })
    expect(ask('ยอดขายประกันเดือนที่แล้ว')).toMatchObject({ kind: 'addonsales', focus: 'ins', period: 'prev' })
    expect(ask('ราคาฟิล์มเท่าไหร่')).toMatchObject({ kind: 'acc' })
    expect(ask('ประกันใกล้หมด')).toMatchObject({ kind: 'insurance' })
    expect(normalizeQuery('ทีมไหนยอดดีสุด')).toBe('ใครขายดีสุด')
    for (const q of ['มัดจำรวมเดือนนี้', 'ของแต่งขายได้เท่าไหร่เดือนนี้', 'ยอดขายประกันเดือนนี้']) expect(isMonthQuestion(q), q).toBe(false)
    expect(isMonthQuestion('ยอดเดือนนี้เป็นไง')).toBe(true)
  })
  it('deposits month', () => {
    const l = [bk('2026-12-03', { bookingDeposit: 5000 }), bk('2026-12-20', { bookingDeposit: 10000, salesName: 'กมล' }), bk('2026-12-10', { bookingDeposit: 9000, status: 'ถอนจอง' }), bk('2026-11-05', { bookingDeposit: 5000 }), bk('2026-11-28', { bookingDeposit: 7000 })]
    const r = depositsAnswer(l, { today, month: 'this' })
    expect(r.text).toContain('฿15,000'); expect(r.text).toContain('2 ใบ'); expect(r.text).toContain('ถอนไปแล้ว 1 ใบ')
    expect(r.text).toContain('เดือนก่อนช่วงเดียวกัน ฿5,000') // 28/11 > วันที่ 26 ไม่นับ
    expect(r.text).toMatch(/กมล: 1 ใบ · ฿10,000/)
    expect(depositsAnswer(l, { today, month: 'prev' }).text).toContain('฿12,000')
    expect(depositsAnswer([bk('2026-11-05', { bookingDeposit: 5000 })], { today, month: 'this' }).text).toMatch(/ยังไม่มีใบจอง[\s\S]*฿5,000/)
    expect(depositsAnswer(l).text).toContain('เงินจองที่ร้านถืออยู่')
  })
  it('addon sales', () => {
    const l = [bk('2026-12-03', { accessoryAmount: 12000, insuranceAmount: 20000 }), bk('2026-12-05', { salesName: 'กมล', accessoryAmount: 3000 }), bk('2026-12-06'), bk('2026-12-07', { accessoryAmount: 99999, status: 'ถอนจอง' })]
    const all = addonSalesAnswer(l, { today })
    expect(all.text).toContain('฿35,000'); expect(all.text).toContain('2 จาก 3 ใบจอง'); expect(all.text).toContain('อีก 1 ใบจอง')
    expect(addonSalesAnswer(l, { today, focus: 'acc' }).text).toContain('ยอดขายของแต่ง เดือนนี้ (ธ.ค. 2569) ฿15,000')
    expect(addonSalesAnswer(l, { today, focus: 'ins' }).text).toContain('฿20,000')
    expect(addonSalesAnswer([], { today }).text).toContain('ยังไม่มีใบจอง')
  })
})
