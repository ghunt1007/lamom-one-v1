// (v1.0.3340) 📅 รถคงเหลือ ณ วันที่ใดก็ได้ (ปิดงบสิ้นเดือน/สิ้นปี) ย้อนจากวันรับเข้าและวันส่งมอบจริง · ไฟล์ล้วน
import { fixCost } from './usedCost.js'
import { ymdBangkok } from './format.js'
import { vinKey } from './orderReceive.js'
import { isCancelled } from './bookingStatus.js'

const n = v => Number(v) || 0
const ymd = v => ymdBangkok(v)
const dmy = d => d ? `${d.slice(8)}/${d.slice(5, 7)}/${+d.slice(0, 4) + 543}` : ''
const nameOf = v => [v.brand, v.model, v.variant].filter(Boolean).join(' ') || 'รถ'

/** → { rows, transit, check, total, noCost, back } · back = คันที่ส่งมอบหลังวันนั้นแล้วนับกลับเข้ามา · check = ข้อมูลไม่พอ ต้องดูเอง */
export function stockAsOf({ vehicles = [], bookings = [], used = [] } = {}, date) {
  const out = new Map() // VIN → ใบจองล่าสุดที่ไม่ถอน
  for (const b of bookings) if (b && !b.deleted && !isCancelled(b) && vinKey(b.vin).length >= 11) out.set(vinKey(b.vin), b)
  const rows = [], transit = [], check = []
  let back = 0
  for (const v of vehicles) {
    if (!v || v.deleted || !(v.brand || v.model)) continue
    const inDay = ymd(v.arrivedAt || v.stockDate || v.arrivedDate), b = out.get(vinKey(v.vin)), sold = ['sold', 'delivered'].includes(v.status)
    const gone = ymd(b?.actualDeliveryDate || (b?.status === 'ส่งมอบแล้ว' ? b.deliveryDate : '')), left = b?.status === 'ส่งมอบแล้ว' || (sold && !b)
    const row = { kind: 'รถใหม่', name: nameOf(v), vin: v.vin || '', color: v.color || '', inDay, cost: n(v.cost || v.purchasePrice), price: n(v.price || v.listPrice || v.salePrice), note: '' }
    if (inDay && inDay > date) continue
    if (v.status === 'transit') { transit.push({ ...row, note: 'ยังไม่ถึงร้าน' }); continue }
    if (left && !gone) { check.push({ ...row, why: 'ขายแล้ว แต่ไม่มีวันส่งมอบ จึงบอกไม่ได้ว่าวันนั้นยังอยู่ไหม' }); continue }
    if (left && gone <= date) { if (!sold) check.push({ ...row, why: `ใบจองส่งมอบแล้ว ${dmy(gone)} แต่สต็อกยังไม่ตัด` }); continue }
    if (left) { back++; row.note = `ส่งมอบ ${dmy(gone)} หลังวันตัดยอด` }
    else if (b?.status === 'ตัดตัวเลขรอส่งมอบ') row.note = 'ตัดตัวเลขแล้ว รถยังอยู่ที่ร้าน'
    else if (b || v.status === 'reserved') row.note = 'มีลูกค้าจอง'
    if (!inDay) row.note = [row.note, 'ไม่มีวันรับรถ'].filter(Boolean).join(' · ')
    rows.push(row)
  }
  for (const u of used) {
    const inDay = ymd(u?.date), gone = ymd(u?.soldDate)
    if (!u || u.deleted || (u.status === 'inspection' && !u.tradeInId) || (inDay && inDay > date)) continue
    const row = { kind: 'รถมือสอง', name: nameOf(u), vin: u.plate || '', color: u.color || '', inDay, cost: n(u.cost || u.appraisal) + fixCost(u, date), price: n(u.asking), note: u.cost ? '' : `ทุนใช้ราคาประเมินรับซื้อ${fixCost(u, date) ? 'รวมค่าปรับสภาพ' : ''}` }
    if (u.status === 'sold') {
      if (!gone) { check.push({ ...row, why: 'ขายแล้ว แต่ไม่มีวันขาย' }); continue }
      if (gone <= date) continue
      back++; row.note = `ขาย ${dmy(gone)} หลังวันตัดยอด`
    }
    rows.push(row)
  }
  rows.sort((a, b) => a.inDay.localeCompare(b.inDay))
  return { date, rows, transit, check, back, total: rows.reduce((a, r) => a + r.cost, 0), noCost: rows.filter(r => !r.cost).length, below: rows.filter(r => r.cost && r.price && r.price < r.cost).length }
}

const line = (r, i) => ({ 'ลำดับ': i + 1, 'ประเภท': r.kind, 'รถ': r.name, 'เลขตัวถัง/ทะเบียน': r.vin, 'สี': r.color, 'วันรับเข้า': r.inDay, 'ต้นทุน': r.cost || '', 'ราคาขาย': r.price || '', 'หมายเหตุ': [r.why || r.note, r.cost && r.price && r.price < r.cost ? 'ราคาขายต่ำกว่าทุน' : ''].filter(Boolean).join(' · '), 'นับจริง (✓)': '' })
/** แผ่น Excel ใช้ทั้งหน้ามูลค่าสต็อกและชุดส่งสำนักงานบัญชี */
export function stockSheets(s) {
  const all = s.rows.map(line)
  if (all.length) all.push({ ...Object.fromEntries(Object.keys(all[0]).map(k => [k, ''])), 'รถ': `รวม ${s.rows.length} คัน`, 'ต้นทุน': s.total })
  return [{ name: 'รถคงเหลือ', data: all }, { name: 'รถระหว่างขนส่ง', data: s.transit.map(line) }, { name: 'รถที่ต้องตรวจเอง', data: s.check.map(line) }].filter((x, i) => !i || x.data.length)
}
export const stockTodo = s => [
  ...(s.noCost ? [`รถคงเหลือยังไม่มีต้นทุน ${s.noCost} คัน`] : []),
  ...(s.check.length ? [`รถที่ข้อมูลไม่พอจะบอกว่าอยู่ในสต็อกไหม ${s.check.length} คัน`] : []),
  ...(s.below ? [`รถที่ราคาขายต่ำกว่าทุน ${s.below} คัน ให้ผู้ทำบัญชีดูราคาที่ใช้ตี`] : []),
]
