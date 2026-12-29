import { describe, it, expect } from 'vitest'
import { serviceVisitsForSales, serviceVisitLine, serviceVisitTip } from './serviceVisitSales.js'
import { buildMorningSections } from '../../workers/daily-report.js'

const today = '2026-12-29'
const bookings = [
  { status: 'ส่งมอบแล้ว', custName: 'นายสมชาย ใจดี', phone: '081-234-5678', salesName: 'เอ', model: 'S07', actualDeliveryDate: '2023-06-01' },
  { status: 'ส่งมอบแล้ว', custName: 'วิภา สวย', phone: '', salesName: 'บี', model: 'L07', actualDeliveryDate: '2026-03-01' },
  { status: 'รอรถ', custName: 'ยังไม่ส่ง', phone: '0899999999', salesName: 'ซี' },
]
const appts = [
  { date: today, time: '10:30', status: 'scheduled', custName: 'สมชาย ใจดี', phone: '+66812345678', model: 'S07', plate: 'กข 1234' },
  { date: '2026-12-30', time: '09:00', status: 'confirmed', custName: 'คุณวิภา สวย' },
  { date: today, status: 'cancelled', custName: 'วิภา สวย' },
  { date: today, status: 'scheduled', custName: 'ยังไม่ส่ง', phone: '0899999999' },
  { date: '2026-12-31', status: 'scheduled', custName: 'สมชาย ใจดี', phone: '0812345678' },
  { date: today, status: 'scheduled', custName: 'คนแปลกหน้า', phone: '0800000000' },
]

describe('serviceVisitsForSales', () => {
  const r = serviceVisitsForSales({ appts, bookings, today })
  it('จับคู่ด้วยเบอร์ (+66) และชื่อ (ตัดคำนำหน้า) เฉพาะคันที่ส่งมอบแล้ว วันนี้/พรุ่งนี้', () => {
    expect(r.map(v => [v.seller, v.when])).toEqual([['เอ', 'today'], ['บี', 'tomorrow']])
  })
  it('ใช้รถครบ 3 ปี → ชวนดูรุ่นใหม่ · ยังใหม่ → ขอแนะนำเพื่อน', () => {
    expect(r[0].years).toBe(3); expect(r[0].upgrade).toBe(true)
    expect(serviceVisitTip(r[0])).toContain('รุ่นใหม่')
    expect(serviceVisitTip(r[1])).toContain('แนะนำเพื่อน')
    expect(serviceVisitLine(r[0])).toBe('สมชาย ใจดี (S07 กข 1234) · เข้าศูนย์วันนี้ 10:30 · ใช้รถมา 3 ปี ชวนดูรุ่นใหม่/ประเมินเทิร์น')
  })
  it('ชื่อซ้ำกันคนละเซลส์ → ไม่เดา', () => {
    const b2 = [...bookings, { status: 'ส่งมอบแล้ว', custName: 'วิภา สวย', salesName: 'ดี', actualDeliveryDate: '2025-01-01' }]
    expect(serviceVisitsForSales({ appts, bookings: b2, today }).map(v => v.seller)).toEqual(['เอ'])
  })
  it('วันที่ผิดรูป → ว่าง', () => { expect(serviceVisitsForSales({ appts, bookings, today: '' })).toEqual([]) })
})

describe('ไลน์ 09:00 ของเซลส์', () => {
  it('มีหมวด 🔧 และอยู่ใน 3 อย่างที่ควรทำก่อน', () => {
    const secs = buildMorningSections({ bookings, customers: [], followups: [], testDrives: [], serviceAppts: appts }, { today })
    const a = secs.find(s => s.name === 'เอ')
    expect(a.text).toContain('🔧 ลูกค้าของคุณเข้าศูนย์: 1 ราย')
    expect(a.focus.join('\n')).toContain('แวะทัก สมชาย ใจดี ที่ศูนย์ 10:30')
    expect(secs.find(s => s.name === 'บี').text).toContain('เข้าศูนย์พรุ่งนี้ 09:00')
  })
})
