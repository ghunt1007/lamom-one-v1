import { otWeekHours, OT_WEEK_MAX } from './otWeek.js'
import { discountNotice } from './discountApproval.js'
import { leaveNotice } from './leaveNotice.js'
import { handoffDetail } from './docHandoff.js'
// (v1.0.1786) 📥 รออนุมัติทั้งหมดในที่เดียว (ผู้จัดการ/เจ้าของ) — ส่วนลด · ลา · OT · เบิกเงิน · เบิกค่าใช้จ่าย · คืนเงินจอง · เงินสดย่อย
// ฟังก์ชันล้วน: นับรายการ status 'pending' ของแต่ละแหล่ง ใช้ทั้งศูนย์บัญชาการ (แอป) และ LINE (worker)
export const APPROVAL_SOURCES = [
  { key: 'discount', col: 'price_negotiations', order: 'date', icon: '💰', label: 'ส่วนลด', path: '/crm/price-negotiation' },
  { key: 'refund', col: 'refund_requests', order: 'date', icon: '↩️', label: 'คืนเงินจอง', path: '/finance/refund' },
  { key: 'leave', col: 'leave_requests', order: 'createdAt', icon: '🏖', label: 'ลา', path: '/hr/leave' },
  { key: 'ot', col: 'overtime_records', order: 'date', icon: '⏱', label: 'OT', path: '/hr/overtime' },
  { key: 'loan', col: 'staff_loans', order: 'date', icon: '💵', label: 'เบิกเงินล่วงหน้า', path: '/hr/loans' },
  { key: 'expense', col: 'expense_claims', order: 'date', icon: '🧾', label: 'เบิกค่าใช้จ่าย', path: '/hr/expense' },
  { key: 'expappr', col: 'expense_approvals', order: 'submitDate', icon: '📑', label: 'ขออนุมัติค่าใช้จ่าย', path: '/finance/expenses' },
  { key: 'petty', col: 'petty_cash', order: 'time', icon: '🪙', label: 'เงินสดย่อย', path: '/finance/petty-cash' },
  // (v1.0.2753) เรื่องที่เซลส์บันทึกเองไม่ได้ (LAMI จำ / ผลไฟแนนซ์ / รถเทิร์น) — อนุมัติ = เขียนข้อมูลจริงด้วย performHandoff
  { key: 'mgr', col: 'manager_requests', order: 'date', icon: '📝', label: 'รอยืนยันบันทึก', path: '/crm/command' },
]

// data = { discount: [...docs], leave: [...], ... } → [{ ...source, n }] เฉพาะที่มีค้าง
export function approvalCounts(data = {}) {
  // (v1.0.1825) oldest = วันยื่นของใบที่ค้างนานสุด (ถ้ามีวันที่) → บอก "ค้างนานสุด N วัน"
  return APPROVAL_SOURCES.map(s => { const p = (data[s.key] || []).filter(d => d && !d.deleted && d.status === 'pending'); const ts = p.map(requestedAt).filter(Boolean).sort(); return { ...s, n: p.length, oldest: ts[0] || '' } }).filter(s => s.n > 0)
}

export function approvalsText(counts = [], appUrl = '') {
  if (!counts.length) return ''
  const total = counts.reduce((a, c) => a + c.n, 0)
  const u = String(appUrl || '').replace(/\/$/, '')
  const old = oldestDays(counts)
  return [`📥 รออนุมัติ ${total} รายการ${old ? ` (ค้างนานสุด ${old} วัน)` : ''}`, ...counts.map(c => `• ${c.icon} ${c.label} ${c.n}${u ? ` — ${u}${c.path}` : ''}`)].join('\n')
}

