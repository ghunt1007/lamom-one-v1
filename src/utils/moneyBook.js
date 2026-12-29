// (v1.0.3300) บัญชีเงินเข้า-ออกเล่มเดียว: ดึงจากที่บันทึกไว้แล้วทั่วโปรแกรม ใช้ร่วมกันในหน้ากระแสเงินสดและปิดงบเดือน
// นิยามตรงกับหน้ากำไรขาดทุน: รถนับเมื่อส่งมอบ/ตัดตัวเลข ค่าใช้จ่ายนับที่อนุมัติแล้ว เงินเดือนนับที่จ่ายแล้ว
// ไฟล์ล้วน ห้าม import ฐานข้อมูล
import { ymdBangkok, todayBangkok } from './format.js'
import { carOf } from './carLabel.js'
import { saleCost, knowsCost } from './saleCost.js'
import { opexEntries, payrollOpexEntries, otherIncome, consignIncome } from './opex.js'
import { carCash, cancelledCash } from './carCash.js'
import { commIncome, brandCash } from './partnerIncome.js'
import { plateCash, refundCash } from './customerBack.js'
import { assetCosts, assetGains } from './bookValue.js'
import { gotOn } from './chequeIn.js'

const day10 = v => (/^\d{4}-\d{2}-\d{2}$/.test(v) ? v : ymdBangkok(v))
import { taxCash } from './taxPaid.js'
import { usedCash } from './usedCost.js'
import { closedIn, serviceRevenue, serviceSplit } from './serviceRev.js'

const n = v => Number(v) || 0
const sum = (rows, f) => rows.reduce((a, r) => a + n(f(r)), 0)
// เงินค่ารถที่รับที่จุดรับเงิน (จอง ดาวน์ ค่ารถ) อยู่ในราคารถแล้ว ห้ามนับซ้ำตอนส่งมอบ
const CAR_MONEY = /จอง|มัดจำ|ดาวน์|ค่ารถ|ราคารถ|ซื้อรถ|รถยนต์|ค่าตัวรถ/
const NOT_CAR = /ค่าเช่า|แต่งรถ|ล้างรถ|ซ่อม/
export const isCarMoney = p => { const t = [p.desc, p.ref, p.type].filter(Boolean).join(' '); return CAR_MONEY.test(t) && !NOT_CAR.test(t) }

export const deskCat = p => {
  const src = String(p.src || '').split(':')[0], t = `${p.desc || ''} ${p.ref || ''}`
  if (src === 'job' || /^JC/i.test(p.ref || '') || /ซ่อม|เช็คระยะ|ค่าแรง|ล้างรถ/.test(t)) return 'service'
  if (/อะไหล่/.test(t)) return 'parts'
  return /ประกัน/.test(t) ? 'insurance' : 'other_income'
}
const OPEX_CAT = { marketing: 'marketing', utility: 'utilities', payroll: 'salary' }

