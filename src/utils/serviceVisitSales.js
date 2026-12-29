// (v1.0.3329) ลูกค้าเอารถเข้าศูนย์วันนี้/พรุ่งนี้ → บอกเซลส์ที่ขายคันนั้นให้แวะไปทัก
// แนวคิดจากโปรแกรมดีลเลอร์ต่างประเทศ (DriveCentric "Service to Sales", Tekion, CDK) — ลูกค้าที่มาศูนย์คือโอกาสขายที่ดีที่สุด
// (ขอแนะนำเพื่อน · ของแต่ง/ประกัน · ใช้รถมานานชวนดูรุ่นใหม่) แต่ร้านส่วนใหญ่ปล่อยให้ลูกค้ามาแล้วกลับไปเฉยๆ
//
// ใช้ข้อมูลจริงเท่านั้น: นัดเข้าศูนย์ (service_appointments) จับคู่กับใบจองที่ส่งมอบแล้ว ด้วยเบอร์ (9 หลักท้าย) ก่อน
// ถ้านัดไม่มีเบอร์ ใช้ชื่อที่ตรงกันพอดีและมีคนเดียว · หาเซลส์ไม่เจอ = ไม่ขึ้น (ไม่เดา) · ฟังก์ชันล้วน ใช้ทั้งแอปและไลน์ 09:00
import { stripTitle } from '../../workers/greetName.js'

const SOLD = ['ส่งมอบแล้ว', 'ตัดตัวเลขรอส่งมอบ']
const SKIP = ['cancelled', 'canceled', 'noshow', 'no_show', 'done', 'completed']
const tel = p => { const d = String(p || '').replace(/\D/g, ''); return d.length >= 9 ? d.slice(-9) : '' }
const nameKey = n => stripTitle(String(n || '')).replace(/\s+/g, '').toLowerCase()
const ymd = v => /^\d{4}-\d{2}-\d{2}/.test(String(v || '')) ? String(v).slice(0, 10) : ''
const addDays = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10)
const yearsBetween = (a, b) => { const [y1, m1, d1] = a.split('-').map(Number), [y2, m2, d2] = b.split('-').map(Number); return y2 - y1 - ((m2 < m1 || (m2 === m1 && d2 < d1)) ? 1 : 0) }

/**
 * @param {{ appts: object[], bookings: object[], today: string, upgradeYears?: number, days?: number }} d
 * @returns {{ seller: string, name: string, date: string, time: string, when: 'today'|'tomorrow', model: string, plate: string, type: string, years: number|null, upgrade: boolean, phone: string, customerId: string|null }[]}
 */
export function serviceVisitsForSales({ appts = [], bookings = [], today, upgradeYears = 3, days = 1 } = {}) {
  if (!ymd(today)) return []
  const last = addDays(today, days)
  const sold = (bookings || []).filter(b => b && !b.deleted && SOLD.includes(b.status) && String(b.salesName || '').trim())
  const byTel = new Map(), byName = new Map(), dupName = new Set()
  const better = (a, b) => (ymd(b.actualDeliveryDate || b.cutDate) > ymd(a.actualDeliveryDate || a.cutDate) ? b : a)
  for (const b of sold) {
    const t = tel(b.phone); if (t) byTel.set(t, byTel.has(t) ? better(byTel.get(t), b) : b)
    const k = nameKey(b.custName); if (!k) continue
    if (byName.has(k) && byName.get(k).salesName !== b.salesName) dupName.add(k)
    byName.set(k, byName.has(k) ? better(byName.get(k), b) : b)
  }
  const seen = new Set(), out = []
  for (const a of appts || []) {
    const date = ymd(a?.date)
    if (!a || a.deleted || !date || date < today || date > last || SKIP.includes(String(a.status || '').toLowerCase())) continue
    const t = tel(a.phone), k = nameKey(a.custName)
    const b = (t && byTel.get(t)) || (!t && k && !dupName.has(k) ? byName.get(k) : null)
    if (!b) continue
    const id = (t || k) + date
    if (seen.has(id)) continue
    seen.add(id)
    const got = ymd(b.actualDeliveryDate || b.cutDate)
    const years = got && got <= today ? yearsBetween(got, today) : null
    out.push({
      seller: String(b.salesName).trim(), name: stripTitle(a.custName || b.custName || '') || 'ลูกค้า', date, time: /^\d{2}:\d{2}/.test(a.time || '') ? String(a.time).slice(0, 5) : '',
      when: date === today ? 'today' : 'tomorrow', model: String(a.model || b.model || '').trim(), plate: String(a.plate || '').trim(), type: String(a.type || '').trim(),
      years, upgrade: years != null && years >= upgradeYears, phone: a.phone || b.phone || '', customerId: a.customerId || b.customerId || null,
    })
  }
  return out.sort((x, y) => x.date.localeCompare(y.date) || (x.time || '99').localeCompare(y.time || '99'))
}

/** สิ่งที่ควรคุยตอนแวะทัก — จากข้อมูลจริงของคันนั้น */
export function serviceVisitTip(v) {
  if (v.upgrade) return `ใช้รถมา ${v.years} ปี ชวนดูรุ่นใหม่/ประเมินเทิร์น`
  return 'ทักทาย ถามความพอใจ ขอแนะนำเพื่อน'
}

/** บรรทัดเดียวต่อคน สำหรับไลน์ 09:00 และหน้า "งานของฉันวันนี้" */
export function serviceVisitLine(v) {
  const when = v.when === 'today' ? `วันนี้${v.time ? ` ${v.time}` : ''}` : `พรุ่งนี้${v.time ? ` ${v.time}` : ''}`
  return `${v.name}${v.model ? ` (${v.model}${v.plate ? ` ${v.plate}` : ''})` : ''} · เข้าศูนย์${when} · ${serviceVisitTip(v)}`
}
