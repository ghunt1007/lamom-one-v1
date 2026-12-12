import { describe, it, expect } from 'vitest'
import { buildMorningSections, buildTomorrowText } from './daily-report.js'

const today = '2026-11-10'
const base = { bookings: [], customers: [], followups: [], testDrives: [] }

describe('showroom appointments in the 09:00 reminder (v1.0.1012)', () => {
  it('lists today\'s open appointments under the salesperson', () => {
    const appointments = [
      { date: today, time: '14:00', status: 'scheduled', salesperson: 'สมชาย', custName: 'คุณเอ', interestedIn: 'S07' },
      { date: today, time: '10:00', status: 'confirmed', salesperson: 'สมชาย', custName: 'คุณบี' },
      { date: today, time: '11:00', status: 'arrived', salesperson: 'สมชาย', custName: 'ลูกค้ามาถึงก่อน' },
      { date: '2026-11-11', time: '11:00', status: 'scheduled', salesperson: 'สมชาย', custName: 'พรุ่งนี้' },
    ]
    const [sec] = buildMorningSections({ ...base, appointments }, { today })
    expect(sec.text).toContain('🏬 นัดเข้าโชว์รูมวันนี้: 2 ราย')
    expect(sec.text.indexOf('คุณบี')).toBeLessThan(sec.text.indexOf('คุณเอ'))
    expect(sec.text).toContain('(S07)')
    expect(sec.text).not.toContain('ลูกค้ามาถึงก่อน')
    expect(sec.text).not.toContain('พรุ่งนี้')
  })
  it('works without the appointments collection', () => {
    expect(buildMorningSections(base, { today })).toEqual([])
  })
  it('shows tomorrow\'s showroom appointments in the "พรุ่งนี้" reply', () => {
    const t = buildTomorrowText({ ...base, appointments: [{ date: '2026-11-11', time: '13:00', status: 'scheduled', salesperson: 'สมชาย', custName: 'คุณซี' }] }, 'สมชาย', today)
    expect(t).toContain('🏬 นัดเข้าโชว์รูม 1 ราย')
    expect(t).toContain('13:00 คุณซี')
  })
})

describe('18:00 showroom visit line (v1.0.1014)', async () => {
  const { showroomVisitLine, buildReport } = await import('./daily-report.js')
  it('counts arrived/no-show/not updated, skips cancelled', () => {
    const a = [
      { date: today, status: 'arrived' }, { date: today, status: 'done' }, { date: today, status: 'noshow' },
      { date: today, status: 'scheduled' }, { date: today, status: 'cancelled' }, { date: '2026-11-09', status: 'arrived' },
    ]
    expect(showroomVisitLine(a, today)).toBe('  • นัดเข้าโชว์รูมวันนี้: 4 ราย · มาแล้ว 2 · ไม่มา 1 · ยังไม่อัปเดต 1')
    expect(showroomVisitLine([], today)).toBeNull()
  })
  it('appears in the report only when there were appointments', () => {
    const r0 = buildReport({ ...base, teamTargets: [] }, { today, time: '18:00' })
    expect(r0).not.toContain('นัดเข้าโชว์รูม')
    const r1 = buildReport({ ...base, teamTargets: [], appointments: [{ date: today, status: 'arrived' }] }, { today, time: '18:00' })
    expect(r1).toContain('นัดเข้าโชว์รูมวันนี้: 1 ราย · มาแล้ว 1')
  })
})

