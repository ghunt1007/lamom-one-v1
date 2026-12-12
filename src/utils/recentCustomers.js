// (v1.0.2179) ลูกค้าที่เปิดดูล่าสุด (เก็บในเครื่องนี้ 8 คน) — มือถือกด ➕ แล้วเห็นชื่อ แตะเดียวกลับไปหน้าลูกค้า
// เซลส์สลับคุยกับลูกค้าไม่กี่คนทั้งวัน ไม่ต้องค้นหาใหม่ทุกครั้ง
const KEY = 'lamom_recent_cust'
const MAX = 8

export function addRecent(list, c, max = MAX) {
  if (!c?.id) return list || []
  const name = String(c.name || [c.firstName, c.lastName].filter(Boolean).join(' ') || '').trim() || 'ลูกค้า'
  return [{ id: String(c.id), name }, ...(list || []).filter(x => x && x.id !== String(c.id))].slice(0, max)
}

export function readRecentCustomers(store = globalThis.localStorage) {
  try { const v = JSON.parse(store.getItem(KEY) || '[]'); return Array.isArray(v) ? v.filter(x => x && x.id) : [] } catch { return [] }
}

export function pushRecentCustomer(c, store = globalThis.localStorage) {
  try { store.setItem(KEY, JSON.stringify(addRecent(readRecentCustomers(store), c))) } catch { /* ไม่ให้เก็บก็ข้าม */ }
}

export function clearRecentCustomers(store = globalThis.localStorage) {
  try { store.removeItem(KEY) } catch { /* */ }
}
