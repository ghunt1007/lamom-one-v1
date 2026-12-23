// (v1.0.1557) ติดตามงานเตรียมส่งมอบแบบละเอียด — รถคันนี้ถึงขั้นไหนแล้ว แจ้งประกันหรือยัง ได้เลขรับแจ้งหรือยัง
// ใช้คอลัมน์จาก Google Sheet (ดู sheetColumns.js) · ใช้ร่วมกันทั้งเว็บ (LAMI) และ worker (LINE 09:00) — ห้าม import ไฟล์ที่ผูกกับเบราว์เซอร์
// ขั้นที่ไม่มีใบไหนเคยกรอกเลย (คอลัมน์ที่ร้านไม่ได้ใช้) จะไม่ถูกนับว่า "ขาด" เพื่อไม่ให้เตือนมั่ว
import { isCancelled } from './bookingStatus.js'
import { dmy } from './format.js'

const yes = v => { const s = String(v ?? '').trim().toUpperCase(); return s === 'Y' || s === 'YES' || s === '✓' || s === 'TRUE' }
const filled = v => { const s = String(v ?? '').trim(); return !!s && s !== '-' && s !== '—' && s.toUpperCase() !== 'N' }

// ขั้นก่อนส่งมอบ เรียงตามลำดับงานจริง · due = ควรเสร็จก่อนวันส่งมอบกี่วัน (v1.0.1559)
export const PREP_STEPS = [
  { f: 'allocated', label: 'Allocate', yn: true, due: 7 },
  { f: 'vin', label: 'เลขตัวถัง', due: 5 },
  { f: 'insuranceNotified', label: 'แจ้งประกัน', yn: true, due: 3 },
  { f: 'noticeNo', label: 'เลขรับแจ้ง', due: 2 },
  { f: 'redPlateDone', label: 'ทำป้ายแดง', yn: true, due: 1 },
  { f: 'chargerRequested', label: 'เบิกสายชาร์จ', yn: true, due: 2 },
  { f: 'salesKit', label: 'ชุดขาย', yn: true, due: 1 },
  { f: 'checklistDone', label: 'เช็ครายการ', yn: true, due: 0 },
]
// ขั้นหลังส่งมอบ (งานทะเบียน/ระบบ) · dueAfter = ควรเสร็จภายในกี่วันหลังส่งมอบ (v1.0.1570; ป้ายขาว 45 วัน = PLATE_LATE_DAYS)
export const AFTER_STEPS = [
  { f: 'chargerGiven', label: 'ให้สายชาร์จ', yn: true, dueAfter: 0 },
  { f: 'dmsDelivered', label: 'ส่งมอบใน DMS', yn: true, dueAfter: 2 },
  { f: 'registration', label: 'จดทะเบียน', dueAfter: 30 },
  { f: 'whitePlate', label: 'ป้ายขาว', dueAfter: 45 },
  { f: 'customerNotified', label: 'แจ้งลูกค้ารับป้าย', yn: true },
  { f: 'whitePlateReceived', label: 'ลูกค้ารับป้ายขาว', yn: true },
]
// (v1.0.1725) เจ้าของปรับกำหนดเวลาแต่ละขั้นได้ (settings/command_sla) — แก้ค่า due/dueAfter ในรายการขั้นงานตรงๆ
// ทุกหน้าที่ใช้ PREP_STEPS/AFTER_STEPS (เตรียมส่งมอบ, LINE 09:00, ศูนย์บัญชาการ) จึงใช้ค่าเดียวกัน · ค่าไม่ถูกต้อง/ว่าง = ค่าเริ่มต้น
export const PREP_DEFAULT_DUE = Object.fromEntries(PREP_STEPS.map(s => [s.f, s.due]))
export const AFTER_DEFAULT_DUE = Object.fromEntries(AFTER_STEPS.map(s => [s.f, s.dueAfter]))
const dayVal = v => { if (v === '' || v == null) return undefined; const n = Number(v); return Number.isInteger(n) && n >= 0 && n <= 365 ? n : undefined }
export function applyStepDeadlines(cfg = {}) {
  for (const s of PREP_STEPS) s.due = dayVal(cfg?.prep?.[s.f]) ?? PREP_DEFAULT_DUE[s.f]
  for (const s of AFTER_STEPS) { const v = dayVal(cfg?.after?.[s.f]) ?? AFTER_DEFAULT_DUE[s.f]; if (v === undefined) delete s.dueAfter; else s.dueAfter = v }
}
const PREP_STATUSES = ['ได้รถแล้วรอสั่งแต่ง', 'รอส่งมอบ', 'ตัดตัวเลขรอส่งมอบ']

