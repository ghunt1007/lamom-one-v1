// (v1.0.2420) เช้า 1 ม.ค. — ส่งสรุปทั้งปีที่แล้วให้เจ้าของ (LINE + Telegram) ตามหลังรายงาน 09:00
// ใช้สูตรเดียวกับคำถาม LINE "ยอดปีที่แล้ว" (periodStats/periodBriefText) + เดือนที่ขายดีสุด
import { periodStats, periodBriefText } from '../src/utils/monthBrief.js'
import { yearSummary, yearTargetProgress } from '../src/utils/yearSummary.js'
import { isOldYearStock, carYearCE } from '../src/utils/stockYear.js'
import { carOf } from '../src/utils/carLabel.js'

export function isNewYearsDay(today) { return /^\d{4}-01-01$/.test(String(today || '')) }

export function yearReviewText(bookings = [], today) {
  if (!isNewYearsDay(today)) return null
  const s = periodStats({ bookings, today, period: 'year', prev: true })
  if (!s.delivered && !s.booked) return null // ปีที่แล้วยังไม่ได้ใช้ระบบ — ไม่ส่งข้อความว่างๆ
  const y = Number(today.slice(0, 4)) + 543
  const carry = yearSummary(bookings, Number(today.slice(0, 4)) - 1, today).carry
  return [
    `🎆 สวัสดีปีใหม่ ${y} — สรุปทั้งปี ${y - 1}`,
    '─────────────────────',
    periodBriefText(s, { scope: 'ทั้งโชว์รูม', best: true }),
    // (v1.0.2449) ใบจองปีที่แล้วที่ยังไม่ส่งมอบ = งานยกมาปีนี้
    ...(carry.n ? [`📦 ยกมาจากปี ${y - 1}: ใบจองรอส่งมอบ ${carry.n} คัน (${carry.models.slice(0, 3).map(m => `${m.name} ${m.n}`).join(' · ')})`] : []),
    '',
    `📊 ดูเต็มพร้อมกราฟในแอป: เมนู สรุปทั้งปี`,
    `🎯 ตั้งเป้าปี ${y}: เมนู เป้าทั้งปี & งบแถม → กดร่างจากยอดจริงปี ${y - 1} ได้ในคลิกเดียว`,
  ].join('\n')
}

// (v1.0.2433) ธ.ค. — รายงาน 18:00 บอกว่าเหลือกี่วันปิดปี ส่งมอบปีนี้ไปเท่าไหร่ เทียบเป้าทั้งปี (sales_budgets units[12]) ถ้าตั้งไว้
export function yearEndPushLine(bookings = [], budgets = [], today) {
  const t = String(today || '')
  if (t.slice(5, 7) !== '12') return null
  const y = Number(t.slice(0, 4))
  const s = yearSummary(bookings, y, t)
  const left = 31 - Number(t.slice(8, 10))
  const doc = (budgets || []).find(d => d && !d.deleted && Number(d.year) === y)
  const tp = yearTargetProgress(doc, s)
  const head = `🏁 ${left ? `อีก ${left} วันปิดปี ${y + 543}` : `วันสุดท้ายของปี ${y + 543}`}`
  if (tp) return tp.done >= tp.total
    ? `${head}: ส่งมอบแล้ว ${tp.done}/${tp.total} คัน — ถึงเป้าทั้งปีแล้ว 🎉`
    : `${head}: ส่งมอบ ${tp.done}/${tp.total} คัน (${tp.pct}%) — ขาดอีก ${tp.left} คันถึงเป้าทั้งปี`
  if (!s.delivered && !s.booked) return null
  return `${head}: ปีนี้ส่งมอบแล้ว ${s.delivered} คัน${s.hasPrev ? ` (ช่วงเดียวกันปีก่อน ${s.prev.delivered})` : ''}`
}

// (v1.0.2435) 1 ม.ค. — ต่อท้ายข้อความ 09:00 ของเซลส์แต่ละคน: ปีที่แล้วคุณส่งมอบ/จองเท่าไหร่ (ไม่ส่งข้อความเพิ่ม)
const squash = v => String(v || '').toLowerCase().replace(/\s+/g, '')
export function sellerYearLine(bookings = [], name, today) {
  if (!isNewYearsDay(today) || !name) return null
  const y = Number(String(today).slice(0, 4)) - 1
  const s = yearSummary(bookings, y, today)
  const me = s.board.find(r => squash(r.name) === squash(name))
  if (!me || (!me.delivered && !me.booked)) return null
  const rank = me.delivered ? s.board.filter(r => r.delivered > me.delivered).length + 1 : 0
  return `🎆 ปี ${y + 543} คุณส่งมอบ ${me.delivered} คัน · จอง ${me.booked} ใบ${rank && s.board.length > 1 ? ` (ส่งมอบอันดับ ${rank} ของทีม)` : ''} — ขอบคุณที่ช่วยกันมาทั้งปีครับ ปีนี้ลุยต่อ 💪`
}

// (v1.0.2442) 24–31 ธ.ค. — ยังไม่ได้ปิดรอบตรวจนับสต็อกในเดือนนี้ → เตือนในรายงาน 18:00 (บัญชีใช้ปิดงบ)
export function stockCountLine(audits = [], today) {
  const t = String(today || '')
  if (t.slice(5, 7) !== '12' || Number(t.slice(8, 10)) < 24) return null
  const ym = t.slice(0, 7)
  if ((audits || []).some(a => a && !a.deleted && String(a.date || '').startsWith(ym))) return null
  return `📦 ยังไม่ได้ตรวจนับสต็อกสิ้นปี — เมนู ตรวจนับสต็อก เดินเช็กทีละคันแล้วกดปิดรอบก่อน 31/12 (บัญชีใช้ปิดงบ)`
}

// (v1.0.2456) 1–15 ม.ค. — รายงาน 09:00: รถพร้อมขายที่ปีรถเก่ากว่าปีนี้ (ใส่ปีรถในสต็อกแล้วเท่านั้น) · ไม่มี = null
export function oldYearStockLine(vehicles, today) {
  const t = String(today || '')
  if (t.slice(5, 7) !== '01' || Number(t.slice(8, 10)) > 15 || !Array.isArray(vehicles)) return null
  const old = vehicles.filter(v => v && !v.deleted && isOldYearStock(v, t))
  if (!old.length) return null
  const by = {}
  old.forEach(v => { const k = carOf(v) || 'ไม่ระบุรุ่น'; by[k] = (by[k] || 0) + 1 })
  const top = Object.entries(by).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([k, n]) => `${k} ${n}`).join(' · ')
  const yrs = [...new Set(old.map(v => carYearCE(v) + 543))].sort().join('/')
  return `📅 ขึ้นปี ${Number(t.slice(0, 4)) + 543} แล้ว — รถปี ${yrs} ยังพร้อมขาย ${old.length} คัน (${top}) · เร่งระบาย/ตั้งโปรก่อนลูกค้าต่อราคา (พิมพ์ "รถปีเก่า" ดูรายคัน · แอป: สต็อกรถ → 📅 รถปีเก่า)`
}
