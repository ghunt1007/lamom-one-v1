// (v1.0.2786) 💰 ใบแจ้งค่าคอม/เงินได้การขาย (จากบริษัท/บัญชี) → เทียบกับใบจองในแอปทีละคัน
// จับ "ค่าคอมตกหล่น": คันที่ส่งมอบแล้วในเดือนนั้นแต่ไม่มีในใบ หรือยอดในใบน้อยกว่า "เงินได้รวม" ที่ลงไว้
// อ่านอย่างเดียว ไม่แก้ใบจอง · ตัวเลขไม่เก็บลงประวัติเอกสาร (เพื่อนร่วมทีมเปิดดูได้) — ดูได้เฉพาะหน้าจอคนที่โยน
import { linkHistorySafe } from './docLinks.js'
import { DELIVERED_STATUSES } from './bookingStatus.js'
import { deliveredMonth } from './salesIncome.js'
import { findBooking } from './bookingListDoc.js'
import { looseNum, looseDate, looseText } from './looseRead.js'

const s = (v, n) => looseText(v).slice(0, n)
const num = looseNum
const baht = n => Math.round(n).toLocaleString('th-TH')

export function cleanCommissionRows(rows = [], max = 120) {
  return (Array.isArray(rows) ? rows : []).filter(x => x && typeof x === 'object').map(x => ({
    custName: s(x.custName, 80), bookingNo: s(x.bookingNo, 40), vin: s(x.vin, 30).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 17), model: s(x.model, 60), phone: '', date: '',
    sales: s(x.sales, 60), amount: num(x.amount), month: (looseDate(`${s(x.month, 7)}-01`) || looseDate(`1/${s(x.month, 10)}`) || looseDate(`1 ${s(x.month, 24)}`)).slice(0, 7),
  })).filter(x => (x.custName || x.bookingNo || x.vin) && x.amount).slice(0, max)
}

/** whole = false: AI อ่านใบได้แค่บางส่วน → ไม่ฟันธงว่าคันไหน "ตกหล่น" (อาจอยู่ส่วนที่ยังไม่ได้อ่าน)
 *  month = เดือนของใบค่าคอม (ไม่รู้ → เดือนที่รถในใบส่งมอบมากที่สุด) */
export function commissionCheck(rows = [], bookings = [], { month = '', whole = true } = {}) {
  const all = (bookings || []).filter(b => b && !b.deleted && !b.rightsOnly)
  // ลูกค้าคนเดียวกันมีหลายบรรทัดในใบ (คอมขาย/คอมไฟแนนซ์) → รวมเป็นคันเดียว
  const byCar = new Map(), out = []
  for (const row of rows) {
    const hits = findBooking(row, all), b = hits.length === 1 ? hits[0] : null
    if (b && byCar.has(b.id)) { byCar.get(b.id).amount += row.amount; continue }
    const x = { row, b, amount: row.amount, n: hits.length }
    if (b) byCar.set(b.id, x)
    out.push(x)
  }
  for (const x of out) {
    const app = x.b ? Number(x.b.totalIncome) || 0 : 0
    x.app = app; x.delta = x.b && app ? x.amount - app : 0
    x.state = !x.b ? (x.n > 1 ? 'many' : 'missing') : !app ? 'noincome' : Math.abs(x.delta) < 1 ? 'same' : x.delta < 0 ? 'less' : 'more'
  }
  let m = month || rows.find(r => r.month)?.month || ''
  if (!m) { const c = {}; for (const x of out) { const k = x.b && deliveredMonth(x.b); if (k) c[k] = (c[k] || 0) + 1 } m = Object.entries(c).sort((a, b) => b[1] - a[1])[0]?.[0] || '' }
  const sellers = new Set(out.map(x => x.b?.salesName).filter(Boolean)), inDoc = new Set(out.filter(x => x.b).map(x => x.b.id))
  const omitted = whole && m && sellers.size ? all.filter(b => DELIVERED_STATUSES.includes(b.status) && deliveredMonth(b) === m && sellers.has(b.salesName) && !inDoc.has(b.id) && String(b.comPaid || '').trim().toUpperCase() !== 'Y') : []
  const n = st => out.filter(x => x.state === st).length
  return { rows: out, month: m, whole, omitted, total: out.reduce((t, x) => t + x.amount, 0), short: -out.reduce((t, x) => t + (x.state === 'less' ? x.delta : 0), 0), same: n('same'), less: n('less'), more: n('more'), many: n('many'), missing: n('missing'), noincome: n('noincome') }
}

/** (v1.0.2796) ใบค่าคอมหลายหน้า/หลายไฟล์ของเดือนเดียวกัน → รวมเป็นชุดเดียวก่อนเทียบ (ไม่งั้นหน้า 1 จะบอกว่าคันในหน้า 2 ตกหล่น)
 *  parts: { id, rows, month, ok (อ่านครบทั้งส่วน), grp, grpN (แบ่งจากไฟล์เดียวกันกี่ส่วน) } → [{ ids, rows, month, whole }] */