export const stepDone = (b, s) => s.yn ? yes(b?.[s.f]) : filled(b?.[s.f])
// คอลัมน์ที่ร้านใช้จริง = มีอย่างน้อย 1 ใบที่กรอกแล้ว
export function usedSteps(bookings = [], steps = PREP_STEPS) {
  return steps.filter(s => (bookings || []).some(b => b && !b.deleted && stepDone(b, s)))
}
export function stepStatus(b, steps) {
  const done = [], missing = []
  steps.forEach(s => (stepDone(b, s) ? done : missing).push(s.label))
  return { done, missing, next: missing[0] || '', pct: steps.length ? Math.round(done.length / steps.length * 100) : 100 }
}
// ขั้นที่ยังไม่ทำและถึง/เลยกำหนดแล้ว (days = อีกกี่วันถึงวันส่งมอบ; null = ยังไม่นัด → ไม่นับเลยกำหนด)
export function lateSteps(b, steps, days) {
  if (days == null) return []
  return (steps || []).filter(s => s.due != null && days <= s.due && !stepDone(b, s)).map(s => s.label)
}
export const dueText = s => s.due === 0 ? 'ก่อนส่งมอบ' : `ก่อนส่ง ${s.due} วัน`
// ป้ายทีละขั้น (สำหรับแสดงเป็นชิปในหน้าเตรียมส่งมอบ)
// (v1.0.1642) ขั้นที่เป็นข้อความ (เลขรับแจ้ง/เลขตัวถัง/ป้ายขาว) → val = ค่าที่กรอก (ตัวถังแสดง 6 ตัวท้าย) ให้เห็นเลขบนชิปเลย
const stepVal = (b, s) => { if (s.yn) return ''; const v = String(b?.[s.f] ?? '').trim(); if (!v || v === '-' || /^(?:Y|YES|TRUE|✓)$/i.test(v)) return ''; return s.f === 'vin' ? '…' + v.slice(-6) : v.length > 14 ? v.slice(0, 13) + '…' : v }
export function stepFlags(b, steps) { return (steps || []).map(s => ({ f: s.f, label: s.label, done: stepDone(b, s), at: isDate(b?.stepDates?.[s.f]) ? String(b.stepDates[s.f]).slice(0, 10) : '', val: stepDone(b, s) ? stepVal(b, s) : '' })) }
// นับว่าแต่ละขั้นขาดกี่คัน → ใช้ทำปุ่มกรอง "ยังไม่แจ้งประกัน 3"
export function missingCounts(rows = []) {
  const c = {}
  rows.forEach(r => r.missing.forEach(m => { c[m] = (c[m] || 0) + 1 }))
  return c
}
const dayNum = d => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10)) / 86400000
const isDate = d => /^\d{4}-\d{2}-\d{2}/.test(String(d || ''))
const name = b => String(b.custName || b.customerName || 'ลูกค้า').trim()
const car = b => [b.brand, b.model].filter(Boolean).join(' ').trim() || String(b.carModel || '').trim()

// รถที่กำลังเตรียมส่งมอบ: สถานะพร้อม/รอส่งมอบ หรือมีวันส่งมอบภายใน `ahead` วัน (รวมที่เลยวันแล้ว)
export function deliveryPrepRows(bookings = [], { today, ahead = 7, seller = '', keep = null } = {}) {
  const live = (bookings || []).filter(b => b && !b.deleted)
  const steps = usedSteps(live, PREP_STEPS)
  const t = dayNum(today)
  const rows = live.filter(b => !isCancelled(b) && b.status !== 'ส่งมอบแล้ว' && (!seller || String(b.salesName || '').trim() === seller) && (!keep || keep(b))).map(b => {
    const dd = isDate(b.deliveryDate) ? String(b.deliveryDate).slice(0, 10) : ''
    const days = dd ? dayNum(dd) - t : null
    if (!(PREP_STATUSES.includes(b.status) || (days != null && days <= ahead))) return null
    return { b, dd, days, ...stepStatus(b, steps), late: lateSteps(b, steps, days) }
  }).filter(Boolean)
  rows.sort((x, y) => (x.days ?? 999) - (y.days ?? 999) || y.missing.length - x.missing.length)
  return { steps, rows, incomplete: rows.filter(r => r.missing.length), late: rows.filter(r => r.late.length) }
}

// ส่งมอบแล้วแต่งานทะเบียน/ระบบยังไม่ครบ (ย้อนหลัง `within` วัน)
export function afterDeliveryRows(bookings = [], { today, within = 60, seller = '', keep = null } = {}) {
  const live = (bookings || []).filter(b => b && !b.deleted)
  const steps = usedSteps(live, AFTER_STEPS)
  const t = dayNum(today)
  const rows = live.filter(b => b.status === 'ส่งมอบแล้ว' && (!seller || String(b.salesName || '').trim() === seller) && (!keep || keep(b))).map(b => {
    const d = [b.actualDeliveryDate, b.cutDate, b.deliveryDate].find(isDate)
    if (!d || t - dayNum(String(d).slice(0, 10)) > within || dayNum(String(d).slice(0, 10)) > t) return null
    const days = t - dayNum(String(d).slice(0, 10))
    return { b, dd: String(d).slice(0, 10), days, ...stepStatus(b, steps), late: steps.filter(x => x.dueAfter != null && days > x.dueAfter && !stepDone(b, x)).map(x => x.label) }
  }).filter(r => r && r.missing.length)
  rows.sort((x, y) => y.days - x.days)
  return { steps, rows }
}

// "เลยกำหนด: แจ้งประกัน · ขาดด้วย: ชุดขาย"
const lackText = r => r.late && r.late.length
  ? `เลยกำหนด: ${r.late.join(', ')}${r.missing.length > r.late.length ? ' · ยังขาด: ' + r.missing.filter(m => !r.late.includes(m)).join(', ') : ''}`
  : `ขาด: ${r.missing.join(', ')}`
