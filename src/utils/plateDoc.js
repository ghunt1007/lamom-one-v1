// (v1.0.2779) 🪪 เอกสาร "ป้ายทะเบียน/เล่มทะเบียนที่มาถึงแล้ว" (รายการจากคนรับจดทะเบียน/ขนส่ง หลายคันหรือคันเดียว)
// → หาใบจองของแต่ละคัน เติมช่อง "ป้ายขาว" ที่ยังว่าง (ไม่ทับค่าที่มีอยู่) และบอกเซลส์ให้โทรนัดลูกค้ามารับ
// ฟังก์ชันล้วน ใช้ทั้งหน้าโยนเอกสารในเว็บและ LINE
import { isCancelled } from './bookingStatus.js'

const vinK = v => String(v || '').toUpperCase().replace(/[^A-Z0-9]/g, '')
const bkK = v => String(v || '').toUpperCase().replace(/[\s-]/g, '')
const plateK = v => String(v || '').replace(/[\s\-.]/g, '')
const nameK = v => String(v || '').trim().replace(/^(นางสาว|นาง|นาย|น\.ส\.|นส\.|คุณ|mr\.?|mrs\.?|ms\.?)\s*/i, '').replace(/\s+/g, '').toLowerCase()
/** เลขทะเบียนไทย: มีตัวเลข และไม่ใช่เลขตัวถัง */
export const looksPlate = v => { const p = plateK(v); return p.length >= 3 && p.length <= 40 && /\d/.test(p) && !/^[A-Z0-9]{11,}$/i.test(p) }
// เทียบเฉพาะหมวด+เลข ("1กข1234 กรุงเทพ" = "1กข 1234")
const plateCore = v => { const p = plateK(v); return (p.match(/^\d{0,2}[ก-ฮ]{1,3}\d{1,4}/) || [p])[0] }
export const samePlate = (a, b) => !!plateCore(a) && plateCore(a) === plateCore(b)

export function cleanPlateRows(rows = [], max = 80) {
  const s = (v, n) => String(v ?? '').trim().slice(0, n)
  return (Array.isArray(rows) ? rows : []).filter(x => x && typeof x === 'object')
    .map(x => ({ custName: s(x.custName, 80), bookingNo: s(x.bookingNo, 40), vin: vinK(x.vin).slice(0, 17), plate: [s(x.plate, 30), s(x.province, 30)].filter(Boolean).join(' '), model: s(x.model, 60) }))
    .filter(x => looksPlate(x.plate) && (x.custName || x.bookingNo || x.vin)).slice(0, max)
}

/** state: fill (ใบจองยังไม่มีป้ายขาว) · same · diff (มีป้ายอื่นอยู่) · many (ชื่อซ้ำหลายใบ) · missing */
export function plateListCheck(rows = [], bookings = []) {
  const live = (bookings || []).filter(b => b && !b.deleted && !b.rightsOnly && !isCancelled(b))
  const used = new Set()
  const out = (rows || []).map(row => {
    let hits = row.bookingNo ? live.filter(b => bkK(b.bookingNo) && bkK(b.bookingNo) === bkK(row.bookingNo)) : []
    if (!hits.length && row.vin.length >= 6) hits = live.filter(b => { const v = vinK(b.vin); return v.length >= 11 && (v.endsWith(row.vin) || (row.vin.length >= 11 && row.vin.endsWith(v))) })
    // VIN ในเอกสารไม่ตรงใบไหนเลย → หาจากชื่อได้ แต่ห้ามจับใบที่มีเลขตัวถังคนละคัน
    if (!hits.length && row.custName) hits = live.filter(b => nameK(b.custName || b.customerName) === nameK(row.custName) && !(row.vin.length >= 11 && vinK(b.vin).length >= 11))
    if (hits.length > 1) { const exact = hits.filter(b => samePlate(b.whitePlate, row.plate)); const open = hits.filter(b => !String(b.whitePlate || '').trim()); hits = exact.length ? exact.slice(0, 1) : open.length === 1 ? open : hits }
    if (!hits.length) return { row, b: null, state: 'missing' }
    if (hits.length > 1) return { row, b: null, state: 'many', n: hits.length }
    const b = hits[0], have = String(b.whitePlate || '').trim()
    if (used.has(b.id)) return { row, b, state: 'diff', app: 'ซ้ำในเอกสาร' }
    used.add(b.id)
    return { row, b, app: have, state: !have ? 'fill' : samePlate(have, row.plate) ? 'same' : 'diff' }
  })
  const n = st => out.filter(x => x.state === st).length
  const fill = out.filter(x => x.state === 'fill')
  const bySeller = {}
  for (const x of fill) if (x.b.salesName) (bySeller[x.b.salesName] = bySeller[x.b.salesName] || []).push(x)
  return { rows: out, fill, bySeller, same: n('same'), diff: n('diff'), many: n('many'), missing: n('missing') }
}

export function plateListLines(pc, { max = 12 } = {}) {
  if (!pc?.rows?.length) return []
  const st = { fill: 'ใบจองยังไม่มีป้ายขาว', same: 'มีในใบจองแล้ว', missing: 'ไม่พบใบจองในแอป' }
  const txt = x => x.state === 'diff' ? `ในใบจองเป็น ${x.app} — ตรวจก่อน` : x.state === 'many' ? `ชื่อนี้มี ${x.n} ใบจอง — ใส่เอง` : st[x.state]
  const show = [...pc.rows].sort((a, b) => (a.state === 'same') - (b.state === 'same'))
  const lines = [`🪪 ป้ายทะเบียนมาแล้ว ${pc.rows.length} คัน: ${[pc.fill.length && `เติมในใบจองได้ ${pc.fill.length}`, pc.same && `มีแล้ว ${pc.same}`, pc.diff && `ไม่ตรง ${pc.diff}`, pc.many && `ชื่อซ้ำ ${pc.many}`, pc.missing && `ไม่พบใบจอง ${pc.missing}`].filter(Boolean).join(' · ')}`,
    ...show.slice(0, max).map(x => `• ${x.row.plate} · ${x.b?.custName || x.row.custName || x.row.vin || '-'}${x.b?.model || x.row.model ? ' · ' + (x.b?.model || x.row.model) : ''} · ${txt(x)}${x.b?.salesName ? ' · 👤 ' + x.b.salesName : ''}`)]
  if (show.length > max) lines.push(`…อีก ${show.length - max} คัน`)
  return lines
}

export function plateSellerNotice(list = []) {
  return { title: `🪪 ป้ายขาวมาแล้ว ${list.length} คัน — โทรนัดลูกค้ามารับ`, body: list.map(x => `${x.b.custName || '-'} ${x.row.plate}${x.b.phone ? ` โทร ${x.b.phone}` : ''}`).join(' · ') }
}

/** เล่มทะเบียนใบเดียวของรถที่ร้านขายเอง (หมวดรถเทิร์น) → แถวแบบเดียวกัน */
export function ownCarPlateRows(own) {
  return own?.whiteMissing && own.bookingNo ? cleanPlateRows([{ bookingNo: own.bookingNo, custName: own.custName, plate: own.plate, model: own.model }]) : []
}
