// (v1.0.3303) งบประมาณเทียบของจริง — ของจริงดึงจากสมุดเงินเล่มเดียวกับกำไรขาดทุน
// เดิมค่าใช้จ่ายจริงไม่มีทางขึ้นเลย (แก้ได้แต่ช่องงบ) กำไรจริงจึงสูงเกินจริงทั้งปี · ไฟล์ล้วน ห้าม import ฐานข้อมูล
import { assetCosts, assetGains } from './bookValue.js'
import { commIncome } from './partnerIncome.js'
import { saleCost, knowsCost } from './saleCost.js'
import { opexEntries, payrollOpexEntries, otherIncome } from './opex.js'
import { isClosedJob, closedDay, serviceSplit } from './serviceRev.js'
import { partsSum } from './partsFlow.js'

const num = v => Number(v) || 0
const zeros = () => Array(12).fill(0)
const arr12 = v => (Array.isArray(v) ? zeros().map((_, i) => num(v[i])) : zeros())

export const BUDGET_CATS = { revenue: ['💰', 'รายได้', 'success'], cogs: ['📦', 'ต้นทุนขาย', 'warning'], opex: ['📋', 'ค่าใช้จ่าย', 'danger'] }
// ชื่อแถวตรงกับที่บันทึกไว้เดิม · key = ระบบดึงของจริงให้ · ไม่มี key = กรอกยอดจริงเอง
const ROWS = [
  ['revenue', 'ยอดขายรถยนต์', 'car'], ['revenue', 'รายได้บริการซ่อม', 'labor'], ['revenue', 'รายได้อะไหล่', 'parts'], ['revenue', 'รายได้ประกันภัย'], ['revenue', 'Commission ไฟแนนซ์', '', 'ค่าคอมไฟแนนซ์'], ['revenue', 'รายได้อื่นๆ', 'other'],
  ['cogs', 'ต้นทุนรถยนต์', 'carCost'], ['cogs', 'ต้นทุนอะไหล่', 'partsCost'], ['cogs', 'ต้นทุนงานซ่อม'], ['cogs', 'Commission พนักงานขาย', '', 'ค่าคอมเซลส์ (ที่ไม่ได้จ่ายรวมในเงินเดือน)'],
  ['opex', 'เงินเดือนพนักงาน', 'payroll'], ['opex', 'ค่าเช่าสำนักงาน', 'rent'], ['opex', 'ค่าสาธารณูปโภค', 'utility', 'ค่าน้ำ ค่าไฟ เน็ต'], ['opex', 'ค่าการตลาดโฆษณา', 'marketing'], ['opex', 'ค่าเสื่อมราคา'], ['opex', 'ค่าประกันภัยทรัพย์สิน'], ['opex', 'ค่าใช้จ่ายอื่นๆ', 'opexOther'],
]

/** เอกสารงบของปี → แถวครบทุกหมวด · carTarget = เป้ายอดขายรายเดือนจากหน้าเป้าขาย ใช้เมื่อยังไม่ตั้งงบแถวขายรถ */
export function budgetRows(doc, carTarget = null) {
  const out = ROWS.map(([cat, name, key = '', label = '']) => {
    const r = (doc?.[cat] || []).find(x => x?.name === name), budgets = arr12(r?.budgets)
    const fromTarget = key === 'car' && !budgets.some(Boolean) && !!carTarget?.some(v => v > 0)
    return { cat, name, key, label: label || name, budgets: fromTarget ? arr12(carTarget) : budgets, typed: arr12(r?.actuals), fromTarget }
  })
  for (const cat of Object.keys(BUDGET_CATS)) for (const r of doc?.[cat] || []) if (r?.name && !out.some(x => x.cat === cat && x.name === r.name)) out.push({ cat, name: r.name, key: '', label: r.name, budgets: arr12(r.budgets), typed: arr12(r.actuals), fromTarget: false })
  return out
}
/** กลับเป็นรูปเอกสารเดิม · แถวที่ระบบดึงให้ไม่เก็บยอดจริง (คำนวณสดทุกครั้ง) */
export const budgetDoc = rows => Object.fromEntries(Object.keys(BUDGET_CATS).map(cat => [cat, rows.filter(r => r.cat === cat).map(r => ({ name: r.name, budgets: r.fromTarget ? zeros() : r.budgets, actuals: r.key && r.key !== 'partsCost' ? zeros() : r.typed }))]))

