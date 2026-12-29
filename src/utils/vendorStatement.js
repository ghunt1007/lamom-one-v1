// (v1.0.3383) เทียบใบวางบิลหรือใบแจ้งยอดของผู้ขายกับบิลในระบบก่อนจ่าย: เก็บเงินซ้ำ ยอดไม่ตรง บิลที่ยังไม่ได้ลง
// ไฟล์ล้วน ห้าม import ฐานข้อมูล
import { billNoKey, hasBill } from './payables.js'
import { creditRows, openCredits } from './vendorCredit.js'

const DATE = /\b\d{1,4}[/-]\d{1,2}[/-]\d{1,4}\b/g, HEAD = /รวม|total|ยอดยกมา|คงเหลือ|เลขที่|balance/i
const MONEY = /^\(?-?฿?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d{1,2})?\)?$/
const cents = v => Math.round((Number(v) || 0) * 100)

/** ข้อความที่วางหรืออ่านจากรูป บรรทัดละบิล → { rows: [{ no, amt }], bad: [บรรทัดที่อ่านไม่ออก] } */
export function readStatement(text = '') {
  const rows = [], bad = []
  for (const raw of String(text).split(/\n/)) {
    const line = raw.trim(); if (!line) continue
    const parts = line.replace(DATE, ' ').split(/[\s|]+/).map(p => p.replace(/บาท$|\.-$/, '')).filter(p => p && p !== '-')
    const at = parts.findLastIndex(p => MONEY.test(p)), money = at > 0 ? parts[at] : ''
    // ยอดรวมท้ายใบไม่ใช่บิล
    if (HEAD.test(line) && !parts.some(p => /[a-z]+[-/]?\d{2,}/i.test(p))) continue
    // เลขบิล = คำแรกที่มีตัวเลขและไม่ใช่ลำดับที่ 1 ถึง 2 หลัก
    const words = parts.slice(0, Math.max(at, 0)), no = words.find(p => /\d/.test(p) && !/^\d{1,2}[.)]?$/.test(p)) || (words.length === 1 ? words[0] : '')
    if (!money || !/\d/.test(no)) { bad.push(line); continue }
    rows.push({ no, amt: Number(money.replace(/[^\d.]/g, '')) * (/^\(|-/.test(money) ? -1 : 1) })
  }
  return { rows, bad }
}

/** orders = ใบสั่งซื้อของผู้ขายรายนี้ (ทั้งที่ลงบิลแล้วและยัง)
 *  → { ok, paid, diff, twice, unknown: [{ no, amt, po?, guess? }], ours: [ใบที่เราค้างจ่ายแต่ไม่อยู่ในใบแจ้ง], pay } */
export function checkStatement(rows = [], orders = []) {
  const live = orders.filter(o => o && !o.deleted && o.status !== 'cancelled'), bills = live.filter(hasBill)
  const out = { ok: [], paid: [], diff: [], twice: [], unknown: [], ours: [], pay: 0, credit: [] }, seen = new Set(), used = new Set()
  for (const r of rows) {
    const k = billNoKey(r.no)
    if (seen.has(k)) { out.twice.push(r); continue }
    seen.add(k)
    // (v1.0.3392) บรรทัดติดลบ = ใบลดหนี้ · ลงไว้แล้วถือว่าตรง ยังไม่ลงขึ้นว่าไม่มีในระบบ
    if (r.amt < 0) { const c = creditRows(live).find(x => billNoKey(x.no) === k); if (c) { out.credit.push({ ...r, c }); continue } }
    const same = bills.filter(o => billNoKey(o.billNo) === k), po = same.find(o => !o.paidDate) || same[0]
    if (!po) { out.unknown.push({ ...r, guess: live.find(o => !hasBill(o) && !o.paidDate && cents(o.amount) === cents(r.amt)) || null }); continue }
    used.add(po.id)
    if (po.paidDate) out.paid.push({ ...r, po })
    else if (Math.abs(cents(po.billAmount) - cents(r.amt)) > 100) out.diff.push({ ...r, po })
    else { out.ok.push({ ...r, po }); out.pay += Number(po.billAmount) || 0 }
  }
  // หักใบลดหนี้ที่ลงไว้และยังไม่ได้ใช้ ถึงผู้ขายจะลืมใส่ในใบแจ้ง
  out.cut = Math.min(out.pay, openCredits(live).reduce((a, c) => a + c.amt, 0)); out.pay = Math.round((out.pay - out.cut) * 100) / 100
  out.ours = bills.filter(o => !o.paidDate && !used.has(o.id))
  return out
}
