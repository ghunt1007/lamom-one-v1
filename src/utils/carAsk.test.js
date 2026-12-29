import { it, expect } from 'vitest'
import { pushCarText, carAsk, carVinText, waitCarText, batteryText } from './carAsk.js'
it('คำถามเรื่องรถ', () => {
  expect(carAsk('รถเลขตัวถังลงท้าย 0001 อยู่ไหน')).toEqual({ kind: 'carvin', vin: '0001' })
  expect(carAsk('มีลูกค้ารอคิวรถกี่คน')).toEqual({ kind: 'waitcar' }); expect(carAsk('แบตรถคันไหนควรเช็ก')).toEqual({ kind: 'battery' })
  for (const q of ['VIN 000123 ของใคร', 'ใครรอคิวล้างรถบ้าง', 'แบตรถ S05 กี่ kWh', 'คิวรถทดลองขับวันนี้มีใครบ้าง']) expect(carAsk(q), q).toBeNull()
})
it('คำตอบ', () => {
  const cars = [{ vin: 'LVT0001', brand: 'DEEPAL', model: 'S05', color: 'ขาว', status: 'available', location: 'โชว์รูม' }]
  expect(carVinText(cars, '0001')).toContain('S05 ขาว · 🟢 ว่างพร้อมขาย · 📍 โชว์รูม'); expect(carVinText(cars, '99')).toContain('ไม่พบ')
  expect(waitCarText([{ customer: 'มานี', model: 'DEEPAL S05', status: 'active', expiry: '2027-01-01' }, { customer: 'เก่า', status: 'active', expiry: '2026-01-01' }], cars, '2026-12-29')).toBe('📋 รอคิวรถ 1 คน\n1. มานี · DEEPAL S05 · 🟢 มีรถว่างแล้ว 1 คัน')
  expect(batteryText([{ plate: 'กก1', model: 'S07', health: 72, checkDate: '2026-12-01' }, { plate: 'กก2', health: 95, checkDate: '2026-12-01' }], [], '2026-12-29')).toBe('🔋 แบตที่ควรดู\n• กก1 S07 · 72% พอใช้')
})
it('รุ่นที่ควรดัน', () => {
  expect(carAsk('รุ่นไหนควรดันขาย')).toEqual({ kind: 'pushcar' })
  const cars = [{ model: 'S05', status: 'available', arrivedAt: '2026-12-20' }, { model: 'L07', status: 'available', arrivedAt: '2026-09-20' }], bs = [1, 2, 3].map(() => ({ model: 'S05', status: 'รอรถ', bookingDate: '2026-12-10' }))
  expect(pushCarText(cars, bs, '2026-12-29')).toBe('📣 รุ่นที่ควรดันขายตอนนี้\n1. L07 ว่าง 1 คัน · ค้างนานสุด 100 วัน · 90 วันจอง 0 ใบ')
})