// บรรทัดสั้นสำหรับรายงาน 18:00 (นัดส่งมอบพรุ่งนี้): ขั้นที่ยังขาดของใบนี้ เทียบกับคอลัมน์ที่ร้านใช้
export function prepMissingFor(b, bookings = []) {
  const steps = usedSteps((bookings || []).filter(x => x && !x.deleted), PREP_STEPS)
  return steps.length ? stepStatus(b, steps).missing : []
}
// (v1.0.1560) บรรทัดเดียวสำหรับสรุปลูกค้า/ใบจอง: "🧾 เตรียมส่งมอบ 3/5 ขั้น · ⛔ เลยกำหนด: แจ้งประกัน · ยังขาด: ชุดขาย"
// ใบที่ส่งมอบแล้ว (≤ 60 วัน) → งานทะเบียน/ระบบที่ยังค้าง · '' = ไม่เกี่ยว/ยังไม่มีข้อมูลในชีต
export function prepBriefLine(b, bookings = [], today = '') {
  if (!b || b.deleted || isCancelled(b)) return ''
  const live = (bookings || []).filter(x => x && !x.deleted)
  if (b.status === 'ส่งมอบแล้ว') {
    const steps = usedSteps(live, AFTER_STEPS)
    const d = [b.actualDeliveryDate, b.cutDate, b.deliveryDate].find(isDate)
    if (!steps.length || !d || !isDate(today) || dayNum(today) - dayNum(String(d).slice(0, 10)) > 60) return ''
    const st = stepStatus(b, steps)
    const since = dayNum(today) - dayNum(String(d).slice(0, 10))
    const late = steps.filter(x => x.dueAfter != null && since > x.dueAfter && !stepDone(b, x)).map(x => x.label)
    return st.missing.length ? `📄 หลังส่งมอบ ${st.done.length}/${steps.length} ขั้น · ${late.length ? `⛔ เกินกำหนด: ${late.join(', ')}${st.missing.length > late.length ? ' · ' : ''}` : ''}${st.missing.length > late.length ? 'ยังค้าง: ' + st.missing.filter(m => !late.includes(m)).join(', ') : ''}` : '📄 งานหลังส่งมอบครบแล้ว ✅'
  }
  const steps = usedSteps(live, PREP_STEPS)
  if (!steps.length) return ''
  const dd = isDate(b.deliveryDate) ? String(b.deliveryDate).slice(0, 10) : ''
  const days = dd && isDate(today) ? dayNum(dd) - dayNum(today) : null
  const st = stepStatus(b, steps)
  if (!st.done.length && !PREP_STATUSES.includes(b.status) && (days == null || days > 14)) return '' // ยังไม่เริ่มเตรียม ไม่ต้องรก
  const r = { ...st, late: lateSteps(b, steps, days) }
  return st.missing.length ? `🧾 เตรียมส่งมอบ ${st.done.length}/${steps.length} ขั้น · ${r.late.length ? '⛔ ' : ''}${lackText(r)}` : `🧾 เตรียมส่งมอบครบทุกขั้นแล้ว ✅`
}
const whenText = r => r.days == null ? 'ยังไม่นัดวันส่ง' : r.days < 0 ? `⚠️ เลยวันส่ง ${-r.days} วัน (${dmy(r.dd)})` : r.days === 0 ? 'ส่งวันนี้' : r.days === 1 ? 'ส่งพรุ่งนี้' : `ส่ง ${dmy(r.dd)}`

// (v1.0.1563) รถที่ Allocate แล้วแต่ยังไม่ส่งมอบ เรียงตามจำนวนวันตั้งแต่วันที่ Allocate (รถจองตัวแล้วค้าง = ต้นทุนดอกเบี้ย/ลูกค้ารอ)
export function allocatedAging(bookings = [], { today, seller = '' } = {}) {
  const t = dayNum(today)
  const rows = (bookings || []).filter(b => b && !b.deleted && !isCancelled(b) && b.status !== 'ส่งมอบแล้ว' && yes(b.allocated) && (!seller || String(b.salesName || '').trim() === seller))
    .map(b => ({ b, ad: isDate(b.allocateDate) ? String(b.allocateDate).slice(0, 10) : '' }))
    .map(r => ({ ...r, days: r.ad ? t - dayNum(r.ad) : null }))
  rows.sort((x, y) => (y.days ?? -1) - (x.days ?? -1))
  return rows
}
export function allocatedAgingText(bookings = [], { today, seller = '', max = 10 } = {}) {
  const rows = allocatedAging(bookings, { today, seller })
  if (!(bookings || []).some(b => b && !b.deleted && yes(b.allocated))) return { n: 0, text: '🚗 ยังไม่มีใบจองไหนกรอกช่อง Allocate ใน Sheet เป็น Y — กรอกใน Sheet แล้วกด 🔄 ซิงก์ Sheet' }
  if (!rows.length) return { n: 0, text: '✅ ไม่มีรถที่ Allocate แล้วค้างรอส่งมอบ' }
  const dated = rows.filter(r => r.days != null)
  const avg = dated.length ? Math.round(dated.reduce((a, r) => a + r.days, 0) / dated.length) : null
  return { n: rows.length, text: [`🚗 Allocate แล้วยังไม่ส่งมอบ ${rows.length} คัน${avg != null ? ` · เฉลี่ยค้าง ${avg} วัน` : ''}`,
    ...rows.slice(0, max).map(r => `• ${r.days != null && r.days >= 14 ? '⚠️ ' : ''}${name(r.b)}${car(r.b) ? ' · ' + car(r.b) : ''} · ${r.days != null ? `Allocate ${dmy(r.ad)} (${r.days} วัน)` : 'ไม่มีวันที่ Allocate'}${isDate(r.b.deliveryDate) ? ' · นัดส่ง ' + dmy(String(r.b.deliveryDate).slice(0, 10)) : ' · ยังไม่นัดวันส่ง'}${r.b.salesName ? ' · ' + r.b.salesName : ''}`),
    ...(rows.length > max ? [`…และอีก ${rows.length - max} คัน`] : []),
    ...(dated.length < rows.length ? [`ℹ️ ${rows.length - dated.length} คันไม่มี "วันที่ Allocate" ใน Sheet`] : [])].join('\n') }
}

