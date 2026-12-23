// (v1.0.2942) เอกสารที่อ่านและบันทึกแล้ว แต่ใบจอง/ใบยื่นยังไม่เข้าแอป (รอซิงก์ Sheet) → คำตอบ LAMI/LINE ต้องเห็นด้วย
// เดิมถาม "วิภาจ่ายเงินมาเท่าไหร่" / "สลิปรอตรวจ" / "ผลไฟแนนซ์วันนี้" แล้วตอบว่าไม่มี ทั้งที่โยนสลิป/ผลไฟแนนซ์ไปแล้ว · ฟังก์ชันล้วน
import { dmy } from './format.js'

const baht = v => '฿' + Math.round(Number(v) || 0).toLocaleString('en-US')
const full = c => [c.firstName, c.lastName].filter(Boolean).join(' ').trim() || c.nickname || 'ลูกค้า'
const dayOf = v => { const s = v?.toDate ? new Date(v.toDate().getTime() + 7 * 36e5).toISOString() : typeof v === 'string' ? (/T.*Z$/.test(v) ? new Date(Date.parse(v) + 7 * 36e5).toISOString() : v) : ''; return s.slice(0, 10) }

const rows = (docs, customers, pick) => {
  const by = new Map((customers || []).filter(c => c && !c.deleted).map(c => [c.id, c]))
  return (docs || []).filter(d => d && !d.deleted && d.status === 'saved' && by.has(d.savedTo?.customerId) && pick(d.savedTo)).map(d => ({ d, x: pick(d.savedTo), c: by.get(d.savedTo.customerId), day: dayOf(d.createdAt) }))
}
/** สลิปที่ยังรอใบจอง · customers = ที่ผู้ถามมีสิทธิ์เห็นเท่านั้น */
export const waitSlips = (docs, customers) => rows(docs, customers, s => s.waitBk?.slip).map(({ x, c, day }) => ({ c, name: full(c), amount: Number(x.amount) || 0, bank: x.bank || '', day: dayOf(x.date) || day }))
/** ผลไฟแนนซ์ที่ยังไม่มีใบยื่น/ใบจองให้ลง */
export const waitFins = (docs, customers) => rows(docs, customers, s => s.waitBk?.finance || s.finAns).map(({ x, c, day }) => ({ custName: full(c), phone: c.phone || '', bank: x.bank || '', ok: x.result === 'approved', vehicle: c.interestedModel || '', day }))

export function waitSlipLine(docs, c) {
  const l = waitSlips(docs, [c])
  return l.length ? `💸 ส่งสลิปแล้ว ${l.length > 1 ? `${l.length} ใบ รวม ` : ''}${baht(l.reduce((s, r) => s + r.amount, 0))}${l[0].bank ? ` · ${l[0].bank}` : ''}${l[0].day ? ` · ${dmy(l[0].day)}` : ''}\n⏳ ยังไม่มีใบจองในแอป — พอใบจองเข้า ระบบส่งให้การเงินตรวจให้เอง` : ''
}
export function waitSlipList(docs, customers, max = 8) {
  const l = waitSlips(docs, customers)
  return l.length ? [`⏳ สลิปที่อ่านแล้ว แต่ยังไม่มีใบจองในแอป ${l.length} ใบ`, ...l.slice(0, max).map(r => `• ${r.name} · ${baht(r.amount)}${r.bank ? ` · ${r.bank}` : ''}${r.day ? ` · ${dmy(r.day)}` : ''}`), ...(l.length > max ? [`… อีก ${l.length - max} ใบ`] : []), '👉 ใบจองเข้าแอปเมื่อไหร่ ระบบส่งให้การเงินตรวจให้เอง'].join('\n') : ''
}
