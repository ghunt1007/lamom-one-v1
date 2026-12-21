// (v1.0.2675) 09:00: นัดทดลองขับวันนี้ที่ใบขับขี่หมดอายุ (AI อ่านจากรูปใบขับขี่) → เตือน
import { describe, it, expect } from 'vitest'
import { buildMorningSections } from './daily-report.js'
describe('licence warning in 09:00 test drives', () => {
  it('flags expired licence', () => {
    const data = { bookings: [], customers: [], followups: [], programs: [], events: [], appointments: [], quotes: [], testDrives: [{ id: 't1', date: '2026-12-22', time: '10:00', status: 'scheduled', staff: 'บี', customerName: 'มานี', licenseOk: false }, { id: 't2', date: '2026-12-22', time: '11:00', status: 'scheduled', staff: 'บี', customerName: 'มานะ', licenseOk: true }] }
    const t = buildMorningSections(data, { today: '2026-12-22' }).map(s => s.text).join('\n')
    expect(t).toMatch(/มานี[^\n]*⚠️ ใบขับขี่หมดอายุ/)
    expect(t).not.toMatch(/มานะ[^\n]*ใบขับขี่/)
  })
})