// (v1.0.1569) ชิปขั้นเตรียมส่งมอบของใบเดียว (HTML) สำหรับแผงใบจองในหน้าลูกค้า — esc ส่งเข้ามา (ไฟล์นี้ใช้ใน worker ด้วย)
export function prepChipsHtml(b, bookings = [], today = '', esc = v => String(v ?? '')) {
  if (!b || b.deleted || isCancelled(b)) return ''
  const after = b.status === 'ส่งมอบแล้ว'
  const steps = usedSteps(bookings, after ? AFTER_STEPS : PREP_STEPS)
  if (!steps.length) return ''
  const dd = isDate(b.deliveryDate) ? String(b.deliveryDate).slice(0, 10) : ''
  const days = !after && dd && isDate(today) ? dayNum(dd) - dayNum(today) : null
  const ad = [b.actualDeliveryDate, b.cutDate, b.deliveryDate].find(isDate)
  const since = after && ad && isDate(today) ? dayNum(today) - dayNum(String(ad).slice(0, 10)) : null
  const late = after ? (since == null ? [] : steps.filter(x => x.dueAfter != null && since > x.dueAfter && !stepDone(b, x)).map(x => x.label)) : lateSteps(b, steps, days)
  const flags = stepFlags(b, steps)
  const done = flags.filter(x => x.done).length
  const chip = x => `<span style="display:inline-block;padding:2px 8px;border-radius:999px;font-size:0.7rem;white-space:nowrap;${x.done ? 'background:color-mix(in srgb,var(--success) 15%,transparent);color:var(--success)' : late.includes(x.label) ? 'background:var(--danger-solid);color:#fff;font-weight:700' : 'background:color-mix(in srgb,var(--warning) 14%,transparent);color:var(--warning);font-weight:600'}">${x.done ? '✅' : late.includes(x.label) ? '⛔' : '⬜'} ${esc(x.label)}${x.val ? ' ' + esc(x.val) : ''}${x.done && x.at ? ' ' + dmy(x.at).slice(0, 5) : ''}</span>`
  return `<div style="margin-top:8px;padding-top:8px;border-top:1px solid var(--border)"><div style="font-size:0.74rem;color:var(--text-muted);margin-bottom:4px">${after ? '📄 งานหลังส่งมอบ' : '🧾 ขั้นเตรียมส่งมอบ'} ${done}/${flags.length}${late.length ? ` · <b style="color:var(--danger)">⛔ เลยกำหนด ${late.length}</b>` : ''}</div><div style="display:flex;gap:4px;flex-wrap:wrap">${flags.map(chip).join('')}</div></div>`
}

// (v1.0.1560) ถามเจาะรายคน "รถคุณสมชายแจ้งประกันหรือยัง" → หาใบจองที่ชื่อลูกค้าอยู่ในคำถาม (ชื่อต้น ≥ 2 ตัวอักษร)
const nameKey = v => String(v || '').replace(/^(?:คุณ|นาย|นางสาว|นาง|น\.ส\.|K\.)\s*/i, '').trim().split(/\s+/)[0] || ''
const PREP_NAMED = /^ขาดอะไรก่อนส่งมอบ\s+(\S.*)$/
/** ถามเจาะชื่อแต่ไม่พบใบจอง → บอกตรงๆ · ไม่ได้เจาะชื่อ = null */
export const prepNamedMiss = (q = '') => { const m = String(q).trim().match(PREP_NAMED); return m && !/^(?:วันนี้|พรุ่งนี้|บ้าง|เดือน|สัปดาห์|อาทิตย์)/.test(m[1]) ? { n: 0, text: `🔍 ไม่พบใบจองของ "${m[1]}" ที่คุณดูแล จึงยังไม่มีขั้นเตรียมส่งมอบ` } : null }
export function prepForQuestion(bookings = [], q = '', { today, customers = [], focus = '' } = {}) {
  const s = String(q || '').replace(/\s+/g, '')
  const live = (bookings || []).filter(b => b && !b.deleted && !isCancelled(b))
  // (v1.0.1616) เลขใบจองในคำถามก็นับ ("ใบจอง BK-1055 แจ้งประกันหรือยัง")
  const sq = s.toUpperCase().replace(/[-_/]/g, '')
  const byNo = live.filter(b => { const n = String(b.bookingNo || '').toUpperCase().replace(/[\s\-_/]/g, ''); return n.length >= 5 && sq.includes(n) })
  const hit = byNo.length ? byNo : live.filter(b => { const k = nameKey(b.custName || b.customerName); return k.length >= 2 && s.includes(k) })
  // (v1.0.1632) ชื่อในหน้าลูกค้า ≠ ชื่อในใบจอง (Sheet) → หาลูกค้าจากชื่อก่อน แล้วตามไปใบจองที่ผูกไว้ (เลือกชื่อที่ยาวสุดที่ตรง)
  if (!hit.length && customers.length) {
    const cs = customers.filter(c => c && !c.deleted).map(c => ({ c, k: nameKey(c.firstName || c.name || c.fullName) })).filter(x => x.k.length >= 3 && s.includes(x.k))
    const top = cs.length ? Math.max(...cs.map(x => x.k.length)) : 0
    const ids = new Set(cs.filter(x => x.k.length === top).flatMap(x => [x.c.bookingId, x.c.id]).filter(Boolean))
    hit.push(...live.filter(b => ids.has(b.id) || ids.has(b.customerId)))
  }
  // (v1.0.2932) ชื่อซ้ำหลายคน → เหลือใบที่ยังไม่ส่งมอบก่อน ยังเกินก็ให้เลือก (เดิมตอบรายการรถทั้งร้าน)
  if (hit.length > 3) { const open = hit.filter(b => b.status !== 'ส่งมอบแล้ว'); if (open.length) hit.splice(0, hit.length, ...open) }
  if (!hit.length) return null
  if (hit.length > 3) return PREP_NAMED.test(q) ? { n: hit.length, text: [`🔍 ชื่อนี้มีใบจอง ${hit.length} ใบ — พิมพ์ชื่อเต็มหรือเลขใบจอง`, ...hit.slice(0, 6).map(b => `• ${name(b)}${car(b) ? ' · ' + car(b) : ''}${b.bookingNo ? ' · ' + b.bookingNo : ''}`)].join('\n') } : null
  const lines = hit.map(b => {
    const line = prepBriefLine(b, bookings, today)
    const dd = isDate(b.deliveryDate) ? String(b.deliveryDate).slice(0, 10) : ''
    // (v1.0.1632) ถามขั้นเดียว ("แจ้งประกันหรือยัง" / "ได้เลขรับแจ้งยัง") → ตอบขั้นนั้นตรงๆ ก่อน
    const st = focus ? [...PREP_STEPS, ...AFTER_STEPS].find(x => x.label === focus) : null
    const at = st && isDate(b?.stepDates?.[st.f]) ? ' (' + dmy(String(b.stepDates[st.f]).slice(0, 10)) + ')' : ''
    const val = st && !st.yn && String(b[st.f] || '').trim() && !/^(?:-|y|yes|n|no|ใช่|✓|✔️?|true)$/i.test(String(b[st.f]).trim()) ? ': ' + String(b[st.f]).trim() : ''
    const one = st ? (stepDone(b, st) ? `✅ ${/^(?:เลข|ป้ายขาว)/.test(st.label) ? 'ได้' : ''}${st.label}${/[A-Za-z]$/.test(st.label) ? " " : ""}แล้ว${val}${at}` : `⏳ ยังไม่ได้${/^[A-Za-z]/.test(st.label) ? " " : ""}${st.label}`) + '\n' : ''
    return `👤 ${name(b)}${car(b) ? ' · ' + car(b) : ''} · ${b.status || ''}${dd ? ' · ส่งมอบ ' + dmy(dd) : ''}\n${one}${line || (usedSteps(bookings, PREP_STEPS).length ? '🧾 ยังไม่เริ่มขั้นเตรียมส่งมอบ' : '🧾 ยังไม่มีข้อมูลขั้นเตรียมส่งมอบใน Sheet')}`
  })
  return { n: hit.length, text: lines.join('\n\n') }
}