describe('service appointments in the 09:00 group reminder (v1.0.1015)', async () => {
  const { serviceTodayLines, buildMorningReminder, focusLines } = await import('./daily-report.js')
  const svc = [
    { date: today, time: '13:00', status: 'scheduled', custName: 'ก', model: 'S07', plate: '1กข 123', type: 'เช็กระยะ', tech: 'ช่างเอ' },
    { date: today, time: '09:00', status: 'confirmed', custName: 'ข' },
    { date: today, time: '10:00', status: 'cancelled', custName: 'ยกเลิก' },
    { date: '2026-11-11', status: 'scheduled', custName: 'พรุ่งนี้' },
  ]
  it('lists today\'s service visits by time', () => {
    expect(serviceTodayLines(svc, today)).toEqual([
      '🔧 นัดเข้าศูนย์บริการวันนี้: 2 คัน',
      '  - 09:00 · ข',
      '  - 13:00 · ก (S07 1กข 123) · เช็กระยะ · ช่าง ช่างเอ',
    ])
    expect(serviceTodayLines([], today)).toEqual([])
  })
  it('shows in the group reminder', () => {
    expect(buildMorningReminder({ ...base, serviceAppts: svc }, { today })).toContain('🔧 นัดเข้าศูนย์บริการวันนี้: 2 คัน')
  })
  it('showroom visits count as a top focus', () => {
    const p = { deliver: [], stale: [], fu: [], fin: [], unsched: [], td: [], appt: [{ name: 'คุณดี', time: '10:00' }], promo: [], income: [], stuck: [] }
    expect(focusLines(p)).toContain('รับลูกค้านัดเข้าโชว์รูม คุณดี เวลา 10:00')
  })
})

import { buildMorningReminder } from './daily-report.js'
describe('cars waiting for pickup in the 09:00 owner reminder (v1.0.1270)', () => {
  it('adds the pickup line when done job cards wait since before today', () => {
    const doneJobs = [{ status: 'done', custName: 'คุณรอรับ', plate: 'กข 9', updatedAt: '2026-11-08T03:00:00Z' }]
    const text = buildMorningReminder({ ...base, doneJobs }, { today })
    expect(text).toContain('🚗 รถซ่อมเสร็จรอลูกค้ามารับ: 1 คัน')
    expect(text).toContain('คุณรอรับ (กข 9) · เสร็จมา 2 วัน')
  })
  it('no line without done jobs', () => {
    expect(buildMorningReminder({ ...base }, { today })).not.toContain('รอลูกค้ามารับ')
  })
})

describe('service-due line in the 09:00 reminder (v1.0.1292)', () => {
  it('shows unbooked due count', () => {
    const d = new Date(Date.parse(today + 'T00:00:00Z') + 3 * 864e5).toISOString().slice(0, 10)
    expect(buildMorningReminder({ ...base, dueReminders: [{ dueDate: d }] }, { today })).toContain('📅 รถครบระยะยังไม่ได้นัด: 1 คัน')
    expect(buildMorningReminder({ ...base }, { today })).not.toContain('ครบระยะ')
  })
})

import { buildWeeklyReport } from './daily-report.js'
describe('service line in the Monday weekly report (v1.0.1294)', () => {
  it('counts opened and delivered job cards per week', () => {
    const jobCards = [
      { status: 'inprogress', createdAt: '2026-11-17T03:00:00Z' },
      { status: 'delivered', createdAt: '2026-11-10T03:00:00Z', updatedAt: '2026-11-18T03:00:00Z' },
      { status: 'delivered', createdAt: '2026-11-09T03:00:00Z', updatedAt: '2026-11-11T03:00:00Z' },
      { status: 'done', createdAt: '2026-11-19T03:00:00Z', deleted: true },
    ]
    const text = buildWeeklyReport({ bookings: [], customers: [], jobCards }, { today: '2026-11-23' })
    expect(text).toContain('🔧 ศูนย์บริการ: ใบงานใหม่ 1 คัน (🔻 −1) · ส่งคืนลูกค้า 1 คัน (➖ เท่าเดิม)')
    expect(buildWeeklyReport({ bookings: [], customers: [] }, { today: '2026-11-23' })).not.toContain('ศูนย์บริการ')
  })
})