// (v1.0.1802) เรื่องรออนุมัติอื่นๆ (คืนเงิน/OT/เบิกเงิน/เบิกค่าใช้จ่าย/ขออนุมัติค่าใช้จ่าย/เงินสดย่อย) พร้อมรหัสสั้น
// ให้เจ้าของตอบ "อนุมัติ รหัส" / "ไม่อนุมัติ รหัส" ใน LINE ได้เหมือนส่วนลดและใบลา — ในแอปทุกหน้านี้อนุมัติแค่เปลี่ยน status
const dmy = d => { const m = String(d || '').match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? `${m[3]}/${m[2]}/${Number(m[1]) + 543}` : '' }
const baht = n => '฿' + (Number(n) || 0).toLocaleString('en-US')
export const apprCode = id => String(id || '').replace(/[^A-Za-z0-9]/g, '').slice(0, 5).toLowerCase()
export const APPROVAL_DETAIL = {
  refund: { fields: ['customer', 'type', 'amount', 'requestedBy', 'byUid', 'createdAt', 'date', 'submitDate', 'time'], who: d => d.requestedBy, what: d => `${d.type || 'คืนเงิน'} ${baht(d.amount)}`, detail: d => `ลูกค้า ${d.customer || '-'}`, ntype: 'finance' },
  ot: { fields: ['staff', 'hours', 'date', 'createdAt', 'submitDate', 'time'], who: d => d.staff, what: d => `OT ${Number(d.hours) || 0} ชม.${d.date ? ' ' + dmy(d.date) : ''}`, detail: () => '', ntype: 'hr' },
  loan: { fields: ['staff', 'amount', 'installments', 'byUid', 'createdAt', 'date', 'submitDate', 'time'], who: d => d.staff, what: d => `เบิกเงิน ${baht(d.amount)}${d.installments ? ` (${d.installments} งวด)` : ''}`, detail: () => '', ntype: 'hr' },
  expense: { fields: ['staffName', 'desc', 'amount', 'createdByUid', 'createdAt', 'date', 'submitDate', 'time'], who: d => d.staffName, uid: d => d.createdByUid, what: d => `เบิกค่าใช้จ่าย ${baht(d.amount)}`, detail: d => d.desc || '', ntype: 'finance' },
  expappr: { fields: ['submittedBy', 'title', 'amount', 'byUid', 'createdAt', 'date', 'submitDate', 'time'], who: d => d.submittedBy, what: d => `ค่าใช้จ่าย ${baht(d.amount)}`, detail: d => d.title || '', ntype: 'finance' },
  petty: { fields: ['by', 'desc', 'amount', 'type', 'createdAt', 'date', 'submitDate', 'time'], who: d => d.by, what: d => `เบิกเงินสดย่อย ${baht(d.amount)}`, detail: d => d.desc || '', ntype: 'finance' },
  mgr: { fields: ['kind', 'label', 'title', 'targetId', 'data', 'before', 'followup', 'aiDocId', 'by', 'byUid', 'createdAt', 'date'], who: d => d.by, what: d => String(d.label || '').slice(0, 90), detail: d => [handoffDetail(d), d.title].filter(Boolean).join(' · '), ntype: 'approval' },
}
const isPending = d => d && !d.deleted && d.status === 'pending'

export function pendingItemsText(key, rows = [], { max = 5, warn = {} } = {}) {
  const def = APPROVAL_DETAIL[key], src = APPROVAL_SOURCES.find(s => s.key === key)
  if (!def || !src) return ''
  // (v1.0.1855) ค้างนานสุดขึ้นก่อน (เหมือนหน้าศูนย์บัญชาการ)
  const p = (rows || []).filter(isPending).sort((a, b) => String(requestedAt(a) || '9').localeCompare(String(requestedAt(b) || '9')))
  if (!p.length) return ''
  return [`${src.icon} ${src.label} รออนุมัติ ${p.length} รายการ`, ...p.slice(0, max).map(d => {
    const c = apprCode(d.id), det = String(def.detail(d) || '').slice(0, 60)
    const w = waitLabel(requestedAt(d))
    return `• ${String(def.who(d) || '').trim() || 'ไม่ระบุชื่อ'} · ${def.what(d)}${det ? ` · ${det}` : ''}${w ? ` (${w})` : ''}${warn[`${src.col}/${d.id}`] ? `\n   ⚠️ ${warn[`${src.col}/${d.id}`]}` : ''}${c ? `\n   ↳ ตอบ: อนุมัติ ${c} / ไม่อนุมัติ ${c}` : ''}`
  }), ...(p.length > max ? [`… อีก ${p.length - max} รายการ (ดูในแอป)`] : [])].join('\n')
}

