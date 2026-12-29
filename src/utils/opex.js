import { sameAsComm } from './partnerIncome.js'
import { ymdBangkok } from './format.js'
import { billMonth, billTotal } from './utilityBill.js'
import { consignMoney } from './consign.js'
import { usedIncome } from './usedCost.js'
import { serviceIncome } from './serviceRev.js'
// (v1.0.1098) ค่าใช้จ่ายดำเนินงานจริงที่เบิกผ่านระบบ: เบิกพนักงาน (อนุมัติ/จ่ายแล้ว) + เงินสดย่อยจ่ายออก (อนุมัติแล้ว)
// ใช้ร่วมกันระหว่างหน้า P&L และ LAMI · ไม่รวมเงินเดือน (ยังไม่มีแหล่งข้อมูลรายเดือนที่รวมได้ตรงๆ)
export const OPEX_LABELS = {
  fuel: '⛽ น้ำมัน', meals: '🍽 ค่าอาหาร', transport: '🚌 ค่าเดินทาง', phone: '📱 ค่าโทรศัพท์', accom: '🏨 ที่พัก',
  marketing: '📣 ค่าการตลาด', office: '🖊 เครื่องเขียน', supplies: '📎 ของใช้สำนักงาน', refresh: '☕ รับรองลูกค้า',
  postage: '📮 ไปรษณีย์/เอกสาร', repair: '🔨 ซ่อมเล็กน้อย', utility: '⚡ ค่าไฟ น้ำ เน็ต', partner: '🤝 ค่าแนะนำพาร์ทเนอร์', rent: '🏢 ค่าเช่า', other: '📋 อื่นๆ',
}
// คืน [{ month: 'YYYY-MM', cat, label, amt }]
// (v1.0.3292) partners = ค่าแนะนำที่จ่ายพาร์ทเนอร์แล้ว (partner_commissions) เดิมจ่ายไปแล้วไม่เคยขึ้นเป็นค่าใช้จ่าย
export const partnerPay = c => Math.round((Number(c.dealValue) || 0) * (Number(c.rate) || 0) / 100)
// บิลที่รู้แค่เดือน ลงวันสุดท้ายของเดือนนั้น
const lastDay = ym => new Date(Date.UTC(+ym.slice(0, 4), +ym.slice(5, 7), 0)).toISOString().slice(0, 10)
// (v1.0.3301) approvals = หน้าอนุมัติค่าใช้จ่าย (เดิมอนุมัติแล้วไม่เคยขึ้นเป็นค่าใช้จ่ายที่ไหนเลย) · manual = รายจ่ายที่กรอกเองในหน้ากระแสเงินสด
const APPROVAL_CAT = { travel: 'transport', meal: 'meals' }
const MANUAL_CAT = { rent: 'rent', marketing: 'marketing', utilities: 'utility', other_exp: 'other' }
export const SPREAD_CATS = ['rent', 'marketing', 'other_exp']
/** [[เดือน, บาท]] รวมเท่ายอดจ่ายถึงสตางค์ · จ่ายเดือนเดียว = null */
export function spreadOf(m) {
  const k = Math.floor(Number(m?.spread) || 1), d = String(m?.date || '')
  if (k < 2 || k > 60 || m.poId || m.type !== 'expense' || !SPREAD_CATS.includes(m.cat) || !/^\d{4}-\d{2}/.test(d)) return null
  const all = Math.round((Number(m.amount) || 0) * 100), each = Math.floor(all / k), y = +d.slice(0, 4), mo = +d.slice(5, 7) - 1
  return Array.from({ length: k }, (_, i) => [new Date(Date.UTC(y, mo + i, 1)).toISOString().slice(0, 7), (i === k - 1 ? all - each * (k - 1) : each) / 100])
}
export function opexEntries(claims = [], petty = [], partners = [], bills = [], approvals = [], manual = []) {
  const out = []
  const add = (d, cat, amt, who) => { const s = typeof d === 'string' && !d.includes('T') ? d.slice(0, 10) : ymdBangkok(d), month = s.slice(0, 7); if (month) out.push({ month, date: s.length === 10 ? s : lastDay(month), cat, label: OPEX_LABELS[cat] || OPEX_LABELS.other, amt: Number(amt) || 0, who: String(who || '').trim() }) }
  claims.filter(c => c && !c.deleted && (c.status === 'approved' || c.status === 'paid')).forEach(c => add(c.date, c.cat, c.amount, c.staffName))
  partners.filter(c => c && !c.deleted && c.status === 'paid').forEach(c => add(ymdBangkok(c.paidAt || c.updatedAt || c.date), 'partner', partnerPay(c), c.partner))
  // (v1.0.3293) ค่าไฟ น้ำ เน็ต ลงตามเดือนของบิล
  bills.filter(b => b && !b.deleted && billMonth(b)).forEach(b => add(billMonth(b), 'utility', billTotal(b)))
  petty.filter(p => p && !p.deleted && p.type === 'out' && p.status === 'approved').forEach(p => add(p.time, p.cat, p.amount, p.by && p.by !== '—' ? p.by : ''))
  approvals.filter(a => a && !a.deleted && (a.status === 'approved' || a.status === 'paid')).forEach(a => add(a.submitDate || a.createdAt, APPROVAL_CAT[a.cat] || a.cat, a.amount, a.submittedBy))
  // เดือนที่มีบิลค่าน้ำค่าไฟในระบบแล้ว ไม่นับที่กรอกเองซ้ำ
  const billed = new Set(out.filter(e => e.cat === 'utility').map(e => e.month))
  // (v1.0.3393) จ่ายครั้งเดียวใช้หลายเดือน (ประกันทั้งปี ค่าเช่าล่วงหน้า) เฉลี่ยลงกำไรทีละเดือน เงินสดยังออกครั้งเดียว
  manual.filter(m => m && !m.deleted && m.type === 'expense' && MANUAL_CAT[m.cat] && !(m.cat === 'utilities' && billed.has(String(m.date || '').slice(0, 7)))).forEach(m => { const parts = spreadOf(m); if (parts) parts.forEach(([ym, v], i) => add(i ? ym : m.date, MANUAL_CAT[m.cat], v)); else add(m.date, MANUAL_CAT[m.cat], m.amount) })
  return out
}

