// (v1.0.3374) 📘 ร่างสมุดรายวันของเดือน เดบิตเท่ากับเครดิตทุกเอกสาร ให้สำนักงานบัญชีตรวจแล้วนำเข้าโปรแกรมบัญชี
// หัวคอลัมน์ตรงกับช่องที่ FlowAccount ให้จับคู่ตอนนำเข้าสมุดรายวัน · รหัสบัญชีใส่เองครั้งเดียว · ไฟล์ล้วน ห้าม import ฐานข้อมูล
import { ymdBangkok } from './format.js'
import { carOf } from './carLabel.js'
import { taxCash } from './taxPaid.js'
import { plateCash, refundCash } from './customerBack.js'
import { gotOn } from './chequeIn.js'
import { carCash, cancelledCash } from './carCash.js'
import { isCarMoney, deskCat, likelyDoubles, moneyRows } from './moneyBook.js'
import { opexEntries, consignIncome, spreadOf } from './opex.js'
import { usedCash } from './usedCost.js'
import { commIncome, brandCash, sameAsComm } from './partnerIncome.js'
import { extractVat, carBuyer } from './taxFigures.js'
import { paidNet } from './vendorCredit.js'
import { hasBill } from './payables.js'
import { normPayroll, netOf } from './payrollRecord.js'
import { depreciationOf, inProfit, isGone, bookValue } from './bookValue.js'

const n = v => Number(v) || 0
const r2 = v => Math.round((v + Number.EPSILON) * 100) / 100
const day = v => ymdBangkok(v) || ''
const lastDay = ym => new Date(Date.UTC(+ym.slice(0, 4), +ym.slice(5, 7), 0)).toISOString().slice(0, 10)

export const ACCOUNTS = {
  cash: 'เงินสด', bank: 'เงินฝากธนาคาร', ar: 'ลูกหนี้ไฟแนนซ์', loan: 'เงินให้กู้ยืมพนักงาน', prepay: 'ค่าใช้จ่ายจ่ายล่วงหน้า', stock: 'สินค้าคงเหลือ รถยนต์', vatin: 'ภาษีซื้อ', vatwait: 'ภาษีซื้อรอใช้สิทธิ์', whtin: 'ภาษีเงินได้ถูกหัก ณ ที่จ่าย', fixed: 'อุปกรณ์และสินทรัพย์ถาวร', accdep: 'ค่าเสื่อมราคาสะสม',
  ap: 'เจ้าหนี้การค้า', apemp: 'ค่าใช้จ่ายค้างจ่ายพนักงาน', adv: 'เงินมัดจำและเงินรับล่วงหน้า', vatout: 'ภาษีขาย', whtout: 'ภาษีหัก ณ ที่จ่ายค้างนำส่ง', ssopay: 'ประกันสังคมและกองทุนค้างนำส่ง', paywage: 'เงินเดือนค้างจ่าย', brand: 'เงินรับจากค่ายรอจัดประเภท',
  car: 'รายได้ขายรถยนต์', usedcar: 'รายได้ขายรถมือสอง', service: 'รายได้บริการและอะไหล่', comm: 'รายได้ค่าคอมมิชชัน', other: 'รายได้อื่น',
  cogs: 'ต้นทุนขายรถยนต์', parts: 'ซื้ออะไหล่', goods: 'ค่าของใช้และบริการ', wage: 'เงินเดือนและค่าจ้าง', sso: 'ประกันสังคมและกองทุนส่วนนายจ้าง', interest: 'ดอกเบี้ยจ่าย', cit: 'ภาษีเงินได้นิติบุคคล', dep: 'ค่าเสื่อมราคา',
  fuel: 'ค่าน้ำมัน', travel: 'ค่าเดินทางและที่พัก', phone: 'ค่าโทรศัพท์', marketing: 'ค่าโฆษณาและส่งเสริมการขาย', office: 'ค่าใช้จ่ายสำนักงาน', guest: 'ค่ารับรอง', repair: 'ค่าซ่อมแซม', utility: 'ค่าสาธารณูปโภค', refer: 'ค่านายหน้าและค่าแนะนำ', rent: 'ค่าเช่า', misc: 'ค่าใช้จ่ายเบ็ดเตล็ด',
  wait: 'พักรอตรวจ',
}
const EXP = { fuel: 'fuel', transport: 'travel', accom: 'travel', phone: 'phone', marketing: 'marketing', office: 'office', supplies: 'office', postage: 'office', meals: 'guest', refresh: 'guest', repair: 'repair', utility: 'utility', partner: 'refer', rent: 'rent' }
const MAN = { cogs: 'cogs', salary: 'wage', rent: 'rent', marketing: 'marketing', parts_purch: 'parts', utilities: 'utility', staff_loan: 'loan', tax: 'wait', asset: 'fixed' }
const INC = { service: 'service', parts: 'service', insurance: 'comm', finance_comm: 'comm' }

