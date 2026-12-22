// (v1.0.2784) โยนไฟล์ "DATA Booking" (Google Sheet ใบจองทั้งร้าน) เข้าหน้าโยนเอกสาร/LINE
// → ไม่ส่งให้ AI (มีชื่อ เบอร์ เลขบัตรลูกค้าทั้งร้าน และ AI อ่านไม่ครบอยู่แล้ว) แต่พาไป "ซิงก์ Sheet" ที่เทียบทุกแถวให้ตรง
import { SHEET_FILE_COLUMNS } from './sheetColumns.js'

const norm = s => String(s || '').replace(/[\s\u200b\u00a0]+/g, '')
const HEADS = [...new Set(SHEET_FILE_COLUMNS.map(c => norm(c.h)).filter(h => h.length >= 3))]
const NEED = 15

/** text = ข้อความจาก Excel (หัวตารางอยู่ต้นชีต) → true เมื่อเป็นไฟล์ Sheet ใบจองของร้าน */
export function isBookingSheetText(text) {
  const t = String(text || '')
  // หัวตารางอาจอยู่ชีตหลังๆ → ดูเฉพาะช่วงรอบคำว่า "เลขใบจอง"
  for (let i = t.indexOf('เลขใบจอง'), n = 0; i >= 0 && n < 5; i = t.indexOf('เลขใบจอง', i + 8), n++) {
    const near = norm(t.slice(Math.max(0, i - 1500), i + 3000))
    if (HEADS.filter(h => near.includes(h)).length >= NEED) return true
  }
  return false
}

export const BOOKING_SHEET_LINE = '🔄 นี่คือไฟล์ Sheet ใบจองของทั้งร้าน — ไม่ได้ส่งให้ AI อ่าน (มีข้อมูลลูกค้าทุกคน)\nให้เปิดแอป > ใบจอง > 🔄 ซิงก์ Sheet ระบบเทียบให้ครบทุกแถวแล้วค่อยกดยืนยันครับ'
