// (v1.0.2420) เช้า 1 ม.ค. — ส่งสรุปทั้งปีที่แล้วให้เจ้าของ (LINE + Telegram) ตามหลังรายงาน 09:00
// ใช้สูตรเดียวกับคำถาม LINE "ยอดปีที่แล้ว" (periodStats/periodBriefText) + เดือนที่ขายดีสุด
import { periodStats, periodBriefText } from '../src/utils/monthBrief.js'

export function isNewYearsDay(today) { return /^\d{4}-01-01$/.test(String(today || '')) }

export function yearReviewText(bookings = [], today) {
  if (!isNewYearsDay(today)) return null
  const s = periodStats({ bookings, today, period: 'year', prev: true })
  if (!s.delivered && !s.booked) return null // ปีที่แล้วยังไม่ได้ใช้ระบบ — ไม่ส่งข้อความว่างๆ
  const y = Number(today.slice(0, 4)) + 543
  return [
    `🎆 สวัสดีปีใหม่ ${y} — สรุปทั้งปี ${y - 1}`,
    '─────────────────────',
    periodBriefText(s, { scope: 'ทั้งโชว์รูม', best: true }),
    '',
    `📊 ดูเต็มพร้อมกราฟในแอป: เมนู สรุปทั้งปี`,
    `🎯 ตั้งเป้าปี ${y}: เมนู เป้าทั้งปี & งบแถม → กดร่างจากยอดจริงปี ${y - 1} ได้ในคลิกเดียว`,
  ].join('\n')
}
