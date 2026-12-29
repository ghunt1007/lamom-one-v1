// (v1.0.3299) ลูกค้าเก่าที่ควรดูแลก่อนหาย — ดูจากเหตุการณ์จริงในระบบ ไม่มีคะแนนเดา
// เรื่องร้องเรียนค้าง · ให้คะแนนต่ำ · ไม่มาตามนัดศูนย์ · เลยกำหนดเช็คระยะ · ประกันใกล้หมด/หมด · ไม่ได้เข้าศูนย์เกิน 1 ปี (นิยามเดียวกับตัวชี้วัดการขาย)
import { buyerValues } from './buyerValue.js'
import { ymdBangkok } from './format.js'
import { addDaysYmd as addYmd } from './apptConfirmText.js'
import { normPhone } from './careDue.js'

export const SIGNALS = {
  complaint: { label: 'ร้องเรียนยังไม่ปิด', icon: '📢', call: true },
  lowscore: { label: 'ให้คะแนนต่ำ', icon: '😞', call: true },
  noshow: { label: 'ไม่มาตามนัดศูนย์', icon: '🚫' },
  service: { label: 'เลยกำหนดเช็คระยะ', icon: '🔧' },
  insurance: { label: 'ประกันใกล้หมด/หมดแล้ว', icon: '🛡' },
  away: { label: 'ไม่ได้เข้าศูนย์เกิน 1 ปี', icon: '💤' },
}
const ORDER = Object.keys(SIGNALS)
const ymd = v => ymdBangkok(v) || ''
const key = v => String(v || '').replace(/^(?:คุณ|นาย|นางสาว|นาง|น\.ส\.)\s*/, '').replace(/\s+/g, '').toLowerCase()

/** @param d { sold, jobs, reminders, policies, complaints, csat, appts, logs, offers } (jobs = null → อ่านงานศูนย์ไม่ได้ จึงไม่บอกว่าหายไปนาน) */
export function careSignals(d, today, fmt = s => s) {
  const buyers = buyerValues(d.sold || [], d.jobs || null), byId = new Map(), byTel = new Map(), byName = new Map(), dup = new Set()
  const seller = new Map()
  for (const s of d.sold || []) { const n = s.customerName || s.custName, at = s.soldDate || s.date || ''; if (n && (!seller.has(n) || at >= seller.get(n).at)) seller.set(n, { at, name: s.salesName || '' }) }
  for (const b of buyers) {
    b.signals = []; b.lastService = ''; b.seller = seller.get(b.name)?.name || ''
    if (b.customerId) byId.set(b.customerId, b)
    const t = normPhone(b.phone); if (t.length >= 9) byTel.set(t, b)
    const n = key(b.name); if (byName.has(n)) dup.add(n); byName.set(n, b)
  }
  // เบอร์/รหัสลูกค้าก่อน · ใช้ชื่อเฉพาะรายการที่ไม่มีเบอร์ และชื่อไม่ซ้ำกันสองคน
  const who = r => byId.get(r.customerId) || (normPhone(r.phone).length >= 9 ? byTel.get(normPhone(r.phone)) : (n => dup.has(n) ? null : byName.get(n))(key(r.custName || r.customerName || r.customer)))
  const add = (b, k, text, at = '') => { const old = b?.signals.find(x => x.key === k); if (b && !old) b.signals.push({ key: k, text, at }); else if (old && at > old.at) Object.assign(old, { text, at }) }
  const each = (rows, f) => { for (const r of rows || []) if (r && !r.deleted) { const b = who(r); if (b) f(r, b) } }

  each(d.complaints, (r, b) => { if (['open', 'investigating', 'escalated'].includes(r.status || 'open')) add(b, 'complaint', `ร้องเรียน "${r.subject || 'ไม่ระบุเรื่อง'}" ยังไม่ปิด`, ymd(r.openDate || r.createdAt)) })
  each(d.csat, (r, b) => { const n = Number(r.csat), at = ymd(r.date); if (n >= 1 && n <= 2 && at >= addYmd(today, -180)) add(b, 'lowscore', `ให้คะแนน ${n}/5 เมื่อ ${fmt(at)}`, at) })
  each(d.jobs, (r, b) => { const at = ymd(r.createdAt); if (r.status !== 'cancelled' && at > b.lastService) b.lastService = at })
  each(d.appts, (r, b) => { const at = ymd(r.date); if (['noshow', 'no_show'].includes(r.status) && at >= addYmd(today, -90) && at > b.lastService) add(b, 'noshow', `ไม่มาตามนัดศูนย์ ${fmt(at)}`, at) })
  const booked = new Set(); each(d.reminders, (r, b) => { if (r.booked && ymd(r.bookedDate) >= today) booked.add(b) })
  each(d.appts, (r, b) => { if (ymd(r.date) >= today && !['cancelled', 'noshow', 'no_show'].includes(r.status)) booked.add(b) })
  each(d.reminders, (r, b) => { const at = ymd(r.dueDate); if (!r.booked && !booked.has(b) && at && at < today && at > b.lastService) add(b, 'service', `เช็คระยะครบกำหนด ${fmt(at)}`, at) })
  const last = new Map(); each(d.policies, (r, b) => { const at = ymd(r.expiryDate); if (at && r.status !== 'cancelled' && !(last.get(b) >= at)) last.set(b, at) })
  for (const [b, at] of last) if (at >= addYmd(today, -90) && at <= addYmd(today, 30)) add(b, 'insurance', `ประกัน${at < today ? 'หมดแล้ว' : 'จะหมด'} ${fmt(at)}`, at)
  if (d.jobs) for (const b of buyers) {
    const at = b.lastService > b.last ? b.lastService : b.last
    if (at && at < addYmd(today, -365) && !booked.has(b)) add(b, 'away', b.lastService ? `เข้าศูนย์ครั้งล่าสุด ${fmt(b.lastService)}` : `ซื้อรถ ${fmt(b.last)} แล้วยังไม่เคยเข้าศูนย์`, at)
  }
  // คุยล่าสุด (ผลโทรที่ทีมบันทึก) และข้อเสนอที่เคยให้จากหน้าดึงลูกค้ากลับเดิม
  each(d.logs, (r, b) => { const at = ymd(r.createdAt); if (at && r.note && !(b.talk?.at >= at)) b.talk = { at, note: String(r.note), by: r.createdBy || '' } })
  each(d.offers, (r, b) => { if (r.offer) b.offer = String(r.offer) })
  for (const b of buyers) { b.signals.sort((x, y) => ORDER.indexOf(x.key) - ORDER.indexOf(y.key)); b.call = b.signals.some(s => SIGNALS[s.key].call) }
  const rank = b => (b.call ? 10 : 0) + b.signals.length
  return buyers.sort((a, b) => rank(b) - rank(a) || b.clv - a.clv)
}

