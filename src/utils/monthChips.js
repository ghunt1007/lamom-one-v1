// (v1.0.2454) ปุ่มกรองเดือนที่สร้างจากข้อมูล — ข้ามปีแล้วไม่ยาวเป็นพรืด
// คืนค่าปุ่มตามลำดับ: "YYYY" (ทั้งปี, เฉพาะเมื่อมีหลายปี) แล้วตามด้วยเดือนของปีที่เลือก (ไม่ได้เลือก = 12 เดือนล่าสุด)
// ค่า "YYYY" ใช้กรองแบบ startsWith ได้เหมือนเดือน ("2026-05-..".startsWith("2026"))
import { monShort } from './monthShort.js'
export function monthChipValues(months = [], selected = 'all') {
  const ms = [...new Set((months || []).map(m => String(m || '').slice(0, 7)).filter(m => /^\d{4}-\d{2}$/.test(m)))].sort().reverse()
  const years = [...new Set(ms.map(m => m.slice(0, 4)))]
  const sel = String(selected || 'all')
  const selY = /^\d{4}/.test(sel) ? sel.slice(0, 4) : ''
  const shown = selY ? ms.filter(m => m.startsWith(selY)) : ms.slice(0, 12)
  return [...(years.length > 1 ? years : []), ...shown]
}
export const monthChipLabel = v => /^\d{4}$/.test(String(v)) ? `ทั้งปี ${+v + 543}` : monShort(v)