// (v1.0.1632) ถามขั้นเตรียมส่งมอบของลูกค้าที่ยังไม่มีใบจอง ("ลูกค้าทดสอบ5 แจ้งประกันหรือยัง") → บอกตรงๆ ว่ายังไม่มีใบจอง
// แทนการตอบรายการรถทั้งร้าน · ชื่อที่ตรงกับเซลส์ไม่นับ (อาจหมายถึงเซลส์)
export function prepNoBookingText(customers = [], q = '', { sellers = [] } = {}) {
  const s = String(q || '').replace(/\s+/g, '')
  const sell = new Set(sellers.map(n => nameKey(n)).filter(Boolean))
  const hit = (customers || []).filter(c => {
    if (!c || c.deleted) return false
    const k = nameKey(c.firstName || c.name || c.fullName)
    return k.length >= 3 && !sell.has(k) && s.includes(k)
  })
  if (!hit.length || hit.length > 3) return null
  const STAGE = { lead: 'Lead', pp: 'Prospect', booked: 'จองแล้ว', delivered: 'ส่งมอบแล้ว' }
  return { n: 0, text: hit.map(c => `👤 ${[c.firstName, c.lastName].filter(Boolean).join(' ') || c.name || 'ลูกค้า'}${c.stage ? ' · ' + (STAGE[c.stage] || c.stage) : ''}${c.assignedTo ? ' · 👤 ' + c.assignedTo : ''}\n🧾 ${c.isLost ? 'เสียดีลแล้ว — ' : ''}ยังไม่มีใบจองในระบบ จึงยังไม่มีขั้นเตรียมส่งมอบ (แจ้งประกัน/เลขรับแจ้ง/ป้ายแดง)`).join('\n\n') }
}

// (v1.0.1573) สรุปรายเซลส์: แต่ละคนมีรถเตรียมส่งมอบกี่คัน ยังขาดกี่คัน เลยกำหนดกี่คัน (หัวหน้าดูว่าใครต้องเร่ง)
export function deliveryPrepBySellerText(bookings = [], { today, ahead = 7 } = {}) {
  const { steps, rows } = deliveryPrepRows(bookings, { today, ahead })
  if (!steps.length) return { n: 0, text: '🚗 ยังไม่มีข้อมูลขั้นเตรียมส่งมอบในใบจอง — กรอกใน Sheet แล้วกด 🔄 ซิงก์ Sheet' }
  if (!rows.length) return { n: 0, text: `🚗 ไม่มีรถที่กำลังเตรียมส่งมอบใน ${ahead} วันนี้` }
  const m = new Map()
  rows.forEach(r => {
    const k = String(r.b.salesName || '').trim() || '(ไม่ระบุเซลส์)'
    const x = m.get(k) || { k, n: 0, inc: 0, late: 0, lateSteps: {} }
    x.n++; if (r.missing.length) x.inc++
    if (r.late.length) { x.late++; r.late.forEach(l => { x.lateSteps[l] = (x.lateSteps[l] || 0) + 1 }) }
    m.set(k, x)
  })
  const list = [...m.values()].sort((a, b) => b.late - a.late || b.inc - a.inc || b.n - a.n)
  return { n: rows.length, text: [`👥 เตรียมส่งมอบรายเซลส์ (${rows.length} คัน ใน ${ahead} วัน)`,
    ...list.map(x => `• ${x.k} — ${x.n} คัน · ${x.inc ? `ยังขาด ${x.inc}` : '✅ ครบ'}${x.late ? ` · ⛔ เลยกำหนด ${x.late} (${Object.entries(x.lateSteps).map(([a, b]) => `${a} ${b}`).join(', ')})` : ''}`)].join('\n') }
}

