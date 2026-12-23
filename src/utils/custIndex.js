// (v1.0.2845) นำเข้าใบจอง → หาลูกค้าที่มีอยู่แล้ว: เบอร์ตรง > ชื่อ-นามสกุลเต็มตรงกับแฟ้มที่ยังไม่มีเบอร์ (มีคนเดียว)
// เดิมดูแค่เบอร์: ลูกค้าที่เซลส์จดไว้แต่ชื่อ (หรือสร้างจากสลิปที่โยนมา) ได้แฟ้มซ้ำ เอกสารเก่าไม่ตามไปใบจอง
import { customerFullName } from './customerPick.js'

const tel = v => { const d = String(v || '').replace(/\D/g, ''); return d.length >= 9 ? d.slice(-9) : '' }
const nm = v => String(v || '').replace(/^\s*(?:คุณ|นางสาว|นาง|นาย|น\.ส\.)\s*/, '').replace(/\s+/g, ' ').trim().toLowerCase()

export function customerIndex(customers = []) {
  const live = (customers || []).filter(c => c?.id && !c.deleted && !c.mergedInto)
  const phones = new Map(), names = new Map()
  for (const c of live) {
    if (tel(c.phone)) { if (!phones.has(tel(c.phone))) phones.set(tel(c.phone), c); continue }
    const k = nm(customerFullName(c))
    if (k.includes(' ')) names.set(k, names.has(k) ? null : c)
  }
  return {
    /** คืน { c, fill } · fill = ช่องที่แฟ้มเดิมยังว่าง (เบอร์) */
    find(m = {}) {
      const hit = tel(m.phone) ? phones.get(tel(m.phone)) : null
      if (hit) return { c: hit, fill: null }
      const c = names.get(nm(m.custName)) || null
      return c ? { c, fill: tel(m.phone) ? { phone: String(m.phone) } : null } : null
    },
    add(c) { if (tel(c.phone)) phones.set(tel(c.phone), c); else { const k = nm(customerFullName(c)); if (k.includes(' ')) names.set(k, c) } },
  }
}
