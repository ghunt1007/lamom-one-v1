import { describe, it, expect } from 'vitest'
import { carQueueAsk, carQueueAnswer } from './carQueue.js'
import { parseLineCommand } from '../../workers/daily-report.js'
import { unknownStaff, withStaffNames, teamChoices, linkPlan } from './docLinks.js'

const staff = [{ id: 's1', firstName: 'วิภา', lastName: 'ทดสอบ', nickname: 'นิด' }, { id: 's2', firstName: 'กมล', lastName: 'ลาออก', status: 'resigned' }]
describe('ชื่อพนักงานในเอกสารไม่ตรงระบบ', () => {
  const r = { category: 'shift_schedule', links: [{ staff: 'พี่ป้อม', date: '2026-12-28', shift: 'off' }, { staff: 'นิด', date: '2026-12-28', shift: 'day' }] }
  it('บอกเฉพาะชื่อที่ไม่รู้จัก · เลือกแล้วลงตารางเวรได้ · ของเดิมไม่ถูกแก้', () => {
    expect(unknownStaff(r, staff)).toEqual(['พี่ป้อม'])
    expect(linkPlan(r, { staff }).blocked).toHaveLength(1)
    const r2 = withStaffNames(r, { 'พี่ป้อม': 'วิภา ทดสอบ' })
    expect(linkPlan(r2, { staff }).blocked).toHaveLength(0)
    expect(r.links[0].staff).toBe('พี่ป้อม')
  })
  it('ประชุม = แก้ชื่อคนรับงาน · ไม่เอาคนลาออก · เอกสารอื่นไม่ยุ่ง', () => {
    const m = { category: 'meeting_notes', links: [{ title: 'ประชุม', actions: [{ what: 'โทรตาม', who: 'บี' }] }] }
    expect(unknownStaff(m, staff)).toEqual(['บี'])
    expect(withStaffNames(m, { บี: 'วิภา ทดสอบ' }).links[0].actions[0].who).toBe('วิภา ทดสอบ')
    expect(teamChoices(staff)).toEqual([{ name: 'วิภา ทดสอบ', label: 'วิภา ทดสอบ (นิด)' }])
    expect(unknownStaff({ category: 'vendor_bill', links: [{}] }, staff)).toEqual([])
  })
})

describe('คิวรอรถ', () => {
  it('จับคำถาม', () => {
    for (const q of ['มานะได้คิวที่เท่าไหร่', 'มานะรถมาเมื่อไหร่', 'มานะอยู่คิวไหน', 'คิวรถของมานะ', 'รถมานะจะมาเมื่อไหร่', 'คุณมานะ รถจะมาถึงวันไหน']) expect(carQueueAsk(q), q).toEqual({ cust: 'มานะ' })
    expect(carQueueAsk('คิวรอรถ S07')).toEqual({ model: 'S07', color: '' })
    expect(carQueueAsk('S05 สีขาว รอกี่คิว')).toMatchObject({ model: 'S05', color: 'ขาว' })
    expect(carQueueAsk('จอง S07 วันนี้ได้คิวที่เท่าไหร่')).toMatchObject({ model: 'S07', join: true })
    for (const q of ['รถมาเมื่อไหร่', 'รถจะมาเมื่อไหร่', 'รถที่สั่งไว้มาเมื่อไหร่', 'ลูกค้ารอรถ', 'S07 เข้าเมื่อไหร่', 'คิวงาน', 'คิวโทร', 'มานะรับรถเมื่อไหร่', 'ช่างรถมาซ่อมเมื่อไหร่']) expect(carQueueAsk(q), q).toBeNull()
  })
  const bk = (id, date, x = {}) => ({ id, status: 'รอรถ', brand: 'DEEPAL', model: 'S07', colorOut: 'ขาว', bookingDate: date, custName: id, ...x })
  const d = { customers: [{ id: 'c2', firstName: 'มานะ' }], bookings: [bk('b1', '2026-12-01'), bk('b2', '2026-12-05', { customerId: 'c2', salesName: 'วิภา' })], vehicles: [], orders: [{ brand: 'DEEPAL', model: 'S07', color: 'ขาว', qty: 2, status: 'ordered', expectedDate: '2027-01-15' }] }
  it('คิวที่ 2 · บอกวันรถถึง + ข้อความส่งลูกค้า', () => {
    const { text } = carQueueAnswer({ cust: 'มานะ' }, d, { today: '2026-12-24' })
    expect(text).toContain('คิวที่ 2'); expect(text).toContain('15/01/2570'); expect(text).toContain('ก๊อปส่งลูกค้า')
  })
  it('ไม่มีข้อมูลสต็อก = ไม่เดาวัน · ได้เลขถังแล้ว = ไม่อยู่ในคิว · ยังไม่จอง', () => {
    expect(carQueueAnswer({ cust: 'มานะ' }, { ...d, orders: [] }, { today: '2026-12-24' }).text).toContain('บอกวันที่รถมาไม่ได้')
    expect(carQueueAnswer({ cust: 'มานะ' }, { ...d, bookings: [bk('b2', '2026-12-05', { customerId: 'c2', vin: 'LVX1' })] }, {}).text).toContain('ได้รถแล้ว')
    expect(carQueueAnswer({ cust: 'มานะ' }, { ...d, bookings: [] }, {}).text).toContain('ยังไม่มีใบจอง')
  })
  it('คิวของรุ่น: เห็นชื่อเฉพาะลูกค้าตัวเอง', () => {
    const r = carQueueAnswer({ model: 'S07', join: true }, d, { today: '2026-12-24', mine: b => b.salesName === 'วิภา' })
    expect(r.text).toContain('จองวันนี้ได้คิวที่ 3'); expect(r.text).toContain('• b2'); expect(r.text).not.toContain('• b1')
  })
  it('"สีดำแทน" ไม่ใช่ชื่อสี', () => expect(parseLineCommand('มานะอยากได้ S07 สีดำแทน')).toMatchObject({ type: 'interest', color: 'ดำ' }))
})
