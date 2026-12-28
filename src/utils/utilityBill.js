// (v1.0.3293) ค่าไฟ น้ำ เน็ต รายเดือน · เดิมเก็บแค่ชื่อเดือนไม่มีปี ปีใหม่กรอก "ม.ค." จะทับของปีก่อนทันที
import { ymdBangkok } from './format.js'
const MONTHS = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.']
const n = v => Number(v) || 0

/** เดือนแบบ YYYY-MM · ของเก่าที่มีแค่ชื่อเดือน ใช้ปีที่บันทึก (เดือนที่เลยวันบันทึกไปแล้ว = ปีก่อนหน้า) */
export function billMonth(r) {
  if (/^\d{4}-\d{2}$/.test(r?.month || '')) return r.month
  const i = MONTHS.indexOf(r?.month), made = ymdBangkok(r?.createdAt)
  if (i < 0 || !made) return ''
  const y = Number(made.slice(0, 4)) - (i + 1 > Number(made.slice(5, 7)) ? 1 : 0)
  return `${y}-${String(i + 1).padStart(2, '0')}`
}
export const billTotal = r => n(r.elec) + n(r.water) + n(r.net)
export const monthName = ym => ym ? `${MONTHS[Number(ym.slice(5)) - 1]} ${Number(ym.slice(0, 4)) + 543}` : '-'
/** เทียบกับเดือนก่อนหน้า (ไม่มีข้อมูลเดือนก่อน = null) */
export function change(rows, ym, k = 'elec') {
  const [y, m] = ym.split('-').map(Number), prev = m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`
  const a = rows.find(r => billMonth(r) === ym), b = rows.find(r => billMonth(r) === prev)
  return a && b && n(b[k]) > 0 ? Math.round((n(a[k]) - n(b[k])) / n(b[k]) * 100) : null
}
