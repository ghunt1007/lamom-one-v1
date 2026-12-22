import { describe, it, expect } from 'vitest'
import { cleanPlateRows, plateListCheck, plateListLines, plateSellerNotice, samePlate, ownCarPlateRows, looksPlate } from './plateDoc.js'
import { parseDocReply, defaultSavePlan } from './docReader.js'

const V = 'LRZTEST0000000001'
const bks = [
  { id: 'a', bookingNo: 'SK1', custName: 'สมชาย ใจดี', vin: V, status: 'ส่งมอบแล้ว', salesName: 'เอ', phone: '0800000001' },
  { id: 'b', bookingNo: 'SK2', custName: 'สมหญิง ดีใจ', status: 'ส่งมอบแล้ว', whitePlate: '2กก 22', salesName: 'บี' },
  { id: 'c', bookingNo: 'SK3', custName: 'ซ้ำ ชื่อ', status: 'ส่งมอบแล้ว' }, { id: 'd', bookingNo: 'SK4', custName: 'ซ้ำ ชื่อ', status: 'ส่งมอบแล้ว' },
  { id: 'e', bookingNo: 'SK5', custName: 'ถอน ไปแล้ว', status: 'ถอนจอง' },
]
describe('ป้ายทะเบียนที่มาแล้ว', () => {
  it('จับคู่ด้วยเลขใบจอง / ท้ายเลขตัวถัง / ชื่อ และไม่ทับค่าที่มี', () => {
    const rows = cleanPlateRows([
      { vin: '00000001', plate: '1กข 1234', province: 'กรุงเทพมหานคร' }, { custName: 'น.ส. สมหญิง ดีใจ', plate: '2กก-22' },
      { custName: 'ซ้ำ ชื่อ', plate: '3กก 33' }, { custName: 'ถอน ไปแล้ว', plate: '4กก 44' }, { bookingNo: 'sk-2', plate: '9กก 99' }, { custName: 'ไม่มีป้าย' },
    ])
    const c = plateListCheck(rows, bks)
    expect(c.rows.map(x => x.state)).toEqual(['fill', 'same', 'many', 'missing', 'diff'])
    expect(c.fill[0].b.id).toBe('a')
    expect(c.bySeller).toHaveProperty('เอ')
    expect(plateListLines(c)[0]).toContain('เติมในใบจองได้ 1')
    expect(plateSellerNotice(c.fill).body).toContain('1กข 1234 กรุงเทพมหานคร')
  })
  it('ชื่อตรงแต่เลขตัวถังคนละคัน → ไม่เติม', () => {
    expect(plateListCheck(cleanPlateRows([{ custName: 'สมชาย ใจดี', vin: 'LRZTEST0000000999', plate: '1กข 1' }]), bks).rows[0].state).toBe('missing')
  })
  it('รูปแบบป้าย', () => {
    expect(samePlate('1กข1234', '1กข 1234 นนทบุรี')).toBe(true)
    expect(samePlate('1กข1234', '1กข1235')).toBe(false)
    expect(looksPlate(V)).toBe(false)
    expect(looksPlate('รอป้าย')).toBe(false)
  })
  it('เล่มทะเบียนใบเดียวของรถที่ร้านขาย', () => {
    expect(ownCarPlateRows({ whiteMissing: true, bookingNo: 'SK1', plate: '1กข 1 กรุงเทพ' })).toHaveLength(1)
    expect(ownCarPlateRows({ whiteMissing: false, bookingNo: 'SK1', plate: '1กข 1' })).toEqual([])
  })
  it('parse + แผนบันทึก', () => {
    const r = parseDocReply(JSON.stringify({ category: 'plate_list', title: 'ป้ายมาแล้ว', summary: 'x', cars: [{ custName: 'ก ข', plate: '1กข 1' }, { custName: 'ค' }] }))
    expect(r.cars).toHaveLength(1)
    expect(defaultSavePlan(r)).toMatchObject({ plates: true, knowledge: false })
  })
})
