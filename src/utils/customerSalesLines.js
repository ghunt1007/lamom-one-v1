// (v1.0.1929) ใบเสนอราคา + คำขอส่วนลดของลูกค้าคนเดียว — ฟังก์ชันล้วน (LAMI สรุปลูกค้า + LINE ค้นหาลูกค้าใช้ร่วมกัน)
const DAY = 86400e3
const isDate = d => /^\d{4}-\d{2}-\d{2}/.test(d || '')
const dmy = d => { const [y, m, dd] = String(d).slice(0, 10).split('-'); return `${dd}/${m}/${+y + 543}` }
const NS = { pending: '⏳ รออนุมัติ', approved: '✅ อนุมัติแล้ว', rejected: '❌ ไม่อนุมัติ' }

// คำขอส่วนลดล่าสุดของลูกค้าคนนี้: ชื่อแรกตรงกัน (ตัด "คุณ") · 60 วัน · เซลส์ตรงกับผู้ดูแล (ถ้ามีทั้งคู่)
export function latestNegFor(negs = [], c = {}, today = '') {
  const k = s => String(s || '').replace(/^คุณ\s*/, '').trim().split(/\s+/)[0].toLowerCase()
  const first = k(c.firstName)
  // (v1.0.1992) คำขอที่ผูกลูกค้าแล้ว (customerId/เบอร์) จับคู่แม่นกว่าชื่อ — ชื่อซ้ำแต่คนละคนไม่ปนกัน
  const ph = x => { const d = String(x || '').replace(/\D/g, ''); return d.length >= 9 ? d.slice(-9) : '' }
  const same = n => (n.customerId && c.id) ? n.customerId === c.id : (ph(n.phone) && ph(c.phone)) ? ph(n.phone) === ph(c.phone) : (!!first && k(n.customer) === first)
  if (!first && !c.id && !ph(c.phone)) return null
  const from = isDate(today) ? new Date(Date.parse(today.slice(0, 10) + 'T00:00:00Z') - 60 * DAY).toISOString().slice(0, 10) : ''
  return (negs || []).filter(n => n && !n.deleted && same(n) && String(n.date || '').slice(0, 10) >= from && (!c.assignedTo || !n.sales || String(n.sales).trim() === String(c.assignedTo).trim()))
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
  // (v1.0.2545) ลูกค้าเปิดลิงก์ใบเสนอ / กดปุ่มตอบ → บอกในบรรทัดเดียวกัน
  const RE = { book: 'อยากจอง', visit: 'ขอนัดดูรถ/ทดลองขับ', call: 'ขอให้โทรกลับ', think: 'ขอคิดดูก่อน' }
  const seen = Number(q.shareViews) > 0 ? ` · 👀 ลูกค้าเปิดดู ${Number(q.shareViews)} ครั้ง${isDate(q.shareLastViewAt) ? ' ล่าสุด ' + dmy(q.shareLastViewAt) : ''}` : ''
  const said = q.shareReply?.act && RE[q.shareReply.act] ? ` · 🙋 กด "${RE[q.shareReply.act]}"` : ''
  return `🧾 ใบเสนอราคา${q.vehicleLabel ? ' ' + String(q.vehicleLabel).trim() : ''}: ${q.bookingId ? '📝 ทำใบจองแล้ว' : ST[q.status] || q.status || ''}${isDate(q.createdDate) ? ' · ออก ' + dmy(q.createdDate) : ''}${qs.length > 1 ? ` (รวม ${qs.length} ใบ)` : ''}${q.bookingId ? '' : seen + said}`
}

