// (v1.0.1783) 💰 ขออนุมัติส่วนลด — ข้อความแจ้งเตือน (ส่งขอ → ผู้จัดการ · อนุมัติ/ปฏิเสธ → เซลส์ที่ขอ) + สรุปรายการรออนุมัติ
// ฟังก์ชันล้วน ใช้ได้ทั้งแอปและ worker
const baht = n => '฿' + (Number(n) || 0).toLocaleString('en-US')
const pct = n => (Number(n) || 0).toFixed(1).replace(/\.0$/, '') + '%'

export function discountNotice(n = {}) {
  const what = `${n.customer || 'ลูกค้า'}${n.model ? ' · ' + n.model : ''} ส่วนลด ${baht(n.discount)} (${pct(n.discPct)})`
  const link = '/crm/price-negotiation'
  if (n.status === 'approved' || n.status === 'rejected') {
    const ok = n.status === 'approved'
    return {
      type: 'approval', link,
      title: `${ok ? '✅ อนุมัติ' : '❌ ไม่อนุมัติ'}ส่วนลด: ${what}`,
      body: `${ok ? 'อนุมัติ' : 'ไม่อนุมัติ'}โดย ${n.approver || 'ผู้จัดการ'} · ราคาที่เสนอ ${baht(n.offerPrice)}${ok && n.customer && n.model ? `\n📄 ออกใบเสนอใน LINE (ใส่ส่วนลดนี้ให้เอง): ออกใบเสนอ ${String(n.customer).replace(/^คุณ\s*/, '').trim().split(/\s+/)[0]} ${n.model}` : ''}`,
      names: n.sales ? [String(n.sales).trim()] : [], uids: n.salesUid ? [n.salesUid] : [], roles: [],
    }
  }
  return {
    type: 'approval', link,
    title: `💰 ขออนุมัติส่วนลด: ${what}`,
    body: `จาก ${n.sales || 'เซลส์'} · ราคา List ${baht(n.listPrice)} → เสนอ ${baht(n.offerPrice)}${n.reason ? `\n📝 เหตุผล: ${n.reason}` : ''}`,
    roles: ['manager'], names: [], uids: [],
  }
}

// รายการรออนุมัติ (เก่าสุดก่อน) — ใช้ในศูนย์บัญชาการ / ประชุมเช้า / LINE
export function pendingDiscounts(rows = []) {
  return (rows || []).filter(n => n && !n.deleted && n.status === 'pending')
    .sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')))
}
export function pendingDiscountText(rows = [], { max = 8 } = {}) {
  const p = pendingDiscounts(rows)
  if (!p.length) return ''
  const code = n => discCode(n.id)
  const any = p.slice(0, max).some(n => code(n))
  return [`💰 รออนุมัติส่วนลด ${p.length} รายการ`, ...p.slice(0, max).map(n => `• ${n.customer || '-'}${n.model ? ' · ' + n.model : ''} ${baht(n.discount)} (${pct(n.discPct)}) · ${n.sales || '-'}${n.reason ? `\n   📝 ${n.reason}` : ''}${code(n) ? `\n   ↳ ตอบ: อนุมัติ ${code(n)} / ไม่อนุมัติ ${code(n)}` : ''}`), ...(p.length > max ? [`… อีก ${p.length - max} รายการ`] : []), ...(any ? ['(แตะปุ่ม ✅/❌ ด้านล่าง หรือพิมพ์ตามบรรทัด ↳ — เซลส์ได้แจ้งผลอัตโนมัติ)'] : [])].join('\n')
}

// (v1.0.1790) ส่วนลดที่เซลส์คนหนึ่งขอไว้ใน days วัน — รออนุมัติก่อน แล้วตามด้วยผล
export function myDiscountText(rows = [], seller = '', today = '', { days = 30, max = 8 } = {}) {
  const k = x => String(x || '').replace(/\s+/g, '').toLowerCase()
  const me = k(seller)
  if (!me) return ''
  const from = today ? new Date(Date.parse(today + 'T00:00:00Z') - days * 864e5).toISOString().slice(0, 10) : ''
  const mine = (rows || []).filter(n => n && !n.deleted && k(n.sales) === me && (!from || String(n.date || '') >= from))
    .sort((a, b) => (a.status === 'pending' ? 0 : 1) - (b.status === 'pending' ? 0 : 1) || String(b.date || '').localeCompare(String(a.date || '')))
  if (!mine.length) return ''
  const st = n => n.status === 'approved' ? `✅ อนุมัติ${n.approver ? ' (' + n.approver + ')' : ''}` : n.status === 'rejected' ? '❌ ไม่อนุมัติ' : '⏳ รออนุมัติ'
  const pend = mine.filter(n => n.status === 'pending').length
  return [`💰 ส่วนลดที่คุณขอ ${days} วัน: ${mine.length} รายการ${pend ? ` · รออนุมัติ ${pend}` : ''}`, ...mine.slice(0, max).map(n => `• ${n.customer || '-'}${n.model ? ' · ' + n.model : ''} ${baht(n.discount)} — ${st(n)}`)].join('\n')
}

