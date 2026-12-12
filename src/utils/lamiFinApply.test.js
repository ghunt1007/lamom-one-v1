import { describe, it, expect } from 'vitest'
import { parseLamiCommand, commandHref, finApplyPrefill } from './lamiCommands.js'

const vs = [
  { brand: 'DEEPAL', model: 'S07', variant: 'Max', price: 1399000 },
  { brand: 'DEEPAL', model: 'S07', variant: 'Pro', price: 1299000 },
]
const cs = [{ id: 'C1', firstName: 'วิภา', lastName: 'ทดสอบ', phone: '0800000001', interestedModel: 'S07', occupation: 'พนักงานบริษัท' }]

describe('LAMI ยื่นไฟแนนซ์ (v1.0.2100)', () => {
  it('ยื่นไฟแนนซ์ วิภา กสิกร ดาวน์ 20% 60 งวด → การ์ดเปิดฟอร์ม', () => {
    const [c] = parseLamiCommand('ยื่นไฟแนนซ์ วิภา กสิกร ดาวน์ 20% 60 งวด', cs, '2026-12-12')
    expect(c).toMatchObject({ kind: 'finapply', bank: 'กสิกร', downPct: 20, months: 60 })
    expect(commandHref(c)).toBe('/finance/application')
  })
  it('คำถามไม่ใช่คำสั่ง', () => {
    expect(parseLamiCommand('ยื่นไฟแนนซ์ วิภา ต้องใช้อะไร', cs, '2026-12-12').some(c => c.kind === 'finapply')).toBe(false)
  })
  it('prefill ราคาจากรุ่นที่สนใจ + ดาวน์เป็นบาท', () => {
    const p = finApplyPrefill({ customer: cs[0], bank: 'กสิกร', downPct: 20, months: 60 }, vs)
    expect(p).toMatchObject({ customerId: 'C1', custName: 'วิภา ทดสอบ', phone: '0800000001', occupation: 'พนักงานบริษัท', vehicle: 'DEEPAL S07 Pro', vehiclePrice: 1299000, downPayment: 259800, downPct: 20, tenure: 60, bank: 'กสิกร' })
  })
  it('ไม่รู้รุ่น → ไม่เดาราคา', () => {
    const p = finApplyPrefill({ customer: { id: 'C2', firstName: 'สมชาย' } }, vs)
    expect(p).toMatchObject({ custName: 'สมชาย', vehicle: '', vehiclePrice: '', downPayment: '' })
    expect(p.tenure).toBeUndefined()
  })
})