// ข้อความตอบ LAMI / LINE: ถึงขั้นไหนแล้ว ขาดอะไร
export function deliveryPrepText(bookings = [], { today, ahead = 7, seller = '', max = 10, focus = '', done = false, day = '' } = {}) {
  // (v1.0.1651) day = 'today' | 'tomorrow' → เฉพาะคันที่นัดส่งมอบวันนั้น
  const want = day === 'today' ? 0 : day === 'tomorrow' ? 1 : null
  const target = want == null ? '' : new Date(dayNum(today) * 86400e3 + want * 86400e3).toISOString().slice(0, 10)
  const keep = want == null ? null : b => isDate(b.deliveryDate) && String(b.deliveryDate).slice(0, 10) === target
  const { steps, rows, incomplete, late } = deliveryPrepRows(bookings, { today, ahead, seller, keep })
  const scope = want == null ? 'รถเตรียมส่งมอบ' : `รถส่งมอบ${day === 'today' ? 'วันนี้' : 'พรุ่งนี้'} (${dmy(target)})`
  if (want != null && steps.length && !rows.length) return { n: 0, text: `🚗 ไม่มีนัดส่งมอบ${day === 'today' ? 'วันนี้' : 'พรุ่งนี้'} ${dmy(target)}` }
  if (!steps.length) return { n: 0, text: '🚗 ยังไม่มีข้อมูลขั้นเตรียมส่งมอบในใบจอง (คอลัมน์ Allocate / แจ้งประกัน / เลขรับแจ้ง ฯลฯ ใน Sheet ยังว่างทุกใบ) — กรอกใน Sheet แล้วกด 🔄 ซิงก์ Sheet' }
  if (!rows.length) return { n: 0, text: `🚗 ไม่มีรถที่กำลังเตรียมส่งมอบใน ${ahead} วันนี้` }
  // focus = เจาะขั้นเดียว เช่น "แจ้งประกันหรือยัง" / "ได้เลขรับแจ้งหรือยัง"
  if (focus) {
    const lack = rows.filter(r => r.missing.includes(focus))
    if (!steps.some(s => s.label === focus)) return { n: 0, text: `🚗 ยังไม่มีใบไหนกรอกช่อง ${focus} ใน Sheet เลย จึงตรวจไม่ได้` }
    if (done) {
      const st = steps.find(x => x.label === focus)
      const got = rows.filter(r => !r.missing.includes(focus))
      if (!got.length) return { n: 0, text: `🚗 รถที่เตรียมส่งมอบ ${rows.length} คัน ยังไม่มีคันไหน${/^เลข/.test(focus) ? 'ได้' : ''}${focus}` }
      return { n: got.length, text: [`✅ ${/^เลข/.test(focus) ? 'ได้' : ''}${focus}${/[A-Za-z]$/.test(focus) ? " " : ""}แล้ว ${got.length} จาก ${rows.length} คันที่เตรียมส่งมอบ`,
        ...got.slice(0, max).map(r => { const fl = stepFlags(r.b, [st])[0]; return `• ${name(r.b)}${car(r.b) ? ' · ' + car(r.b) : ''}${fl.val ? ' · ' + fl.val : ''}${fl.at ? ' · ' + dmy(fl.at) : ''}${r.b.salesName ? ' · ' + r.b.salesName : ''}` }),
        ...(got.length > max ? [`…และอีก ${got.length - max} คัน`] : [])].join('\n') }
    }
    if (!lack.length) return { n: 0, text: `✅ รถที่เตรียมส่งมอบ ${rows.length} คัน ${focus}ครบทุกคันแล้ว` }
    return { n: lack.length, text: [`🚗 ยังไม่ได้${/^[A-Za-z]/.test(focus) ? " " : ""}${focus} ${lack.length} จาก ${rows.length} คันที่เตรียมส่งมอบ`,
      ...lack.slice(0, max).map(r => `• ${r.late.includes(focus) ? '⛔ ' : ''}${name(r.b)}${car(r.b) ? ' · ' + car(r.b) : ''} · ${whenText(r)}${r.b.salesName ? ' · ' + r.b.salesName : ''}`),
      ...(lack.length > max ? [`…และอีก ${lack.length - max} คัน`] : [])].join('\n') }
  }
  const ok = rows.length - incomplete.length
  return { n: rows.length, text: [`🚗 ${scope} ${rows.length} คัน — ครบทุกขั้น ${ok} · ยังขาด ${incomplete.length}${late.length ? ` · ⛔ เลยกำหนด ${late.length}` : ''}`,
    ...rows.slice(0, max).map(r => `• ${name(r.b)}${car(r.b) ? ' · ' + car(r.b) : ''} · ${whenText(r)}\n   ${r.missing.length ? `ถึงขั้น ${r.done.length}/${r.done.length + r.missing.length} · ${r.late.length ? '⛔ ' : ''}${lackText(r)}` : '✅ ครบทุกขั้น'}`),
    ...(rows.length > max ? [`…และอีก ${rows.length - max} คัน`] : []),
    `ℹ️ ขั้นที่ตรวจ: ${steps.map(s => s.label + (s.due != null ? ` (${dueText(s)})` : '')).join(' → ')}`].join('\n') }
}

