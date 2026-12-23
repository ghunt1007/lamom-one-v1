import { describe, it, expect } from 'vitest'
import { carMatchLine } from './carMatch.js'
import { custAsk, custAskLine } from './custAsk.js'
import { salesAlias as R } from './salesPhrase.js'

const v = (color, status = 'available', model = 'S07', vin = '') => ({ brand: 'DEEPAL', model, color, status, vin })
describe('v1.0.2948 หารถให้ลูกค้า', () => {
  const c = { interestedModel: 'DEEPAL S07 (2026)', interestedColor: 'ขาว' }
  it('สีที่อยากได้ขึ้นก่อน แล้วบอกสีอื่น', () => {
    const t = carMatchLine({ c, data: { vehicles: [v('ขาว'), v('เทา', 'transit'), v('ดำ', 'sold')] } })
    expect(t).toContain('สีขาว: พร้อมส่ง 1 คัน')
    expect(t).toContain('เทา กำลังมา 1 คัน')
    expect(t).not.toContain('ดำ')
  })
  it('คันที่มีคนจองรอแล้ว ไม่นับว่าว่าง', () => {
    const t = carMatchLine({ c, data: { vehicles: [v('ขาว')], bookings: [{ id: 'b', brand: 'DEEPAL', model: 'S07', colorOut: 'ขาว', status: 'จองแล้ว' }] } })
    expect(t).toMatch(/ยังไม่มีรถว่าง/)
  })
  it('จับคู่แล้ว · ไม่รู้รุ่น · ไม่มีรถ', () => {
    expect(carMatchLine({ c, b: { status: 'รอส่งมอบ', vin: 'LS1' } })).toContain('LS1')
    expect(carMatchLine({ c: {} })).toContain('ยังไม่รู้ว่าลูกค้าสนใจรุ่นไหน')
    expect(carMatchLine({ c })).toContain('ต้องสั่งเพิ่ม')
  })
  it('เข้าใจคำถาม', () => {
    for (const q of ['หารถให้วิภา', 'วิภามีรถพร้อมส่งไหม', 'รถของวิภาพร้อมส่งไหม', 'มีรถตรงกับวิภาไหม']) expect(custAsk(q), q).toEqual({ who: 'วิภา', topic: 'match' })
    for (const q of ['หารถให้ลูกค้าหน่อย', 'S05 มีรถพร้อมส่งไหม', 'วันนี้มีรถพร้อมส่งไหม']) expect(custAsk(q)?.topic, q).not.toBe('match')
  })
})
describe('v1.0.2948 ถามเรื่องลูกค้ารายคน', () => {
  it('บัตรหมดอายุ', () => {
    expect(custAsk('วิภาบัตรหมดอายุเมื่อไหร่')).toEqual({ who: 'วิภา', topic: 'idexp' })
    expect(custAskLine('idexp', { c: { idExpiry: '2026-12-01' }, today: '2026-12-24' })).toContain('หมดอายุแล้ว')
    expect(custAskLine('idexp', { c: { idExpiry: '2030-01-31' }, today: '2026-12-24' })).toContain('ใช้ได้ถึง 31/01/2573')
  })
  it('ราคาที่จอง', () => {
    expect(custAsk('วิภาซื้อไปราคาเท่าไหร่')?.topic).toBe('price')
    expect(custAskLine('price', { b: { price: '1,000,000', sale: { discount: 20000 } } })).toContain('฿1,000,000 · ส่วนลด ฿20,000')
    expect(custAskLine('price', {})).toContain('ยังไม่มีใบจอง')
  })
  it('คำพูดสั้น', () => {
    expect(R('S05 max ขาว มีรถไหม')).toBe('S05 max สีขาวมีไหม')
    expect(R('วิภาส่งสลิปเงินเดือนมา')).toBe('วิภาส่งสลิปเงินเดือนมาแล้ว')
    expect(R('ลูกค้าบอกรอโปรเดือนหน้า')).toBe('ลูกค้าบอกรอโปรเดือนหน้า ตอบยังไง')
    expect(R('เล่มทะเบียนของวิภา')).toBe('วิภาส่งเอกสารอะไรมาบ้าง')
    expect(R('เอกสารไหนยังไม่รู้ว่าเป็นของใคร')).toBe('เอกสารที่ยังไม่รู้เจ้าของ')
  })
})