// data = { refund: [...], ot: [...], ... } → [{ key, doc }] ที่รหัสตรง (ใช้ได้เมื่อเจอ 1 รายการเท่านั้น)
export function findApprovalByCode(data = {}, code = '') {
  const c = String(code || '').toLowerCase()
  if (c.length < 4) return []
  const out = []
  for (const key of Object.keys(APPROVAL_DETAIL)) for (const d of data[key] || []) if (isPending(d) && apprCode(d.id) === c) out.push({ key, doc: d })
  return out
}

// ข้อความแจ้งผลกลับคนยื่น (รูปแบบเดียวกับ requestNotice ใน leaveNotice.js)
export function approvalResultNotice(key, d = {}, ok = true, by = 'เจ้าของ (LINE)') {
  const def = APPROVAL_DETAIL[key], src = APPROVAL_SOURCES.find(s => s.key === key)
  if (!def || !src) return null
  const who = String(def.who(d) || '').trim()
  const uid = (def.uid ? def.uid(d) : d.byUid) || ''
  const det = String(def.detail(d) || '').slice(0, 80)
  return { type: def.ntype, link: key === 'loan' ? '' : key === 'mgr' ? ({ fin: '/finance/application', trade: '/dms/tradein' }[d.kind] || '/ai/doc-reader') : src.path, roles: [], uids: uid ? [uid] : [], names: who ? [who] : [],
    title: `${ok ? '✅ อนุมัติ' : '❌ ไม่อนุมัติ'}${def.what(d)}: ${who}`.trim(), body: [det, ok ? `อนุมัติโดย ${by}` : ''].filter(Boolean).join(' · ') }
}

// (v1.0.1803) อนุมัติทุกเรื่องจากหน้าศูนย์บัญชาการในที่เดียว — รายการ + ฟิลด์ที่ต้องบันทึก + ข้อความแจ้งผล (เหมือนหน้าต้นทางทุกอย่าง)
const LEAVE_TYPE = { sick: 'ลาป่วย', personal: 'ลากิจ', annual: 'ลาพักร้อน', maternity: 'ลาคลอด', ordain: 'ลาบวช', unpaid: 'ลาไม่รับค่าจ้าง' }
export function approvalItems(data = {}) {
  const out = []
  for (const src of APPROVAL_SOURCES) {
    for (const d of (data[src.key] || []).filter(isPending)) {
      let who = '', what = '', detail = ''
      if (src.key === 'discount') { who = d.sales; what = `ส่วนลด ${baht(d.discount)}${d.discPct ? ` (${d.discPct}%)` : ''}`; detail = [d.customer, d.model].filter(Boolean).join(' · ') }
      else if (src.key === 'leave') { who = d.staff; what = `${LEAVE_TYPE[d.type] || 'ลา'} ${dmy(d.from)}${d.to && d.to !== d.from ? '–' + dmy(d.to) : ''}${d.days ? ` (${d.days} วัน)` : ''}`; detail = d.reason || '' }
      else if (APPROVAL_DETAIL[src.key]) { const def = APPROVAL_DETAIL[src.key]; who = def.who(d); what = def.what(d); detail = def.detail(d) }
      else continue
      out.push({ key: src.key, col: src.col, id: d.id, icon: src.icon, label: src.label, path: src.path, who: String(who || '').trim(), what, detail: String(detail || '').slice(0, 80), since: requestedAt(d), doc: d })
    }
  }
  return out
}
// ฟิลด์ที่หน้าต้นทางบันทึกตอนอนุมัติ/ไม่อนุมัติ
export function decisionFields(key, ok, by) {
  const status = ok ? 'approved' : 'rejected'
  if (key === 'discount') return { status, approver: by }
  if (key === 'leave') return ok ? { status, approvedBy: by } : { status }
  return { status, approvedBy: by }
}

