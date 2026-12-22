// (v1.0.2822) รถเทิร์นไม่มีช่องผู้ดูแลของตัวเอง → ดูจากลูกค้าเจ้าของรถ
// ใช้ร่วมกัน 3 ที่: หน้ารถเทิร์น · LAMI · LINE (ฟังก์ชันล้วน ไม่แตะฐานข้อมูล)
const norm = s => String(s || '').replace(/^\s*(?:คุณ|นาย|นางสาว|นาง|น\.ส\.)\s*/, '').replace(/\s+/g, '').toLowerCase()

/** ตัดคันที่เป็นของลูกค้าเซลส์คนอื่นออก · see(customer) → เห็นลูกค้าคนนี้ไหม
 *  หาเจ้าของไม่เจอ (พิมพ์ชื่อเอง/ลูกค้าไม่มีผู้ดูแล) = ยังเห็น · ชื่อซ้ำกันหลายคน เห็นได้ถ้ามีคนหนึ่งเป็นของตัวเอง */
export function visibleTradeIns(rows, customers, see) {
  const byId = new Map(), byName = new Map()
  for (const c of customers || []) {
    if (!c || c.deleted) continue
    const ok = !!see(c)
    byId.set(c.id, ok)
    const n = norm(`${c.firstName || ''}${c.lastName || ''}`)
    if (n) byName.set(n, ok || byName.get(n) === true)
  }
  return (rows || []).filter(t => {
    if (!t) return false
    if (t.customerId && byId.has(t.customerId)) return byId.get(t.customerId)
    return byName.get(norm(t.customer || t.customerName)) !== false
  })
}

/** ข้อความนัดชนกัน: ของตัวเองบอกชื่อลูกค้า · ของคนอื่นบอกชื่อเซลส์แทน (จะได้คุยกันถูกคน โดยไม่เปิดชื่อลูกค้า) */
export function clashWho(x, canSee) {
  const seller = String(x?.staff || x?.salesperson || '').trim()
  if (canSee) return x?.customerName || x?.custName || 'ลูกค้าอื่น'
  return seller ? `ลูกค้าของ${seller}` : 'ลูกค้าอื่น'
}
