// (v1.0.2943) 🔁 ใบขอเปลี่ยนแปลงการจอง (สี รุ่น วันส่งมอบ ราคา) → แก้ใบจองของลูกค้าคนนั้น
// ฟังก์ชันล้วน ใช้ทั้งเว็บและ LINE ผ่าน docLinks.js
import { openBookingsOf, bookingOfOther } from './bookingMatch.js'
import { isCancelled } from './bookingStatus.js'
import { reloanPatch, withFinRecheck } from './bookingMoney.js'
import { splitInterest } from './carWanted.js'
import { pickVehicle } from './quoteCopy.js'
import { modelKey } from './orderNeeds.js'
import { personKey } from './personKey.js'
import { vinK } from './vin.js'

const k = v => String(v || '').toLowerCase().replace(/[^a-z0-9ก-๙]/g, '')
const color = v => k(v).replace(/^สี/, '')
const baht = n => `${Number(n || 0).toLocaleString('en-US')} บาท`
const dmy = d => d ? `${d.slice(8, 10)}/${d.slice(5, 7)}/${Number(d.slice(0, 4)) + 543}` : '-'
const carOf = b => [b.model, b.variant].filter(Boolean).join(' ') || '-'

/** ใบจองที่ต้องแก้ → { b } หรือ { why } (ไม่แน่ใจ = ไม่เดา) */
export function changeBooking(x, bookings = [], customers = []) {
  const live = (bookings || []).filter(b => b && !b.deleted && !isCancelled(b) && b.status !== 'ส่งมอบแล้ว')
  const parts = String(x.custName || '').replace(/^(?:คุณ|นาย|นางสาว|นาง|น\.ส\.)\s*/, '').trim().split(/\s+/)
  const who = { phone: x.phone, firstName: parts[0], lastName: parts.slice(1).join(' ') }
  const no = k(x.bookingNo), byNo = no ? live.filter(b => k(b.bookingNo) === no && !bookingOfOther(b, who)) : []
  if (byNo.length === 1) return { b: byNo[0] }
  const byTel = openBookingsOf({ phone: x.phone }, live), full = personKey(x.custName)
  const named = parts.length > 1 && full.length >= 4, tel = String(x.phone || '').slice(-9)
  let rows = byTel.length ? byTel : named ? live.filter(b => personKey(b.custName) === full) : []
  // ใบจองไม่มีเบอร์/ชื่อเต็ม แต่ผูกกับแฟ้มลูกค้าไว้
  if (!rows.length) {
    const cs = (customers || []).filter(c => c && !c.deleted && ((tel.length === 9 && String(c.phone || '').replace(/\D/g, '').slice(-9) === tel) || (named && personKey(`${c.firstName || ''} ${c.lastName || ''}`) === full)))
    if (cs.length === 1) rows = live.filter(b => b.customerId === cs[0].id || (cs[0].bookingId && b.id === cs[0].bookingId))
  }
  if (rows.length > 1 && x.oldModel) { const m = rows.filter(b => modelKey(b) && modelKey({ model: x.oldModel }).includes(modelKey(b))); if (m.length) rows = m }
  if (rows.length === 1) return { b: rows[0] }
  return { why: rows.length ? `${x.custName || 'ลูกค้า'} มีใบจองที่ยังเปิดอยู่ ${rows.length} ใบ — ใส่เลขที่ใบจองในเอกสารแล้วโยนใหม่ หรือแก้ในใบจองเอง` : `ไม่พบใบจองที่ยังเปิดอยู่ของ ${x.custName || x.bookingNo || x.phone || 'ลูกค้าคนนี้'}` }
}

