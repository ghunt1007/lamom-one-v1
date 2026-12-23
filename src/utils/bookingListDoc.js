// (v1.0.2785) 📋 เอกสาร "รายการจองรถหลายคัน" (รายงานจากแบรนด์/ผู้จัดการ/รูปแคปตาราง) → เทียบกับใบจองในแอปทีละคัน
// บอกว่าคันไหนยังไม่มีในแอป ไม่ตรงตรงไหน และเติมเลขตัวถัง/วันนัดส่งมอบที่ใบจองยังว่างให้ (ไม่ทับค่าที่มีอยู่)
// ฟังก์ชันล้วน ใช้ทั้งหน้าโยนเอกสารในเว็บและ LINE
import { vinK, vinOdd, vinNear, VIN_ODD_TEXT } from './vin.js'
import { looseNum, looseDate, loosePhones, looseText } from './looseRead.js'
import { isCancelled } from './bookingStatus.js'
import { dmy } from './format.js'

const s = (v, n) => looseText(v).slice(0, n)
const bkK = v => String(v || '').toUpperCase().replace(/[\s-]/g, '')
const telK = v => String(v || '').replace(/\D/g, '').replace(/^66(?=\d{9}$)/, '0')
const nameK = v => String(v || '').trim().replace(/^(นางสาว|นาง|นาย|น\.ส\.|นส\.|คุณ|mr\.?|mrs\.?|ms\.?)\s*/i, '').replace(/\s+/g, '').toLowerCase()
const ymd = looseDate
const money = v => Math.max(0, looseNum(v))

export function cleanBookingRows(rows = [], max = 120) {
  return (Array.isArray(rows) ? rows : []).filter(x => x && typeof x === 'object').map(x => ({
    custName: s(x.custName, 80), phone: telK(loosePhones(x.phone).phone).slice(0, 10), bookingNo: s(x.bookingNo, 40), model: s(x.model, 60), color: s(x.color, 40),
    vin: vinK(x.vin).slice(0, 17), date: ymd(x.date), delivery: ymd(x.delivery), status: s(x.status, 40), price: money(x.price), sales: s(x.sales, 60),
  })).filter(x => x.custName || x.bookingNo || x.phone.length >= 9).slice(0, max)
}

/** ปิดแล้วแบบไหนตามเอกสาร: 'out' ส่งมอบแล้ว · 'off' ถอน/ยกเลิก · '' ยังเปิด/ไม่รู้ */
export function docRowClosed(status) {
  const t = String(status || '').toLowerCase()
  if (!t || /รอ|ยังไม่|ก่อน|กำหนด|นัด|not |pending|waiting/.test(t)) return ''
  if (/ถอน|ยกเลิก|cancel/.test(t)) return 'off'
  return /ส่งมอบ|รับรถแล้ว|deliver/.test(t) ? 'out' : ''
}

export function findBooking(row, all) {
  const open = l => { if (l.length < 2) return l; const live = l.filter(b => !isCancelled(b)); return live.length ? live : l.slice(0, 1) }
  if (row.bookingNo) { const h = all.filter(b => [b.bookingNo, b.dealerPortalNo].some(n => bkK(n) && bkK(n) === bkK(row.bookingNo))); if (h.length) return open(h) }
  const byVin = row.vin.length >= 11 ? open(all.filter(b => vinK(b.vin) === row.vin)) : []
  const person = b => (!row.custName && row.phone.length < 9) || (row.phone.length >= 9 && telK(b.phone) === row.phone) || (row.custName && nameK(b.custName || b.customerName) === nameK(row.custName))
  if (byVin.some(person)) return byVin.filter(person)
  let h = row.phone.length >= 9 ? all.filter(b => telK(b.phone) === row.phone) : []
  if (!h.length && nameK(row.custName).length >= 4) h = all.filter(b => nameK(b.custName || b.customerName) === nameK(row.custName))
  h = open(h)
  if (h.length > 1 && row.model) { const m = h.filter(b => sameModel(row.model, b.model)); if (m.length) h = m }
  if (h.length > 1 && row.date) { const d = h.filter(b => b.bookingDate === row.date); if (d.length === 1) h = d }
  return h.length ? h : byVin // เลขถังตรงแต่ชื่อคนละคน → ให้เห็นว่าไม่ตรง
}
const modelK = v => String(v || '').toUpperCase().replace(/[^A-Z0-9ก-๙]/g, '')
const sameModel = (a, b) => { const x = modelK(a), y = modelK(b); return !x || !y || x.includes(y) || y.includes(x) || (x.match(/[A-Z]+\d+/) || [x])[0] === (y.match(/[A-Z]+\d+/) || [y])[0] }