const manualIncome = manual => (manual || []).filter(m => m && !m.deleted && m.type === 'income' && m.cat !== 'vehicle_sale' && m.cat !== 'asset_sale' && /^\d{4}-\d{2}/.test(String(m.date || ''))).map(m => ({ month: String(m.date).slice(0, 7), date: String(m.date).slice(0, 10), amt: Number(m.amount) || 0, desc: m.desc || '', cat: m.cat || '' }))

/** (v1.0.3302) ค่าคอมที่ร้านได้จากรถฝากขายที่ขายแล้ว (ราคาเต็มเป็นเงินของเจ้าของรถ ไม่ใช่รายได้ร้าน) */
export const consignIncome = (consign = []) => (consign || []).filter(r => r && !r.deleted && r.status === 'sold' && /^\d{4}-\d{2}-\d{2}/.test(String(r.soldDate || '')) && consignMoney(r).comm > 0)
  .map(r => ({ id: r.id, date: r.soldDate.slice(0, 10), month: r.soldDate.slice(0, 7), amt: consignMoney(r).comm, desc: `ค่าคอมรถฝากขาย ${r.model || ''}`.trim() }))

/** (v1.0.3377) กำไรของแต่งที่ขายแยก นับเฉพาะชิ้นที่จำราคาทุนไว้ตอนขาย */
export const shopIncome = (shop = []) => (shop || []).filter(s => s && !s.deleted && !s.cancelled).map(s => { const date = ymdBangkok(s.date || s.createdAt)
  return { id: s.id, date, month: String(date).slice(0, 7), amt: (s.items || []).reduce((a, i) => a + (Number(i.cost) > 0 ? ((Number(i.price) || 0) - Number(i.cost)) * (Number(i.qty) || 1) : 0), 0), desc: `กำไรของแต่ง ${s.customerName || ''}`.trim() } }).filter(e => e.amt && /^\d{4}-\d{2}/.test(e.month))