// (v1.0.1612) งานหลังส่งมอบที่ยังค้าง (ให้สายชาร์จ / ส่งมอบใน DMS / จดทะเบียน / ป้ายขาว …) — ส่งมอบแล้วไม่เกิน 60 วัน
// focus = เจาะขั้นเดียว เช่น "ส่งมอบใน DMS" (ถามว่า "ลง DMS ครบยัง")
export function afterDeliveryText(bookings = [], { today, seller = '', max = 10, focus = '' } = {}) {
  const { steps, rows } = afterDeliveryRows(bookings, { today, seller })
  if (!steps.length) return { n: 0, text: '📄 ยังไม่มีข้อมูลงานหลังส่งมอบในใบจอง (คอลัมน์ ให้สายชาร์จ / ส่งมอบDMS / การจดทะเบียน / ป้ายขาว ใน Sheet ยังว่างทุกใบ) — กรอกใน Sheet แล้วกด 🔄 ซิงก์ Sheet' }
  const when = r => `ส่งมอบ ${dmy(r.dd)} (${r.days} วัน)`
  if (focus) {
    if (!steps.some(x => x.label === focus)) return { n: 0, text: `📄 ยังไม่มีใบไหนกรอกช่อง ${focus} ใน Sheet เลย จึงตรวจไม่ได้` }
    const lack = rows.filter(r => r.missing.includes(focus))
    if (!lack.length) return { n: 0, text: `✅ รถที่ส่งมอบใน 60 วันนี้ ${focus}ครบทุกคันแล้ว` }
    return { n: lack.length, text: [`📄 ยังไม่ได้${focus} ${lack.length} คัน (ส่งมอบใน 60 วันนี้)`,
      ...lack.slice(0, max).map(r => `• ${r.late.includes(focus) ? '⛔ ' : ''}${name(r.b)}${car(r.b) ? ' · ' + car(r.b) : ''} · ${when(r)}${r.b.salesName ? ' · ' + r.b.salesName : ''}`),
      ...(lack.length > max ? [`…และอีก ${lack.length - max} คัน`] : [])].join('\n') }
  }
  if (!rows.length) return { n: 0, text: '✅ งานหลังส่งมอบ (60 วันนี้) ครบทุกคันแล้ว' }
  const late = rows.filter(r => r.late.length).length
  return { n: rows.length, text: [`📄 งานหลังส่งมอบที่ยังค้าง ${rows.length} คัน${late ? ` · ⛔ เกินกำหนด ${late}` : ''}`,
    ...rows.slice(0, max).map(r => `• ${name(r.b)}${car(r.b) ? ' · ' + car(r.b) : ''} · ${when(r)}\n   ${r.late.length ? '⛔ ' : ''}${lackText(r)}`),
    ...(rows.length > max ? [`…และอีก ${rows.length - max} คัน`] : []),
    `ℹ️ ขั้นที่ตรวจ: ${steps.map(x => x.label + (x.dueAfter != null ? ` (ภายใน ${x.dueAfter} วัน)` : '')).join(' → ')}`].join('\n') }
}

// บรรทัดสำหรับ LINE 09:00 — เฉพาะคันที่ยังขาดขั้น (ส่งภายใน 3 วัน/เลยวันส่ง ขึ้นก่อน) + งานหลังส่งมอบที่ค้าง
export function deliveryPrepMorningLines(bookings = [], today, { max = 6 } = {}) {
  const { steps, incomplete, late } = deliveryPrepRows(bookings, { today, ahead: 7 })
  const out = []
  if (steps.length && incomplete.length) {
    // คันที่มีขั้นเลยกำหนดขึ้นก่อน
    const list = [...late, ...incomplete.filter(r => !r.late.length)]
    out.push(`🚗 เตรียมส่งมอบยังไม่ครบ ${incomplete.length} คัน${late.length ? ` · ⛔ เลยกำหนด ${late.length} คัน` : ''}`)
    list.slice(0, max).forEach(r => out.push(`• ${r.late.length ? '⛔ ' : ''}${name(r.b)}${car(r.b) ? ' ' + car(r.b) : ''} · ${whenText(r)}${r.b.salesName ? ' · ' + r.b.salesName : ''}\n   ${lackText(r)}`))
    if (list.length > max) out.push(`…และอีก ${list.length - max} คัน`)
  }
  // (v1.0.1565) รถ Allocate แล้วค้างนาน (≥ 14 วันจากวันที่ Allocate) — ต้นทุนจม/ลูกค้ารอ
  const stuck = allocatedAging(bookings, { today }).filter(r => r.days != null && r.days >= 14)
  if (stuck.length) out.push(`⏳ Allocate แล้วค้าง ≥14 วัน ${stuck.length} คัน: ${stuck.slice(0, 3).map(r => `${name(r.b)} ${r.days} วัน`).join(' · ')}${stuck.length > 3 ? ' …' : ''} (พิมพ์ "allocate" ดูทั้งหมด)`)
  const after = afterDeliveryRows(bookings, { today })
  if (after.steps.length && after.rows.length) {
    const cnt = {}
    after.rows.forEach(r => r.missing.forEach(m => { cnt[m] = (cnt[m] || 0) + 1 }))
    const lateA = after.rows.filter(r => r.late.length)
    out.push(`📄 ส่งมอบแล้วงานทะเบียนยังค้าง ${after.rows.length} คัน: ${Object.entries(cnt).map(([k, v]) => `${k} ${v}`).join(' · ')}${lateA.length ? `\n   ⛔ เกินกำหนด ${lateA.length} คัน: ${lateA.slice(0, 3).map(r => `${name(r.b)} (${r.late.join(', ')})`).join(' · ')}${lateA.length > 3 ? ' …' : ''}` : ''}`)
  }
  return out
}

// (v1.0.1576) สรุปจันทร์: งานเตรียมส่งมอบ/หลังส่งมอบที่เลยกำหนด นับเป็นคัน + ขั้นที่ค้างบ่อย (ไม่มีชื่อลูกค้า) — ไม่มีอะไรเลยกำหนด/ไม่ใช้คอลัมน์ = null
export function deliveryPrepWeekLine(bookings = [], today) {
  const pre = deliveryPrepRows(bookings, { today }).late
  const post = afterDeliveryRows(bookings, { today }).rows.filter(r => r.late.length)
  if (!pre.length && !post.length) return null
  const top = rows => {
    const c = {}
    for (const r of rows) for (const l of r.late) c[l] = (c[l] || 0) + 1
    return Object.entries(c).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k, v]) => `${k} ${v}`).join(' · ')
  }
  const parts = []
  if (pre.length) parts.push(`ก่อนส่งมอบเลยกำหนด ${pre.length} คัน (${top(pre)})`)
  if (post.length) parts.push(`หลังส่งมอบเกินกำหนด ${post.length} คัน (${top(post)})`)
  return `🧾 งานเตรียมส่งมอบ: ${parts.join(' · ')} — พิมพ์ "เตรียมส่งมอบ" ดูรายคัน`
}