/** raw = loadMoney ทุกชุด · → { docs: [{ ref, date, desc, lines: [{ acc, dr, cr }] }], notes: ['...'], used: [acc] } */
export function journalOf(raw = {}, { ym, today, pos = [], assets = [], certs = [], vat = {} } = {}) {
  const docs = [], notes = [], seq = {}
  // lines = [[บัญชี, บาท]] บวก = เดบิต ลบ = เครดิต · ไม่ลงตัวเกินเศษสตางค์ = ส่วนต่างไปบัญชีพักรอตรวจ ไม่ซ่อน
  const doc = (kind, date, desc, lines) => {
    if (!String(date || '').startsWith(ym)) return
    const by = new Map()
    for (const [acc, amt] of lines) by.set(acc, r2((by.get(acc) || 0) + n(amt)))
    const gap = r2([...by.values()].reduce((a, v) => a + v, 0))
    if (gap) by.set('wait', r2((by.get('wait') || 0) - gap))
    const l = [...by].filter(([, v]) => v).map(([acc, v]) => ({ acc, dr: v > 0 ? v : 0, cr: v < 0 ? -v : 0 })).sort((a, b) => (b.dr > 0) - (a.dr > 0))
    if (l.length > 1) docs.push({ kind, date, desc: String(desc).replace(/\s+/g, ' ').trim(), lines: l })
  }
  const plusVat = (acc, amt, vat = 'vatin') => { const v = extractVat(amt); return [[acc, v.amount], [vat, v.vat]] }

  // รายได้ที่ร้านบอกว่าราคารวมภาษีแล้ว แยกภาษีขายให้ · ยังไม่บอก = ลงเต็มยอด แล้วเขียนไว้ในหมายเหตุ
  const income = (acc, amt, kind) => vat?.[kind] === 'in' ? (v => [[acc, -v.amount], ['vatout', -v.vat]])(extractVat(amt)) : [[acc, -n(amt)]]

  let noCost = 0
  for (const s of raw.sales || []) {
    const cash = carCash(s), sold = day(s.date), car = carOf(s), who = carBuyer(s), name = who.renter ? `${who.name} ผู้เช่าซื้อ ${who.renter}` : who.name, get = k => cash.find(c => c.key === k), dep = get('D-'), fin = get('F-'), rest = get('')
    if (dep) doc('RV', dep.date, `รับเงินจอง ${car} ${s.custName || ''}`, [['bank', dep.amt], ['adv', -dep.amt]])
    if (!s.delivered || !(n(s.salePrice) > 0)) continue
    // ส่วนที่ไม่ได้เข้าเป็นเงินจองหรือเงินวันส่งมอบ = ไฟแนนซ์ยังต้องโอน
    const v = extractVat(s.salePrice), owe = r2(n(s.salePrice) - n(dep?.amt) - n(rest?.amt))
    doc('SV', sold, `ขายรถ ${car} ${name}`, [['adv', n(dep?.amt)], ['ar', owe], ['bank', n(rest?.amt)], ['car', -v.amount], ['vatout', -v.vat]])
    if (fin) doc('RV', fin.date, `ไฟแนนซ์โอนค่ารถ ${car} ${name}`, [['bank', fin.amt], ['ar', -owe]])
    if (n(s.cost) > 0) { const c = extractVat(s.cost); doc('JV', sold, `ต้นทุนขายรถ ${car}`, [['cogs', c.amount], ['stock', -c.amount]]) } else if (sold.startsWith(ym)) noCost++
  }
  for (const c of cancelledCash(raw.cancelled)) {
    const b = c.b, kept = n(b.refundDeduct), who = `${carOf(b)} ${b.custName || ''} ถอนจอง`
    if (c.type === 'income') { doc('RV', c.date, `รับเงินจอง ${who}`, [['bank', c.amt], ['adv', -c.amt]]); if (kept) doc('JV', day(b.refundedAt || b.cancelDate) || c.date, `เงินจองที่ไม่คืน ${who}`, [['adv', kept], ['other', -kept]]) }
    else doc('PV', c.date, `คืนเงินจอง ${who}`, [['adv', c.amt], ['bank', -c.amt]])
  }

  const desk = (raw.payments || []).filter(p => p && !p.deleted && !isCarMoney(p) && gotOn(p) && day(gotOn(p)).startsWith(ym))
  for (const p of desk) doc('RV', day(gotOn(p)), `${p.desc && p.desc !== '—' ? p.desc : 'รับเงิน'} ${p.customer || ''}`, [[p.method === 'cash' ? 'cash' : 'bank', p.amount], ...income(INC[deskCat(p)] || 'other', p.amount, deskCat(p) === 'service' || deskCat(p) === 'parts' ? 'service' : '')])
  // (v1.0.3381) เงินสดย้ายเข้าธนาคาร · ส่วนที่เป็นค่ารถลงบัญชีธนาคารตั้งแต่ตอนรับแล้ว ไม่ลงซ้ำ
  for (const d of raw.drops || []) if (d && !d.deleted && n(d.amount) - n(d.car) > 0) doc('JV', day(d.date), `นำเงินสดฝากธนาคาร ${d.by || ''}`, [['bank', r2(n(d.amount) - n(d.car))], ['cash', -r2(n(d.amount) - n(d.car))]])
  // (v1.0.3385) มัดจำนอกใบจอง = เงินรับล่วงหน้า ยังไม่ใช่รายได้
  const held = (raw.deposits || []).filter(d => d && !d.deleted && n(d.amount) > 0)
  for (const d of held) {
    doc('RV', day(d.date), `รับมัดจำ ${d.model || ''} ${d.customer || ''}`, [[d.method === 'เงินสด' ? 'cash' : 'bank', n(d.amount)], ['adv', -n(d.amount)]])
    if (d.status === 'refunded') doc('PV', day(d.refundDate), `คืนมัดจำ ${d.customer || ''}`, [['adv', n(d.amount)], ['bank', -n(d.amount)]])
  }
  // (v1.0.3388) มัดจำป้ายแดงและเงินที่คืนลูกค้า
  for (const e of plateCash(raw.sales)) doc(e.type === 'income' ? 'RV' : 'PV', e.date, `${e.type === 'income' ? 'รับ' : 'คืน'}มัดจำป้ายแดง ${e.who}`, [['bank', e.type === 'income' ? e.amt : -e.amt], ['adv', e.type === 'income' ? -e.amt : e.amt]])
  for (const e of refundCash(raw.refunds, { rows: raw.sales, cancelled: raw.cancelled, deposits: raw.deposits })) doc('PV', e.date, `${e.type} ${e.who}`, [...(e.type === 'คืนค่าบริการ' ? income('service', -e.amt, 'service') : [[/มัดจำ/.test(e.type) ? 'adv' : 'other', e.amt]]), ['bank', -e.amt]])
  for (const t of taxCash(raw.taxes)) doc('PV', t.date, `นำส่ง ${t.title}`, [[t.acc, t.amt], ['bank', -t.amt]])
  for (const l of raw.loans || []) if (l && !l.deleted && l.paidOutAt) doc('PV', day(l.paidOutAt), `ให้พนักงานเบิก ${l.staff || ''}`, [['loan', n(l.amount)], [l.paidOutBy === 'cash' ? 'cash' : 'bank', -n(l.amount)]])
  for (const e of consignIncome(raw.consign)) doc('RV', e.date, e.desc, [['bank', e.amt], ['comm', -e.amt]])
  for (const e of usedCash(raw.used)) doc(e.type === 'income' ? 'SV' : 'JV', e.date, e.desc, e.type === 'income' ? [['bank', e.amt], ...income('usedcar', e.amt, 'used')] : [['cogs', e.amt], ['stock', -e.amt]])
  const comms = commIncome(raw.sales, raw.policies)
  for (const c of comms) doc('RV', c.date, c.desc, [['bank', c.net], ['whtin', c.tax], ...income('comm', c.amt, 'comm')])
  for (const e of brandCash(raw.warranty, raw.programs)) doc('RV', e.date, e.desc, [['bank', e.amt], ['brand', -e.amt]])

  // ใบเบิก: ตั้งค้างจ่ายวันที่ของใบ แล้วล้างตอนจ่าย (จ่ายพร้อมเงินเดือน = ล้างในเอกสารเงินเดือน)
  for (const c of raw.claims || []) {
    const [e] = opexEntries([c]); if (!e) continue
    doc('JV', e.date, `${c.desc || e.label} ${e.who}`, [[EXP[c.cat] || 'misc', e.amt], ['apemp', -e.amt]])
    if (c.status === 'paid' && !c.payrollMonth && c.paidDate) doc('PV', day(c.paidDate), `จ่ายใบเบิก ${c.staffName || ''} ${c.desc || ''}`, [['apemp', e.amt], ['bank', -e.amt]])
  }
  const spend = (list, pay) => { for (const e of list) doc('PV', e.date, `${e.label.replace(/^\S+\s/, '')} ${e.who}`, [[EXP[e.cat] || 'misc', e.amt], [pay, -e.amt]]) }
  spend(opexEntries([], raw.petty), 'cash'); spend(opexEntries([], [], raw.partners), 'bank'); spend(opexEntries([], [], [], raw.bills), 'bank'); spend(opexEntries([], [], [], [], raw.approvals), 'bank')

  // บิลผู้ขาย (ไม่รวมใบซื้อรถ เพราะต้องลงจากใบกำกับของค่าย)
  for (const p of pos) {
    if (!p || p.deleted || p.status === 'cancelled' || p.cat === 'vehicle' || !hasBill(p)) continue
    const at = day(p.billDate || p.requestDate), acc = p.cat === 'parts' ? 'parts' : 'goods', who = `${p.supplier || ''} บิล ${p.billNo || '-'} ${p.title || ''}`, late = p.billVat !== 'no' && p.vatMonth && p.vatMonth !== at.slice(0, 7), amt = n(p.billAmount)
    doc('AP', at, who, [...(p.billVat === 'no' ? [[acc, amt]] : plusVat(acc, amt, late ? 'vatwait' : 'vatin')), ['ap', -amt]])
    if (late) { const v = extractVat(amt).vat; doc('JV', lastDay(p.vatMonth), `ใช้สิทธิ์ภาษีซื้อ ${who}`, [['vatin', v], ['vatwait', -v]]) }
    if (p.paidDate) doc('PV', day(p.paidDate), `จ่าย ${who}`, [['ap', paidNet(p)], ['bank', -paidNet(p)]])
    // (v1.0.3392) ใบลดหนี้: ลดเจ้าหนี้วันที่ได้รับใบ · หักบิลหรือได้เงินคืนทีหลัง
    for (const c of p.credits || []) if (n(c.amt) > 0) {
      const v = extractVat(c.amt)
      doc('CN', day(c.date), `ใบลดหนี้ ${c.no || '-'} ${p.supplier || ''}`, [['ap', c.amt], ...(c.vat ? [[acc, -v.amount], ['vatin', -v.vat]] : [[acc, -n(c.amt)]])])
      if (c.backDate) doc('RV', day(c.backDate), `${p.supplier || 'ผู้ขาย'} โอนคืนตามใบลดหนี้ ${c.no || ''}`, [['bank', c.amt], ['ap', -n(c.amt)]])
    }
  }

  // รายการที่กรอกเอง: ตัดใบที่ผูกกับบิลผู้ขาย และที่น่าจะซ้ำกับที่ระบบดึงมา
  const billed = new Set(opexEntries([], [], [], raw.bills).map(e => e.month)), manual = (raw.manual || []).filter(m => m && !m.deleted && !m.poId && n(m.amount) > 0 && String(m.date || '').startsWith(ym))
  const twice = new Set(likelyDoubles(moneyRows(raw, today)).map(m => m.id)), skip = manual.filter(m => twice.has(m.id) || (m.type === 'income' && sameAsComm({ desc: m.desc, amt: m.amount, date: m.date }, comms)) || (m.cat === 'utilities' && m.type === 'expense' && billed.has(ym)))
  for (const m of manual) if (!skip.includes(m)) {
    const amt = n(m.amount), at = String(m.date).slice(0, 10)
    if (m.type === 'income') doc('RV', at, m.desc || 'รับเงิน', [['bank', amt], [m.cat === 'vehicle_sale' || m.cat === 'asset_sale' ? 'wait' : INC[m.cat] || 'other', -amt]])
    else doc('PV', at, m.desc || 'จ่ายเงิน', [[spreadOf(m) ? 'prepay' : /ดอกเบี้ย/.test(m.desc || '') ? 'interest' : MAN[m.cat] || 'misc', amt], ['bank', -amt]])
  }

  // (v1.0.3393) ทยอยตัดค่าใช้จ่ายจ่ายล่วงหน้าเข้าเดือนนี้
  for (const m of raw.manual || []) if (m && !m.deleted && !m.poId && !twice.has(m.id)) {
    const p = spreadOf(m)?.find(([x]) => x === ym)
    if (p) doc('JV', lastDay(ym), `ตัดจ่ายล่วงหน้า ${m.desc || ''}`, [[MAN[m.cat] || 'misc', p[1]], ['prepay', -p[1]]])
  }

  const wages = (raw.payroll || []).filter(r => r && !r.deleted && r.status === 'paid').map(normPayroll), mine = wages.filter(r => r.month === ym), tot = f => r2(mine.reduce((a, r) => a + f(r), 0))
  if (mine.length) {
    const sso = tot(r => r.sso + r.ewf), net = tot(netOf)
    doc('JV', lastDay(ym), `เงินเดือน ${mine.length} คน`, [['wage', tot(r => r.base + r.ot + r.commission + r.bonus - r.deductions)], ['sso', sso], ['apemp', tot(r => r.reimburse)], ['whtout', -tot(r => r.tax)], ['ssopay', -2 * sso], ['loan', -tot(r => r.loan)], ['paywage', -net]])
  }
  const paidOn = {}
  for (const r of wages) { const at = day(r.paidAt) || lastDay(r.month || ym); (paidOn[at] ||= []).push(r) }
  for (const [at, l] of Object.entries(paidOn)) { const net = r2(l.reduce((a, r) => a + netOf(r), 0)); doc('PV', at, `จ่ายเงินเดือน ${l.length} คน`, [['paywage', net], ['bank', -net]]) }

  // จ่ายผู้รับเงินหลังหักภาษีไว้: ค่าใช้จ่ายข้างบนลงเต็มยอด เงินที่ออกจริงจึงน้อยกว่าเท่าภาษีที่หัก
  for (const c of certs) if (c && !c.deleted && c.incomeType !== 'salary' && n(c.taxWithheld) > 0) doc('JV', day(c.paymentDate), `หักภาษี ณ ที่จ่าย ${c.payeeName || ''}`, [['bank', c.taxWithheld], ['whtout', -n(c.taxWithheld)]])
  const dep = r2(depreciationOf(assets.filter(inProfit), ym).reduce((a, x) => a + x.amt, 0))
  if (dep) doc('JV', lastDay(ym), 'ค่าเสื่อมราคาประจำเดือน', [['dep', dep], ['accdep', -dep]])
  // (v1.0.3396) ขายหรือเลิกใช้: ตัดทุนกับค่าเสื่อมสะสมออก เงินที่ขายได้รออยู่ในบัญชีพักจนลงรับเงิน
  for (const a of assets) if (a && !a.deleted && isGone(a)) {
    const got = n(a.disposePrice), cost = inProfit(a) ? n(a.cost) : 0, left = cost ? bookValue(a, day(a.disposeDate)) : 0, gain = got - left
    doc('JV', day(a.disposeDate), `${a.disposeHow === 'sold' ? 'ขาย' : 'เลิกใช้'}สินทรัพย์ ${a.name || ''}`, [['wait', got], ['accdep', cost - left], ['fixed', -cost], [gain < 0 ? 'misc' : 'other', -gain]].filter(x => x[1]))
  }

  docs.sort((a, b) => a.date.localeCompare(b.date) || a.kind.localeCompare(b.kind))
  for (const d of docs) d.ref = `${d.kind}-${ym.replace('-', '')}-${String(seq[d.kind] = (seq[d.kind] || 0) + 1).padStart(3, '0')}`

  const has = acc => docs.some(d => d.lines.some(l => l.acc === acc))
  notes.push('การซื้อรถเข้าสต็อกไม่อยู่ในไฟล์นี้ ให้ลงจากใบกำกับของค่าย')
  if (noCost) notes.push(`รถที่ขาย ${noCost} คันยังไม่ใส่ต้นทุน จึงไม่มีรายการต้นทุนขายของคันนั้น`)
  if (desk.length && vat?.service !== 'no') notes.push(vat?.service === 'in' ? 'เงินที่จุดรับเงินแยกภาษีขายเฉพาะงานซ่อมและอะไหล่' : 'เงินที่จุดรับเงินยังไม่แยกภาษีขาย ให้แยกเองถ้าราคารวมภาษีแล้ว')
  if (held.some(d => d.status === 'applied')) notes.push('มัดจำที่ตัดเข้าค่าใช้จ่ายแล้วยังอยู่ในบัญชีเงินรับล่วงหน้า ให้โอนไปบัญชีรายได้ที่ถูก')
  if (has('usedcar') && !['in', 'no'].includes(vat?.used)) notes.push('รายได้รถมือสองยังไม่แยกภาษีขาย')
  if (has('comm') && !['in', 'no'].includes(vat?.comm)) notes.push('ค่าคอมยังไม่แยกภาษีขาย')
  if (skip.length) notes.push(`ไม่ได้ใส่รายการกรอกเอง ${skip.length} รายการที่น่าจะซ้ำกับที่ระบบดึงมา`)
  if (has('wait')) notes.push(`มีรายการลงบัญชี “${ACCOUNTS.wait}” ให้ตรวจแล้วย้ายไปบัญชีที่ถูก`)
  return { docs, notes, used: Object.keys(ACCOUNTS).filter(has) }
}

