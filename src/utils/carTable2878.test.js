// (v1.0.2878) ตารางรถ/ใบจองยาว → อ่านครบทุกแถวโดยไม่ผ่าน AI
import { describe, it, expect } from 'vitest'
import { carTableFromText as T } from './carTable.js'
import { parseDocReply } from './docReader.js'

const rows = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join('\n')
const vin = i => 'LS6A2E0F5NA' + String(100000 + i)
describe('carTableFromText', () => {
  it('ใบแจ้งรถเข้า 90 คัน ครบทุกคัน', () => {
    const r = T('=== ชีต: A ===\nบริษัท ตัวอย่าง\nลำดับ | รุ่น | สี | เลขตัวถัง | ETA | สถานะ\n' + rows(90, i => `${i + 1} | S07 | ขาว | ${vin(i)} | 28/12/2569 | ${i % 2 ? 'ถึงแล้ว' : 'กำลังขนส่ง'}`) + '\nรวม | 90', { fileName: 'รถเข้า.xlsx' })
    expect(r.category).toBe('stock_list')
    const d = parseDocReply(JSON.stringify(r))
    expect(d.cars).toHaveLength(90)
    expect(d.cars[1]).toMatchObject({ model: 'S07', color: 'ขาว', vin: vin(1), eta: '2026-12-28', arrived: true })
    expect(d.cars[0].arrived).toBeFalsy()
  })
  it('รายการจอง / นัดส่งมอบ / ป้ายทะเบียน', () => {
    const b = parseDocReply(JSON.stringify(T('เลขที่ใบจอง,ชื่อลูกค้า,เบอร์โทร,รุ่น,สี,วันที่จอง,สถานะ\n' + rows(130, i => `BK${i},ลูกค้า${i} ทดสอบ,08${String(10000000 + i)},S07,ขาว,01/12/2569,รอรถ`))))
    expect([b.category, b.cars.length, b.cars[0].date]).toEqual(['booking_list', 130, '2026-12-01'])
    const d = parseDocReply(JSON.stringify(T('ชื่อลูกค้า\tรุ่น\tวันนัดส่งมอบ\tเวลา\n' + rows(70, i => `ลูกค้า${i}\tS05\t29/12/2569\t10:00`))))
    expect([d.category, d.cars.length, d.cars[0].date, d.cars[0].time]).toEqual(['delivery_plan', 70, '2026-12-29', '10:00'])
    const p = parseDocReply(JSON.stringify(T('ชื่อลูกค้า,เลขตัวถัง,ทะเบียน,จังหวัด\n' + rows(95, i => `ลูกค้า${i},${vin(i)},1กข ${1000 + i},กรุงเทพมหานคร`))))
    expect([p.category, p.cars.length]).toEqual(['plate_list', 95])
  })
  it('ไม่มั่นใจ = ให้ AI อ่าน', () => {
    expect(T('รุ่น,สี,เลขตัวถัง\n' + rows(10, i => `S07,ขาว,${vin(i)}`))).toBeNull()
    expect(T('ชื่อลูกค้า,เลขใบจอง,สถานะ,ค่าคอม\n' + rows(60, i => `ก${i},BK${i},ส่งมอบ,3000`))).toBeNull()
    expect(T('ชื่อ,เบอร์โทร\n' + rows(60, i => `ก${i},0810000000`))).toBeNull()
    expect(T(rows(60, i => `บรรทัดธรรมดา ${i}`))).toBeNull()
  })
})
