// (v1.0.3338) แฟ้มงานรายคัน: รถที่ส่งมอบแล้วยังขาดอะไรถึงจะปิดงานได้ ใช้ก่อนปิดงบ · รู้จากข้อมูลจริงเท่านั้น
import { isDelivered } from './bookingStatus.js'
import { isCashBooking } from './finance.js'
import { floorIssues, splitFloorPlanDocs } from './floorPlan.js'
import { FIN_PAY_SINCE } from './finPayDoc.js'

const n = v => Number(v) || 0
export const dealDay = b => String(b?.actualDeliveryDate || b?.cutDate || '').slice(0, 10)

/** สิ่งที่ยังขาดของคันนี้ [ข้อความสั้น] ว่าง = ครบ */
export function dealGaps(b, unpaid = null) {
  const cash = isCashBooking(b), out = []
  if (!String(b.vin || '').trim()) out.push('เลขตัวถัง')
  if (!n(b.price)) out.push('ราคารถ')
  if (!n(b.cost)) out.push('ต้นทุนรถ')
  if (!n(b.totalIncome)) out.push('รายได้และค่าคอม')
  if (!cash && !b.financeCo) out.push('ไฟแนนซ์')
  if (!cash && b.financeCo && !n(b.financeAmount)) out.push('ยอดจัด')
  if (b.paymentVerifyStatus === 'รอการเงินยืนยัน') out.push('การเงินยืนยันยอดโอน')
  if (!cash && n(b.financeAmount) && !n(b.finPaidAmount) && dealDay(b) >= FIN_PAY_SINCE) out.push('ไฟแนนซ์โอนค่ารถ')
  if (unpaid?.has(b.id)) out.push('ปิดยอดสินเชื่อสต็อก')
  return out
}

/** รถส่งมอบในเดือน ym → { cars, ok, open: [{ b, day, gaps }], by: [[ขาดอะไร, กี่คัน]] } ขาดมากสุดก่อน */
export function dealJackets(bookings = [], ym, floor = []) {
  const { cfg, units } = splitFloorPlanDocs(floor), unpaid = new Set(floorIssues(units, cfg, bookings, `${ym}-28`).soldOpen.map(x => x.id))
  const rows = bookings.filter(b => b && !b.deleted && !b.rightsOnly && isDelivered(b) && dealDay(b).startsWith(ym)).map(b => ({ b, day: dealDay(b), gaps: dealGaps(b, unpaid) }))
  const open = rows.filter(r => r.gaps.length).sort((a, b) => b.gaps.length - a.gaps.length || a.day.localeCompare(b.day))
  const by = {}
  for (const r of open) for (const g of r.gaps) by[g] = (by[g] || 0) + 1
  return { cars: rows.length, ok: rows.length - open.length, open, by: Object.entries(by).sort((a, b) => b[1] - a[1]) }
}

/** (v1.0.3398) สุ่มแฟ้มมาเปิดเทียบเอกสารจริง ตามที่ผู้จัดการดีลเลอร์ต่างประเทศทำประจำ · คนขายเดาไม่ได้ว่าคันไหน
 *  ทั้งเดือนได้ชุดเดิม คันที่ตรวจแล้วอยู่ก่อน และพยายามไม่ให้ซ้ำคนขาย */
export function pickFiles(bookings = [], ym, count = 3) {
  const hash = t => { let h = 2166136261; for (const c of String(t)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0 }
  const cars = bookings.filter(b => b && !b.deleted && !b.rightsOnly && isDelivered(b) && dealDay(b).startsWith(ym)).sort((a, b) => hash(ym + a.id) - hash(ym + b.id))
  const out = cars.filter(b => b.fileCheck?.at), left = cars.filter(b => !b.fileCheck?.at)
  while (out.length < count && left.length) {
    const i = Math.max(0, left.findIndex(b => !out.some(o => o.salesName === b.salesName)))
    out.push(...left.splice(i, 1))
  }
  return out
}
