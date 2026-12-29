// (v1.0.3362) ฐานะร้านวันนี้: มีอะไร เป็นหนี้อะไร และเงินในบัญชีเป็นเงินของลูกค้าเท่าไหร่
// รวมจากตัวเลขที่แต่ละหน้าคิดไว้แล้ว ไม่คิดใหม่ · ชุดที่อ่านไม่ได้หรือยังไม่กรอก = บอกใน gaps ไม่นับเป็นศูนย์เงียบ ๆ
import { bookValue, isGone } from './bookValue.js'
import { dmy } from './format.js'

const n = v => Number(v) || 0, sum = (l, f) => (l || []).reduce((a, x) => a + n(f(x)), 0)
const live = l => (l || []).filter(x => x && !x.deleted)

/** cash = ยอดคงเหลือวันนี้ (null = ยังไม่ตั้งยอดยกมา) · stock = stockAsOf · owed = owedToUs · open = openBalances · rights = rightStats */
export function shopPosition({ cash = null, stock = null, parts = null, owed = null, debts = null, loans = null, assets = null, open = null, floor = null, payoffs = null, rights = null, paid = null, bank = null, extra = [], missing = [] } = {}, today = '') {
  const have = [], owe = [], gaps = missing.length ? [`อ่านข้อมูลไม่ได้: ${missing.join(', ')}`] : []
  const add = (to, icon, label, amt, link, note = '', theirs = false) => { if (Math.round(amt)) to.push({ icon, label, amt: Math.round(amt), link, note, theirs }) }
  if (cash == null) gaps.push('ยังไม่ได้ตั้งยอดเงินยกมาในหน้ากระแสเงินสด จึงไม่รู้ว่ามีเงินเท่าไหร่')
  else add(have, '💵', 'เงินสดและเงินฝาก', cash, '/finance/cashflow')
  if (stock) {
    add(have, '🚗', 'รถในสต็อก', stock.total, '/dms/stockvalue', `${stock.rows.length} คัน คิดตามต้นทุน`)
    if (stock.noCost) gaps.push(`รถในสต็อก ${stock.noCost} คันยังไม่ใส่ต้นทุน`)
  }
  if (paid?.count) gaps.push(`รถที่เข้าสต็อกหลังตั้งยอดยกมา ${paid.count} คัน ต้นทุนรวม ${baht(paid.total)} ไม่ได้ลงว่ากู้มาซื้อ ถ้าร้านจ่ายไปแล้ว เงินจริงจะน้อยกว่าที่เห็น เพราะโปรแกรมหักต้นทุนตอนขาย`)
  if (bank && Math.abs(bank.diff) >= 1) gaps.push(`ธนาคาร ณ ${dmy(bank.date)} มี ${baht(bank.bal)} แต่โปรแกรมคิดได้ ${baht(bank.calc)} ต่างกัน ${baht(Math.abs(bank.diff))} ตรวจเงินสดที่ยังไม่ฝากและรายการที่ยังไม่ลง`)
  if (parts) {
    const l = live(parts).filter(p => n(p.qty) > 0), blind = l.filter(p => !(n(p.unitCost) > 0)).length
    add(have, '🔩', 'อะไหล่ในคลัง', sum(l, p => n(p.qty) * n(p.unitCost)), '/service/parts')
    if (blind) gaps.push(`อะไหล่ ${blind} รายการยังไม่ใส่ต้นทุน`)
  }
  if (owed) add(have, '🧾', 'เงินที่คนอื่นยังไม่จ่ายร้าน', owed.total + sum(debts, d => d.amount), '/finance/debt', 'ไฟแนนซ์ ค่ายรถ ประกัน และลูกหนี้')
  if (loans) add(have, '👥', 'เงินกู้พนักงานที่ยังผ่อนไม่ครบ', sum(live(loans).filter(l => l.status === 'approved' && n(l.installments) > 0), l => Math.max(0, n(l.amount) * (1 - n(l.paidInstallments) / l.installments))), '/hr/loans')
  if (assets) add(have, '🏢', 'ทรัพย์สินของร้าน', sum(live(assets).filter(a => !isGone(a)), a => bookValue(a, today)), '/finance/assets', 'หักค่าเสื่อมแล้ว')

  if (open) {
    const s = open.sums, one = (icon, k, link, theirs) => add(owe, icon, k, n(s[k]), link, '', theirs)
    one('🙋', 'เงินจองรับล่วงหน้า', '/finance/deposit', true); one('↩️', 'เงินจองรอคืนลูกค้า', '/finance/refund', true); one('🔴', 'มัดจำป้ายแดงที่ต้องคืนลูกค้า', '/dms/plates', true)
    one('🏪', 'เจ้าหนี้ผู้ขาย', '/finance/po'); one('📦', 'รับของแล้วยังไม่มีบิล', '/finance/po'); one('💳', 'เงินเดือนค้างจ่าย', '/finance/payroll'); one('🧾', 'ใบเบิกค้างจ่ายพนักงาน', '/hr/expense')
  }
  if (floor) {
    const l = live(floor).filter(f => f.kind !== 'settings' && f.status === 'active')
    add(owe, '🏦', 'เงินที่เบิกมาซื้อรถเข้าสต็อก', sum(l, f => f.principal), '/dms/floorplan', `${l.length} คัน เงินต้น ยังไม่รวมดอกเบี้ย`)
  }
  if (payoffs) add(owe, '🔄', 'หนี้รถเทิร์นที่ร้านต้องปิดให้', sum(payoffs, p => p.amt), '/dms/tradein')
  if (rights) add(owe, '🎫', 'บริการที่ลูกค้าจ่ายแล้วยังไม่ได้ใช้', rights.owed, '/service/packages?view=rights')

  // เงินกู้ธนาคาร เงินประกันค่าเช่า ฯลฯ ที่ไม่มีหน้าไหนเก็บ เจ้าของกรอกเอง
  for (const x of extra || []) {
    const to = x.side === 'have' ? have : owe
    if (Math.round(n(x.amount))) to.push({ icon: '✏️', label: x.name || 'รายการอื่น', amt: Math.round(n(x.amount)), link: '', note: x.asOf ? `กรอกเอง ณ ${dmy(x.asOf)}` : 'กรอกเอง', theirs: false, extra: x.id })
  }

  const haveSum = sum(have, r => r.amt), oweSum = sum(owe, r => r.amt), theirs = sum(owe.filter(r => r.theirs), r => r.amt)
  return { have: have.sort((a, b) => b.amt - a.amt), owe: owe.sort((a, b) => b.amt - a.amt), haveSum, oweSum, net: cash == null ? null : haveSum - oweSum, cash, theirs, own: cash == null ? null : Math.round(cash - theirs), gaps }
}

