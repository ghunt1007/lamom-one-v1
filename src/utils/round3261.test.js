import { salesForecast3 } from './salesForecast3.js'
import { policyStatus } from '../pages/insurance/Insurance.js'
import { buyerValues } from './buyerValue.js'
import { describe, it, expect } from 'vitest'
import { normalizeQuery } from './queryNormalize.js'
import { parseOpsSpec, workdaysAnswer, allMeetings, meetingsAnswer } from './opsQuestions.js'
import { salesRowsFromBookings, soldRows, renameBuyers } from './salesRows.js'
import { lineOpsAnswer } from '../../workers/lineOps.js'

const kind = q => parseOpsSpec(normalizeQuery(q))?.kind
describe('v1.0.3261 LAMI/ไลน์', () => {
  it('ประโยคพูดที่เดิมไม่มีคำตอบ', () => {
    const same = [['เดือนนี้มัดจำรวมเท่าไหร่', 'ยอดมัดจำเดือนนี้'], ['ใช้เวลาเฉลี่ยกี่วันจากจองถึงส่งมอบ', 'จองถึงส่งมอบกี่วัน'], ['ควรโทรหาใครก่อน', 'วันนี้ควรโทรหาใคร'], ['วันนี้มีรถเข้ากี่คัน', 'รถเข้าวันนี้'],
      ['ทะเบียนขาวใครยังไม่ได้', 'ใครยังไม่ได้ป้ายขาว'], ['ฉันทำอะไรค้างไว้บ้าง', 'งานของฉันวันนี้'], ['วันนี้ต้องส่งเอกสารอะไรบ้าง', 'ลูกค้าที่เอกสารยังไม่ครบ'], ['เฉลี่ยตอบลีดเร็วแค่ไหน', 'ใครตอบลีดเร็วสุด'],
      ['เดือนหน้าจะขายได้กี่คัน', 'เดือนหน้าน่าจะส่งมอบได้กี่คัน'], ['ค่าใช้จ่ายเดือนนี้เทียบเดือนก่อน', 'ค่าใช้จ่ายเดือนนี้'], ['รุ่นไหนเหมาะกับครอบครัว', 'แนะนำรถ SUV']]
    for (const [a, b] of same) expect(normalizeQuery(a), a).toBe(normalizeQuery(b))
  })
  it('ไม่แย่งคำถามอื่น', () => {
    for (const q of ['มาลีจองถึงขั้นไหนแล้ว', 'โทรหามาลีก่อน', 'รถเข้าเมื่อไหร่', 'เหลือกี่วันป้ายแดงมาลีหมด']) expect(normalizeQuery(q), q).not.toMatch(/^(?:จองถึงส่งมอบกี่วัน|วันนี้ควรโทรหาใคร|รถเข้าวันนี้กี่คัน)$/)
    expect(kind('เหลือกี่วันป้ายแดงมาลีหมด')).not.toBe('workdays')
  })
  it('วันทำการที่เหลือ หักเฉพาะวันที่ร้านหยุดจริง', () => {
    expect(kind('เหลือกี่วันทำการเดือนนี้')).toBe('workdays')
    const h = [{ date: '2026-12-31', name: 'สิ้นปี', showroomOpen: false }, { date: '2026-12-30', name: 'บัญชีหยุด', departments: ['บัญชี'], showroomOpen: true }, { date: '2027-01-01', name: 'ปีใหม่' }]
    const r = workdaysAnswer(h, { today: '2026-12-28' })
    expect(r.text).toContain('เหลือ 4 วัน'); expect(r.text).toContain('เหลือวันขาย 3 วัน'); expect(r.text).not.toContain('ปีใหม่')
    expect(JSON.stringify(lineOpsAnswer('workdays', { kind: 'workdays' }, { holidays: h }, '2026-12-28', () => true))).toContain('วันขาย 3 วัน')
  })
  it('ประชุมจากหน้าประชุมทีมถูกนับด้วย', () => {
    const t = meetingsAnswer(allMeetings([], [{ title: 'ประชุมเปิดปี', date: '2027-01-04', time: '09:00', type: 'monthly' }, { title: 'จบแล้ว', date: '2027-01-05', done: true }]), { today: '2026-12-28' }).text
    expect(t).toContain('ประชุมเปิดปี'); expect(t).not.toContain('จบแล้ว')
  })
})