/** (v1.0.3396) คืนค่าบริการให้ลูกค้าแล้ว = รายได้ศูนย์ลดลงในเดือนที่โอน · คืนมัดจำ คืนเงินส่วนเกิน ไม่ใช่รายได้อยู่แล้วจึงไม่นับ */
export const serviceBack = (refunds = []) => (refunds || []).filter(r => r && !r.deleted && r.status === 'transferred' && r.type === 'คืนค่าบริการ' && Number(r.amount) > 0 && /^\d{4}-\d{2}-\d{2}/.test(String(r.txDate || '')))
  .map(r => ({ id: r.id, date: r.txDate.slice(0, 10), month: r.txDate.slice(0, 7), amt: -Number(r.amount), desc: `คืนค่าบริการ ${r.customer || ''}`.trim(), kind: 'svcback' }))
/** รายได้อื่น: ที่กรอกเองในหน้ากระแสเงินสด + ค่าคอมรถฝากขาย + กำไรรถมือสอง (กรอกเองซ้ำเดือนเดียวกันไม่นับ) · [{ month, amt }] */
export function otherIncome(manual = [], consign = [], used = [], comms = [], jobs = [], shop = [], refunds = []) {
  const auto = consignIncome(consign), cars = usedIncome(used), has = new Set(auto.map(e => e.month)), hasCar = new Set(cars.map(e => e.month))
  // (v1.0.3377) jobs = งานซ่อมที่ปิดแล้ว · เดือนที่มีใบงานในระบบ ไม่นับรายรับงานซ่อมที่กรอกเองซ้ำ
  const svc = serviceIncome(jobs), hasSvc = new Set(svc.map(e => e.month)), typedSvc = e => e.cat === 'service' || e.cat === 'parts' || /งานซ่อม|ศูนย์บริการ/.test(e.desc)
  // comms = ค่าคอมไฟแนนซ์และประกันที่กดรับแล้ว (partnerIncome.js) นับยอดก่อนหักภาษี
  return [...auto, ...cars, ...(comms || []), ...svc, ...shopIncome(shop), ...serviceBack(refunds), ...manualIncome(manual).filter(e => !(typedSvc(e) && hasSvc.has(e.month)) && !sameAsComm(e, comms) && !(/ฝากขาย/.test(e.desc) && has.has(e.month)) && !(/มือสอง/.test(e.desc) && hasCar.has(e.month)))]
}

// (v1.0.3060) เงินเดือนที่กดจ่ายแล้ว (ค่าจ้าง + ประกันสังคมส่วนบริษัท) เป็นค่าใช้จ่ายรายเดือน — รูปแบบเดียวกับ opexEntries
export const PAYROLL_LABEL = '👥 เงินเดือน + ประกันสังคมบริษัท'
export function payrollOpexEntries(records = []) {
  const n = v => Number(v) || 0
  const out = []
  for (const r of records || []) {
    if (!r || r.deleted || r.status !== 'paid') continue
    const month = String(r.month || '').slice(0, 7)
    if (!/^\d{4}-\d{2}$/.test(month)) continue
    // หน้า Payroll: allowance รวมคอม/โบนัสแล้ว · deduction = ภาษี (ไม่ใช่ค่าใช้จ่ายบริษัท) · deductions = หักวันลา/อื่นๆ
    const amt = r.commission != null
      ? n(r.base) + n(r.commission) + n(r.bonus) + n(r.ot) - n(r.deductions) + n(r.sso ?? r.ssf) + n(r.ewf)
      : n(r.base) + n(r.allowance) + n(r.ot) - n(r.deductions) + n(r.ssf) + n(r.ewf)
    if (amt > 0) out.push({ month, date: ymdBangkok(r.paidAt) || lastDay(month), cat: 'payroll', label: PAYROLL_LABEL, amt, who: '' })
  }
  return out
}
