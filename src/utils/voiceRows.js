// (v1.0.3265) เสียงลูกค้าชุดเดียว — เดิมคะแนนกระจายอยู่ 3 ที่ (แบบสำรวจ csat · รีวิว customer_reviews · customer_feedback)
// แต่ละหน้าเห็นแค่ของตัวเอง และใบส่งมอบที่ยังไม่มีคะแนนถูกนับเป็น 0 ดาวจนค่าเฉลี่ยเพี้ยน · ฟังก์ชันล้วน ไม่แตะฐานข้อมูล

const day = v => String(typeof v?.toDate === 'function' ? v.toDate().toISOString() : v || '').slice(0, 10)
const p9 = v => { const d = String(v || '').replace(/\D/g, '').slice(-9); return d.length === 9 ? d : '' }
const star = v => { const n = Number(v); return n >= 1 && n <= 5 ? n : null }
const npsOf = v => (typeof v === 'number' && v >= 0 && v <= 10 ? v : null)
const nm = s => String(s || '').replace(/^คุณ\s*/, '').replace(/\s+/g, '').toLowerCase()

const PLATFORM = { google: 'Google', facebook: 'Facebook', tiktok: 'TikTok', internal: 'ในระบบ' }

/** → แถวทุกช่องทาง ใหม่สุดก่อน · score = ดาว 1–5 หรือ null (ไม่มีคะแนน) · nps = 0–10 หรือ null */
export function voiceRows({ csat = [], reviews = [], mkReviews = [], feedback = [], responses = [] } = {}) {
  const live = a => (a || []).filter(r => r && !r.deleted)
  const ans = new Map(live(responses).map(r => [r.feedbackId, r.response || '']))
  const out = []
  for (const r of live(csat)) out.push({
    id: r.id, src: 'csat', type: 'csat', customerId: r.customerId || '', bookingId: r.bookingId || '', customerName: r.customer || r.customerName || r.custName || 'ลูกค้า',
    phone: r.phone || r.custPhone || '', model: r.model || '', channel: 'แบบสำรวจ', department: r.kind === 'service' ? 'service' : 'delivery',
    score: star(r.csat || r.csatScore), nps: npsOf(r.nps ?? r.npsScore), comment: r.comment || r.feedback || '', date: day(r.date || r.createdAt),
    salesperson: r.salesName || r.staff || '', responded: !!r.replied || ans.has(r.id), response: r.replyText || ans.get(r.id) || '', tags: [],
  })
  for (const r of live(reviews)) out.push({
    id: r.id, src: 'customer_reviews', type: 'review', customerId: r.customerId || '', customerName: r.customer || 'ลูกค้า', phone: r.phone || '', model: r.model && r.model !== '-' ? r.model : '',
    channel: r.channel || 'รีวิว', department: 'general', score: star(r.score), nps: null, comment: r.comment || '', date: day(r.date || r.createdAt),
    salesperson: '', responded: !!r.replied || ans.has(r.id), response: r.replyText || ans.get(r.id) || '', tags: r.tags || [],
  })
  // รีวิวที่ AI อ่านจากรูป/เพิ่มจากหน้ารีวิว (marketing_reviews) — มีข้อความตอบที่ AI ร่างไว้ด้วย
  for (const r of live(mkReviews)) out.push({
    id: r.id, src: 'marketing_reviews', type: 'review', customerId: r.customerId || '', customerName: r.author || 'ลูกค้า', phone: r.phone || '', model: r.model || '',
    channel: PLATFORM[r.platform] || r.platform || 'รีวิว', department: 'general', score: star(r.rating), nps: null, comment: r.text || '', date: day(r.time || r.createdAt),
    salesperson: '', responded: !!r.reply || r.status === 'replied', response: r.reply || '', draft: r.draftReply || '', tags: [],
  })
  for (const f of live(feedback)) {
    const ten = Number(f.maxScore) === 10
    out.push({
      id: f.id, src: 'customer_feedback', type: f.type || 'survey', customerId: f.customerId || '', customerName: f.customerName || 'ลูกค้า', phone: f.phone || '', model: f.model || '',
      channel: 'พนักงานบันทึก', department: f.department || 'general', score: ten ? null : star(f.score), nps: ten ? npsOf(f.score) : null, comment: f.comment || '', date: day(f.date || f.createdAt),
      salesperson: f.salesperson || '', responded: !!f.responded || ans.has(f.id), response: f.response || ans.get(f.id) || '', tags: [],
    })
  }
  return out.sort((a, b) => b.date.localeCompare(a.date))
}

/** ลูกค้ารับรถแล้วแต่ยังไม่มีคะแนนจากช่องทางไหนเลย — ไว้ตามขอ ไม่นับในค่าเฉลี่ย */
export function awaitingVoice(bookings = [], rows = [], { days = 60, today = '' } = {}) {
  const phones = new Set(), names = new Set(), books = new Set(), custs = new Set()
  for (const r of rows) {
    if (r.score == null && r.nps == null) continue
    if (p9(r.phone)) phones.add(p9(r.phone))
    if (r.bookingId) books.add(r.bookingId)
    if (r.customerId) custs.add(r.customerId)
    if (nm(r.customerName) && nm(r.customerName) !== 'ลูกค้า') names.add(nm(r.customerName))
  }
  const t = Date.parse(today + 'T00:00:00Z')
  return (bookings || []).filter(b => {
    if (!b || b.deleted || b.status !== 'ส่งมอบแล้ว' || Number(b.rated?.score) >= 1) return false
    const d = day(b.actualDeliveryDate)
    if (!d) return false
    if (days && Number.isFinite(t) && (t - Date.parse(d + 'T00:00:00Z')) / 864e5 > days) return false
    return !(books.has(b.id) || (b.customerId && custs.has(b.customerId)) || phones.has(p9(b.phone || b.custPhone)) || names.has(nm(b.custName)))
  }).sort((a, b) => day(b.actualDeliveryDate).localeCompare(day(a.actualDeliveryDate)))
}

/** ต้องตอบไหม: รีวิว/ร้องเรียน/ดาวน้อย/มีข้อความ และยังไม่ตอบ */
export const needsReply = r => !r.responded && (r.type === 'review' || r.type === 'complaint' || (r.score != null && r.score <= 3) || !!r.comment)

export const avgScore = rows => { const s = rows.filter(r => r.score != null); return s.length ? s.reduce((a, r) => a + r.score, 0) / s.length : null }

export function voiceStats(rows = []) {
  const nps = rows.filter(r => r.nps != null)
  const by = (type, label) => { const x = rows.filter(r => type.includes(r.type) && r.score != null); return x.length ? `${label} ${avgScore(x).toFixed(1)} (${x.length})` : '' }
  return {
    n: rows.length, scored: rows.filter(r => r.score != null).length, avg: avgScore(rows),
    nps: nps.length ? Math.round((nps.filter(r => r.nps >= 9).length - nps.filter(r => r.nps <= 6).length) / nps.length * 100) : null, npsN: nps.length,
    good: rows.filter(r => r.score >= 4).length, bad: rows.filter(r => r.score != null && r.score <= 2).length,
    toReply: rows.filter(needsReply).length, complaints: rows.filter(r => r.type === 'complaint' && !r.responded).length,
    split: [by(['csat'], 'แบบสำรวจ'), by(['review'], 'รีวิว'), by(['survey', 'nps', 'complaint'], 'พนักงานบันทึก')].filter(Boolean).join(' · '),
  }
}
