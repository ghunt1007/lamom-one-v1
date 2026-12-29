// (v1.0.2908) 💸 ใบแจ้งโอน/รายงานจ่ายเงินค่ารถจากไฟแนนซ์เข้าร้าน (คันเดียวหรือหลายคัน)
// → จับคู่ใบจองทีละคัน ลงว่า "ไฟแนนซ์โอนค่ารถแล้ว" และบอกคันที่ส่งมอบแล้วแต่เงินยังไม่เข้า
// ช่องในใบจอง: finPaidAmount · finPaidDate · finPaidRef — ฟังก์ชันล้วน ใช้ทั้งเว็บและ LINE
import { vinK } from './vin.js'
import { isCancelled, isDelivered } from './bookingStatus.js'
import { isCashBooking } from './finance.js'
import { looseNum, looseDate } from './looseRead.js'

export const FIN_PAY_FIELDS = ['bookingNo', 'dealerPortalNo', 'custName', 'customerName', 'vin', 'model', 'status', 'salesName', 'financeCo', 'finStatus', 'financeAmount', 'cutDate', 'actualDeliveryDate', 'finPaidAmount', 'finPaidDate', 'finPaidRef', 'finWaitWhy', 'finWaitNext', 'rightsOnly', 'deleted']
// เริ่มตามเงินตั้งแต่วันที่มีฟังก์ชันนี้ (รถที่ส่งมอบก่อนหน้านั้นไม่มีข้อมูลในแอป จะไม่ขึ้นว่าค้าง)
export const FIN_PAY_SINCE = '2026-12-24'

const s = (v, n) => String(v ?? '').trim().slice(0, n)
const bkK = v => String(v || '').toUpperCase().replace(/[\s-]/g, '')
const nameK = v => String(v || '').trim().replace(/^(นางสาว|นาง|นาย|น\.ส\.|นส\.|คุณ|mr\.?|mrs\.?|ms\.?)\s*/i, '').replace(/\s+/g, '').toLowerCase()
const baht = v => Number(v || 0).toLocaleString('en-US', { maximumFractionDigits: 2 })
const dmy = d => { const [y, m, x] = String(d || '').slice(0, 10).split('-'); return x ? `${x}/${m}/${Number(y) + 543}` : '' }
const satang = v => Math.round((Number(looseNum(v)) || 0) * 100) / 100

export function cleanFinPayRows(rows = [], max = 80) {
  return (Array.isArray(rows) ? rows : []).filter(x => x && typeof x === 'object')
    .map(x => ({ custName: s(x.custName, 80), bookingNo: s(x.bookingNo, 40), vin: vinK(x.vin).slice(0, 17), bank: s(x.bank, 60), loanAmount: satang(x.loanAmount), amount: satang(x.amount), date: looseDate(x.date) || '', ref: s(x.ref, 40), note: s(x.note, 120) }))
    .filter(x => x.amount > 0 && (x.custName || x.bookingNo || x.vin)).slice(0, max)
}

/** state: ok (ลงได้) · same (ลงแล้ว) · diff (ลงไว้คนละยอด) · many · missing */
export function finPayPlan(rows = [], bookings = []) {
  const live = (bookings || []).filter(b => b && !b.deleted && !b.rightsOnly && !isCancelled(b))
  const used = new Set()
  const out = (rows || []).map(row => {
    let hits = row.bookingNo ? live.filter(b => [b.bookingNo, b.dealerPortalNo].some(n => bkK(n) && bkK(n) === bkK(row.bookingNo))) : []
    if (!hits.length && row.vin.length >= 6) hits = live.filter(b => { const v = vinK(b.vin); return v.length >= 11 && (v.endsWith(row.vin) || (row.vin.length >= 11 && row.vin.endsWith(v))) })
    // หาจากชื่อได้ แต่ห้ามจับใบที่มีเลขตัวถังคนละคัน
    if (!hits.length && nameK(row.custName)) hits = live.filter(b => nameK(b.custName || b.customerName) === nameK(row.custName) && !isCashBooking(b) && !(row.vin.length >= 11 && vinK(b.vin).length >= 11))
    if (hits.length > 1) { // ลูกค้าซื้อหลายคัน → ใบที่ยอดจัดตรง
      const near = hits.filter(b => row.loanAmount > 0 && Math.abs((Number(b.financeAmount) || 0) - row.loanAmount) < 1)
      if (near.length === 1) hits = near
    }
    if (!hits.length) return { row, b: null, state: 'missing' }
    if (hits.length > 1) return { row, b: null, state: 'many', n: hits.length }
    const b = hits[0], have = Number(b.finPaidAmount) || 0
    if (have > 0) return { row, b, state: Math.abs(have - row.amount) < 1 ? 'same' : 'diff', have }
    if (used.has(b.id)) return { row, b, state: 'diff', have: 0 }
    used.add(b.id)
    const loan = row.loanAmount || Number(b.financeAmount) || 0
    return { row, b, state: 'ok', short: loan > 0 && loan - row.amount >= 1 ? Math.round((loan - row.amount) * 100) / 100 : 0 }
  })
  const n = st => out.filter(x => x.state === st).length
  return { rows: out, ok: out.filter(x => x.state === 'ok'), same: n('same'), diff: n('diff'), many: n('many'), missing: n('missing'), sum: Math.round((rows || []).reduce((t, r) => t + r.amount, 0) * 100) / 100 }
}
/** ข้อมูลที่ลงในใบจอง (ไม่มีวันที่ในเอกสาร = วันที่บันทึก) */
export const finPayPatch = (x, today) => ({ finPaidAmount: x.row.amount, finPaidDate: x.row.date || today, finPaidRef: x.row.ref || '' })