/** ช่องที่ต้องแก้ + บรรทัด เดิม → ใหม่ + คำเตือน */
export function changePlan(x, b, { today = '', now = '', catalog = [] } = {}) {
  const patch = {}, rows = [], warn = []
  const was = (label, a, c) => rows.push(`${label}: ${a || '-'} → ${c}`)
  if (x.model || x.variant) {
    const base = x.model || b.model, asked = [base, x.variant].filter(Boolean).join(' ')
    const hit = splitInterest(asked, catalog), v = hit && pickVehicle(catalog, hit.variant || asked)
    const model = hit?.model || base
    const variant = hit?.variant ? hit.variant.slice(hit.model.length).trim() : x.variant
    const now0 = splitInterest(carOf(b), catalog)
    const other = hit && now0 ? hit.model !== now0.model : modelKey({ model }) !== modelKey(b)
    const otherVar = !!variant && k(variant) !== k(b.variant) && !(hit?.variant && now0?.variant === hit.variant)
    if (other || otherVar) {
      Object.assign(patch, { model: other ? model : b.model, variant: variant || '' })
      if (other && v?.brand && k(v.brand) !== k(b.brand)) patch.brand = v.brand
      was('รุ่น', carOf(b), [patch.model, patch.variant].filter(Boolean).join(' '))
      if (other && !variant) warn.push('ใบนี้ไม่ได้บอกรุ่นย่อย — เลือกในใบจองให้ครบ')
      if (!x.price) warn.push(`ยังไม่ได้บอกราคาใหม่ ราคาในใบจองยังเป็น ${baht(b.price)}${hit?.variant && Number(v?.price) > 0 ? ` (ราคาตั้งรุ่นใหม่ ${baht(v.price)})` : ''} — แก้ราคาในใบจองด้วย`)
    }
  }
  if (x.color && color(x.color) !== color(b.colorOut)) { patch.colorOut = x.color; was('สี', b.colorOut, x.color) }
  if (x.colorIn && color(x.colorIn) !== color(b.colorIn)) { patch.colorIn = x.colorIn; was('สีภายใน', b.colorIn, x.colorIn) }
  if (x.deliveryDate && x.deliveryDate !== String(b.deliveryDate || '').slice(0, 10)) {
    if (today && x.deliveryDate < today) warn.push(`วันส่งมอบใหม่ในใบ (${dmy(x.deliveryDate)}) ผ่านมาแล้ว — ไม่แก้ให้`)
    else { patch.deliveryDate = x.deliveryDate; was('วันส่งมอบ', dmy(String(b.deliveryDate || '').slice(0, 10)), dmy(x.deliveryDate)) }
  }
  if (x.price && x.price !== Number(b.price)) { patch.price = x.price; was('ราคา', baht(b.price), baht(x.price)) }
  if (x.down && x.down !== Number(b.down)) { patch.down = x.down; was('เงินดาวน์', baht(b.down), baht(x.down)) }
  if (!Object.keys(patch).length) return { patch, rows, warn }
  if ('price' in patch || 'down' in patch) Object.assign(patch, reloanPatch(b, patch))
  withFinRecheck(b, patch)
  if (patch.finRecheck) warn.push(`ไฟแนนซ์ผ่านแล้วแต่${patch.finRecheck} — แจ้งไฟแนนซ์ก่อนส่งมอบ`)
  if (vinK(b.vin).length >= 6 && ('model' in patch || 'colorOut' in patch)) warn.push(`ใบจองยังผูกเลขถัง …${vinK(b.vin).slice(-6)} ของคันเดิม — เลือกคันใหม่ในใบจอง`)
  if (x.newName) warn.push(`ใบนี้ขอเปลี่ยนชื่อผู้จองเป็น ${x.newName} — แก้ชื่อในใบจองเอง เพราะกระทบแฟ้มลูกค้าและไฟแนนซ์`)
  if (!x.signed) warn.push('ไม่เห็นลายเซ็นลูกค้าในใบนี้')
  if (now) patch.appEditedAt = now // แก้ในแอป = ซิงก์ Sheet ครั้งหน้าไม่ทับกลับเป็นของเดิม
  return { patch, rows, warn }
}
