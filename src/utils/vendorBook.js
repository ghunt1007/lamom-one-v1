// (v1.0.3288) ผู้ขายเคยมีสองสมุด (suppliers กับ vendors) และใบสั่งซื้อสองที่ (purchase_orders กับ supplier_pos)
// ยอดซื้อของแต่ละรายพิมพ์เองหรือค้างที่ 0 · ที่นี่รวมเป็นรายเดียวต่อชื่อ และนับยอดจากใบสั่งซื้อจริง
import { ymdBangkok } from './format.js'

export const VENDOR_CATS = {
  parts: 'อะไหล่', tires: 'ยาง', lubricant: 'น้ำมันหล่อลื่น', battery: 'แบตเตอรี่', body: 'ตัวถังและสี', electrical: 'อิเล็กทรอนิกส์',
  consumable: 'วัสดุสิ้นเปลือง', tools: 'เครื่องมือ', utility: 'สาธารณูปโภค', service: 'บริการ', other: 'อื่นๆ',
}
const OLD_CAT = { 'อะไหล่': 'parts', 'วัสดุซ่อมสี': 'body', 'สาธารณูปโภค': 'utility', 'เครื่องมือ': 'tools', 'น้ำมัน/สารหล่อลื่น': 'lubricant', 'บริการ': 'service' }
export const vendorKey = n => String(n || '').replace(/บริษัท|จำกัด|\(มหาชน\)|หจก\.?|ห้างหุ้นส่วน|co\.?,?\s*ltd\.?/gi, '').replace(/[\s.,()-]/g, '').toLowerCase()
const real = v => (v && v !== '-' ? v : '')

/** ใบสั่งซื้อจากหน้าผู้จำหน่ายเดิม ให้หน้าตาเหมือนใบสั่งซื้อปกติ (_col บอกว่าต้องบันทึกกลับที่ไหน) */
export function allOrders(orders, old) {
  return [...(orders || []).map(o => ({ ...o, _col: 'purchase_orders' })),
    ...(old || []).map(p => ({ ...p, _col: 'supplier_pos', title: (p.items || []).map(i => `${i.name} ×${i.qty}`).join(', ') || 'ใบสั่งซื้อ', cat: 'parts', supplier: p.supplierName || '', amount: Number(p.total) || 0, requestDate: p.date, note: p.notes || '', status: p.status === 'confirmed' ? 'ordered' : p.status }))]
    .filter(o => !o.deleted).sort((a, b) => String(b.requestDate || '').localeCompare(String(a.requestDate || '')))
}

/** (v1.0.3320) ใบสั่งอะไหล่ (หน้าสั่งอะไหล่) นับเป็นยอดซื้อของผู้ขายด้วย เดิมผู้ขายอะไหล่ขึ้นยอดซื้อ 0 */
export const partsAsOrders = (parts = []) => parts.filter(o => o && !o.deleted && o.status !== 'draft').map(o => ({ id: o.id, _col: 'parts_orders', cat: 'parts', status: o.status === 'partial' ? 'ordered' : o.status, supplier: o.supplier || '',
  amount: Number(o.total) || (o.items || []).reduce((a, i) => a + (Number(i.qty) || 0) * (Number(i.unitCost) || 0), 0), requestDate: o.createdDate || o.createdAt, title: (o.items || []).map(i => i.name).filter(Boolean).slice(0, 2).join(', ') || o.poNo || 'ใบสั่งอะไหล่',
  billNo: o.billNo || '', billAmount: o.billAmount || 0, paidDate: o.paidDate || '', dueDate: o.dueDate || '', credits: o.credits || [], paidCredits: o.paidCredits || [] }))

export function vendorRows({ suppliers = [], vendors = [], orders = [], year }) {
  const by = new Map(), alias = new Map()
  const put = (d, col, x) => {
    if (d.deleted || !vendorKey(d.name)) return
    const k = vendorKey(d.name), v = by.get(k)
    for (const n of d.aka || []) alias.set(vendorKey(n), k)
    if (!v) return by.set(k, { key: k, name: d.name, aka: d.aka || [], refs: [{ col, id: d.id }], ...x })
    v.refs.push({ col, id: d.id })
    if (!v.payAccNo && x.payAccNo) Object.assign(v, { payBank: x.payBank, payAccNo: x.payAccNo, payAccName: x.payAccName, payLog: x.payLog })
    for (const f of ['phone', 'contact', 'terms', 'email', 'address', 'taxId', 'notes']) v[f] = v[f] || x[f]
  }
  for (const s of suppliers) put(s, 'suppliers', { cat: s.category || 'other', contact: real(s.contact), phone: real(s.phone), terms: real(s.paymentTerms) && `${s.paymentTerms} วัน`.replace('วัน วัน', 'วัน'), email: real(s.email), address: real(s.address), taxId: real(s.taxId), notes: real(s.notes), status: s.status || 'active', payBank: s.payBank || '', payAccNo: s.payAccNo || '', payAccName: s.payAccName || '', payLog: s.payLog || [] })
  for (const s of vendors) {
    const tel = /0[\d -]{8,12}/.exec(s.contact || '')?.[0].trim() || ''
    put(s, 'vendors', { cat: OLD_CAT[s.category] || s.category || 'other', contact: real(s.contact).replace(tel, '').trim(), phone: real(s.phone) || tel, terms: real(s.payTerms), email: '', address: '', taxId: '', notes: '', status: s.status || 'active' })
  }
  for (const v of by.values()) Object.assign(v, { orders: [], total: 0, yearTotal: 0, open: 0, last: '' })
  for (const o of orders) {
    const k0 = vendorKey(o.supplier), k = by.has(k0) ? k0 : alias.get(k0) || k0
    if (!k) continue
    if (!by.has(k)) by.set(k, { key: k, name: o.supplier, aka: [], refs: [], cat: 'other', contact: '', phone: '', terms: '', email: '', address: '', taxId: '', notes: '', status: 'active', orders: [], total: 0, yearTotal: 0, open: 0, last: '' })
    const v = by.get(k), day = ymdBangkok(o.requestDate) || ''
    v.orders.push(o)
    if (o.status === 'cancelled' || o.status === 'draft') continue
    v.total += Number(o.amount) || 0
    if (day.startsWith(String(year))) v.yearTotal += Number(o.amount) || 0
    if (['pending', 'approved', 'ordered'].includes(o.status)) v.open++
    if (day > v.last) v.last = day
  }
  return [...by.values()].sort((a, b) => b.yearTotal - a.yearTotal || a.name.localeCompare(b.name, 'th'))
}
