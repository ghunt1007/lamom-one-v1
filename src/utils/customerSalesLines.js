// (v1.0.1929) ใบเสนอราคา + คำขอส่วนลดของลูกค้าคนเดียว — ฟังก์ชันล้วน (LAMI สรุปลูกค้า + LINE ค้นหาลูกค้าใช้ร่วมกัน)
const DAY = 86400e3
const isDate = d => /^\d{4}-\d{2}-\d{2}/.test(d || '')
const dmy = d => { const [y, m, dd] = String(d).slice(0, 10).split('-'); return `${dd}/${m}/${+y + 543}` }
const NS = { pending: '⏳ รออนุมัติ', approved: '✅ อนุมัติแล้ว', rejected: '❌ ไม่อนุมัติ' }

// คำขอส่วนลดล่าสุดของลูกค้าคนนี้: ชื่อแรกตรงกัน (ตัด "คุณ") · 60 วัน · เซลส์ตรงกับผู้ดูแล (ถ้ามีทั้งคู่)
export function latestNegFor(negs = [], c = {}, today = '') {
  const k = s => String(s || '').replace(/^คุณ\s*/, '').trim().split(/\s+/)[0].toLowerCase()
  const first = k(c.firstName)
  if (!first) return null
  const from = isDate(today) ? new Date(Date.parse(today.slice(0, 10) + 'T00:00:00Z') - 60 * DAY).toISOString().slice(0, 10) : ''
  return (negs || []).filter(n => n && !n.deleted && k(n.customer) === first && String(n.date || '').slice(0, 10) >= from && (!c.assignedTo || !n.sales || String(n.sales).trim() === String(c.assignedTo).trim()))
    .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')))[0] || null
}

export function negLine(ng) {
  if (!ng) return ''
  return `💰 ขอส่วนลด ฿${Math.round(Number(ng.discount) || 0).toLocaleString('en-US')}${ng.model ? ` (${ng.model})` : ''}: ${NS[ng.status] || ng.status || ''}${isDate(ng.date) ? ' · ' + dmy(ng.date) : ''}`
}

// อนุมัติแล้วแต่ยังไม่มีใบเสนอ (ที่ไม่ถูกปฏิเสธ) ออกหลังวันอนุมัติ → คำแนะนำคำสั่ง LINE/LAMI
export function negQuoteTip(ng, quotes = [], c = {}) {
  if (!ng || ng.status !== 'approved') return ''
  const after = (quotes || []).some(x => x && !x.deleted && x.status !== 'rejected' && String(x.createdDate || '').slice(0, 10) >= String(ng.date || '').slice(0, 10))
  return after ? '' : `ส่วนลดอนุมัติแล้วแต่ยังไม่ออกใบเสนอ — พิมพ์: ออกใบเสนอ ${c.firstName || ''} ${ng.model || ''}`.trim()
}

// บรรทัดใบเสนอราคาล่าสุด (สั้น สำหรับ LINE)
export function quoteStatusLine(quotes = []) {
  const qs = (quotes || []).filter(x => x && !x.deleted).sort((a, b) => String(b.createdDate || '').localeCompare(String(a.createdDate || '')))
  const q = qs[0]
  if (!q) return ''
  const ST = { draft: 'ร่าง ยังไม่ส่ง', sent: 'ส่งแล้ว รอลูกค้าตอบ', accepted: '✅ ลูกค้าตกลง', rejected: `❌ ไม่เอา${q.rejectReason ? ' (' + q.rejectReason + ')' : ''}`, cancelled: 'ยกเลิก' }
  return `🧾 ใบเสนอราคา${q.vehicleLabel ? ' ' + String(q.vehicleLabel).trim() : ''}: ${q.bookingId ? '📝 ทำใบจองแล้ว' : ST[q.status] || q.status || ''}${isDate(q.createdDate) ? ' · ออก ' + dmy(q.createdDate) : ''}${qs.length > 1 ? ` (รวม ${qs.length} ใบ)` : ''}`
}
