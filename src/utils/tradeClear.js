// (v1.0.3356) รับรถเทิร์นแล้วต้องเคลียร์ 3 อย่างก่อนขายต่อ: ปิดหนี้กับไฟแนนซ์เดิม · ได้เล่มทะเบียน · โอนชื่อหรือได้ชุดโอน
// เดิมไม่มีที่บันทึก จึงไม่รู้ว่าคันไหนยังไม่ปิดหนี้ · ไฟล์ล้วน
const ymd = v => /^\d{4}-\d{2}-\d{2}/.test(String(v || '')) ? String(v).slice(0, 10) : ''
const n = v => Number(v) || 0
export const TRADE_STEPS = { payoff: 'ปิดหนี้ไฟแนนซ์เดิม', book: 'ได้เล่มทะเบียน', transfer: 'ได้ชุดโอนหรือโอนชื่อแล้ว' }
/** รถที่ร้านรับมาแล้ว */
export const tradeHeld = t => !!t && !t.deleted && ['received', 'sold'].includes(t.status)

/** สิ่งที่ยังไม่ได้บันทึก → ['payoff', 'book', 'transfer'] · รถที่รับก่อนมีช่องนี้เตือนเฉพาะเรื่องหนี้ */
export function tradeTodo(t) {
  if (!tradeHeld(t)) return []
  const known = ymd(t.receivedDate) || t.payoffPaidDate || t.bookDate || t.transferDate
  return [n(t.outstandingLoan) > 0 && !t.payoffPaidDate && 'payoff', known && !t.bookDate && 'book', known && !t.transferDate && 'transfer'].filter(Boolean)
}
/** รับรถมาแล้วกี่วัน · null = ไม่รู้วันรับ */
export const heldDays = (t, today) => ymd(t?.receivedDate) ? Math.max(0, Math.round((Date.parse(today) - Date.parse(ymd(t.receivedDate))) / 864e5)) : null

/** หนี้รถเทิร์นที่ร้านต้องไปปิด เรียงรถที่ขายต่อไปแล้วก่อน แล้วรับมานานสุด */
export const unpaidPayoffs = (rows, today) => (rows || []).filter(t => tradeTodo(t).includes('payoff'))
  .sort((a, b) => (b.status === 'sold') - (a.status === 'sold') || (heldDays(b, today) ?? 0) - (heldDays(a, today) ?? 0))

/** รูปบิลสำหรับ cashAhead · นับเฉพาะที่รู้วันรับหรือวันหมดอายุยอดปิด ไม่เอารายการเก่าที่อาจปิดไปแล้วมาปน */
export const payoffBills = (rows, today) => unpaidPayoffs(rows, today).filter(t => ymd(t.receivedDate) || ymd(t.payoffUntil))
  .map(t => ({ due: ymd(t.payoffUntil) || ymd(t.receivedDate), who: 'ปิดหนี้รถเทิร์น', no: t.plate && t.plate !== '—' ? t.plate : t.oldCar || '', amt: n(t.outstandingLoan), plain: true }))