describe('deliveries line in the Monday weekly report (v1.0.1305)', () => {
  it('counts this week (today..Sunday) and overdue undelivered', () => {
    const bookings = [
      { status: 'รอส่งมอบ', deliveryDate: '2026-11-23' },
      { status: 'รอส่งมอบ', deliveryDate: '2026-11-29' },
      { status: 'รอส่งมอบ', deliveryDate: '2026-11-30' }, // next Monday → not this week
      { status: 'ส่งมอบแล้ว', deliveryDate: '2026-11-24' },
      { status: 'รอรถ', deliveryDate: '2026-11-20' },
    ]
    const text = buildWeeklyReport({ bookings, customers: [] }, { today: '2026-11-23' })
    expect(text).toContain('🚗 นัดส่งมอบสัปดาห์นี้: 2 คัน · เลยวันนัดยังไม่ส่ง 1 คัน (พิมพ์ "ส่งมอบ" ดูรายชื่อ)')
    expect(buildWeeklyReport({ bookings: [], customers: [] }, { today: '2026-11-23' })).not.toContain('นัดส่งมอบสัปดาห์นี้')
  })
})

describe('test drives without a result (v1.0.1862)', () => {
  it('reminds the seller for 1–7 days ago only', () => {
    const testDrives = [
      { date: '2026-11-08', status: 'scheduled', staff: 'สมชาย', customerName: 'ขับแล้วยังไม่บันทึก', model: 'S07' },
      { date: '2026-11-09', status: 'completed', staff: 'สมชาย', customerName: 'บันทึกแล้ว', result: 'interested' },
      { date: '2026-11-01', status: 'scheduled', staff: 'สมชาย', customerName: 'เก่าเกิน' },
      { date: '2026-11-09', status: 'cancelled', staff: 'สมชาย', customerName: 'ยกเลิก' },
    ]
    const [sec] = buildMorningSections({ ...base, testDrives }, { today })
    expect(sec.text).toContain('📝 ทดลองขับแล้วยังไม่บันทึกผล: 1 ราย')
    expect(sec.text).toContain('ขับแล้วยังไม่บันทึก (S07)')
    expect(sec.text).not.toContain('เก่าเกิน')
  })
})

describe('09:00 finance approved no booking (v1.0.2120)', () => {
  it('shows line', async () => {
    const { buildMorningReminder } = await import('./daily-report.js')
    const today = '2026-12-12'
    const base = { bookings: [], customers: [], followups: [], testDrives: [], programs: [], events: [], appointments: [] }
    const t = buildMorningReminder({ ...base, finApps: [{ custName: 'วิภา', status: 'approved', approvedDate: '2026-12-11' }] }, { today })
    expect(t).toContain('✅ ไฟแนนซ์ผ่านแล้ว ยังไม่ทำใบจอง 1 ราย')
    expect(buildMorningReminder({ ...base, finApps: [] }, { today })).not.toContain('ยังไม่ทำใบจอง')
  })
})

describe('09:00 per-seller finance approved (v1.0.2128)', () => {
  it('goes to the customer owner', async () => {
    const { buildMorningSections, focusLines } = await import('./daily-report.js')
    const today = '2026-12-12'
    const data = { bookings: [], customers: [{ id: 'c1', firstName: 'วิภา', lastName: 'ทดสอบ', assignedTo: 'สมศรี', stage: 'pp' }], followups: [], testDrives: [], programs: [], events: [], appointments: [],
      finApps: [{ customerId: 'c1', custName: 'คุณวิภา ทดสอบ', status: 'approved', approvedDate: '2026-12-11', bank: 'KBank' }] }
    const t = buildMorningSections(data, { today }).map(s => s.text).join('\n')
    expect(t).toContain('👤 สมศรี')
    expect(t).toContain('✅ ไฟแนนซ์ผ่านแล้ว ยังไม่ทำใบจอง: 1 ราย')
    expect(t).toContain('วิภา ทดสอบ (KBank) · ผ่านมา 1 วัน')
  })
})

