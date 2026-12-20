import { describe, it, expect } from 'vitest'
import { visitNoQuoteLine } from './daily-report.js'
const today = '2026-12-20'
describe('18:00 showroom visitors without a quote (v1.0.2496)', () => {
  const appts = [
    { custName: 'วิภา', phone: '0811111111', date: today, status: 'arrived', salesperson: 'สมชาย ใจดี' },
    { custName: 'มานี', phone: '0822222222', date: today, status: 'done', salesperson: 'กมล' },
    { custName: 'ปิติ', date: today, status: 'scheduled' },
    { custName: 'ชูใจ', date: '2026-12-19', status: 'arrived' },
  ]
  it('lists visitors today with no quote', () => {
    expect(visitNoQuoteLine(appts, [{ phone: '082-222-2222', createdDate: today }], today)).toBe('  • 🏪 มาโชว์รูมวันนี้ ยังไม่มีใบเสนอราคา: 1 ราย (วิภา/สมชาย) — ส่งใบตามไปคืนนี้')
  })
  it('null when all have quotes or none came', () => {
    expect(visitNoQuoteLine(appts.slice(2), [], today)).toBeNull()
    expect(visitNoQuoteLine(appts, [{ customerName: 'วิภา', createdDate: today }, { customerName: 'มานี', createdDate: today }], today)).toBeNull()
  })
})
