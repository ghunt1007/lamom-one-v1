// (v1.0.3311) ความยินยอมรับข่าวสารอยู่ที่แฟ้มลูกค้าที่เดียว (เดิมหน้า PDPA มีทะเบียนแยก กดไม่ยินยอมแล้ว ระบบส่งข้อความยังส่งอยู่) · ไฟล์ล้วน
import { phoneKey } from './marketingOptOut.js'
export const DSR_DAYS = 30
export const DSR_TYPES = ['ขอดูข้อมูล', 'ขอแก้ไขข้อมูล', 'ขอลบข้อมูล', 'ถอนความยินยอม', 'ขอไม่ให้ใช้ทำการตลาด']
const plus = (d, n) => new Date(Date.parse(d) + n * 864e5).toISOString().slice(0, 10)
export const dsrDeadline = received => received ? plus(received, DSR_DAYS) : ''
const day = v => String(v || '').slice(0, 10)
export function dsrRows(requests = [], today = '') {
  return requests.filter(r => r && !r.deleted).map(r => { const due = day(r.deadline) || dsrDeadline(day(r.received)), done = ['done', 'completed', 'rejected'].includes(r.status), left = due ? Math.round((Date.parse(due) - Date.parse(today)) / 864e5) : null; return { ...r, due, done, left, late: !done && left != null && left < 0, soon: !done && left != null && left >= 0 && left <= 7 } })
    .sort((a, b) => a.done - b.done || (a.done ? b.due.localeCompare(a.due) : a.due.localeCompare(b.due)))
}
const nameOf = c => [c.firstName, c.lastName].filter(Boolean).join(' ') || c.name || c.phone || 'ไม่ระบุชื่อ'
/** customers + ทะเบียนเดิม → แถวต่อคน · mismatch = ทะเบียนเดิมบอกไม่รับ (หรือถอนแล้ว) แต่แฟ้มลูกค้ายังส่งได้ */
export function consentBook(customers = [], register = []) {
  const reg = new Map()
  for (const r of register) if (r && !r.deleted && phoneKey(r.phone).length > 8) { const k = phoneKey(r.phone), o = reg.get(k); if (!o || String(r.updatedAt || '') > String(o.updatedAt || '')) reg.set(k, r) }
  const used = new Set()
  const rows = customers.filter(c => c && !c.deleted).map(c => {
    const k = phoneKey(c.phone), r = reg.get(k); if (r) used.add(k)
    const state = ['yes', 'no'].includes(c.marketingConsent) ? c.marketingConsent : ''
    return { id: c.id, name: nameOf(c), phone: c.phone || '', state, at: c.marketingConsentAt || '', by: c.marketingConsentBy || '', lineOut: !!c.lineOptOut, regMarketing: r?.consents?.marketing ?? null, mismatch: !!r && r.consents?.marketing === false && state !== 'no' }
  })
  return { rows, loose: register.filter(r => r && !r.deleted && !used.has(phoneKey(r.phone))) }
}