/** ทุกแถวเงินเข้า-ออก · auto = ระบบดึงมา · est = ต้นทุนประมาณ */
export function moneyRows({ sales = [], payments = [], claims = [], petty = [], partners = [], bills = [], approvals = [], payroll = [], manual = [], consign = [], used = [], policies = [], programs = [], warranty = [], cancelled = [], loans = [], deposits = [], refunds = [], taxes = [] } = {}, today = todayBangkok()) {
  const out = []
  // บิลที่รู้แค่เดือน ลงวันสิ้นเดือน ถ้ายังไม่ถึงให้นับวันนี้
  const add = (id, day, type, cat, desc, amount, from, x = {}) => { const date = day > today ? today : day; if (/^\d{4}-\d{2}-\d{2}$/.test(date) && n(amount) > 0) out.push({ id, date, type, cat, desc, amount: n(amount), from, auto: true, ...x }) }
  for (const s of sales) {
    const day = String(s.date || '').slice(0, 10), car = carOf(s)
    for (const c of carCash(s)) add('CF-' + c.key + s.id, c.date, 'income', 'vehicle_sale', `${c.what} ${car}${s.custName && c.key ? ` — ${s.custName}` : s.salesName ? ` — ${s.salesName}` : ''}`, c.amt, 'ใบจอง', { full: n(s.salePrice) })
    if (!s.delivered) continue
    if (knowsCost(s)) add('CF-C-' + s.id, day, 'expense', 'cogs', `ต้นทุน ${car}${n(s.cost) > 0 ? '' : ' (ประมาณจากคันอื่นของร้าน)'}`, saleCost(s), 'ใบจอง', { est: !(n(s.cost) > 0) })
    else add('CF-C-' + s.id, day, 'expense', 'cogs', `ต้นทุน ${car} (ยังไม่กรอก ใส่เท่าราคาขายไว้ก่อน)`, s.salePrice, 'ใบจอง', { est: true })
  }
  for (const c of cancelledCash(cancelled)) add('CF-' + c.id, c.date, c.type, c.type === 'income' ? 'vehicle_sale' : 'other_exp', `${c.what} ${carOf(c.b)} — ${c.b.custName || ''} (ถอนจอง)`, c.amt, 'ใบจอง')
  for (const p of payments) if (!p.deleted && !isCarMoney(p) && gotOn(p)) add('CF-P-' + p.id, day10(gotOn(p)), 'income', deskCat(p), [p.desc !== '—' && p.desc, p.customer].filter(Boolean).join(' — ') || 'รับเงิน', p.amount, 'จุดรับเงิน')
  for (const e of consignIncome(consign)) add('CF-K-' + e.id, e.date, 'income', 'other_income', e.desc, e.amt, 'รถฝากขาย')
  for (const e of usedCash(used)) add('CF-U-' + e.id, e.date, e.type, e.cat, e.desc, e.amt, 'รถมือสอง', e.est ? { est: true } : {})
  for (const e of commIncome(sales, policies)) add('CF-M-' + e.id, e.date, 'income', 'other_income', e.desc + (e.tax ? ' หลังหักภาษี' : ''), e.net, 'ค่าคอมที่รับแล้ว')
  for (const e of brandCash(warranty, programs)) add('CF-B-' + e.id, e.date, 'income', 'other_income', e.desc, e.amt, 'เงินจากค่าย')
  opexEntries(claims, petty, partners, bills, approvals).forEach((e, i) => add('CF-X-' + i, e.date, 'expense', OPEX_CAT[e.cat] || 'other_exp', [e.label, e.who].filter(Boolean).join(' — '), e.amt, 'ค่าใช้จ่าย'))
  const pay = {}
  for (const e of payrollOpexEntries(payroll)) { const p = pay[e.date] ||= { amt: 0, k: 0, month: e.month }; p.amt += e.amt; p.k++ }
  for (const [date, p] of Object.entries(pay)) add('CF-S-' + date, date, 'expense', 'salary', `เงินเดือนเดือน ${p.month.slice(5)}/${+p.month.slice(0, 4) + 543} (${p.k} คน รวมประกันสังคมบริษัท)`, p.amt, 'เงินเดือน')
  // (v1.0.3387) เงินกู้พนักงาน: โอนออกวันที่กดโอนแล้ว หักคืนทุกรอบเงินเดือน (ค่าจ้างข้างบนเป็นยอดเต็ม) ไม่ใช่ค่าใช้จ่ายและไม่ใช่รายได้
  for (const l of loans) if (!l.deleted && l.paidOutAt) add('CF-L-' + l.id, l.paidOutAt, 'expense', 'staff_loan', `ให้พนักงานเบิก ${l.staff || ''}`, l.amount, 'เงินกู้พนักงาน')
  for (const r of payroll) if (!r.deleted && r.status === 'paid' && n(r.loan) > 0) add('CF-LB-' + r.id, ymdBangkok(r.paidAt), 'income', 'staff_back', `หักคืนเงินกู้ ${r.staffName || r.name || ''}`, r.loan, 'เงินเดือน')
  for (const d of deposits) if (!d.deleted) {
    add('CF-D-' + d.id, String(d.date || '').slice(0, 10), 'income', 'other_income', `มัดจำ ${d.model || ''} ${d.customer || ''}`.replace(/\s+/g, ' ').trim(), d.amount, 'มัดจำ')
    if (d.status === 'refunded') add('CF-DR-' + d.id, String(d.refundDate || '').slice(0, 10), 'expense', 'other_exp', `คืนมัดจำ ${d.customer || ''}`, d.amount, 'มัดจำ')
  }
  for (const e of plateCash(sales)) add('CF-RP-' + e.id, e.date, e.type, e.type === 'income' ? 'other_income' : 'other_exp', `${e.type === 'income' ? 'รับ' : 'คืน'}มัดจำป้ายแดง ${e.who}`, e.amt, 'ใบจอง')
  for (const e of refundCash(refunds, { rows: sales, cancelled, deposits })) add('CF-RF-' + e.id, e.date, 'expense', 'other_exp', `${e.type} ${e.who}`, e.amt, 'คืนเงิน')
  for (const t of taxCash(taxes)) if (t.cash) add('CF-TX-' + t.id, t.date, 'expense', 'tax', t.title, t.amt, 'ปฏิทินภาษี')
  for (const m of manual) if (!m.deleted) out.push({ ...m, date: String(m.date || '').slice(0, 10), amount: n(m.amount), from: 'กรอกเอง', manual: true })
  return out.sort((a, b) => a.date.localeCompare(b.date))
}

