// (v1.0.3326) ตัวเลขภาษีของแต่ละงวด ใช้ร่วมกันทั้งหน้า Tax Report และ VAT Report — ฟังก์ชันล้วน มีเทสใน taxFigures.test.js
// ราคา/ต้นทุนรถและมูลค่าใบสั่งซื้อเก็บเป็นราคารวม VAT แล้ว จึงถอด 7/107 · ไม่มีข้อมูล = null (หน้าโชว์ "—") ไม่ใช่ 0
import { buildMonthlyFiling } from './payrollFiling.js'
import { buildWhtFiling } from './whtFiling.js'

export function extractVat(fullPrice) {
  const p = Number(fullPrice) || 0
  const vat = Math.round(p * 7 / 107)
  return { amount: p - vat, vat }
}
const day = v => String(v || '').slice(0, 10)
const PO_CAT = { parts: 'อะไหล่', supplies: 'อุปกรณ์', service: 'บริการ' }

/** ภาษีขาย (out) = รถที่ส่งมอบแล้ว · ภาษีซื้อ (inp) = ต้นทุนรถคันนั้น + ใบสั่งซื้อที่รับของแล้ว (ไม่ใช่รถ ไม่นับที่ลบ) */
export function vatRows(sales = [], pos = []) {
  const out = [], inp = []
  for (const s of sales || []) {
    const date = day(s?.date)
    if (!date || s.delivered === false) continue
    if (Number(s.salePrice) > 0) out.push({ id: 'INV-' + s.id, date, who: s.custName || 'ลูกค้า', ...extractVat(s.salePrice), category: 'รถยนต์' })
    if (Number(s.cost) > 0) inp.push({ id: 'PO-' + s.id, date, who: s.brand || 'ผู้จัดจำหน่ายรถ', ...extractVat(s.cost), category: 'ต้นทุนรถ' })
  }
  for (const p of pos || []) {
    const date = day(p?.requestDate)
    if (!date || p.deleted || p.status !== 'received' || p.cat === 'vehicle' || !(Number(p.amount) > 0)) continue
    inp.push({ id: 'PO-' + p.id, date, who: p.supplier || 'ผู้จัดหา', ...extractVat(p.amount), category: PO_CAT[p.cat] || 'อื่นๆ' })
  }
  return { out, inp }
}

const sum = (rows, k) => rows.reduce((a, r) => a + r[k], 0)
export function pp30Figures({ out = [], inp = [] }, period) {
  const o = out.filter(r => r.date.startsWith(period)), i = inp.filter(r => r.date.startsWith(period))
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
