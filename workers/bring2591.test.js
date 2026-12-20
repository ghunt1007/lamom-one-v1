// (v1.0.2591) สิ่งที่ต้องเตรียมมาวันรับรถ ในหน้าติดตามรถ
import { describe, it, expect } from 'vitest'
import { bringList, publicBooking } from '../src/utils/bookingShare.js'

describe('bringList (v1.0.2591)', () => {
  it('person vs company, cash vs finance; no money amounts', () => {
    const fin = bringList({ custName: 'คุณวิภา', financeCo: 'ธนาคารทดสอบ', financeAmount: 900000 })
    expect(fin[0]).toContain('บัตรประชาชน'); expect(fin[1]).toContain('เงินดาวน์')
    const cash = bringList({ custName: 'บริษัท ทดสอบ จำกัด', financeCo: 'ซื้อสด' })
    expect(cash[0]).toContain('หนังสือรับรองบริษัท'); expect(cash[1]).toContain('ยอดชำระส่วนที่เหลือ')
    expect(JSON.stringify(fin)).not.toMatch(/\d{3},?\d{3}/)
  })
  it('shown only before delivery when a date is set', () => {
    expect(publicBooking({ status: 'รอส่งมอบ', deliveryDate: '2026-12-28', custName: 'คุณเอ' }).bring.length).toBe(4)
    expect(publicBooking({ status: 'รอรถ', custName: 'คุณเอ' }).bring).toBeUndefined()
    expect(publicBooking({ status: 'ส่งมอบแล้ว', deliveryDate: '2026-12-01', custName: 'คุณเอ' }).bring).toBeUndefined()
  })
})

import { deliveryConfirmText } from '../src/utils/bookingShare.js'
describe('deliveryConfirmText (v1.0.2593)', () => {
  it('BE date, time, bring list, track link', () => {
    const t = deliveryConfirmText({ custName: 'คุณวิภา สุขใจ', brand: 'DEEPAL', model: 'S07', deliveryDate: '2026-12-22', deliveryTime: '14:00', financeCo: 'ธนาคารทดสอบ', financeAmount: 1, shareToken: 'ABCDEFGHJKLMNPQRSTUVWX' })
    expect(t).toContain('คุณวิภา'); expect(t).toContain('22/12/2569 เวลา 14:00 น.'); expect(t).toContain('บัตรประชาชน'); expect(t).toContain('track.html?t=ABCDEFGHJKLMNPQRSTUVWX')
    expect(deliveryConfirmText({ model: 'S07', deliveryDate: '2026-12-22' })).not.toContain('track.html')
  })
})