/** ยอดคงเหลือสิ้นวัน day นับต่อจากยอดยกมา · ยังไม่ตั้งวันเริ่ม หรือก่อนวันเริ่ม = null */
export const balanceAt = (rows, set, day) => typeof set?.startBalance === 'number' && set.startDate && day >= set.startDate
  ? set.startBalance + rows.filter(r => r.date <= day && r.date >= set.startDate).reduce((a, r) => a + (r.type === 'income' ? r.amount : -r.amount), 0) : null

/** รายการที่กรอกเองซึ่งน่าจะซ้ำกับที่ระบบดึงมา: ชนิดเดียวกัน ยอดเท่ากัน ห่างกันไม่เกิน 7 วัน */
export function likelyDoubles(rows) {
  const auto = rows.filter(r => r.auto)
  return rows.filter(m => m.manual && auto.some(a => a.type === m.type && (a.amount === m.amount || a.full === m.amount) && Math.abs(Date.parse(a.date) - Date.parse(m.date)) <= 7 * 864e5))
}

/** ผลของเดือน (หรือปี) แบบเดียวกับหน้ากำไรขาดทุน · gross/net = null เมื่อยังไม่รู้ต้นทุนรถสักคัน */
export function profitOf({ sales = [], jobs = [], claims = [], petty = [], partners = [], bills = [], approvals = [], payroll = [], manual = [], consign = [], used = [], policies = [], shop = [], refunds = [], assets = [] } = {}, ym) {
  const cars = sales.filter(s => s.delivered && String(s.date || '').startsWith(ym))
  const revenue = sum(cars, s => s.salePrice), cogs = sum(cars, saleCost), gap = cars.filter(s => !knowsCost(s)).length
  const spent = [...opexEntries(claims, petty, partners, bills, approvals, manual), ...assetCosts(assets)].filter(e => e.month.startsWith(ym)), opex = sum(spent, e => e.amt), by = {}
  for (const e of spent) by[e.label] = (by[e.label] || 0) + e.amt
  const inc = [...otherIncome(manual, consign, used, commIncome(sales, policies), jobs, shop, refunds), ...assetGains(assets)].filter(e => e.month.startsWith(ym)), isSvc = e => e.kind === 'service' || e.kind === 'svcback'
  const svc = sum(inc.filter(isSvc), e => e.amt), other = sum(inc.filter(e => !isSvc(e)), e => e.amt), done = closedIn(jobs, ym)
  const wages = sum(payrollOpexEntries(payroll).filter(e => e.month.startsWith(ym)), e => e.amt)
  const blind = cars.length > 0 && gap >= cars.length
  return { cars: cars.length, revenue, cogs, gap, blind, opex, opexBy: Object.entries(by).sort((a, b) => b[1] - a[1]), other, wages, service: serviceRevenue(done), svc, svcBlind: serviceSplit(done).blind, gross: blind ? null : revenue - cogs, net: blind ? null : revenue - cogs + other + svc - opex - wages }
}
