// (v1.0.3326) ตัวเลขภาษีของแต่ละงวด ใช้ร่วมกันทั้งหน้า Tax Report และ VAT Report — ฟังก์ชันล้วน มีเทสใน taxFigures.test.js
// ราคา/ต้นทุนรถและมูลค่าใบสั่งซื้อเก็บเป็นราคารวม VAT แล้ว จึงถอด 7/107 · ไม่มีข้อมูล = null (หน้าโชว์ "—") ไม่ใช่ 0
import { isCashBooking } from './finance.js'
import { buildMonthlyFiling } from './payrollFiling.js'
import { buildWhtFiling } from './whtFiling.js'
import { vatStamp } from './vatMonth.js'

export function extractVat(fullPrice) {
  const p = Number(fullPrice) || 0
  const vat = Math.round(p * 700 / 107) / 100 // (v1.0.3373) เก็บสตางค์ให้ตรงใบกำกับ เดิมปัดเป็นบาท รวมหลายใบแล้วเพี้ยน
  return { amount: Math.round((p - vat) * 100) / 100, vat }
}
const day = v => String(v || '').slice(0, 10)
const PO_CAT = { parts: 'อะไหล่', supplies: 'อุปกรณ์', service: 'บริการ' }

/** (v1.0.3373) ชื่อในใบกำกับของรถ: ลูกค้าเช่าซื้อ = ร้านขายให้ไฟแนนซ์ทั้งคัน ต้องออกใบกำกับให้ไฟแนนซ์
 *  ที่มา: คำสั่งกรมสรรพากรที่ ป.36/2536 ข้อ 5(4) */
export const carBuyer = s => { const co = String(s?.financeCo || '').trim(), who = s?.custName || 'ลูกค้า'; return co && !isCashBooking(s) && Number(s.financeAmount) > 0 ? { name: co, renter: who } : { name: who, renter: '' } }
const buyerText = s => { const b = carBuyer(s); return b.renter ? `${b.name} (ผู้เช่าซื้อ ${b.renter})` : b.name }

/** ภาษีขาย (out) = รถที่ส่งมอบแล้ว · ภาษีซื้อ (inp) = ต้นทุนรถคันนั้น + ใบสั่งซื้อที่รับของแล้ว (ไม่ใช่รถ ไม่นับที่ลบ) */
export function vatRows(sales = [], pos = []) {
  const out = [], inp = []
  for (const s of sales || []) {
    const date = day(s?.date)
    if (!date || s.delivered === false) continue
    if (Number(s.salePrice) > 0) out.push({ id: 'INV-' + s.id, date, who: buyerText(s), ...extractVat(s.salePrice), category: 'รถยนต์' })
    if (Number(s.cost) > 0) inp.push({ id: 'PO-' + s.id, date, who: s.brand || 'ผู้จัดจำหน่ายรถ', ...extractVat(s.cost), category: 'ต้นทุนรถ' })
  }
  for (const p of pos || []) {
    // (v1.0.3334) ลงบิลแล้วใช้วันที่และยอดในใบกำกับ · ไม่มีใบกำกับ = ขอคืนไม่ได้ ไม่นับ
    const billed = Number(p?.billAmount) > 0, date = day((billed && p.billDate) || p?.requestDate), amt = billed ? p.billAmount : p?.amount
    if (!date || p.deleted || (billed ? p.status === 'cancelled' || p.billVat === 'no' : p.status !== 'received') || p.cat === 'vehicle' || !(Number(amt) > 0)) continue
    // (v1.0.3364) ym = งวดที่ใช้สิทธิ์ ใบกำกับที่มาช้าอาจเป็นคนละเดือนกับวันที่ในใบ
    inp.push({ id: billed && p.billNo ? p.billNo : 'PO-' + p.id, date, ...(billed && p.vatMonth && p.vatMonth !== date.slice(0, 7) ? { ym: p.vatMonth } : {}), who: p.supplier || 'ผู้จัดหา', ...extractVat(amt), category: PO_CAT[p.cat] || 'อื่นๆ' })
    // (v1.0.3392) ใบลดหนี้จากผู้ขาย ลดภาษีซื้อในเดือนที่ได้รับใบ
    for (const c of p.credits || []) if (billed && c.vat && day(c.date) && Number(c.amt) > 0) { const v = extractVat(c.amt); inp.push({ id: c.no || p.billNo, date: day(c.date), who: p.supplier || 'ผู้จัดหา', ...Object.fromEntries(Object.entries(v).map(([k, x]) => [k, typeof x === 'number' ? -x : x])), category: 'ใบลดหนี้' }) }
  }
  return { out, inp }
}

