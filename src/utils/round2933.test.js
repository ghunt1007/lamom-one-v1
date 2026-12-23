import { describe, it, expect } from 'vitest'
import { DOC_LINKS, cleanLinks, linkPlan, linkMore, linkCopy, linkPage, linkNeeds } from './docLinks.js'
import { custWorkAsk, custWorkAnswer } from './custWork.js'
import { warrantyRows } from './warrantyRows.js'

const T = '2026-12-24', ctx = (o = {}) => ({ today: T, now: T, existing: {}, bookings: [], ...o })
const R = link => ({ category: 'gear_doc', links: cleanLinks('gear_doc', link) })
describe('v1.0.2933 ใบรับประกัน/ใบติดตั้งของแต่ง', () => {
  it('คิดวันหมดประกันจากจำนวนเดือน รวมสิ้นเดือน', () => {
    const c = x => cleanLinks('gear_doc', [{ custName: 'ก ข', item: 'ฟิล์ม', ...x }])[0].until
    expect(c({ date: '2026-12-20', months: '60 เดือน' })).toBe('2031-12-20')
    expect(c({ date: '2026-08-31', months: 6 })).toBe('2027-02-28')
    expect(c({ until: '20/12/2574' })).toBe('2031-12-20')
    expect(c({ months: 60 })).toBe('')
  })
  it('มีประกัน → หน้ารับประกัน · มีแค่วันนัด → นัดติดตั้ง · ไม่มีทั้งคู่ = ไม่บันทึก', () => {
    const r = R([{ custName: 'สมศรี ทดสอบ', item: 'ฟิล์ม', date: '2026-12-20', months: 60 }, { custName: 'สมศรี ทดสอบ', item: 'ที่ชาร์จบ้าน', date: '2026-12-28', time: '10:00' }, { custName: 'สมศรี ทดสอบ', item: 'พรม' }])
    expect(linkNeeds(r).bookings).toBe(true)
    const p = linkPlan(r, ctx())
    expect(p.items.map(i => i.col)).toEqual(['vehicle_warranties', 'service_appointments'])
    expect(p.items[0].data).toMatchObject({ customerName: 'สมศรี ทดสอบ', type: 'gear', item: 'ฟิล์ม', endDate: '2031-12-20', km: 0, status: 'active' })
    expect(p.items[1].data).toMatchObject({ type: 'ติดตั้งอุปกรณ์', status: 'scheduled', time: '10:00' })
    expect(p.blocked).toHaveLength(1)
    expect(linkPage(r)).toBe('/service/warranty')
  })
  it('รู้แค่ทะเบียน/เลขถัง → หาชื่อจากใบจอง · ไม่เจอ = บอก', () => {
    const bookings = [{ custName: 'มานะ ทดสอบ', phone: '0800000001', vin: 'LVTDB123456789012', whitePlate: '1กข 123', model: 'S07', status: 'รอส่งมอบ', deliveryDate: '2026-12-26', salesName: 'วิภา' }]
    const p = linkPlan(R([{ plate: '1กข123', item: 'เคลือบแก้ว', date: T, months: 12 }]), ctx({ bookings }))
    expect(p.items[0].data).toMatchObject({ customerName: 'มานะ ทดสอบ', phone: '0800000001', model: 'S07', salesName: 'วิภา' })
    expect(linkPlan(R([{ plate: '9กก 999', item: 'เคลือบแก้ว', date: T, months: 12 }]), ctx({ bookings })).blocked[0].why).toContain('ไม่รู้ว่า')
    expect(linkMore(R([{ vin: 'LVTDB123456789012', item: 'ฟิล์ม', date: '2026-12-28' }]), ctx({ bookings }))[0]).toContain('หลังวันส่งมอบ')
  })
  it('โยนซ้ำไม่เพิ่มซ้ำ', () => {
    const r = R([{ custName: 'สมศรี ทดสอบ', item: 'ฟิล์ม', date: '2026-12-20', months: 60 }]), a = linkPlan(r, ctx()).items[0].data
    expect(linkPlan(r, ctx({ existing: { vehicle_warranties: [{ id: 'w', ...a }] } })).dups).toBe(1)
    const r2 = R([{ custName: 'สมศรี ทดสอบ', item: 'ที่ชาร์จ', date: '2026-12-28' }]), b = linkPlan(r2, ctx()).items[0].data
    expect(linkPlan(r2, ctx({ existing: { service_appointments: [{ id: 's', ...b }] } })).dups).toBe(1)
    expect(linkCopy(r2, { today: T }).text).toContain('ยืนยันนัดติดตั้งที่ชาร์จ')
  })
  it('ไม่ทำให้ประกันโรงงานของรถหายไป', () => {
    const rows = warrantyRows([{ type: 'gear', item: 'ฟิล์ม', endDate: '2031-12-20' }], [{ id: 'b', status: 'ส่งมอบแล้ว', custName: 'ก', deliveryDate: '2026-12-01' }])
    expect(rows.map(r => r.type)).toEqual(['gear', 'factory'])
  })
  it('ถามต่อได้ทันที', () => {
    expect(custWorkAsk('ฟิล์มมานะติดหรือยัง')).toEqual({ cust: 'มานะ', topic: 'gear' })
    expect(custWorkAsk('ประกันฟิล์มมานะถึงเมื่อไหร่')).toEqual({ cust: 'มานะ', topic: 'gear' })
    for (const q of ['ฟิล์มราคาเท่าไหร่', 'ประกันมานะถึงเมื่อไหร่', 'ของแต่งมีอะไรบ้าง']) expect(custWorkAsk(q), q).toBeNull()
    const d = { customers: [{ id: 'c', firstName: 'มานะ', lastName: 'ทดสอบ', phone: '0800000001' }], vehicle_warranties: [{ type: 'gear', item: 'ฟิล์ม', customerName: 'คุณมานะ ทดสอบ', startDate: '2026-12-20', endDate: '2031-12-20' }, { type: 'factory', customerName: 'มานะ ทดสอบ' }], service_appointments: [{ phone: '0800000001', date: '2026-12-28', time: '10:00', type: 'ติดตั้งอุปกรณ์', note: 'ติดตั้งที่ชาร์จบ้าน', status: 'scheduled' }] }
    const a = custWorkAnswer({ cust: 'มานะ', topic: 'gear' }, d, T)
    expect(a.n).toBe(2); expect(a.text).toContain('รับประกันถึง 20/12/2574'); expect(a.text).toContain('นัดติดตั้ง')
    expect(DOC_LINKS.gear_doc.label).toContain('ใบรับประกัน')
  })
})

it('คำแนะนำที่ให้พิมพ์ต่อ ใช้ได้จริง', () => {
  const l = linkMore(R([{ custName: 'คุณสมศรี ทดสอบ', item: 'ที่ชาร์จบ้าน 7kW', date: '2026-12-20', months: 24 }]), ctx())[0]
  expect(custWorkAsk(l.split('พิมพ์: ')[1])).toEqual({ cust: 'สมศรี', topic: 'gear' })
})