export function finPayLines(fp, { max = 12 } = {}) {
  if (!fp?.rows?.length) return []
  const why = x => x.state === 'same' ? 'ลงไว้แล้ว' : x.state === 'missing' ? 'ไม่พบใบจองในแอป' : x.state === 'many' ? `ชื่อนี้มี ${x.n} ใบจอง — ลงเอง`
    : x.state === 'diff' ? (x.have ? `ลงไว้แล้ว ${baht(x.have)} บาท — ตรวจก่อน` : 'ซ้ำในเอกสาร — ตรวจก่อน') : x.short ? `น้อยกว่ายอดจัด ${baht(x.short)} บาท${x.row.note ? ` (${x.row.note})` : ''}` : 'ครบตามยอดจัด'
  const show = [...fp.rows].sort((a, b) => (a.state === 'same') - (b.state === 'same'))
  return [`💸 ไฟแนนซ์โอนค่ารถ ${fp.rows.length} คัน รวม ${baht(fp.sum)} บาท`,
    ...show.slice(0, max).map(x => `• ${x.b?.custName || x.row.custName || x.row.bookingNo || x.row.vin}${x.row.bank ? ` · ${x.row.bank}` : ''} · ${baht(x.row.amount)} บาท${x.row.date ? ` · ${dmy(x.row.date)}` : ''} · ${why(x)}`),
    ...(show.length > max ? [`…อีก ${show.length - max} คัน`] : [])]
}

// (v1.0.3382) ตามเงินค่ารถจากไฟแนนซ์: ติดเพราะอะไร ตามอีกทีวันไหน และธนาคารนี้ปกติโอนกี่วัน
export const WAIT_WHY = ['ขาดเอกสารลูกค้า', 'รอเล่มทะเบียนหรือใบรับรถ', 'สัญญาต้องแก้', 'รอธนาคารตรวจ', 'ยังไม่ได้ส่งเอกสารเบิก']
const deliveredOn = b => String(b.actualDeliveryDate || b.cutDate || '').slice(0, 10)
/** วันกลาง ๆ ตั้งแต่ส่งมอบถึงเงินเข้า แยกธนาคาร · น้อยกว่า 3 คันยังไม่บอก → { 'ทีทีบี': 3 } */
export function payoutSpeed(bookings = []) {
  const by = {}
  for (const b of bookings || []) {
    const d = b && !b.deleted && Number(b.finPaidAmount) > 0 ? (Date.parse(b.finPaidDate) - Date.parse(deliveredOn(b))) / 864e5 : NaN
    if (d >= 0 && d < 120 && b.financeCo) (by[b.financeCo] ||= []).push(d)
  }
  return Object.fromEntries(Object.entries(by).filter(([, l]) => l.length >= 3).map(([k, l]) => [k, l.sort((a, b) => a - b)[Math.floor(l.length / 2)]]))
}
/** ช้ากว่าปกติของธนาคารนั้นเกิน 2 วัน · ยังไม่รู้จังหวะของธนาคาร = 7 วัน */
export const payoutLate = (x, speed = {}) => x.days >= (speed[x.b.financeCo] == null ? 7 : Math.max(3, speed[x.b.financeCo] + 3))
export const waitText = (b, today = '') => b.finWaitWhy ? `${b.finWaitWhy}${b.finWaitNext ? ` · ตามอีกที ${dmy(b.finWaitNext)}${b.finWaitNext < today ? ' เลยแล้ว' : b.finWaitNext === today ? ' วันนี้' : ''}` : ''}` : ''

/** รถที่ส่งมอบแล้ว จัดไฟแนนซ์ แต่ยังไม่ได้ลงว่าไฟแนนซ์โอนเงินค่ารถเข้าร้าน → เรียงค้างนานสุดก่อน */
export function finPayWaiting(bookings = [], today = '', { since = FIN_PAY_SINCE } = {}) {
  const t0 = Date.parse(today + 'T00:00:00Z')
  return (bookings || []).flatMap(b => {
    if (!b || b.deleted || b.rightsOnly || !isDelivered(b) || isCashBooking(b) || Number(b.finPaidAmount) > 0 || !(Number(b.financeAmount) > 0)) return []
    const at = String(b.actualDeliveryDate || b.cutDate || '').slice(0, 10)
    if (!/^\d{4}-\d{2}-\d{2}$/.test(at) || at < since || at > today) return []
    return [{ b, at, days: Math.floor((t0 - Date.parse(at + 'T00:00:00Z')) / 864e5) }]
  }).sort((x, y) => y.days - x.days)
}