describe('ลูกค้าคนเดียวซื้อหลายคัน', () => {
  it('รวมเมื่อเบอร์และชื่อต้นตรงกัน ไม่รวมคนละชื่อที่ใช้เบอร์เดียวกัน', () => {
    const b = (id, custName, phone, d) => ({ id, custName, phone, status: 'ส่งมอบแล้ว', actualDeliveryDate: d, price: 1 })
    const r = soldRows(salesRowsFromBookings([b(1, 'คุณสมชาย ใจดี', '081-000-0001', '2026-01-05'), b(2, 'สมชาย  ใจดี', '0810000001', '2026-06-05'), b(3, 'สมหญิง ใจดี', '0810000001', '2026-07-05'), b(4, 'สมชาย ใจดี', '0899999999', '2026-08-05')]))
    expect(r.map(x => x.custName)).toEqual(['สมชาย  ใจดี', 'สมชาย  ใจดี', 'สมหญิง ใจดี', 'สมชาย ใจดี'])
    expect(r[0].custNameRaw).toBe('คุณสมชาย ใจดี')
    expect(renameBuyers([{ custName: 'คุณสมชาย ใจดี', points: 5 }], r)[0].custName).toBe('สมชาย  ใจดี')
  })
})

describe('มูลค่าลูกค้าตลอดอายุ ใช้เงินจริงเท่านั้น', () => {
  const sold = [{ custName: 'เอ', phone: '0810000001', customerId: 'c1', salePrice: 900000, soldDate: '2026-02-01', model: 'S05' }, { custName: 'เอ', phone: '0810000001', salePrice: 1000000, soldDate: '2026-09-01', model: 'S07' }]
  it('ค่ารถ + งานศูนย์จริง + นับคนแนะนำจากเบอร์', () => {
    const [c] = buyerValues(sold, [{ customerId: 'c1', labor: 500, parts: [{ price: 100, qty: 2 }] }, { phone: '081-000-0001', labor: 300 }, { phone: '0899999999', labor: 9 }, { customerId: 'c1', labor: 999, deleted: true }], [{ referrer: 'x', referrerPhone: '0810000001' }])
    expect(c).toMatchObject({ cars: 2, carValue: 1900000, service: 1000, jobs: 2, referrals: 1, clv: 1901000, first: '2026-02-01', last: '2026-09-01', lastModel: 'S07' })
  })
  it('อ่านงานศูนย์ไม่ได้ = ไม่รู้ ไม่ใช่ศูนย์', () => { expect(buyerValues(sold)[0]).toMatchObject({ jobs: null, service: null, referrals: null, clv: 1900000 }) })
})

describe('คาดยอดและสถานะกรมธรรม์', () => {
  const mk = o => Object.entries(o).map(([ym, v]) => ({ date: ym + '-10', salePrice: v }))
  it('กลางปีไม่เอาเดือนที่ยังไม่ถึงมาเฉลี่ยเป็นศูนย์ และชื่อเดือนต่อจากเดือนนี้', () => {
    const f = salesForecast3(mk({ '2026-01': 100, '2026-02': 100, '2026-03': 100, '2026-04': 130, '2026-05': 130, '2026-06': 130, '2026-07': 5 }), '2026-07-03')
    expect(f.map(x => x.ym)).toEqual(['2026-08', '2026-09', '2026-10'])
    expect(f.map(x => x.sales)).toEqual([160, 170, 180])
    expect(salesForecast3(mk({ '2026-06': 100 }), '2026-07-03')).toBeNull()
    expect(salesForecast3(mk({ '2026-04': 90, '2026-05': 90, '2026-06': 90 }), '2026-07-03').map(x => x.sales)).toEqual([90, 90, 90])
  })
  it('ใกล้หมดที่บันทึกไว้ หมดอายุแล้วต้องขึ้นหมดอายุ · วันสุดท้ายยังคุ้มครอง', () => {
    const t = '2026-12-28'
    expect(policyStatus({ status: 'expiring', endDate: '2026-12-01' }, t)).toBe('expired')
    expect(policyStatus({ status: 'active', endDate: t }, t)).toBe('expiring')
    expect(policyStatus({ status: 'expired', endDate: '2027-12-01' }, t)).toBe('active')
    expect(policyStatus({ status: 'cancelled', endDate: '2027-12-01' }, t)).toBe('cancelled')
  })
})
