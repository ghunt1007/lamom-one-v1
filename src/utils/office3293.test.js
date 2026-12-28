import { describe, it, expect } from 'vitest'
import { mergePartners, partnerStats } from './partnerBook.js'
import { billMonth, billTotal, change, monthName } from './utilityBill.js'
import { onboardState, stepDue } from './onboard.js'
import { opexEntries } from './opex.js'
import { officeItems } from './officeDates.js'

describe('พาร์ทเนอร์สมุดเดียว', () => {
  const list = mergePartners([{ id: 'a', name: 'อู่ช่างหนึ่ง' }], [{ id: 'b', name: 'ร้าน อู่ช่างหนึ่ง', commission_rate: 2, deals: [{ status: 'completed', value: 500000 }, { status: 'prospect', value: 900000 }] }, { id: 'c', name: 'เต็นท์ดี', commission_rate: 1, since: '2026-01-02' }])
  it('ชื่อเดียวกันสองทะเบียนเป็นแถวเดียว ดีลเดิมไม่หาย', () => {
    expect(list.map(p => [p.id, p._col, p.oldDeals.length])).toEqual([['a', 'b2b_partners', 2], ['c', 'b2b_corporate_partners', 0]])
    expect([list[0].twin.id, list[1].commissionRate, list[1].joinDate]).toEqual(['b', 1, '2026-01-02'])
  })
  it('นับดีลจากค่าแนะนำจริง ไม่นับที่ไม่อนุมัติ', () => {
    const fees = [{ partner: 'อู่ช่างหนึ่ง', dealValue: 800000, rate: 1.5, status: 'paid' }, { partner: 'อู่ ช่างหนึ่ง', dealValue: 600000, rate: 1, status: 'approved' }, { partner: 'อู่ช่างหนึ่ง', dealValue: 1, rate: 1, status: 'rejected' }, { partner: 'คนอื่น', dealValue: 9, rate: 9, status: 'paid' }]
    expect(partnerStats(list[0], fees)).toEqual({ deals: 3, talking: 1, value: 1900000, owed: 6000, paid: 12000 })
  })
})
describe('ค่าไฟ น้ำ เน็ต', () => {
  it('ของเก่าที่ไม่มีปี ใช้ปีที่บันทึก', () => {
    expect(billMonth({ month: 'พ.ย.', createdAt: '2026-12-03T03:00:00Z' })).toBe('2026-11')
    expect(billMonth({ month: 'ธ.ค.', createdAt: '2027-01-05T03:00:00Z' })).toBe('2026-12')
    expect(billMonth({ month: '2027-01' })).toBe('2027-01')
    expect(billMonth({ month: 'xx' })).toBe('')
    expect(monthName('2027-01')).toBe('ม.ค. 2570')
  })
  it('เทียบเดือนก่อน ข้ามปีได้', () => {
    const rows = [{ month: '2026-12', elec: 10000 }, { month: '2027-01', elec: 12000, water: 500 }]
    expect([change(rows, '2027-01'), change(rows, '2026-12'), billTotal(rows[1])]).toEqual([20, null, 12500])
  })
  it('ลงค่าใช้จ่ายเดือนที่เป็นของบิล', () => {
    expect(opexEntries([], [], [{ status: 'paid', dealValue: 100000, rate: 1, paidAt: '2026-12-05' }, { status: 'approved', dealValue: 5, rate: 5 }], [{ month: '2026-11', elec: 9000, water: 300, net: 700 }]).map(e => [e.month, e.cat, e.amt])).toEqual([['2026-12', 'partner', 1000], ['2026-11', 'utility', 10000]])
  })
})
describe('พนักงานใหม่', () => {
  const r = { id: 'o', name: 'นิด', startDate: '2026-12-21', tasks: [{ id: 'a', task: 'เอกสาร', dueDay: 1, done: true }, { id: 'b', task: 'อบรม', dueDay: 5, done: false }, { id: 'c', task: 'เป้าหมาย', dueDay: 30, done: false }] }
  it('รู้ขั้นต่อไปและขั้นที่เลยกำหนด', () => {
    expect(stepDue('2026-12-21', { dueDay: 5 })).toBe('2026-12-25')
    expect(onboardState(r, '2026-12-29')).toMatchObject({ done: 1, total: 3, pct: 33, late: 1, key: 'late', next: { id: 'b' } })
    expect(onboardState({ ...r, startDate: '2027-01-04' }, '2026-12-29').key).toBe('soon')
    expect(onboardState({ tasks: [{ done: true }] }).key).toBe('done')
  })
  it('ขั้นต่อไปขึ้นปฏิทิน', () => { expect(officeItems({ onboarding_staff: [r] }).map(i => [i.date, i.title])).toEqual([['2026-12-25', 'พนักงานใหม่ นิด: อบรม']]) })
})