// (v1.0.1804) ใครควรเห็นเรื่องรออนุมัติไหน (LINE 09:00 รายคน) — ผู้จัดการ/แอดมินเห็นทุกเรื่อง
// (v1.0.1850) ตรงกับ firestore.rules: expense_claims แก้ได้เฉพาะ HR/ผู้จัดการ · expense_approvals เฉพาะผู้จัดการ
// (เดิมการเงินเห็นปุ่มอนุมัติ 2 อย่างนี้ กดแล้วบันทึกไม่ได้)
export const APPROVAL_ROLE_KEYS = {
  hr: ['leave', 'ot', 'loan', 'expense'],
  finance: ['refund', 'petty'],
}
export function approvalLineForRole(counts = [], role = '', appUrl = '') {
  const keys = role === 'manager' || role === 'admin' ? null : APPROVAL_ROLE_KEYS[role]
  if (keys === undefined) return ''
  const mine = (counts || []).filter(c => c && c.n > 0 && (!keys || keys.includes(c.key)))
  if (!mine.length) return ''
  const u = String(appUrl || '').replace(/\/$/, '')
  const old = oldestDays(mine)
  return `📥 รอคุณอนุมัติ ${mine.reduce((a, c) => a + c.n, 0)}${old ? ` (ค้างนานสุด ${old} วัน)` : ''}: ${mine.map(c => `${c.icon} ${c.label} ${c.n}`).join(' · ')}${u ? (keys ? `\n👉 ${u}${mine[0].path || APPROVAL_SOURCES.find(s => s.key === mine[0].key)?.path || "/crm/command"}` : `\n👉 อนุมัติรวดเดียว: ${u}/crm/command`) : ''}`
}

// (v1.0.1813) ข้อความแจ้งผลกลับคนยื่น สำหรับทุกแหล่ง (ใช้ทั้งศูนย์บัญชาการและปุ่มในแจ้งเตือน)
export function approvalDecisionNotice(key, doc = {}, ok = true, by = '') {
  const d = { ...doc, ...decisionFields(key, ok, by) }
  if (key === 'discount') return discountNotice(d)
  if (key === 'leave') return leaveNotice(d)
  return approvalResultNotice(key, doc, ok, by)
}
// ใครกดอนุมัติจากแจ้งเตือนได้: ผู้จัดการ/เจ้าของ/แอดมินทุกเรื่อง · HR/การเงินเฉพาะเรื่องของฝ่าย
export function canDecide(role = '', key = '') {
  if (['manager', 'owner', 'admin'].includes(role)) return true
  return (APPROVAL_ROLE_KEYS[role] || []).includes(key)
}
export const sourceByCol = col => APPROVAL_SOURCES.find(s => s.col === col) || null

// (v1.0.1819) ยื่นมาเมื่อไหร่ (วันที่ YYYY-MM-DD) → "รอ 3 วัน" ให้ผู้อนุมัติรู้ว่าอันไหนค้างนาน
export function requestedAt(d = {}) {
  for (const v of [d.createdAt, d.submitDate, d.time, d.date]) {
    const t = v?.toDate ? v.toDate().toISOString() : String(v || '')
    if (/^\d{4}-\d{2}-\d{2}/.test(t)) return t
  }
  return ''
}
export function waitLabel(since = '', now = Date.now()) {
  const t = Date.parse(since)
  if (!Number.isFinite(t)) return ''
  const h = Math.floor((now - t) / 36e5)
  if (h < 1) return 'เพิ่งยื่น'
  if (h < 24) return `รอ ${h} ชม.`
  return `รอ ${Math.floor(h / 24)} วัน`
}

