// (v1.0.3360) สิทธิ์บริการที่ลูกค้าถืออยู่: แถมมากับรถหรือซื้อแพ็กเกจหลายครั้ง · เหลือกี่ครั้ง หมดอายุเมื่อไหร่ ใช้กับใบงานไหน
import { samePlate } from './plateDoc.js'
import { phoneKey } from './phoneKey.js'

export const RIGHT_FROM = { gift: '🎁 แถมกับรถ', sold: '🧾 ลูกค้าซื้อ' }
export const usedOf = r => (Array.isArray(r?.used) ? r.used : [])
export const rightLeft = r => Math.max(0, (Number(r?.total) || 0) - usedOf(r).length)
export const rightEnded = (r, today) => !!r?.expires && r.expires < today
export const rightLive = (r, today) => !!r && !r.deleted && rightLeft(r) > 0 && !rightEnded(r, today)
export const usedInJob = (r, jobId) => usedOf(r).some(u => u.jobId === jobId)

/** สิทธิ์ของรถคันนี้: ทะเบียนตรงก่อน · ฝั่งใดไม่มีทะเบียนค่อยดูเบอร์ (คนเดียวมีสองคัน สิทธิ์ไม่ปนกัน) */
export function rightsOf(car, rights = []) {
  const p = phoneKey(car?.phone)
  return rights.filter(r => r && !r.deleted && (r.plate && car?.plate ? samePlate(r.plate, car.plate) : p.length >= 9 && phoneKey(r.phone) === p))
}
/** ใช้ 1 ครั้ง → ค่าที่ต้องบันทึก หรือข้อความว่าทำไมใช้ไม่ได้ */
export function useRight(r, { today, jobId = '', jobNo = '', by = '' }) {
  if (rightLeft(r) <= 0) return { bad: 'สิทธิ์นี้ใช้ครบแล้ว' }
  if (rightEnded(r, today)) return { bad: 'สิทธิ์นี้หมดอายุแล้ว' }
  if (jobId && usedInJob(r, jobId)) return { bad: 'ใบงานนี้ใช้สิทธิ์นี้ไปแล้ว' }
  return { patch: { used: [...usedOf(r), { at: today, jobId, jobNo, by }] } }
}
/** วันหมดอายุ = วันเริ่ม + กี่เดือน (วันที่ 31 ชนเดือนสั้น = วันสุดท้ายของเดือนนั้น) */
export function rightEnds(from, months) {
  const n = Number(months)
  if (!(n > 0) || !/^\d{4}-\d{2}-\d{2}$/.test(from || '')) return ''
  const [y, m, d] = from.split('-').map(Number), last = new Date(Date.UTC(y, m - 1 + n + 1, 0))
  return new Date(Date.UTC(last.getUTCFullYear(), last.getUTCMonth(), Math.min(d, last.getUTCDate()))).toISOString().slice(0, 10)
}
/** สิทธิ์จากการขายแพ็กเกจ · ใช้ครั้งเดียวจบ = ไม่ต้องมีสิทธิ์ค้าง */
export function rightFromPackage(p, who, today) {
  const total = Math.floor(Number(p?.uses) || 1)
  return total > 1 ? { name: p.name, packageId: p.id, from: 'sold', price: Number(p.price) || 0, total, used: [], expires: rightEnds(today, p.months), startAt: today, ...who } : null
}
export function rightStats(rights = [], today, soonDays = 60) {
  const soon = new Date(Date.parse(today) + soonDays * 864e5).toISOString().slice(0, 10), live = rights.filter(r => rightLive(r, today))
  return {
    live: live.length, left: live.reduce((a, r) => a + rightLeft(r), 0),
    soon: live.filter(r => r.expires && r.expires <= soon).sort((a, b) => a.expires.localeCompare(b.expires)),
    lost: rights.filter(r => !r.deleted && rightEnded(r, today) && rightLeft(r) > 0).reduce((a, r) => a + rightLeft(r), 0),
    // เงินที่รับมาแล้วแต่ยังไม่ได้ให้บริการ (เฉพาะที่ลูกค้าซื้อ)
    owed: Math.round(live.filter(r => r.from === 'sold' && r.price > 0).reduce((a, r) => a + r.price / r.total * rightLeft(r), 0)),
  }
}
