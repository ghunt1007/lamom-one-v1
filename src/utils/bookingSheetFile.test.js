import { describe, it, expect } from 'vitest'
import { isBookingSheetText } from './bookingSheetFile.js'
import { SHEET_FILE_COLUMNS } from './sheetColumns.js'
import { sheetsToText } from './docReader.js'
import { docInput } from '../../workers/lineDoc.js'
const heads = SHEET_FILE_COLUMNS.map(c => c.h)
describe('จำไฟล์ Sheet ใบจองของร้านได้โดยไม่ต้องใช้ AI', () => {
  it('หัวตารางครบ = ใช่ แม้มีชีตอื่นนำหน้า', () => {
    expect(isBookingSheetText(sheetsToText([{ name: 'Booking', rows: [heads, ['X']] }], 60000))).toBe(true)
    expect(isBookingSheetText(sheetsToText([{ name: 'สรุป', rows: [['ยอดรวม', 5]] }, { name: 'Booking', rows: [[''], heads] }], 60000))).toBe(true)
  })
  it('ดาวน์โหลดเป็น .csv ส่งเข้า LINE ก็ไม่ถึง AI', async () => {
    const csv = [heads.map(h => `"${h}"`).join(','), heads.map(() => 'x').join(',')].join('\n')
    await expect(docInput({ kind: 'text' }, new TextEncoder().encode(csv))).rejects.toThrow('ซิงก์ Sheet')
  })
  it('รายการอื่นที่มีเลขใบจองแค่ไม่กี่ช่อง = ไม่ใช่', () => {
    expect(isBookingSheetText('เลขใบจอง | ชื่อลูกค้า | รุ่น | ป้ายขาว\nBK1 | ก | S05 | 1กข 1')).toBe(false)
    expect(isBookingSheetText('')).toBe(false)
  })
})
