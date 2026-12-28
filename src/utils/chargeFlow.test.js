import { describe, it, expect } from 'vitest'
import { touOf, normTariff, chargeRow, chargeSum, chargeByUse, inMonth } from './chargeFlow.js'
describe('การชาร์จรถในศูนย์ (v1.0.3268)', () => {
  const T = { peak: 6, offpeak: 3 }
  it('ช่วง TOU: จันทร์ 10 โมง peak · 4 ทุ่ม/เสาร์ offpeak · ไม่รู้เวลาไม่เดา', () => {
    expect(touOf('2026-12-28', '10:00')).toBe('peak')
    expect(touOf('2026-12-28', '22:00')).toBe('offpeak')
    expect(touOf('2026-12-26', '10:00')).toBe('offpeak')
    expect(touOf('2026-12-28', '')).toBe('')
  })
  it('ค่าไฟยังไม่ตั้ง = null · ตั้งช่องเดียวใช้ทั้งวัน', () => {
    expect(normTariff({})).toBeNull()
    expect(normTariff({ peak: 5 })).toEqual({ peak: 5, offpeak: 5 })
  })
  it('ใบจากหน้าจุดชาร์จเดิม (energy + เวลา ISO) กับใบจากหน้ารายได้ รวมกันได้', () => {
    const a = chargeRow({ date: '2026-12-28T20:00:00.000Z', energy: 10, charger: 'A', duration: 30 }, T) // ไทย = 29/12 03:00
    expect(a).toMatchObject({ date: '2026-12-29', time: '03:00', tou: 'offpeak', kwh: 10, cost: 30, station: 'A', mins: 30 })
    const b = chargeRow({ date: '2026-12-28', time: '10:00', kwh: 20, costRate: 5, revenue: 160, useType: 'public' }, T)
    expect(b.cost).toBe(100) // ใช้ค่าไฟตอนที่บันทึก
    const s = chargeSum(inMonth([a, b], '2026-12'))
    expect(s).toMatchObject({ n: 2, kwh: 30, peak: 20, offpeak: 10, revenue: 160, cost: 130, own: 30, net: 30, unknown: 0 })
    expect(chargeByUse([a, b]).map(x => [x.label, x.pct])).toEqual([['ลูกค้าจ่ายเงิน', 67], ['ไม่ได้ระบุ', 33]])
  })
  it('ยังไม่ตั้งค่าไฟ = ไม่เดาต้นทุน', () => {
    const s = chargeSum([chargeRow({ date: '2026-12-28', time: '10:00', kwh: 20, cost: 116 })])
    expect(s).toMatchObject({ cost: 0, unknown: 1 })
  })
})