export function mergeCommission(parts = []) {
  const monthOf = p => p.month || (p.grp ? parts.find(x => x.grp === p.grp && x.month)?.month : '') || ''
  const by = new Map()
  for (const p of parts) { const m = monthOf(p), k = m ? `m${m}` : p.grp ? `g${p.grp}` : `i${p.id}`; if (!by.has(k)) by.set(k, { month: m, parts: [] }); by.get(k).parts.push(p) }
  const rowK = x => [x.custName.replace(/\s+/g, ''), x.bookingNo, x.vin, x.sales, x.amount].join('|')
  return [...by.values()].map(g => {
    const seen = new Set(), rows = []
    for (const p of g.parts) { const add = p.rows.filter(x => !seen.has(rowK(x))); rows.push(...add); add.forEach(x => seen.add(rowK(x))) } // ถ่ายหน้าเดิมซ้ำ = ไม่นับยอดซ้ำ
    const whole = g.parts.every(p => p.ok && (!p.grp || g.parts.filter(x => x.grp === p.grp).length >= p.grpN))
    return { ids: g.parts.map(p => p.id), rows, month: g.month, whole }
  })
}

const thMonth = m => m ? `${m.slice(5, 7)}/${Number(m.slice(0, 4)) + 543}` : ''
const nm = x => [x.b?.custName || x.row.custName || x.row.bookingNo, x.b?.model || x.row.model].filter(Boolean).join(' · ')
export function commissionLines(cc, { max = 15 } = {}) {
  if (!cc?.rows?.length) return []
  const show = cc.rows.filter(x => x.state !== 'same').sort((a, b) => ['less', 'missing', 'many', 'more', 'noincome'].indexOf(a.state) - ['less', 'missing', 'many', 'more', 'noincome'].indexOf(b.state))
  const what = x => ({ less: `⚠️ ได้น้อยกว่าที่ลงไว้ ${baht(-x.delta)} (ใบนี้ ${baht(x.amount)} / ในแอป ${baht(x.app)})`, more: `ได้มากกว่าที่ลงไว้ ${baht(x.delta)} (ใบนี้ ${baht(x.amount)} / ในแอป ${baht(x.app)})`, missing: `ใบนี้ ${baht(x.amount)} — ไม่พบใบจองในแอป`, many: `ใบนี้ ${baht(x.amount)} — ชื่อนี้มี ${x.n} ใบจอง ตรวจเอง`, noincome: `ใบนี้ ${baht(x.amount)} — ในแอปยังไม่ได้ลงเงินได้` })[x.state]
  const lines = [`💰 ค่าคอม${cc.month ? ` ${thMonth(cc.month)}` : ''}: ${cc.rows.length} คัน รวม ${baht(cc.total)} บาท${cc.same ? ` · ตรงกับแอป ${cc.same}` : ''}${cc.less ? ` · ได้น้อยกว่า ${cc.less} คัน (ขาด ${baht(cc.short)})` : ''}`]
  if (cc.omitted.length) lines.push(`❗ ส่งมอบแล้วเดือนนี้แต่ไม่มีในใบค่าคอม ${cc.omitted.length} คัน:`, ...cc.omitted.slice(0, max).map(b => `• ${[b.custName, b.model, b.bookingNo].filter(Boolean).join(' · ')}${Number(b.totalIncome) ? ` — ลงไว้ ${baht(Number(b.totalIncome))}` : ''}${b.salesName ? ` · 👤 ${b.salesName}` : ''}`))
  lines.push(...show.slice(0, max).map(x => `• ${nm(x)} — ${what(x)}`))
  if (show.length > max) lines.push(`…อีก ${show.length - max} คัน`)
  if (cc.whole === false) lines.push('✂️ อ่านใบนี้ได้แค่บางส่วน จึงยังไม่บอกว่ามีคันไหนตกหล่น — ยอดที่ขาดอาจอยู่ในส่วนอื่น')
  else if (!cc.omitted.length && !show.length) lines.push('✅ ตรงกับในแอปทุกคัน')
  return lines
}

/** ข้อความส่งบัญชี/ผู้จัดการ เฉพาะเรื่องที่ต้องตรวจ */
export function commissionAskText(cc) {
  const less = (cc?.rows || []).filter(x => x.state === 'less'), om = cc?.omitted || []
  if (cc?.whole === false || (!less.length && !om.length)) return ''
  return [`รบกวนตรวจค่าคอม${cc.month ? `เดือน ${thMonth(cc.month)}` : ''} ให้หน่อยครับ/ค่ะ`,
    ...(om.length ? [`ส่งมอบแล้วแต่ยังไม่มีในใบ ${om.length} คัน`, ...om.map(b => `• ${[b.custName, b.model, b.bookingNo].filter(Boolean).join(' · ')}`)] : []),
    ...(less.length ? [`ยอดไม่ตรง ${less.length} คัน`, ...less.map(x => `• ${nm(x)}: ในใบ ${baht(x.amount)} ควรได้ ${baht(x.app)} (ขาด ${baht(-x.delta)})`)] : [])].join('\n')
}

/** ประวัติเอกสารเปิดดูได้ทั้งทีม → ใบค่าคอมเก็บแค่ว่าเคยโยน ไม่เก็บตัวเลข */
export function historySafe(r) {
  return r?.category !== 'commission_list' ? linkHistorySafe(r) : { ...r, title: 'ใบแจ้งค่าคอม / เงินได้', summary: '💰 ไม่เก็บตัวเลขค่าคอมไว้ในประวัติ — อยากดูอีกครั้งให้โยนไฟล์เดิมใหม่', keyPoints: [], memory: '', cars: [] }
}