// (v1.0.1577) หน้าเตรียมส่งมอบ ปุ่ม "📋 คัดลอกส่งกลุ่ม" — รายการที่กรองอยู่ เป็นข้อความวางใน LINE กลุ่มทีมได้ทันที (เฉพาะคันที่ยังขาด)
export function prepCopyText(rows = [], { today = '', isAfter = false, title = '' } = {}) {
  const list = (rows || []).filter(r => r && r.missing && r.missing.length)
  const head = `${isAfter ? '📄 งานหลังส่งมอบที่ยังค้าง' : '🧾 รถเตรียมส่งมอบที่ยังไม่ครบ'}${title ? ` (${title})` : ''} ${list.length} คัน${today ? ` · ข้อมูล ${dmy(today)}` : ''}`
  if (!list.length) return `${head}\n✅ ครบทุกคันแล้ว`
  const when = r => isAfter ? `ส่งมอบ ${dmy(r.dd)} (${r.days} วันก่อน)`
    : r.days == null ? 'ยังไม่นัดวันส่ง' : r.days < 0 ? `เลยวันส่ง ${-r.days} วัน` : r.days === 0 ? 'ส่งวันนี้' : r.days === 1 ? 'ส่งพรุ่งนี้' : `ส่ง ${dmy(r.dd)}`
  const lines = list.map((r, i) => {
    const b = r.b || {}
    const car = [b.brand, b.model].map(x => String(x || '').trim()).filter(Boolean).join(' ')
    const who = [String(b.custName || b.customerName || '').trim() || 'ลูกค้า', car, when(r), String(b.salesName || '').trim()].filter(Boolean).join(' · ')
    return `${i + 1}. ${who}\n   ${r.late && r.late.length ? '⛔ ' : ''}${lackText(r)}`
  })
  return [head, ...lines].join('\n')
}

// (v1.0.1579) LINE ส่วนตัวเซลส์ 09:00: รถของฉันที่จะส่งมอบใน 7 วันแต่ขั้นยังไม่ครบ (เลยกำหนดขึ้นก่อน) + งานหลังส่งมอบของฉันที่เกินกำหนด
// isMine(b) = ใบของเซลส์คนนี้ (worker ใช้ normSalesName) · ไม่มีอะไรค้าง/ร้านไม่ใช้คอลัมน์ = []
export function sellerPrepLines(bookings = [], today, isMine = () => true, { max = 4 } = {}) {
  const { steps, incomplete, late } = deliveryPrepRows(bookings, { today, ahead: 7, keep: isMine })
  const out = []
  if (steps.length && incomplete.length) {
    const list = [...late, ...incomplete.filter(r => !r.late.length)]
    out.push(`🚗 รถของคุณที่เตรียมส่งมอบยังไม่ครบ ${incomplete.length} คัน${late.length ? ` · ⛔ เลยกำหนด ${late.length}` : ''}`)
    list.slice(0, max).forEach(r => out.push(`  • ${r.late.length ? '⛔ ' : ''}${name(r.b)}${car(r.b) ? ' ' + car(r.b) : ''} · ${whenText(r)}\n     ${lackText(r)}`))
    if (list.length > max) out.push(`  …และอีก ${list.length - max} คัน (พิมพ์ "เตรียมส่งมอบ")`)
  }
  const lateA = afterDeliveryRows(bookings, { today, keep: isMine }).rows.filter(r => r.late.length)
  if (lateA.length) out.push(`📄 งานหลังส่งมอบของคุณเกินกำหนด ${lateA.length} คัน: ${lateA.slice(0, 3).map(r => `${name(r.b)} (${r.late.join(', ')})`).join(' · ')}${lateA.length > 3 ? ' …' : ''}`)
  return out
}

// (v1.0.1595) ซิงก์ Sheet: ขั้นที่เพิ่งเปลี่ยนจาก "ยังไม่ทำ" เป็น "ทำแล้ว" → จดวันที่ทำไว้ใน stepDates (Sheet ไม่มีช่องวันที่ของขั้นเหล่านี้)
// คืน stepDates ใหม่ (รวมของเดิม) หรือ null ถ้าไม่มีขั้นไหนเพิ่งเสร็จ
export function newStepDates(existing = {}, patch = {}, today = '') {
  if (!today) return null
  const after = { ...existing, ...patch }
  let out = null
  for (const s of [...PREP_STEPS, ...AFTER_STEPS]) {
    if (!(s.f in patch)) continue
    if (!stepDone(existing, s) && stepDone(after, s)) { out = out || { ...(existing.stepDates || {}) }; if (!out[s.f]) out[s.f] = today }
  }
  return out
}

// (v1.0.1596) รายงาน 18:00: วันนี้งานเตรียมส่งมอบ/หลังส่งมอบคืบหน้ากี่ขั้น (จาก stepDates ที่จดตอนซิงก์ Sheet) — ไม่มี = null
export function prepProgressLine(bookings = [], day) {
  const c = {}
  let n = 0
  const cars = new Set()
  for (const b of bookings || []) {
    if (!b || b.deleted || !b.stepDates) continue
    for (const s of [...PREP_STEPS, ...AFTER_STEPS]) {
      if (String(b.stepDates[s.f] || '').slice(0, 10) === day) { c[s.label] = (c[s.label] || 0) + 1; n++; cars.add(b) }
    }
  }
  if (!n) return null
  return `✅ วันนี้งานเตรียมส่งมอบ/ทะเบียนคืบหน้า ${n} ขั้น (${cars.size} คัน): ${Object.entries(c).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join(' · ')}`
}