const sum = (rows, k) => rows.reduce((a, r) => a + r[k], 0)
/** แถวนี้อยู่ในงวดไหน */
export const vatYm = r => r.ym || r.date.slice(0, 7)
export function pp30Figures({ out = [], inp = [] }, period) {
  const o = out.filter(r => vatYm(r) === period), i = inp.filter(r => vatYm(r) === period)
  if (!o.length && !i.length) return null
  const vatOut = sum(o, 'vat'), vatIn = sum(i, 'vat')
  return { taxBase: sum(o, 'amount'), vatAmount: vatOut - vatIn, refundable: Math.max(0, vatIn - vatOut), notes: `ภาษีขาย ${vatOut.toLocaleString()} − ภาษีซื้อ ${vatIn.toLocaleString()} บาท` }
}

/** ภ.ง.ด.1 ของเดือน (หรือ 1ก เมื่อส่งแถวทั้งปี) — นับเฉพาะคนที่กดจ่ายแล้ว */
export function pnd1Figures(rows, month) {
  if (!rows) return null
  const f = buildMonthlyFiling({ rows: rows.filter(r => r && !r.deleted), month })
  if (!f.count) return null
  return { taxBase: f.totals.income, vatAmount: f.totals.tax, notes: `จากเงินเดือนที่จ่ายแล้ว ${f.count} รายการ${f.pending ? ` · ยังไม่จ่ายอีก ${f.pending} รายการ (ยังไม่รวม)` : ''}` }
}

export function whtFigures(certs, month, type) {
  if (!certs) return null
  const f = buildWhtFiling(certs, month), list = f[type]
  if (!list?.length) return null
  return { taxBase: f.totals[type].paid, vatAmount: f.totals[type].tax, notes: `จากหนังสือรับรองหัก ณ ที่จ่าย ${list.length} ใบ` }
}

