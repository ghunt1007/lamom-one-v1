// (v1.0.2937) คิวรอรถ: "มานะได้คิวที่เท่าไหร่" · "มานะรถมาเมื่อไหร่" · "คิวรอรถ S07" · "จอง S07 สีขาววันนี้ได้คิวที่เท่าไหร่"
// ใช้ลำดับเดียวกับหน้าใบจอง (จองก่อนได้ก่อน) · ฟังก์ชันล้วน ใช้ทั้ง LINE + LAMI
import { pickOneCustomer, bookingsOfCustomer, custFull } from './custWork.js'
import { etaForBookings, etaLabel, needsBooking } from './orderNeeds.js'
import { isOpenBooking, isDelivered } from './bookingStatus.js'
import { carOf } from './carLabel.js'

const Q = '(?:คิว\\s*(?:รถ)?\\s*(?:ที่)?\\s*(?:เท่าไหร่|เท่าไร|เท่าไหน|ไหน|กี่))'
const WHEN = '(?:เมื่อไหร่|เมื่อไร|วันไหน|ตอนไหน|กี่โมง)'
const NOT = /^(?:รถ|ลูกค้า|รุ่น|สี|คัน|ใคร|ตอนนี้|ของ|เซลส์|เรา|ฉัน|ผม|ใบ|สั่ง|จอง|ถ้า|มี|รอ|อะไร|พรุ่งนี้|วันนี้|ทุก|ล็อต|โชว์รูม|ร้าน|ป้าย|ศูนย์)/
const CAR = '((?:deepal|aion|jaecoo|omoda)?\\s*(?:[a-z]{1,3}\\s*\\d{1,2}|hunter|lumin)[a-z]?)'
const COLOR = '(?:\\s*สี\\s*([ก-๙]{2,8}?))?'
const END = '\\s*(?:แล้ว|อยู่|บ้าง|ครับ|ค่ะ|คะ)*$'

/** → { cust } | { model, color, join } | null */
export function carQueueAsk(t = '') {
  const s = String(t).trim().replace(/\s+/g, ' ').replace(/[?？]$/, '')
  if (!s || s.length > 60) return null
  let m = s.match(new RegExp(`^(?:ถ้า)?(?:จอง|สั่ง)\\s*${CAR}${COLOR}\\s*(?:วันนี้|ตอนนี้|เลย)?\\s*(?:จะ)?(?:ได้|อยู่)\\s*${Q}${END}`, 'i'))
  if (m) return { model: m[1].trim(), color: m[2] || '', join: true }
  m = s.match(new RegExp(`^(?:ดู)?(?:คิว|ลำดับ)\\s*(?:รอ|จอง|รับ)?\\s*(?:รถ)?\\s*${CAR}${COLOR}\\s*(?:มี)?(?:กี่คน|กี่คิว|ยาวไหม|ยาวแค่ไหน)?${END}`, 'i')) || s.match(new RegExp(`^${CAR}${COLOR}\\s*(?:มี)?(?:คน|ลูกค้า)?\\s*(?:รอ|จอง|คิว)\\s*(?:รอ)?(?:อยู่)?\\s*(?:กี่คิว|คิวยาวไหม|ยาวไหม|ยาวแค่ไหน)${END}`, 'i'))
  if (m) return { model: m[1].trim(), color: m[2] || '' }
  const N = '(?:คุณ\\s*)?([ก-๙]{2,20}?(?: [ก-๙]{2,20}?)?)'
  m = s.match(new RegExp(`^${N}\\s*(?:ได้|อยู่|รอ)?\\s*(?:รถ)?\\s*(?:ได้|อยู่)?\\s*${Q}${END}`)) || s.match(new RegExp(`^${N}\\s*รถ\\s*(?:จะ)?(?:มา|ถึง|เข้า)(?:ถึง)?\\s*${WHEN}${END}`)) || s.match(new RegExp(`^รถ\\s*(?:ของ)?\\s*(?:คุณ\\s*)?([ก-๙]{2,20}?)\\s*(?:จะ)?(?:มา|เข้า)(?:ถึง)?\\s*${WHEN}${END}`)) || s.match(/^คิว(?:รอ)?รถ\s*(?:ของ)?\s*(?:คุณ\s*)?([ก-๙]{2,20})$/)
  return m && !NOT.test(m[1]) && !/รถ|ที่|จอง|สั่ง|กำลัง|จะ$|ซ่อม|เคลม/.test(m[1]) ? { cust: m[1].trim() } : null
}

const dmy = d => /^\d{4}-\d{2}-\d{2}/.test(String(d || '')) ? `${d.slice(8, 10)}/${d.slice(5, 7)}/${Number(d.slice(0, 4)) + 543}` : ''
const sq = v => String(v || '').toLowerCase().replace(/[\s\-_.()]+/g, '')
const alive = l => (l || []).filter(x => x && !x.deleted)
const car = b => `${carOf(b) || b.model || 'รถ'}${b.colorOut || b.color ? ` สี${String(b.colorOut || b.color).replace(/^สี/, '')}` : ''}`