// (v1.0.1944) ป้ายใบเสนอราคาบนการ์ดลูกค้า (บอร์ด Pipeline) — ใบล่าสุดที่ผูกด้วย customerId หรือเบอร์ (9 หลักท้าย)
// คืน { text, color, title } หรือ null · ไม่โชว์ใบที่ทำใบจองแล้ว/ยกเลิก
const p9 = v => { const d = String(v ?? '').replace(/\D/g, ''); return d.length >= 9 ? d.slice(-9) : '' }
export function quotesByCustomer(quotes = []) {
  const byId = new Map(), byPhone = new Map()
  for (const q of quotes || []) {
    if (!q || q.deleted) continue
    const add = (m, k) => { if (!k) return; const a = m.get(k) || []; a.push(q); m.set(k, a) }
    add(byId, q.customerId); add(byPhone, p9(q.phone))
  }
  return c => {
    const seen = new Set(), out = []
    for (const q of [...(byId.get(c?.id) || []), ...(byPhone.get(p9(c?.phone)) || [])]) if (!seen.has(q.id)) { seen.add(q.id); out.push(q) }
    return out.sort((a, b) => String(b.createdDate || '').localeCompare(String(a.createdDate || '')))
  }
}
export function quoteCardBadge(qs = [], today = '', nowMs = Date.now()) {
  const q = (qs || [])[0]
  if (!q || q.bookingId || q.status === 'cancelled') return null
  const days = d => isDate(d) && isDate(today) ? Math.round((Date.parse(today.slice(0, 10)) - Date.parse(String(d).slice(0, 10))) / DAY) : null
  const label = q.vehicleLabel ? ` ${String(q.vehicleLabel).trim()}` : ''
  // (v1.0.2548) ลูกค้าเพิ่งกดปุ่มตอบ (3 วัน) / เปิดลิงก์ใบเสนอ (36 ชม.) → สัญญาณร้อนสุด โชว์ก่อนสถานะอื่น
  if (q.status !== 'rejected') {
    const RE = { book: 'อยากจอง', visit: 'ขอนัดดูรถ', call: 'ให้โทรกลับ', think: 'ขอคิดดูก่อน' }
    const ra = Date.parse(q.shareReply?.at || ''), va = Date.parse(q.shareLastViewAt || '')
    if (RE[q.shareReply?.act] && Number.isFinite(ra) && nowMs - ra <= 3 * DAY) return { text: `🙋 ${RE[q.shareReply.act]}`, color: q.shareReply.act === 'think' ? 'warning' : 'success', title: `ลูกค้ากด "${RE[q.shareReply.act]}" ในลิงก์ใบเสนอราคา${label} — โทรเลย` }
    if (Number.isFinite(va) && nowMs - va <= 36 * 3600e3) return { text: '👀 เพิ่งเปิดใบเสนอ', color: 'success', title: `ลูกค้าเปิดดูลิงก์ใบเสนอราคา${label} ${Number(q.shareViews) || 1} ครั้ง — กำลังสนใจ โทรตอนนี้` }
  }
  if (q.status === 'draft') return { text: '📄 ร่างยังไม่ส่ง', color: 'warning', title: `ใบเสนอราคา${label} ยังไม่ได้ส่งให้ลูกค้า` }
  if (q.status === 'accepted') return { text: '✅ ตกลงแล้ว รอจอง', color: 'success', title: `ลูกค้าตกลงใบเสนอราคา${label} — ทำใบจองต่อ` }
  if (q.status === 'rejected') return { text: '✗ ไม่เอา', color: 'secondary', title: `ใบเสนอราคา${label}: ลูกค้าไม่เอา${q.rejectReason ? ' (' + q.rejectReason + ')' : ''}` }
  if (q.status === 'sent') {
    if (isDate(q.validUntil) && isDate(today) && q.validUntil.slice(0, 10) < today.slice(0, 10)) return { text: '⌛ ใบเสนอหมดอายุ', color: 'danger', title: `ใบเสนอราคา${label} หมดอายุ ${dmy(q.validUntil)} — ต่ออายุแล้วโทรตาม` }
    const n = days(q.sentDate || q.createdDate)
    return { text: `📄 ส่งแล้ว${n != null ? ' ' + Math.max(0, n) + ' วัน' : ''}`, color: n != null && n >= 5 ? 'warning' : 'primary', title: `ส่งใบเสนอราคา${label} แล้ว รอลูกค้าตอบ` }
  }
  return null
}
