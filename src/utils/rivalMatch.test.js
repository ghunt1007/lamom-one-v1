import { describe, it, expect } from 'vitest'
import { VEHICLES } from '../data/vehicleList.js'
import { rivalsOf, compareCars, pitchText, isOurs, kwh } from './rivalMatch.js'
describe('เทียบคู่แข่งจากแคตตาล็อก (v1.0.3266)', () => {
  const s07 = VEHICLES.find(v => /deepal/i.test(v.brand) && /^S07/.test(v.model))
  it('คู่แข่งต้องไม่ใช่รถเรา ประเภทเดียวกัน ราคา ±30% รุ่นไม่ซ้ำ', () => {
    const r = rivalsOf(s07, VEHICLES)
    expect(r.length).toBeGreaterThan(0)
    for (const v of r) { expect(isOurs(v)).toBe(false); expect(v.bodyType).toBe(s07.bodyType); expect(Math.abs(v.price - s07.price) / s07.price).toBeLessThanOrEqual(0.3) }
    expect(new Set(r.map(v => v.brand + v.model)).size).toBe(r.length)
  })
  it('ไม่มีข้อมูลหรือคนละระบบ = ไม่ตัดสิน', () => {
    const a = { brand: 'DEEPAL', model: 'A', fuel: 'BEV', price: 900000, range: 500, battery: '60 kWh', power: 200 }
    const b = { brand: 'X', model: 'B', fuel: 'Petrol', price: 1000000, range: 900, power: 0 }
    const c = compareCars(a, b), w = Object.fromEntries(c.rows.map(r => [r.key, r.win]))
    expect(w).toMatchObject({ price: 'a', range: '', power: '' })
    expect(c.ahead).toEqual(['ถูกกว่า ฿100,000'])
    expect(pitchText(a, b)).not.toContain('วิ่งไกล')
  })
  it('อ่านความจุแบตจากข้อความ', () => { expect(kwh({ battery: '60.48 kWh Blade LFP' })).toBe(60.48); expect(kwh({ battery: '' })).toBe(null) })
})