// (v1.0.1825) ใบที่ค้างนานสุดกี่วัน (เต็มวัน ≥1) จาก counts[].oldest — 0 = ไม่มี/เพิ่งยื่นวันนี้
export function oldestDays(counts = [], now = Date.now()) {
  const ts = (counts || []).map(c => Date.parse(c?.oldest || '')).filter(Number.isFinite)
  if (!ts.length) return 0
  const d = Math.floor((now - Math.min(...ts)) / 864e5)
  return d >= 1 ? d : 0
}

// (v1.0.1828) "คำขอของฉัน" — ทุกเรื่องที่คนนี้ยื่น (ลา/OT/เบิก/ส่วนลด …) 30 วัน: รออนุมัติขึ้นก่อน แล้วตามด้วยผล
const MY_WHO = { discount: d => d.sales, leave: d => d.staff, ...Object.fromEntries(Object.entries(APPROVAL_DETAIL).map(([k, v]) => [k, v.who])) }
const LEAVE_T = { sick: 'ลาป่วย', personal: 'ลากิจ', annual: 'ลาพักร้อน', maternity: 'ลาคลอด', ordain: 'ลาบวช', unpaid: 'ลาไม่รับค่าจ้าง' }
const MY_WHAT = {
  discount: d => `ส่วนลด ${d.customer || '-'}${d.model ? ' ' + d.model : ''} ${baht(d.discount)}`,
  leave: d => `${LEAVE_T[d.type] || 'ลา'} ${dmy(d.from)}${d.to && d.to !== d.from ? '–' + dmy(d.to) : ''}`,
}
export function isMyRequestsQuestion(t = '') {
  const s = String(t).replace(/\s+/g, '')
  return s.length <= 40 && /^(?:คำขอ|เรื่องที่ขอ|ที่ขอ)(?:อนุมัติ)?(?:ทั้งหมด)?ของ(?:ฉัน|ผม|หนู)|^(?:ที่|เรื่องที่)?(?:ฉัน|ผม|หนู)ขอ(?:อนุมัติ)?(?:ไป)?(?:ได้|อนุมัติ|ผ่าน)(?:หรือ)?ยัง|^(?:OT|โอที|ใบเบิก|เบิก(?:ค่า\S{0,8})?)(?:ที่)?(?:ฉัน|ผม|หนู)?ขอ(?:ไป)?(?:ได้|อนุมัติ|ผ่าน)(?:หรือ)?ยัง/i.test(s)
}
// (v1.0.1856) สรุป OT รายเดือน (เจ้าของ/ผู้จัดการ/HR): "OT เดือนนี้" · "ใครทำ OT เยอะสุด" · "OT เดือนที่แล้ว"
export function otSummarySpec(t = '') {
  const s = String(t).replace(/\s+/g, '').replace(/[?？]+$/, '')
  if (s.length > 40 || /^ขอ/.test(s)) return null
  const m = s.match(/^(?:สรุป|ยอด)?(?:ใคร(?:ทำ)?)?(?:OT|โอที)(?:ทั้งหมด|รวม)?(เดือนนี้|เดือนก่อน|เดือนที่แล้ว)?(?:ใคร)?(?:ทำ)?(?:เยอะ|มาก)?(?:ที่)?(?:สุด)?(?:รวม)?(?:กี่ชั่วโมง|กี่ชม\.?|เท่าไหร่|เท่าไร|ทั้งหมด|บ้าง)?(?:ครับ|ค่ะ|คะ)?$/i)
  if (!m || /^(?:OT|โอที)$/i.test(s)) return null
  return { prev: !!m[1] && m[1] !== 'เดือนนี้' }
}
// rows = overtime_records · month = 'YYYY-MM' · ค่า OT = ชม. × ค่าแรง/ชม. × 1.5 (เหมือนหน้า OT)
export function otSummaryText(rows = [], month = '', { label = 'เดือนนี้', max = 10 } = {}) {
  const ok = (rows || []).filter(o => o && !o.deleted && String(o.date || '').startsWith(month) && !['rejected', 'cancelled'].includes(o.status))
  if (!ok.length) return `⏱ OT ${label}: ยังไม่มีรายการ`
  const by = new Map()
  for (const o of ok) {
    const k = String(o.staff || '').trim() || 'ไม่ระบุชื่อ'
    const r = by.get(k) || { h: 0, pay: 0, pend: 0 }
    const h = Number(o.hours) || 0
    r.h += h; r.pay += h * (Number(o.hourlyRate) || 0) * ({ holiday: 1, holidayot: 3 }[o.otKind] || 1.5) // (v1.0.3018) ตามประเภท OT
    if (o.status === 'pending') r.pend += h
    by.set(k, r)
  }
  for (const o of ok) { const r = by.get(String(o.staff || '').trim() || 'ไม่ระบุชื่อ'), w = otWeekHours(rows, o.staff, o.date); if (w.over) r.over = Math.max(r.over || 0, w.hours) }
  const rows_ = [...by.entries()].sort((a, b) => b[1].h - a[1].h)
  const tot = rows_.reduce((a, [, r]) => ({ h: a.h + r.h, pay: a.pay + r.pay, pend: a.pend + r.pend }), { h: 0, pay: 0, pend: 0 })
  const n = x => Math.round(x * 10) / 10
  const baht_ = x => '฿' + Math.round(x).toLocaleString('en-US')
  return [`⏱ OT ${label}: ${n(tot.h)} ชม. · ${rows_.length} คน · ค่า OT ประมาณ ${baht_(tot.pay)}${tot.pend ? ` (รออนุมัติ ${n(tot.pend)} ชม.)` : ''}`,
    ...rows_.slice(0, max).map(([k, r], i) => `${i + 1}. ${k} — ${n(r.h)} ชม.${r.pay ? ` · ${baht_(r.pay)}` : ''}${r.pend ? ` · ⏳ ${n(r.pend)}` : ''}${r.over ? ` ⚠️ มีสัปดาห์ที่ทำ ${n(r.over)} ชม. เกินกฎหมาย ${OT_WEEK_MAX} ชม.` : ''}`),
    ...(rows_.length > max ? [`… อีก ${rows_.length - max} คน`] : [])].join('\n')
}
// (v1.0.1839) "ยกเลิกคำขอ abcde" — คนยื่นถอนคำขอที่ยังรออนุมัติของตัวเอง (รหัส = 5 ตัวแรกของ id เหมือนฝั่งอนุมัติ)
export function parseReqCancel(t = '') {
  const m = String(t).trim().match(/^(?:ยกเลิก|ถอน)\s*(?:คำขอ|ใบลา|การลา|OT|โอที|ใบเบิก|การเบิก|ส่วนลด)\s*([A-Za-z0-9]{5})$/i)
  return m ? m[1].toLowerCase() : ''
}
export function findMyPendingByCode(data = {}, names = [], code = '') {
  const k = x => String(x || '').replace(/\s+/g, '').toLowerCase()
  const keys = new Set((names || []).map(k).filter(Boolean))
  const c = String(code || '').toLowerCase()
  if (!keys.size || c.length < 4) return { mine: [], other: 0 }
  const mine = []; let other = 0
  for (const src of APPROVAL_SOURCES) {
    const who = MY_WHO[src.key]
    if (!who) continue
    for (const d of data[src.key] || []) {
      if (!isPending(d) || apprCode(d.id) !== c) continue
      if (keys.has(k(who(d)))) mine.push({ key: src.key, col: src.col, doc: d })
      else other++
    }
  }
  return { mine, other }
}
export function myRequestLabel(key, d = {}) {
  const f = MY_WHAT[key] || APPROVAL_DETAIL[key]?.what
  const src = APPROVAL_SOURCES.find(s => s.key === key)
  return `${src?.icon || '📨'} ${f ? f(d) : 'คำขอ'}`
}
// (v1.0.1840) การ์ด "📨 คำขอของฉัน" ในหน้า งานของฉันวันนี้: ที่ยังรอ + ที่มีผลใน N วันล่าสุด (นับจาก updatedAt)
export function myRecentRequests(data = {}, names = [], today = '', { days = 3 } = {}) {
  const k = x => String(x || '').replace(/\s+/g, '').toLowerCase()
  const keys = new Set((names || []).map(k).filter(Boolean))
  if (!keys.size) return []
  const from = today ? new Date(Date.parse(today + 'T00:00:00Z') - days * 864e5).toISOString().slice(0, 10) : ''
  const out = []
  for (const src of APPROVAL_SOURCES) {
    const who = MY_WHO[src.key], what = MY_WHAT[src.key] || APPROVAL_DETAIL[src.key]?.what
    if (!who || !what) continue
    for (const d of data[src.key] || []) {
      if (!d || d.deleted || !keys.has(k(who(d)))) continue
      const pend = d.status === 'pending'
      const at = String(d.updatedAt || requestedAt(d) || '')
      if (!pend && (!from || !at || at.slice(0, 10) < from)) continue
      if (!pend && !['approved', 'rejected', 'paid'].includes(d.status)) continue
      out.push({ key: src.key, icon: src.icon, path: src.path, what: what(d), pend, status: d.status, at: requestedAt(d), code: apprCode(d.id), id: d.id })
    }
  }
  return out.sort((a, b) => (b.pend - a.pend) || String(b.at).localeCompare(String(a.at)))
}
export function myRequestsText(data = {}, names = [], today = '', { days = 30, max = 10 } = {}) {
  const k = x => String(x || '').replace(/\s+/g, '').toLowerCase()
  const keys = new Set((names || []).map(k).filter(Boolean))
  if (!keys.size) return ''
  const from = today ? new Date(Date.parse(today + 'T00:00:00Z') - days * 864e5).toISOString().slice(0, 10) : ''
  const all = []
  for (const src of APPROVAL_SOURCES) {
    const who = MY_WHO[src.key], what = MY_WHAT[src.key] || APPROVAL_DETAIL[src.key]?.what
    if (!who || !what) continue
    for (const d of data[src.key] || []) {
      if (!d || d.deleted || !keys.has(k(who(d)))) continue
      const at = requestedAt(d)
      if (from && at && at.slice(0, 10) < from) continue
      all.push({ src, d, at, pend: d.status === 'pending' })
    }
  }
  if (!all.length) return ''
  all.sort((a, b) => (b.pend - a.pend) || String(b.at).localeCompare(String(a.at)))
  const st = x => x.pend ? `⏳ รออนุมัติ${waitLabel(x.at) && waitLabel(x.at) !== 'เพิ่งยื่น' ? ' · ' + waitLabel(x.at) : ''}${apprCode(x.d.id) ? `\n   ↳ ถอนได้: ยกเลิกคำขอ ${apprCode(x.d.id)}` : ''}` : x.d.status === 'approved' ? '✅ อนุมัติ' : x.d.status === 'rejected' ? '❌ ไม่อนุมัติ' : x.d.status === 'paid' ? '💸 จ่ายแล้ว' : x.d.status === 'cancelled' ? '🚫 ยกเลิกแล้ว' : String(x.d.status || '-')
  const what = x => (MY_WHAT[x.src.key] || APPROVAL_DETAIL[x.src.key].what)(x.d)
  const np = all.filter(x => x.pend).length
  return [`📨 คำขอของคุณ ${days} วัน: ${all.length} เรื่อง${np ? ` · รออนุมัติ ${np}` : ''}`, ...all.slice(0, max).map(x => `• ${x.src.icon} ${what(x)} — ${st(x)}`), ...(all.length > max ? [`… อีก ${all.length - max} เรื่อง (ดูในแอป)`] : [])].join('\n')
}
