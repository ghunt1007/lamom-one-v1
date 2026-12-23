// เลขใบจองที่ระบบออกให้เอง (ตอนยังไม่มีเลขจากไฟล์ DATA Booking): SK + ปีเดือนวัน (yyMMdd ตามเวลาไทย) + เลขสุ่ม 3 หลัก
// เดิมเขียนซ้ำ 3 ที่ และใช้วันที่ UTC — สร้างก่อน 07:00 น. ได้วันที่ของเมื่อวาน
import { todayBangkok } from './format.js'

// (v1.0.2771) taken = เลขที่ใช้ไปแล้ว — สุ่มชนกันในวันเดียวได้ (900 เลข/วัน) → ข้ามไปเลขว่างถัดไป
export function newBookingNo(today = todayBangkok(), rand = Math.random, taken = []) {
  const head = 'SK' + today.slice(2).replace(/-/g, ''), used = new Set(taken)
  const start = Math.floor(rand() * 900)
  for (let i = 0; i < 900; i++) { const no = head + String((start + i) % 900 + 100); if (!used.has(no)) return no }
  return head + String(start + 1000)
}
