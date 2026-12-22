// (v1.0.2570) 09:00 เซลส์: ลูกค้าเลือกวันรับรถจากลิงก์ติดตามรถ ยังไม่ได้ใส่วันส่งมอบ
import { describe, it, expect } from 'vitest'
import { buildMorningSections } from './daily-report.js'

describe('delivery wish in morning list', () => {
  it('lists only ready cars without delivery date', () => {
    const bookings = [
      { id: 'b1', custName: 'วิภา สุขใจ', brand: 'DEEPAL', model: 'S07', salesName: 'สมศรี', status: 'รอส่งมอบ', deliveryDate: '', phone: '0812345678', deliveryWish: { date: '2026-12-24', time: '14:00' } },
      { id: 'b2', custName: 'มานะ', salesName: 'สมศรี', status: 'รอส่งมอบ', deliveryDate: '2026-12-26', deliveryWish: { date: '2026-12-24', time: '10:00' } },
      { id: 'b3', custName: 'ปิติ', salesName: 'สมศรี', status: 'ส่งมอบแล้ว', deliveryWish: { date: '2026-12-20' } },
    ]
    const data = { bookings, customers: [], followups: [], testDrives: [], programs: [], events: [], appointments: [], quotes: [], rivalDocs: [] }
    const secs = buildMorningSections(data, { today: '2026-12-21' })
    const t = secs.map(s => s.text).join('\n')
    expect(t).toContain('📅 ลูกค้าเลือกวันรับรถแล้ว รอคุณโทรยืนยัน: 1 ราย')
    expect(t).toContain('วิภา สุขใจ (DEEPAL S07) · 24/12/2569 14:00 · 📞 0812345678')
    expect(t).not.toContain('มานะ (')
    expect(JSON.stringify(secs.map(s => s.focus))).toContain('โทรยืนยันวันรับรถกับ วิภา สุขใจ')
  })
})

import { customerBrief } from '../src/utils/customerBrief.js'
describe('customer brief tip (v1.0.2582)', () => {
  it('tells chosen delivery date + command', () => {
    const t = customerBrief({ customer: { id: 'c1', firstName: 'วิภา', stage: 'booking' }, booking: { custName: 'คุณวิภา สุขใจ', status: 'รอส่งมอบ', bookingDate: '2026-12-01', deliveryWish: { date: '2026-12-24', time: '14:00' } }, today: '2026-12-21' })
    const s = typeof t === 'string' ? t : JSON.stringify(t)
    expect(s).toContain('ลูกค้าเลือกรับรถ 24/12/2569 14:00'); expect(s).toContain('ตกลงวันรับรถ วิภา')
  })
})

describe('track questions in morning list (v1.0.2608)', () => {
  it('lists recent questions for the seller', () => {
    const now = new Date().toISOString()
    const bookings = [
      { id: 'b1', custName: 'วิภา สุขใจ', salesName: 'สมศรี', status: 'รอรถ', phone: '0812345678', trackAsk: { text: 'รถจะมาเมื่อไหร่', at: now } },
      { id: 'b2', custName: 'มานะ', salesName: 'สมศรี', status: 'รอรถ', trackAsk: { text: 'เก่า', at: '2026-01-01T00:00:00Z' } },
    ]
    const secs = buildMorningSections({ bookings, customers: [], followups: [], testDrives: [], programs: [], events: [], appointments: [], quotes: [], rivalDocs: [] }, { today: new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10) })
    const t = secs.map(s => s.text).join('\n')
    expect(t).toContain('❓ ลูกค้าที่จองแล้วถามมา (หน้าติดตามรถ): 1 ราย')
    expect(t).toContain('วิภา สุขใจ · "รถจะมาเมื่อไหร่" · 📞 0812345678')
    expect(t).not.toContain('"เก่า"')
    expect(JSON.stringify(secs.map(s => s.focus))).toContain('ตอบคำถาม วิภา สุขใจ')
  })
})