/** state: same · fill (มีช่องว่างที่เอกสารมีค่า) · diff · many · missing */
export function bookingListCheck(rows = [], bookings = []) {
  const all = (bookings || []).filter(b => b && !b.deleted && !b.rightsOnly)
  const vinUse = new Map(); for (const b of all) if (!isCancelled(b) && vinK(b.vin)) vinUse.set(vinK(b.vin), b)
  const taken = new Set(), own = all.map(b => b.vin)
  const out = (rows || []).map(row => {
    const hits = findBooking(row, all)
    if (!hits.length) return { row, b: null, state: 'missing' }
    if (hits.length > 1) return { row, b: null, state: 'many', n: hits.length }
    const b = hits[0], fill = {}, diffs = [], end = docRowClosed(row.status)
    const live = !isCancelled(b) && b.status !== 'ส่งมอบแล้ว'
    if (row.custName && b.custName && nameK(row.custName) !== nameK(b.custName)) diffs.push(`ชื่อไม่ตรง: เอกสาร ${row.custName}`)
    if (end === 'off' && !isCancelled(b)) diffs.push(`เอกสารว่ายกเลิก แต่ในแอปยังเป็น "${b.status || '-'}"`)
    if (end === 'out' && b.status !== 'ส่งมอบแล้ว') diffs.push(`เอกสารว่าส่งมอบแล้ว แต่ในแอปเป็น "${b.status || '-'}"`)
    if (isCancelled(b) && end !== 'off') diffs.push('ในแอปถอนจองแล้ว')
    if (row.vin.length >= 11 && end !== 'off') {
      const have = vinK(b.vin), owner = vinUse.get(row.vin)
      if (have) { if (have !== row.vin) diffs.push(`เลขถังไม่ตรง${vinNear(have, row.vin) ? ' (ต่างตัวเดียว อาจอ่านเพี้ยน)' : ''}: ในแอป ${b.vin}`) }
      else if ((owner && owner.id !== b.id) || taken.has(row.vin)) diffs.push(`เลขถังนี้อยู่ในใบจองอื่น${owner ? ` (${owner.custName || owner.bookingNo || '-'})` : 'ของเอกสารนี้'}`)
      else if (vinOdd(row.vin, own)) diffs.push(`${VIN_ODD_TEXT} (${row.vin})`)
      else if (row.vin.length === 17 && !isCancelled(b)) { fill.vin = row.vin; taken.add(row.vin) }
    }
    if (row.delivery && live && !end) { if (!b.deliveryDate) fill.deliveryDate = row.delivery; else if (b.deliveryDate !== row.delivery) diffs.push(`วันส่งมอบไม่ตรง: ในแอป ${dmy(b.deliveryDate)} เอกสาร ${dmy(row.delivery)}`) }
    if (row.price && Number(b.price) && Math.abs(Number(b.price) - row.price) >= 1) diffs.push(`ราคาไม่ตรง: ในแอป ${Number(b.price).toLocaleString('th-TH')} เอกสาร ${row.price.toLocaleString('th-TH')}`)
    if (row.model && b.model && !sameModel(row.model, b.model)) diffs.push(`รุ่นไม่ตรง: ในแอป ${b.model}`)
    return { row, b, fill, diffs, state: diffs.length ? 'diff' : Object.keys(fill).length ? 'fill' : 'same' }
  })
  const n = st => out.filter(x => x.state === st).length
  return { rows: out, fills: out.filter(x => x.b && Object.keys(x.fill || {}).length), same: n('same'), diff: n('diff'), many: n('many'), missing: n('missing') }
}

const fillText = f => [f.vin && `เลขถัง ${f.vin}`, f.deliveryDate && `นัดส่งมอบ ${dmy(f.deliveryDate)}`].filter(Boolean).join(' · ')
export function bookingListLines(bc, { max = 15 } = {}) {
  if (!bc?.rows?.length) return []
  const order = { missing: 0, diff: 1, many: 2, fill: 3 }
  const show = bc.rows.filter(x => x.state !== 'same').sort((a, b) => order[a.state] - order[b.state])
  const what = x => x.state === 'missing' ? '❌ ยังไม่มีใบจองในแอป' : x.state === 'many' ? `มี ${x.n} ใบจองที่ตรงกัน — ตรวจเอง` : [...x.diffs.map(d => `⚠️ ${d}`), fillText(x.fill) && `➕ เติมได้: ${fillText(x.fill)}`].filter(Boolean).join(' · ')
  const lines = [`📋 รายการจอง ${bc.rows.length} คัน: ${[bc.same && `ตรงกับแอป ${bc.same}`, bc.missing && `ไม่มีในแอป ${bc.missing}`, bc.diff && `ไม่ตรง ${bc.diff}`, bc.many && `ชื่อซ้ำ ${bc.many}`, bc.fills.length && `เติมช่องว่างได้ ${bc.fills.length}`].filter(Boolean).join(' · ')}`,
    ...show.slice(0, max).map(x => `• ${[x.row.bookingNo || x.b?.bookingNo, x.b?.custName || x.row.custName, x.row.model || x.b?.model].filter(Boolean).join(' · ')} — ${what(x)}`)]
  if (show.length > max) lines.push(`…อีก ${show.length - max} คัน`)
  return lines
}

/** คันที่ยังไม่มีในแอป → ข้อความคัดลอกส่งให้ทีมคีย์ */
export function missingBookingsText(bc) {
  const list = (bc?.rows || []).filter(x => x.state === 'missing').map(x => x.row)
  return list.length ? `📋 ยังไม่มีใบจองในระบบ ${list.length} คัน\n${list.map((r, i) => `${i + 1}. ${[r.bookingNo, r.custName, r.phone, r.model, r.color, r.date && `จอง ${dmy(r.date)}`, r.sales && `เซลส์ ${r.sales}`].filter(Boolean).join(' · ')}`).join('\n')}` : ''
}