// (v1.0.2909) ถาม "ไฟแนนซ์ยังไม่โอนค่ารถคันไหนบ้าง" (LAMI + LINE)
export function isFinPayQuestion(q = '') {
  const s = String(q).replace(/\s+/g, '')
  if (/ลูกค้า(?:ยัง|โอน)|คืนเงิน|เงินจอง|มัดจำ|ดาวน์/.test(s)) return false
  return /(?:ไฟแนนซ์|ไฟแนนท์|ธนาคาร|แบงก์|แบงค์).{0,12}(?:ยังไม่|ไม่ได้|รอ|ค้าง).{0,6}(?:โอน|จ่าย)|รอ(?:ไฟแนนซ์|ธนาคาร|แบงก์|แบงค์)(?:โอน|จ่าย)|ค่ารถ(?:ที่)?(?:ยังไม่เข้า|ค้างโอน|ค้างรับ)|(?:รอ|ค้าง)(?:โอน|รับ)(?:เงิน)?ค่ารถ|(?:ยังไม่|ไม่)ได้(?:รับ)?เงิน(?:จาก)?(?:ไฟแนนซ์|ไฟแนนท์|ธนาคาร|แบงก์|แบงค์)|เงิน(?:จาก)?(?:ไฟแนนซ์|ไฟแนนท์|ธนาคาร|แบงก์|แบงค์)(?:ยัง)?(?:ไม่)?(?:เข้า|โอนมา)(?:หรือ)?ยัง/.test(s) // (v1.0.3209) "ส่งมอบแล้วยังไม่ได้เงินจากไฟแนนซ์"
}
export function finPayAnswer(bookings = [], today = '', { max = 10, showSeller = true } = {}) {
  const w = finPayWaiting(bookings, today)
  if (!w.length) return { n: 0, text: `✅ ไม่มีรถที่ส่งมอบแล้วรอไฟแนนซ์โอนค่ารถ (นับรถที่ส่งมอบตั้งแต่ ${dmy(FIN_PAY_SINCE)})` }
  return { n: w.length, text: [`💸 ส่งมอบแล้ว รอไฟแนนซ์โอนค่ารถ ${w.length} คัน รวม ${baht(w.reduce((t, x) => t + Number(x.b.financeAmount), 0))} บาท`,
    ...w.slice(0, max).map(({ b, at, days }) => [`• ${b.custName || b.bookingNo || '-'}`, b.model, b.financeCo, `${baht(b.financeAmount)} บาท`, `ส่งมอบ ${dmy(at)} (${days} วัน)`, waitText(b, today), showSeller && b.salesName ? `👤 ${b.salesName}` : ''].filter(Boolean).join(' · ')),
    ...(w.length > max ? [`…อีก ${w.length - max} คัน`] : []), '💡 เงินเข้าแล้ว: โยนใบแจ้งโอนของไฟแนนซ์เข้ามา หรือกด "เงินเข้าแล้ว" ในหน้าภาพรวมการเงิน'].join('\n') }
}
/** บรรทัดรายงาน 09:00 — เฉพาะที่ค้างเกินกำหนด หรือถึงวันที่นัดตาม */
export function finPayMorningLine(bookings = [], today = '', { min = 7 } = {}) {
  const w = finPayWaiting(bookings, today).filter(x => x.days >= min || (x.b.finWaitNext && x.b.finWaitNext <= today))
  return w.length ? `💸 ไฟแนนซ์ยังไม่โอนค่ารถ ต้องตามวันนี้ ${w.length} คัน: ${w.slice(0, 3).map(x => `${x.b.custName || x.b.bookingNo || '-'} (${x.days} วัน${x.b.finWaitWhy ? ` ${x.b.finWaitWhy}` : ''})`).join(', ')}${w.length > 3 ? ` …อีก ${w.length - 3}` : ''}` : ''
}
/** เงินเข้าใน Statement ร้านที่ยอดเท่ากับยอดจัดของรถที่รอเงินอยู่ (ยอดไม่ซ้ำกันทั้งสองฝั่ง) → แถวแบบเดียวกับใบแจ้งโอน */
export function bankFinRows(txns = [], bookings = [], today = '') {
  const w = finPayWaiting(bookings, today), c = v => Math.round((Number(v) || 0) * 100)
  const ins = (txns || []).filter(t => c(t?.amount) > 0 && !t.matched)
  return ins.flatMap(t => {
    const hit = w.filter(x => c(x.b.financeAmount) === c(t.amount))
    if (hit.length !== 1 || ins.filter(x => c(x.amount) === c(t.amount)).length !== 1) return []
    const { b, at } = hit[0], d = String(t.date || '').slice(0, 10)
    if (!d || Date.parse(d) < Date.parse(at) - 30 * 864e5) return []
    return [{ custName: b.custName || '', bookingNo: b.bookingNo || '', vin: vinK(b.vin), bank: b.financeCo || '', loanAmount: Number(b.financeAmount), amount: Number(t.amount), date: d, ref: '', note: '' }]
  })
}
