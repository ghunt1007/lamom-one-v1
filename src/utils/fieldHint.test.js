import { describe, it, expect } from 'vitest'
import { pickFields } from './fieldHint.js'

const f = (...l) => l.map(x => ({ label: x.replace(/^=/, ''), empty: !x.startsWith('=') }))
describe('ชี้ช่องที่ยังไม่ได้กรอก', () => {
  it('จับชื่อช่องจากข้อความเตือน', () => {
    expect(pickFields('❗ ใส่เหตุผลที่ตัด', f('หมายเหตุ', 'เหตุผลที่ตัด *'))).toEqual([1])
    expect(pickFields('❗ กรุณากรอกชื่อ', f('=ทะเบียน', 'ชื่อพนักงาน *', 'ชื่อบัญชี'))).toEqual([1])
    expect(pickFields('❗ ใส่วันและเวลานัด', f('วันที่ *', 'เวลานัด *'))).toEqual([0, 1])
    expect(pickFields('❗ กรอกหัวข้อและเนื้อหา', f('หัวข้อ', 'เนื้อหา'))).toEqual([0, 1])
  })
  it('ข้อความรวมชี้ทุกช่องมีดอกจันที่ว่าง และไม่เดาเมื่อไม่แน่ใจ', () => {
    expect(pickFields('กรุณากรอกข้อมูลให้ครบ', f('=ชื่อ *', 'ยอดเงิน *', 'ธนาคาร', 'เหตุผล *'))).toEqual([1, 3])
    expect(pickFields('บันทึกไม่สำเร็จ', f('ชื่อ *'))).toEqual([])
    expect(pickFields('❗ เลือกรถก่อน', f('ราคา *'))).toEqual([])
  })
  it('ช่องที่กรอกผิดชี้ได้แม้ไม่ว่าง', () => expect(pickFields('❗ เบอร์โทรไม่ถูกต้อง', f('=ชื่อ', '=เบอร์โทร'))).toEqual([1]))
})
