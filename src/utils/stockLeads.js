// (v1.0.1423) รถในสต็อก ↔ ลูกค้าที่สนใจรุ่นนั้น — ช่วยระบายรถค้างสต็อก: เห็นทันทีว่าโทรหาใครได้
// เทียบด้วย modelKey เดียวกับหน้าตารางสีรถ (ตัดชื่อยี่ห้อออก "DEEPAL S07" = "S07") · ฟังก์ชันล้วน
import { modelKey } from './orderNeeds.js'

const TEMP_RANK = { hot: 0, warm: 1, cold: 2 }
const ms = v => { const t = v?.toDate ? v.toDate().getTime() : Date.parse(v || ''); return Number.isFinite(t) ? t : 0 }

export const isOpenLead = c => !!c && !c.deleted && !c.isLost && ['lead', 'pp'].includes(c.stage)

export function leadsForCar(vehicle, customers = []) {
  const key = modelKey(vehicle)
  if (!key) return []
  const color = String(vehicle?.color || '').trim().toLowerCase()
  return (customers || []).filter(c => isOpenLead(c) && modelKey({ model: c.interestedModel }) === key)
    .map(c => ({ c, colorHit: !!color && !!c.interestedColor && String(c.interestedColor).trim().toLowerCase() === color }))
    .sort((a, b) => Number(b.colorHit) - Number(a.colorHit) || (TEMP_RANK[a.c.temperature] ?? 3) - (TEMP_RANK[b.c.temperature] ?? 3)
      || Math.max(ms(b.c.lastContactAt), ms(b.c.createdAt)) - Math.max(ms(a.c.lastContactAt), ms(a.c.createdAt)))
}

// นับต่อรุ่น ครั้งเดียว (หน้าสต็อกมีรถหลายคันรุ่นเดียวกัน)
export function leadCountByModel(customers = []) {
  const m = new Map()
  for (const c of customers || []) {
    if (!isOpenLead(c)) continue
    const k = modelKey({ model: c.interestedModel })
    if (k) m.set(k, (m.get(k) || 0) + 1)
  }
  return m
}

// (v1.0.1799) 🚗 รถเข้าใหม่ (days วันล่าสุด) ที่ลูกค้าของเซลส์คนนี้สนใจรุ่นนั้น — ข้อความ LINE 09:00 รายคน "โทรบอกลูกค้าได้เลย"
export function newArrivalLeadLine(vehicles = [], customers = [], seller = '', today = '', { days = 3, max = 4, names = 3 } = {}) {
  const norm = s => String(s || '').replace(/\s+/g, '').toLowerCase()
  const me = norm(seller)
  if (!me || !today) return ''
  const t0 = Date.parse(today + 'T00:00:00Z')
  const fresh = (vehicles || []).filter(v => v && !v.deleted && (!v.status || v.status === 'available') && v.arrivedAt && (t0 - Date.parse(String(v.arrivedAt).slice(0, 10) + 'T00:00:00Z')) <= days * 864e5 && (t0 - Date.parse(String(v.arrivedAt).slice(0, 10) + 'T00:00:00Z')) >= 0)
  if (!fresh.length) return ''
  const mine = (customers || []).filter(c => isOpenLead(c) && norm(c.assignedTo) === me)
  const byModel = new Map()
  for (const v of fresh) { const k = modelKey(v); if (k) { const e = byModel.get(k) || { label: String(v.model || k).trim(), n: 0 }; e.n++; byModel.set(k, e) } }
  const parts = []
  for (const [k, e] of byModel) {
    const leads = mine.filter(c => modelKey({ model: c.interestedModel }) === k)
      .sort((a, b) => (TEMP_RANK[a.temperature] ?? 3) - (TEMP_RANK[b.temperature] ?? 3))
    if (!leads.length) continue
    const nm = c => `${String(c.firstName || 'ลูกค้า').trim()}${c.temperature === 'hot' ? '🔥' : ''}`
    parts.push(`${e.label} (เข้า ${e.n} คัน) → ${leads.slice(0, names).map(nm).join(', ')}${leads.length > names ? ` +${leads.length - names}` : ''}`)
  }
  if (!parts.length) return ''
  return `🚗 รถเข้าใหม่ที่ลูกค้าคุณสนใจ: ${parts.slice(0, max).join(' · ')} — โทรบอกลูกค้าได้เลย`
}

// (v1.0.1800) แถวสำหรับหน้า "งานวันนี้": ลีดเปิดที่สนใจรุ่นซึ่งมีรถเพิ่งเข้าสต็อก (days วัน) · hot ก่อน · กรองเจ้าของที่หน้าเพจ
export function newArrivalLeadRows(vehicles = [], customers = [], today = '', { days = 3 } = {}) {
  if (!today) return []
  const t0 = Date.parse(today + 'T00:00:00Z')
  const byModel = new Map()
  for (const v of vehicles || []) {
    if (!v || v.deleted || (v.status && v.status !== 'available') || !v.arrivedAt) continue
    const age = t0 - Date.parse(String(v.arrivedAt?.toDate ? v.arrivedAt.toDate().toISOString() : v.arrivedAt).slice(0, 10) + 'T00:00:00Z')
    if (!(age >= 0 && age <= days * 864e5)) continue
    const k = modelKey(v); if (!k) continue
    const e = byModel.get(k) || { label: String(v.model || k).trim(), n: 0, colors: new Set() }
    e.n++; if (v.color) e.colors.add(String(v.color).trim()); byModel.set(k, e)
  }
  if (!byModel.size) return []
  return (customers || []).filter(isOpenLead).map(c => {
    const e = byModel.get(modelKey({ model: c.interestedModel }))
    return e ? { c, model: e.label, n: e.n, colors: [...e.colors] } : null
  }).filter(Boolean).sort((a, b) => (TEMP_RANK[a.c.temperature] ?? 3) - (TEMP_RANK[b.c.temperature] ?? 3))
}

// (v1.0.1806) ร่างข้อความบอกลูกค้าว่ารถรุ่นที่สนใจเข้าแล้ว — เซลส์แก้/คัดลอก/กดส่งเอง (ไม่ส่งอัตโนมัติ)
export function newArrivalMessage(r = {}, seller = '') {
  const name = String(r.c?.firstName || '').trim()
  const color = (r.colors || []).length ? ` มีสี${r.colors.slice(0, 3).join(' / ')}` : ''
  return `สวัสดีครับ${name ? 'คุณ' + name : ''} 🙏\n${r.model || 'รถรุ่นที่สนใจ'} ที่เคยสอบถามไว้ เพิ่งเข้าโชว์รูมครับ${color} พร้อมให้ดูคันจริงและทดลองขับ\nสะดวกแวะชมวันไหน แจ้งได้เลยครับ จะเตรียมรถไว้ให้${seller ? `\n— ${seller}` : ''}`
}