describe('Monday finance week (v1.0.2130)', () => {
  it('lines', async () => {
    const { buildWeeklyReport } = await import('./daily-report.js')
    const { finWeekLines } = await import('../src/utils/finDocList.js')
    const apps = [
      { status: 'approved', bank: 'KBank', submittedDate: '2026-12-02', approvedDate: '2026-12-09' },
      { status: 'approved', bank: 'KBank', submittedDate: '2026-11-02', approvedDate: '2026-11-09' },
      { status: 'rejected', bank: 'ttb', submittedDate: '2026-12-08', rejectedDate: '2026-12-10' },
      { status: 'rejected', bank: 'ttb', submittedDate: '2026-11-08', rejectedDate: '2026-11-10' },
      { status: 'submitted', bank: 'SCB', submittedDate: '2026-12-11' },
    ]
    const l = finWeekLines(apps, { range: ['2026-12-07', '2026-12-13'], today: '2026-12-14' }).join('\n')
    expect(l).toContain('🏦 ไฟแนนซ์: ยื่น 2 · ผ่าน 1 · ไม่ผ่าน 1')
    expect(l).toContain('ผ่าน (90 วัน): 50% — 2/4')
    expect(l).toContain('แยกธนาคาร: KBank 100% (2/2) · ttb 0% (0/2)')
    expect(finWeekLines(null, { range: ['a', 'b'] })).toEqual([])
    expect(buildWeeklyReport({ bookings: [], customers: [], weekFinApps: apps }, { today: '2026-12-14' })).toContain('🏦 ไฟแนนซ์: ยื่น 2')
  })
})

describe('09:00 quote accepted but no finance app (v1.0.2135)', () => {
  it('flags', async () => {
    const { buildMorningSections } = await import('./daily-report.js')
    const today = '2026-12-12'
    const q = { id: 'q1', status: 'accepted', customerName: 'วิภา ทดสอบ', phone: '0811111111', finalPrice: 1000000, downPayment: 200000, salesperson: 'สมศรี', createdDate: '2026-12-10', validUntil: '2026-12-30' }
    const base = { bookings: [], customers: [], followups: [], testDrives: [], programs: [], events: [], appointments: [] }
    expect(buildMorningSections({ ...base, quotes: [q], finApps: [] }, { today }).map(s => s.text).join('\n')).toContain('🏦 ยังไม่ยื่นไฟแนนซ์')
    expect(buildMorningSections({ ...base, quotes: [q], finApps: [{ phone: '0811111111', status: 'submitted' }] }, { today }).map(s => s.text).join('\n')).not.toContain('ยังไม่ยื่นไฟแนนซ์')
  })
})

describe('09:00 per-seller finance docs (v1.0.2143)', () => {
  it('goes to owner', async () => {
    const { buildMorningSections } = await import('./daily-report.js')
    const data = { bookings: [], customers: [{ id: 'c1', firstName: 'วิภา', lastName: 'ทดสอบ', assignedTo: 'สมศรี', stage: 'pp' }], followups: [], testDrives: [], programs: [], events: [], appointments: [],
      finApps: [{ customerId: 'c1', custName: 'วิภา ทดสอบ', status: 'submitted', submittedDate: '2026-12-10', documents: ['บัตรประชาชน'] }] }
    const t = buildMorningSections(data, { today: '2026-12-12' }).map(s => s.text).join('\n')
    expect(t).toContain('📄 เอกสารไฟแนนซ์ยังไม่ครบ: 1 ราย')
    expect(t).toContain('วิภา ทดสอบ ขาด')
  })
})

describe('09:00 per-seller trade-in waiting (v1.0.2144)', () => {
  it('goes to owner', async () => {
    const { buildMorningSections } = await import('./daily-report.js')
    const data = { bookings: [], customers: [{ id: 'c1', firstName: 'วิภา', lastName: 'ทดสอบ', assignedTo: 'สมศรี', stage: 'pp' }], followups: [], testDrives: [], programs: [], events: [], appointments: [],
      tradeIns: [{ customerId: 'c1', customer: 'วิภา ทดสอบ', oldCar: 'City 2018', status: 'appraisal', date: '2026-12-08' }] }
    const t = buildMorningSections(data, { today: '2026-12-12' }).map(s => s.text).join('\n')
    expect(t).toContain('🚘 รถเทิร์นยังไม่ได้ให้ราคา: 1 ราย')
    expect(t).toContain('วิภา ทดสอบ (City 2018) · รอ 4 วัน')
  })
})
