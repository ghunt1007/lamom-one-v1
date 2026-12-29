// (v1.0.3334) เจ้าหนี้: เทียบบิลผู้ขายกับใบสั่งซื้อก่อนจ่าย (สั่งเท่าไหร่ รับหรือยัง บิลมาเท่าไหร่) และรู้ว่าต้องจ่ายใครวันไหน
// ข้อมูลบิลอยู่ในใบสั่งซื้อเอง: billNo billDate billAmount billVat(yes/no) dueDate paidDate · ไฟล์ล้วน ห้าม import ฐานข้อมูล
import { ymdBangkok } from './format.js'
import { vendorKey } from './vendorBook.js'
import { creditPlan } from './vendorCredit.js'

const n = v => Number(v) || 0
const day = v => /^\d{4}-\d{2}-\d{2}/.test(String(v || '')) ? String(v).slice(0, 10) : ''
const live = l => (l || []).filter(p => p && !p.deleted)
const plus = (d, k) => new Date(Date.parse(d + 'T00:00:00Z') + k * 864e5).toISOString().slice(0, 10)
export const hasBill = p => n(p?.billAmount) > 0
export const billNoKey = v => String(v || '').replace(/[\s\-/.]/g, '').toLowerCase()

/** (v1.0.3337) ใบสั่งอะไหล่ในรูปเดียวกับใบสั่งซื้อ ลงบิลและจ่ายได้เหมือนกัน */
export const partsBill = o => ({ ...o, _col: 'parts_orders', title: `อะไหล่ ${o.poNo || ''}`.trim(), amount: n(o.total), cat: 'parts', requestDate: o.requestDate || o.createdDate || '' })
/** เฉพาะใบอะไหล่ที่ลงบิลแล้ว ไว้รวมกับใบสั่งซื้ออื่นตอนคิดเจ้าหนี้และภาษี */
export const partsBills = (rows = []) => live(rows).filter(hasBill).map(partsBill)

/** วันครบกำหนดจากเครดิตของผู้ขาย ("30 วัน") · ไม่มีเครดิต = จ่ายวันวางบิล */
export const dueFrom = (billDate, terms) => billDate ? plus(billDate, +(/\d+/.exec(String(terms || ''))?.[0] || 0)) : ''

/** สิ่งที่ควรดูก่อนลงบิลหรือจ่าย · bill = { billNo, billAmount } · [ข้อความ] ว่าง = ตรงกันหมด */
export function billIssues(po, bill, orders = []) {
  const out = [], baht = v => Math.abs(v).toLocaleString('en-US', { maximumFractionDigits: 2 }), diff = Math.round((n(bill.billAmount) - n(po.amount)) * 100) / 100
  // เศษสตางค์จากการปัดภาษีไม่ถือว่าต่าง
  // สั่งไว้เป็นราคาก่อนภาษี บิลบวก 7% พอดี = ตรงกัน
  if (n(po.amount) && Math.abs(diff) > 1 && Math.abs(n(bill.billAmount) - n(po.amount) * 1.07) > 1) out.push(`ยอดบิล${diff > 0 ? 'มากกว่า' : 'น้อยกว่า'}ที่สั่งซื้อไว้ ${baht(diff)} บาท`)
  if (po.status !== 'received') out.push('ยังไม่ได้กดรับของ')
  const no = billNoKey(bill.billNo), twin = no && live(orders).find(o => o.id !== po.id && hasBill(o) && billNoKey(o.billNo) === no && vendorKey(o.supplier) === vendorKey(po.supplier))
  if (twin) out.push(`เลขบิลนี้เคยลงแล้วในใบ "${twin.title || twin.supplier}"`)
  return out
}

/** บิลที่ยังไม่จ่าย เรียงตามวันครบกำหนด · noBill = รับของแล้วแต่ยังไม่ลงบิล */
export function payables(orders = [], today) {
  const cut = creditPlan(orders) // (v1.0.3392) ใบลดหนี้ที่ยังไม่ได้ใช้ หักออกจากยอดที่ต้องจ่าย
  const rows = live(orders).filter(p => hasBill(p) && !p.paidDate && p.status !== 'cancelled').map(p => {
    const due = day(p.dueDate) || day(p.billDate) || ymdBangkok(p.requestDate) || today
    return { id: p.id, po: p, who: p.supplier || 'ผู้ขาย', no: p.billNo || '', amt: Math.round((n(p.billAmount) - (cut.of.get(p.id)?.sum || 0)) * 100) / 100, cut: cut.of.get(p.id)?.sum || 0, due, days: Math.round((Date.parse(due) - Date.parse(today)) / 864e5) }
  }).sort((a, b) => a.due.localeCompare(b.due) || b.amt - a.amt)
  const add = l => l.reduce((a, r) => a + r.amt, 0), late = rows.filter(r => r.days < 0), soon = rows.filter(r => r.days >= 0 && r.days <= 7)
  return { rows, sum: add(rows), late, credit: cut.wait, lateSum: add(late), soon, soonSum: add(soon), noBill: live(orders).filter(p => p.status === 'received' && p.cat !== 'vehicle' && !hasBill(p) && !p.paidDate) }
}

/** (v1.0.3406) จ่ายแล้ว หรือออกเช็คล่วงหน้าไว้ซึ่งเงินยังไม่ออก */
export const paidText = (o, today, fmt = x => x) => o.paidCheque ? `เช็ค ${o.paidCheque.no} ${o.paidDate > today ? 'เงินจะออก' : 'ลงวันที่'} ${fmt(o.paidDate)}` : `จ่ายแล้ว ${fmt(o.paidDate)}`
export const dueText = days => days < 0 ? `เลยกำหนด ${-days} วัน` : days === 0 ? 'ครบกำหนดวันนี้' : `อีก ${days} วันครบกำหนด`

/** บรรทัดเดียวในสรุป 09:00 ของเจ้าของ: เฉพาะบิลที่เลยกำหนดหรือครบภายใน 3 วัน */
export function billsMorningLine(orders = [], today) {
  const hot = payables(orders, today).rows.filter(r => r.days <= 3)
  // (v1.0.3407) เช็คที่ออกไว้ เงินจะออกใน 3 วัน ต้องมีเงินรอในบัญชี
  const chq = live(orders).filter(p => p.paidCheque && p.paidDate >= today && (Date.parse(p.paidDate) - Date.parse(today)) / 864e5 <= 3), out = chq.length ? `💸 เช็คที่ออกไว้ เงินจะออกใน 3 วัน ${chq.length} ใบ ${Math.round(chq.reduce((a, p) => a + n(p.billAmount) - n(p.paidCut), 0)).toLocaleString('en-US')} บาท เตรียมเงินในบัญชี` : ''
  return [hot.length ? `🧾 บิลผู้ขายต้องจ่าย ${hot.length} ใบ ${Math.round(hot.reduce((a, r) => a + r.amt, 0)).toLocaleString('en-US')} บาท: ${hot.slice(0, 3).map(r => `${r.who} (${dueText(r.days)})`).join(', ')}${hot.length > 3 ? ` …อีก ${hot.length - 3}` : ''}` : '', out].filter(Boolean).join('\n')
}
