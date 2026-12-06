// (v1.0.1989) หาลูกค้าเดิมตอนพิมพ์ชื่อ/เบอร์ในฟอร์ม (เช่นสร้างใบเสนอราคา) → ผูก customerId ให้ ไม่ต้องสร้างใบลอยๆ
// ฟังก์ชันล้วน ทดสอบได้ · ไม่สนลูกค้าที่ลบแล้ว · เรียง: เบอร์ตรง > ชื่อขึ้นต้น > ชื่อมีคำนั้น
const digits = x => String(x || '').replace(/\D/g, '')
const fullName = c => [c.firstName, c.lastName].filter(Boolean).join(' ').trim() || String(c.name || c.custName || '').trim()

export function matchCustomers(customers = [], text = '', limit = 5) {
  const s = String(text || '').trim().replace(/^คุณ\s*/, '').toLowerCase()
  const d = digits(text)
  if (s.length < 2 && d.length < 4) return []
  const out = []
  for (const c of customers || []) {
    if (!c || c.deleted || !c.id) continue
    const nm = fullName(c).toLowerCase(), nick = String(c.nickname || '').toLowerCase()
    const ph = digits(c.phone)
    let score = 0
    if (d.length >= 4 && ph && (ph.endsWith(d.slice(-9)) || ph.includes(d))) score = d.length >= 9 && ph.slice(-9) === d.slice(-9) ? 4 : 3
    else if (s.length >= 2 && !/^\d+$/.test(s) && (nm.startsWith(s) || nick.startsWith(s))) score = 2
    else if (s.length >= 2 && !/^\d+$/.test(s) && (nm.includes(s) || nick.includes(s))) score = 1
    if (score) out.push({ c, score })
  }
  return out.sort((a, b) => b.score - a.score || String(b.c.updatedAt || b.c.createdAt || '').localeCompare(String(a.c.updatedAt || a.c.createdAt || ''))).slice(0, limit).map(x => x.c)
}

// เบอร์ตรงกัน (9 หลักท้าย) กับลูกค้าคนเดียวเท่านั้น → คืนลูกค้าคนนั้น (ไว้ผูกอัตโนมัติตอนบันทึก)
export function uniqueByPhone(customers = [], phone = '') {
  const d = digits(phone).slice(-9)
  if (d.length < 9) return null
  const hits = (customers || []).filter(c => c && !c.deleted && c.id && digits(c.phone).slice(-9) === d)
  return hits.length === 1 ? hits[0] : null
}

export const customerFullName = fullName