/** d = { customers (ของผู้ถาม), bookings (ทั้งร้าน ใช้นับคิว), vehicles, orders } · mine(b) = ใบจองที่ผู้ถามดูแล */
export function carQueueAnswer({ cust = '', model = '', color = '', join = false } = {}, d = {}, { today = '', mine = () => true } = {}) {
  const all = alive(d.bookings), known = alive(d.vehicles).length || alive(d.orders).length
  const eta = etaForBookings({ bookings: all, vehicles: d.vehicles, orders: d.orders, today })
  if (model) {
    const want = sq(model), c = sq(color)
    const rows = all.filter(needsBooking).filter(b => sq(carOf(b) || b.model).includes(want) && (!c || sq(b.colorOut || b.color).includes(c)))
      .sort((a, b) => String(a.bookingDate || a.createdAt || '9').localeCompare(String(b.bookingDate || b.createdAt || '9')))
    const name = `${model.toUpperCase()}${color ? ` สี${color}` : ''}`
    if (!rows.length) return { n: 0, text: `🎫 ${name} ยังไม่มีคนรอคิว${join ? ' — จองวันนี้ได้คิวแรก' : ''}\n💡 ดูรถว่าง: รถว่าง ${model.toUpperCase()}` }
    const own = rows.map((b, i) => ({ b, i })).filter(x => mine(x.b)), by = {}
    rows.forEach(b => { const k = String(b.colorOut || b.color || '').replace(/^สี/, '').trim() || 'ไม่ระบุสี'; by[k] = (by[k] || 0) + 1 })
    const none = known ? rows.filter(b => eta.get(b.id)?.kind === 'none').length : 0
    return { n: rows.length, text: [`🎫 ${name} มีคนจองรอรถ ${rows.length} คน${join ? ` — จองวันนี้ได้คิวที่ ${rows.length + 1}` : ''}`,
      !color && Object.keys(by).length > 1 ? `🎨 ${Object.entries(by).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${n}`).join(' · ')} (คิวนับแยกตามสี)` : '',
      none ? `⚠️ ยังไม่มีรถรองรับ ${none} คน` : '',
      ...own.slice(0, 8).map(({ b }) => `• ${String(b.custName || 'ลูกค้า').trim()} · ${car(b)} · คิวที่ ${(eta.get(b.id)?.ahead || 0) + 1}`), own.length > 8 ? `…และอีก ${own.length - 8} คน` : ''].filter(Boolean).join('\n') }
  }
  const p = pickOneCustomer(d.customers, cust)
  if (!p.c) return { n: 0, text: p.text }
  const name = custFull(p.c), bks = bookingsOfCustomer(p.c, all), open = bks.filter(isOpenBooking)
  if (!open.length) return { n: 0, text: bks.some(isDelivered) ? `✅ ${name} รับรถไปแล้ว` : `🎫 ${name} ยังไม่มีใบจอง จึงยังไม่ได้คิวรถ${p.c.interestedModel ? `\n💡 ดูคิวตอนนี้: คิวรอรถ ${p.c.interestedModel}` : ''}` }
  const out = [`👤 ${name}`]
  let copy = ''
  for (const b of open.slice(0, 3)) {
    out.push(`🚗 ${car(b)}${dmy(b.bookingDate) ? ` · จอง ${dmy(b.bookingDate)}` : ''}`)
    const when = dmy(b.deliveryDate)
    if (!needsBooking(b)) { out.push(`✅ ได้รถแล้ว${b.vin ? ` (ตัวถัง ${b.vin})` : ''}${when ? ` · นัดรับรถ ${when}` : ' · ยังไม่ได้นัดวันรับรถ'}`); continue }
    const e = eta.get(b.id)
    out.push(`🎫 คิวที่ ${(e?.ahead || 0) + 1} ของรุ่น/สีนี้`, known ? etaLabel(e, dmy) : 'ℹ️ ยังไม่มีข้อมูลรถในสต็อก/ใบสั่งรถในแอป จึงบอกวันที่รถมาไม่ได้')
    if (known && ['transit', 'order'].includes(e?.kind) && e.date && e.date >= today) copy = `สวัสดีครับคุณ${String(p.c.firstName || '').replace(/^คุณ/, '')} รถ ${car(b)} คาดว่าถึงโชว์รูมประมาณ ${dmy(e.date)} ครับ (อาจเปลี่ยนตามการขนส่ง) รถถึงเมื่อไหร่ผมรีบแจ้งทันทีครับ`
  }
  return { n: open.length, text: [...out, ...(copy ? ['', '💬 ก๊อปส่งลูกค้าได้เลย', copy] : [])].join('\n') }
}