/** คำตอบ LAMI · only = สัญญาณเดียว เช่น 'away' */
export function careText(rows, { only = '', noJobs = false } = {}) {
  if (only === 'away' && noJobs) return '⚠️ อ่านใบงานศูนย์ไม่ได้ จึงยังบอกไม่ได้ว่าใครไม่ได้เข้าศูนย์นาน'
  const list = rows.filter(r => only ? r.signals.some(s => s.key === only) : r.signals.length)
  if (!rows.length) return '🚗 ยังไม่มีลูกค้าที่รับรถแล้ว'
  if (!list.length) return `👍 ${only ? `ไม่มีลูกค้าเก่าที่${SIGNALS[only].label}` : 'ลูกค้าเก่ายังไม่มีใครมีเรื่องค้าง'} (ดูจาก ${rows.length} คน)`
  const line = r => `• ${r.name}${r.lastModel ? ` (${r.lastModel})` : ''} — ${r.signals.filter(s => !only || s.key === only).map(s => `${SIGNALS[s.key].icon} ${s.text}`).join(' · ')}`
  const calls = only ? [] : list.filter(r => r.call), rest = list.filter(r => !calls.includes(r))
  return [`🤝 ลูกค้าเก่าที่ควรดูแล ${list.length} คน`, ...(calls.length ? ['', `📞 ควรโทรก่อน ${calls.length} คน`, ...calls.slice(0, 8).map(line)] : []), ...(rest.length ? ['', ...rest.slice(0, 10).map(line)] : []),
    ...(Math.max(0, calls.length - 8) + Math.max(0, rest.length - 10) ? [`และอีก ${Math.max(0, calls.length - 8) + Math.max(0, rest.length - 10)} คน`] : [])].join('\n')
}