// (v1.0.1791) รหัสสั้นสำหรับอนุมัติจาก LINE = 5 ตัวแรกของ id เอกสาร (ตัวพิมพ์เล็ก)
export const discCode = id => String(id || '').replace(/[^A-Za-z0-9]/g, '').slice(0, 5).toLowerCase()
// "อนุมัติ ab12c" / "ไม่อนุมัติ ab12c" / "อนุมัติส่วนลด ab12c"
export function parseDiscDecision(text) {
  const m = String(text || '').trim().match(/^(ไม่อนุมัติ|ปฏิเสธ|อนุมัติ)\s*(?:ส่วนลด|การลา|ใบลา|ลา)?\s*([A-Za-z0-9]{5})$/)
  return m ? { ok: m[1] === 'อนุมัติ', code: m[2].toLowerCase() } : null
}
export function findByDiscCode(rows = [], code = '') {
  const list = pendingDiscounts(rows).filter(n => discCode(n.id) === String(code).toLowerCase())
  return list.length === 1 ? list[0] : null
}

// (v1.0.1821) เซลส์ขอส่วนลดทาง LINE: "ขอส่วนลด สมชาย S07 30000" / "ขออนุมัติส่วนลด คุณสมชาย DEEPAL S07 3หมื่น"
export function parseDiscRequest(t = '') {
  // (v1.0.2929) บอกเหตุผลต่อท้ายได้: "ขอส่วนลดมานะ 2 หมื่น เพราะลูกค้าเทียบ BYD" → { …, reason }
  const why = String(t).trim().match(/^(\S.*?[\d]\s*(?:หมื่น|พัน|k)?\s*(?:บาท)?)\s*(?:เพราะ(?:ว่า)?|เนื่องจาก|เหตุผล(?:คือ)?|\()\s*(\S.{1,120}?)\)?$/i)
  if (why) { const r = parseDiscRequest(why[1]); return r && { ...r, reason: why[2].trim() } }
  const s = String(t).trim().replace(/^(ขอ(?:อนุมัติ)?ส่วนลด\s*(?:ให้\s*)?(?:คุณ\s*)?[ก-๙]{2,20}?)\s*(\d[\d,.]*\s*(?:หมื่น|พัน|k)?\s*(?:บาท)?)$/i, '$1 $2')
  // (v1.0.2020) รุ่นไม่ใส่ก็ได้ (ใช้รุ่นที่ลูกค้าสนใจในแอป) · ชื่อขึ้นก่อนได้ "วิภาขอส่วนลด 10000" · "ขอส่วนลดวิภา 1หมื่น"
  let m = s.match(/^ขอ(?:อนุมัติ)?ส่วนลด\s*(?:ให้\s*)?(?:คุณ\s*)?(\S{2,30}?)(?:\s+(.{2,40}?))?\s+([\d,.]+)\s*(หมื่น|พัน|k|K)?\s*(?:บาท)?$/)
  if (!m) {
    m = s.match(/^(?:คุณ\s*)?([^\s\d]{2,20}?)\s*ขอ(?:อนุมัติ)?ส่วนลด\s*(?:รุ่น\s*)?(?:(.{2,40}?)\s+)?([\d,.]+)\s*(หมื่น|พัน|k|K)?\s*(?:บาท)?$/)
    if (m && /^(?:ลูกค้า|ใคร|ผม|ฉัน|หนู|เรา|พี่|น้อง|เขา|เค้า|ช่วย|อยาก|จะ|ยัง|มี)/.test(m[1])) m = null
  }
  if (!m) return null
  let amount = Number(m[3].replace(/,/g, ''))
  if (m[4] === 'หมื่น') amount *= 10000
  else if (m[4] === 'พัน' || /k/i.test(m[4] || '')) amount *= 1000
  else if (amount < 100) return null
  amount = Math.round(amount)
  if (!(amount > 0)) return null
  return { customer: m[1], modelText: String(m[2] || '').trim(), amount }
}
// สร้างเอกสารคำขอเหมือนหน้า ต่อราคา ในแอป (ราคา List จากแคตตาล็อก) · null = ใช้ไม่ได้ (ส่วนลดเกิน 30% ของราคา)
export function discRequestRecord({ customer, model, listPrice, amount, sales, today, reason = '' }) {
  const list = Number(listPrice) || 0
  if (!list || amount >= list * 0.3) return null
  return { customer, model, listPrice: list, offerPrice: list - amount, discount: amount, discPct: +(amount / list * 100).toFixed(1), status: 'pending', sales, salesUid: '', date: today, approver: '', via: 'line', ...(reason ? { reason: String(reason).slice(0, 200) } : {}) }
}