const baht = v => `${v < 0 ? '−' : ''}฿${Math.abs(Math.round(v)).toLocaleString('en-US')}`
/** (v1.0.3371) รถที่เข้าหลังตั้งยอดยกมาและไม่อยู่ในวงเงินกู้ซื้อรถ: โปรแกรมยังไม่ได้หักเงินค่าซื้อ */
export function paidStock(stock, floor, since) {
  if (!stock || !floor || !since) return null
  const key = v => String(v || '').toUpperCase().replace(/[^A-Z0-9]/g, ''), lent = new Set(live(floor).filter(f => f.kind !== 'settings' && f.status === 'active').map(f => key(f.vin)).filter(Boolean))
  const l = stock.rows.filter(r => r.cost > 0 && r.inDay >= since && !(r.kind === 'รถใหม่' && lent.has(key(r.vin))))
  return { count: l.length, total: sum(l, r => r.cost) }
}
/** ยอดในรายการธนาคารล่าสุดเทียบกับที่โปรแกรมคิดได้ ณ วันเดียวกัน · หลายบัญชีที่ปิดคนละวัน = เทียบไม่ได้ ไม่เดา */
export function bankCheck(chains, calcAt) {
  const l = (chains || []).filter(c => c.to), date = l[0]?.to
  if (!l.length || l.some(c => c.to !== date)) return null
  const bal = sum(l, c => c.close), calc = calcAt(date)
  return calc == null ? null : { date, bal, calc: Math.round(calc), diff: Math.round(bal - calc) }
}
/** คำตอบ LAMI */
export const positionText = p => [
  p.net == null ? '🏦 ยังสรุปฐานะร้านไม่ได้ เพราะยังไม่ตั้งยอดเงินยกมา' : `🏦 ของร้านหักหนี้แล้วเหลือประมาณ ${baht(p.net)}`,
  ...(p.own == null ? [] : [`💵 เงินในบัญชี ${baht(p.cash)}${p.theirs ? ` เป็นเงินลูกค้า ${baht(p.theirs)} ใช้ได้จริง ${baht(p.own)}` : ' ไม่มีเงินลูกค้าค้างอยู่'}`]),
  `ของที่มี ${baht(p.haveSum)}`, ...p.have.slice(0, 4).map(r => `• ${r.icon} ${r.label} ${baht(r.amt)}`),
  `ที่เป็นหนี้ ${baht(p.oweSum)}`, ...p.owe.slice(0, 4).map(r => `• ${r.icon} ${r.label} ${baht(r.amt)}`),
  ...(p.gaps.length ? [`⚠️ ตัวเลขยังไม่ครบ: ${p.gaps.join(' · ')}`] : []),
].join('\n')
