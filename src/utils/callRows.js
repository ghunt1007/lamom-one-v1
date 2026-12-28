/** (v1.0.3263) สายทั้งหมดของหน้าบันทึกสาย = call_logs (กรอกหน้านั้น) + comm_logs ประเภทโทร (จากหน้าลูกค้า/คิวโทร/LAMI/ไลน์)
 *  สายที่ผูกลูกค้าและต้องตามต่อถูกเก็บสองที่ (commLogId) → นับครั้งเดียว · logs เห็นเฉพาะลูกค้าที่ตัวเองเปิดดูได้ */
import { toDate } from './format.js'
const iso = v => { const d = toDate(v); return d && !Number.isNaN(d.getTime()) ? d.toISOString() : '' }

export function allCalls(own = [], logs = [], customers = []) {
  const by = new Map((customers || []).map(c => [c.id, c]))
  const mine = (own || []).filter(c => c && !c.deleted), linked = new Set(mine.map(c => c.commLogId).filter(Boolean))
  const rest = (logs || []).filter(l => l && !l.deleted && l.type === 'call' && by.has(l.customerId) && !linked.has(l.id)).map(l => {
    const c = by.get(l.customerId)
    return {
      id: l.id, _comm: true, customerId: l.customerId, type: /^📥/.test(l.note || '') ? 'inbound' : 'outbound', topic: 'sales', duration: 0,
      caller: [c.firstName, c.lastName].filter(Boolean).join(' ') || 'ลูกค้า', phone: c.phone || '', staff: l.createdBy || '', time: iso(l.createdAt), note: l.note || '',
    }
  })
  return [...mine, ...rest].sort((a, b) => String(b.time || '').localeCompare(String(a.time || '')))
}

/** (v1.0.3289) สายที่ต้องตามต่อ = มีนัดโทร (ลูกค้าในระบบ) หรืองาน (คนที่ยังไม่มีในระบบ) คู่กันเสมอ จะได้ขึ้นในงานวันนี้และแจ้งเตือนไลน์
 *  ปิดที่ไหนก็ถือว่าตามแล้ว · linked = นัดและงานทั้งหมดที่อ่านมา */
export function followedElsewhere(calls = [], linked = []) {
  const closed = new Set(linked.filter(x => ['done', 'skipped', 'cancelled'].includes(x.status)).map(x => x.id))
  return calls.map(c => c.followUp && !c.followed && c.followId && closed.has(c.followId) ? { ...c, followed: true } : c)
}
export const needsFollow = c => !!c && !c.followed && (!!c.followUp || c.type === 'missed')
