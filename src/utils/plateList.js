// (v1.0.1104) ติดตามป้ายทะเบียนจาก "ใบจอง" โดยตรง (แหล่งข้อมูลเดียวกับ Sheet) — ไม่มีรายการป้ายแดงสมมติอีกต่อไป
// ฟังก์ชันล้วน ทดสอบได้
const DAY = 86400e3
const dnum = d => /^\d{4}-\d{2}-\d{2}/.test(d || '') ? Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10)) / DAY : null
// (v1.0.3358) กรมการขนส่งทางบก: ป้ายแดงใช้ได้ไม่เกิน 30 วันนับจากวันรับรถ เกินแล้วปรับไม่เกิน 10,000 บาท (เดิมตั้งไว้ 45)
export const PLATE_LATE_DAYS = 30
export const deliveredOn = b => String(b?.actualDeliveryDate || b?.cutDate || b?.deliveryDate || '').slice(0, 10)
const isDelivered = b => b && !b.deleted && (b.status === 'ส่งมอบแล้ว' || b.status === 'delivered')
const clean = v => String(v || '').trim()
const has = v => /^\d{4}-\d{2}-\d{2}/.test(String(v || ''))
// ช่อง "รับป้ายขาว" (Y) ในใบจองและ Sheet คือเรื่องเดียวกัน
const given = b => has(b.plateGivenDate) || /^(?:y|yes|ใช่|✓|✅|true)/i.test(clean(b.whitePlateReceived)) || has(b.whitePlateReceived)
/** (v1.0.3358) ได้ป้ายขาวแล้วยังเหลืออะไร: ส่งป้ายให้ลูกค้า · รับป้ายแดงคืน · คืนมัดจำป้าย
 *  คันที่ส่งมอบก่อน ธ.ค. 2569 และไม่มีวันที่ลงป้าย เตือนเฉพาะเรื่องมัดจำ เพราะไม่รู้ว่าทำไปแล้วหรือยัง */
export const PLATE_SINCE = '2026-12-01'
export const PLATE_STEPS = { given: 'ส่งป้ายขาวให้ลูกค้า', red: 'รับป้ายแดงคืน', deposit: 'คืนมัดจำป้ายแดง' }
export const plateDeposit = b => Number(b?.sale?.redPlateDeposit) || 0
export function plateLeft(b) {
  if (!clean(b?.whitePlate)) return []
  const known = has(b.whitePlateDate) || has(b.redReturnedDate) || given(b) || deliveredOn(b) >= PLATE_SINCE
  return [known && !given(b) && 'given', known && clean(b.redPlate) && !has(b.redReturnedDate) && 'red', plateDeposit(b) > 0 && !has(b.redDepositBackDate) && 'deposit'].filter(Boolean)
}
const plateKey = v => clean(v).replace(/[\s-]/g, '')

/** แถวรถที่ส่งมอบแล้วในช่วง days วัน: { b, age, red, white, late, dupRed } เรียงคันที่รอนานสุดขึ้นก่อน */
export function plateRows(bookings = [], { today, days = 180 } = {}) {
  const t0 = dnum(today)
  const rows = bookings.filter(isDelivered).map(b => {
    const d = dnum(deliveredOn(b))
    return { b, left: plateLeft(b), age: d == null || t0 == null ? null : t0 - d, red: clean(b.redPlate), white: clean(b.whitePlate) }
  }).filter(r => r.age != null && r.age >= 0 && r.age <= days)
  // ป้ายแดงแผ่นเดียวกันที่ยังใช้อยู่กับรถมากกว่า 1 คัน (ยังไม่ได้ป้ายขาว)
  const use = {}
  rows.forEach(r => { if (r.red && !r.white) { const k = plateKey(r.red); use[k] = (use[k] || 0) + 1 } })
  rows.forEach(r => { r.late = !r.white && r.age > PLATE_LATE_DAYS; r.dupRed = !!(r.red && !r.white && use[plateKey(r.red)] > 1) })
  return rows.sort((x, y) => (!!x.white - !!y.white) || y.age - x.age)
}

export function plateSummary(rows = []) {
  const pending = rows.filter(r => !r.white)
  return {
    pending: pending.length,
    late: pending.filter(r => r.late).length,
    done: rows.length - pending.length,
    left: rows.filter(r => r.left.length).length,
    owe: rows.filter(r => r.left.includes('deposit')).reduce((a, r) => a + plateDeposit(r.b), 0),
    redInUse: new Set(pending.filter(r => r.red).map(r => plateKey(r.red))).size,
    dup: pending.filter(r => r.dupRed).length,
    noRed: pending.filter(r => !r.red).length,
  }
}

export function filterPlateRows(rows = [], { view = 'pending', q = '' } = {}) {
  const s = String(q || '').toLowerCase().replace(/\s+/g, '')
  return rows.filter(r => view === 'all' ? true : view === 'done' ? !!r.white : view === 'late' ? r.late : view === 'left' ? r.left.length > 0 : !r.white)
    .filter(r => !s || [r.b.custName, r.b.customerName, r.b.model, r.b.vin, r.red, r.white, r.b.salesName, r.b.bookingNo]
      .some(v => String(v || '').toLowerCase().replace(/\s+/g, '').includes(s)))
}