const accText = (acc, codes) => codes?.[acc] ? `${codes[acc]} / ${ACCOUNTS[acc]}` : ACCOUNTS[acc]
/** แผ่น Excel · โปรแกรมบัญชีรับได้ครั้งละไม่เกิน 500 แถว จึงแบ่งแผ่นโดยไม่ตัดเอกสารกลางใบ */
export function journalSheets(j, codes = {}, max = 500) {
  if (!j.docs.length) return []
  const pages = [[]]
  for (const d of j.docs) {
    if (pages.at(-1).length + d.lines.length > max && pages.at(-1).length) pages.push([])
    pages.at(-1).push(...d.lines.map(l => ({ 'วันที่เอกสาร': d.date, 'เลขที่อ้างอิง': d.ref, 'คำอธิบาย': d.desc, 'ผังบัญชี': accText(l.acc, codes), 'จำนวนเงินเดบิต': l.dr || '', 'จำนวนเงินเครดิต': l.cr || '' })))
  }
  const sum = (acc, k) => r2(j.docs.reduce((a, d) => a + d.lines.reduce((b, l) => b + (l.acc === acc ? l[k] : 0), 0), 0)), rows = j.used.map(acc => ({ 'ผังบัญชี': accText(acc, codes), 'เดบิต': sum(acc, 'dr'), 'เครดิต': sum(acc, 'cr') }))
  return [...pages.map((data, i) => ({ name: pages.length > 1 ? `สมุดรายวัน ${i + 1}` : 'สมุดรายวัน', data })),
    { name: 'รวมตามบัญชี', data: [...rows, { 'ผังบัญชี': 'รวม', 'เดบิต': r2(rows.reduce((a, r) => a + r['เดบิต'], 0)), 'เครดิต': r2(rows.reduce((a, r) => a + r['เครดิต'], 0)) }, ...j.notes.map(t => ({ 'ผังบัญชี': `หมายเหตุ: ${t}`, 'เดบิต': '', 'เครดิต': '' }))] }]
}
