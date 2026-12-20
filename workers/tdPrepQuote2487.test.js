import { describe, it, expect } from 'vitest'
import { buildMorningSections } from './daily-report.js'
const today = '2026-12-20'
const base = { bookings: [], followups: [], customers: [] }
describe('09:00: today test drives without a quote (v1.0.2487)', () => {
  it('marks drives with no quote and adds the prep hint', () => {
    const testDrives = [
      { customerName: 'วิภา', model: 'S07', date: today, time: '10:00', status: 'scheduled', staff: 'สมชาย', phone: '0811111111' },
      { customerName: 'มานี', model: 'S05', date: today, time: '14:00', status: 'scheduled', staff: 'สมชาย' },
    ]
    const [sec] = buildMorningSections({ ...base, testDrives, quotes: [{ customerName: 'มานี ใจดี', createdDate: '2026-12-18', salesperson: 'สมชาย', status: 'sent' }] }, { today })
    expect(sec.text).toContain('10:00 · วิภา (S07) · ยังไม่มีใบเสนอ')
    expect(sec.text).toMatch(/14:00 · มานี \(S05\)(?! · ยังไม่มีใบเสนอ)/)
    expect(sec.text).toContain('📄 เตรียมใบเสนอไว้ก่อนลูกค้ามา')
  })
  it('no hint when every drive has a quote', () => {
    const [sec] = buildMorningSections({ ...base, testDrives: [{ customerName: 'มานี', date: today, status: 'scheduled', staff: 'สมชาย' }], quotes: [{ customerName: 'มานี', createdDate: '2026-12-18', status: 'sent' }] }, { today })
    expect(sec.text).not.toContain('เตรียมใบเสนอ')
  })
})

describe('09:00: today showroom visits without a quote (v1.0.2489)', () => {
  it('marks visits with no quote', () => {
    const appointments = [{ custName: 'ปิติ', interestedIn: 'L07', date: today, time: '11:00', status: 'scheduled', salesperson: 'สมชาย', phone: '0822222222' }]
    const [sec] = buildMorningSections({ ...base, appointments, testDrives: [], quotes: [] }, { today })
    expect(sec.text).toContain('11:00 · ปิติ (L07) · ยังไม่มีใบเสนอ')
    expect(sec.text).toContain('📄 เตรียมใบเสนอไว้ก่อนลูกค้ามา')
    const [s2] = buildMorningSections({ ...base, appointments, testDrives: [], quotes: [{ phone: '082-222-2222', createdDate: '2026-12-19' }] }, { today })
    expect(s2.text).not.toContain('ยังไม่มีใบเสนอ')
  })
})