/** ของจริงรายเดือนของปี → { car: [12], ..., cars: [12], gap: [12] } */
export function budgetActuals({ sales = [], jobs = [], claims = [], petty = [], partners = [], bills = [], approvals = [], payroll = [], manual = [], consign = [], used = [], policies = [], shop = [], refunds = [], assets = [] } = {}, year) {
  const y = String(year), a = Object.fromEntries(['car', 'carCost', 'labor', 'parts', 'partsCost', 'other', 'payroll', 'rent', 'utility', 'marketing', 'opexOther', 'cars', 'gap'].map(k => [k, zeros()]))
  const put = (k, day, v) => { const s = String(day || ''); if (s.startsWith(y + '-')) a[k][+s.slice(5, 7) - 1] += num(v) }
  for (const s of sales) if (s.delivered) { put('car', s.date, s.salePrice); put('carCost', s.date, saleCost(s)); put('cars', s.date, 1); if (!knowsCost(s)) put('gap', s.date, 1) }
  for (const j of jobs) if (isClosedJob(j)) { const d = closedDay(j); put('labor', d, j.labor); put('parts', d, partsSum(j)); put('partsCost', d, partsSum(j) - serviceSplit([j]).partsGross) } // ไม่รู้ต้นทุน = ใส่เท่าราคาขาย ไม่นับเป็นกำไร
  for (const e of [...opexEntries(claims, petty, partners, bills, approvals, manual), ...assetCosts(assets)]) put(['rent', 'utility', 'marketing'].includes(e.cat) ? e.cat : 'opexOther', e.month + '-01', e.amt)
  for (const e of payrollOpexEntries(payroll)) put('payroll', e.month + '-01', e.amt)
  for (const e of [...otherIncome(manual, consign, used, commIncome(sales, policies), jobs, shop, refunds), ...assetGains(assets)]) if (e.kind !== 'service') put('other', e.month + '-01', e.amt)
  return a
}

/** สรุปช่วงเดือน m1..m2 (1–12) · due = งบที่ควรใช้/ทำได้ถึงเดือน upto · net = null เมื่อยังไม่รู้ต้นทุนรถสักคัน */
export function budgetView(rows, act, m1, m2, upto = m2) {
  const sum = (v, to = m2) => v.slice(m1 - 1, Math.max(m1 - 1, to)).reduce((a, x) => a + x, 0)
  const list = rows.map(r => ({ ...r, budget: sum(r.budgets), due: sum(r.budgets, Math.min(m2, upto)), actual: sum(r.key ? act[r.key] : r.typed) }))
  const of = cat => { const l = list.filter(r => r.cat === cat), t = k => l.reduce((a, r) => a + r[k], 0); return { cat, rows: l, budget: t('budget'), due: t('due'), actual: t('actual'), used: l.reduce((a, r) => a + (r.budget > 0 ? r.actual : 0), 0) } }
  const cats = Object.keys(BUDGET_CATS).map(of), [rev, cogs, opex] = cats, cars = sum(act.cars), gap = sum(act.gap), blind = cars > 0 && gap >= cars
  return { cats, cars, gap, blind, set: list.some(r => r.budget > 0), budgetNet: rev.budget - cogs.budget - opex.budget, net: blind ? null : rev.actual - cogs.actual - opex.actual, service: sum(act.labor) + sum(act.parts) }
}

/** (v1.0.3333) ถ้าอนุมัติรายจ่ายนี้ งบของหมวดเดือนนั้นจะเกินไหม · item = จาก spendItems · raw = loadMoney
 *  → { label, budget, spent, over } หรือ null (ไม่เกิน หรือหมวดนี้ยังไม่ตั้งงบ) */
export function budgetOver(doc, raw = {}, item = {}) {
  const day = String(item.date || ''), m = +day.slice(5, 7)
  if (!doc || !m || !(num(item.amt) > 0)) return null
  const key = ['rent', 'utility', 'marketing'].includes(item.cat) ? item.cat : 'opexOther', row = budgetRows(doc).find(r => r.key === key), budget = row?.budgets[m - 1] || 0
  if (!(budget > 0)) return null
  const spent = budgetActuals(raw, day.slice(0, 4))[key][m - 1], over = spent + num(item.amt) - budget
  return over > 0 ? { label: row.label, budget, spent, over } : null
}

const baht = v => `฿${Math.round(num(v)).toLocaleString('en-US')}`
/** LAMI: งบเหลือเท่าไหร่ */
export function budgetText(v, year) {
  const o = v.cats.find(c => c.cat === 'opex')
  if (!(o.budget > 0)) return `🧮 ยังไม่ได้ตั้งงบค่าใช้จ่ายปี ${+year + 543}${o.actual > 0 ? ` · ใช้จริงไปแล้ว ${baht(o.actual)}` : ''}\n💡 ตั้งได้ที่หน้าวางแผนงบประมาณ แตะแต่ละหมวดแล้วใส่งบ`
  const left = o.budget - o.used, over = o.rows.filter(r => r.due > 0 && r.actual > r.due).sort((a, b) => (b.actual - b.due) - (a.actual - a.due))
  return [`🧮 งบค่าใช้จ่ายปี ${+year + 543} ${baht(o.budget)}`, `💸 หมวดที่ตั้งงบใช้ไป ${baht(o.used)} (${Math.round(o.used / o.budget * 100)}%)`, left >= 0 ? `✅ เหลือ ${baht(left)}` : `⚠️ เกินงบ ${baht(-left)}`,
    ...(over.length ? ['ใช้เร็วกว่างบที่วางไว้ถึงเดือนนี้', ...over.slice(0, 5).map(r => `• ${r.label} เกิน ${baht(r.actual - r.due)}`)] : []), ...(() => { const n = o.rows.filter(r => !(r.budget > 0) && r.actual > 0); return n.length ? [`ℹ️ ใช้จริงแต่ยังไม่ตั้งงบ: ${n.map(r => `${r.label} ${baht(r.actual)}`).join(' · ')}`] : [] })()].join('\n')
}