/** (v1.0.3331) สิ่งที่ควรดูก่อนยื่น ภ.พ.30 ของเดือน ym · [{ icon, text, sub, link }] ว่าง = ไม่พบอะไรผิดสังเกต */
/** all = แถวขายทุกใบรวมที่ยังไม่ส่งมอบ · used = รถมือสอง (ไม่ส่ง = ไม่ตรวจข้อนั้น) */
export function vatChecks({ sales = [], pos = [], all = [], used = [] }, ym) {
  const out = [], baht = v => Number(v).toLocaleString('en-US'), dm = d => `${d.slice(8)}/${d.slice(5, 7)}/${+d.slice(0, 4) + 543}`
  const cars = sales.filter(s => day(s?.date).startsWith(ym) && s.delivered !== false)
  const noCost = cars.filter(s => Number(s.salePrice) > 0 && !(Number(s.cost) > 0)), noPrice = cars.filter(s => !(Number(s.salePrice) > 0))
  if (noCost.length) out.push({ icon: '🚗', text: `ส่งมอบแล้วแต่ยังไม่ใส่ต้นทุนรถ ${noCost.length} คัน`, sub: 'ภาษีซื้อของรถเหล่านี้ยังไม่ถูกนับ ยอดที่ต้องจ่ายจึงสูงเกินจริง', link: '/finance/monthly-close' })
  if (noPrice.length) out.push({ icon: '❗', text: `ส่งมอบแล้วแต่ไม่มีราคาขาย ${noPrice.length} คัน`, sub: 'ภาษีขายจึงขาดไป', link: '/crm/bookings' })
  const dep = all.filter(s => s && !(s.delivered && day(s.date).startsWith(ym)) && Number(s.bookingDeposit) > 0 && day(s.bookingDate).startsWith(ym))
  if (dep.length) out.push({ icon: '🎫', text: `รับเงินจองเดือนนี้ ${dep.length} ใบ รวม ${baht(dep.reduce((a, s) => a + Number(s.bookingDeposit), 0))} บาท ของรถที่ยังไม่ส่งมอบ`, sub: 'ถ้าใบจองระบุว่าคืนเต็มจำนวนโดยไม่มีเงื่อนไขและทำตามนั้นจริง ยังไม่ต้องออกใบกำกับ ถ้ามีเงื่อนไขริบหรือหัก ต้องออกใบกำกับและยื่นภาษีขายตั้งแต่เดือนที่รับเงิน (คำสั่งกรมสรรพากร ป.36/2536 ข้อ 5)', link: '/finance/deposit' })
  const old = used.filter(c => c && !c.deleted && c.status === 'sold' && Number(c.sold) > 0 && day(c.soldDate).startsWith(ym))
  if (old.length) out.push({ icon: '🚙', text: `ขายรถมือสอง ${old.length} คัน รวม ${baht(old.reduce((a, c) => a + Number(c.sold), 0))} บาท ยังไม่รวมในภาษีขายของรายงานนี้`, sub: 'ถ้าร้านเป็นผู้ขายเอง ให้ผู้ทำบัญชีเพิ่มภาษีขายของรถเหล่านี้ก่อนยื่น', link: '/dms/used-car' })
  const live = pos.filter(p => p && !p.deleted && p.status === 'received' && p.cat !== 'vehicle' && Number(p.amount) > 0 && day(p.requestDate)).map(p => ({ who: String(p.supplier || '').trim(), amt: Number(p.billAmount) || Number(p.amount), date: day((Number(p.billAmount) > 0 && p.billDate) || p.requestDate) }))
  const mine = live.filter(p => p.date.startsWith(ym)), t = +ym.slice(0, 4) * 12 + +ym.slice(5, 7) - 1
  const prev = [1, 2, 3].map(k => `${Math.floor((t - k) / 12)}-${String((t - k) % 12 + 1).padStart(2, '0')}`), names = new Set(live.map(p => p.who).filter(Boolean))
  const gone = [...names].filter(w => prev.every(m => live.some(p => p.who === w && p.date.startsWith(m))) && !mine.some(p => p.who === w))
  if (gone.length) out.push({ icon: '🔁', text: `ซื้อทุกเดือนแต่เดือนนี้ไม่มี: ${gone.join(', ')}`, sub: 'อาจลืมลงใบสั่งซื้อหรือลืมกดรับของ', link: '/finance/po' })
  for (const [i, p] of mine.entries()) {
    const twin = mine.slice(i + 1).find(o => o.who && o.who === p.who && o.amt === p.amt && Math.abs(Date.parse(o.date) - Date.parse(p.date)) <= 7 * 864e5)
    if (twin) out.push({ icon: '⚠️', text: `${p.who} ${baht(p.amt)} บาท มี 2 ใบ`, sub: `${dm(p.date)} กับ ${dm(twin.date)} ถ้าเป็นใบเดียวกัน ภาษีซื้อจะนับซ้ำ`, link: '/finance/po' })
  }
  const noBill = pos.filter(p => p && !p.deleted && p.status === 'received' && p.cat !== 'vehicle' && !(Number(p.billAmount) > 0) && day(p.requestDate).startsWith(ym)).length
  if (noBill) out.push({ icon: '🧾', text: `รับของแล้วแต่ยังไม่ลงบิล ${noBill} ใบ`, sub: 'ตอนนี้นับภาษีซื้อจากยอดที่สั่งไว้ก่อน ลงบิลแล้วจะใช้วันที่และยอดในใบกำกับจริง', link: '/finance/po' })
  const late = vatRows([], pos).inp.filter(r => r.ym === ym)
  if (late.length) out.push({ icon: '🖊', text: `ใบกำกับของเดือนก่อนที่ใช้สิทธิ์เดือนนี้ ${late.length} ใบ`, sub: `เขียนบนใบว่า “${vatStamp(ym)}” · ${late.slice(0, 3).map(r => `${r.who} ${r.id}`).join(', ')}${late.length > 3 ? ` และอีก ${late.length - 3} ใบ` : ''}`, link: '/finance/po' })
  const blank = mine.filter(p => !p.who).length
  if (blank) out.push({ icon: '✏️', text: `ใบสั่งซื้อไม่มีชื่อผู้ขาย ${blank} ใบ`, sub: 'รายงานภาษีซื้อต้องมีชื่อผู้ขาย', link: '/finance/po' })
  return out
}
