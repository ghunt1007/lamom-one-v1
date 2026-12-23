// (v1.0.2921) บันทึกเอกสารเสร็จแล้วขายต่อได้ทันที: รถเทิร์น / ใบขอทดลองขับ / เอกสารลูกค้า → ใบเสนอราคา · ฟังก์ชันล้วน
import { earlierQuote, reuseQuote } from './quoteCopy.js'
import { tradeInForCustomer } from './tradeInQuote.js'
import { carWanted } from './carWanted.js'
import { customerFullName } from './customerPick.js'

export const QUOTE_NEXT_CATS = ['trade_in', 'testdrive_form', 'customer_doc']
const baht = n => Math.round(Number(n) || 0).toLocaleString('en-US')

/**
 * → null (ไม่มีอะไรต้องทำต่อ) หรือ { kind: 'new' | 'redo' | 'open', label, id, prefill, line }
 * new = ยังไม่มีใบเสนอ · redo = มีใบแล้วแต่ยังไม่หักรถเทิร์นราคานี้ · open = เปิดใบเดิมคุยต่อ
 * line = คำสั่ง LINE ที่ทำเรื่องเดียวกัน ('' = ไม่รู้รุ่น ออกจาก LINE ไม่ได้)
 */
export function docQuoteNext(res, c, { quotes = [], tradeIns = [], booked = false, today = '' } = {}) {
  if (!c?.id || booked || !QUOTE_NEXT_CATS.includes(res?.category)) return null
  const name = customerFullName(c), td = res.category === 'testdrive_form' ? String(res.td?.model || '').trim() : ''
  const who = { customerId: c.id, customerName: name, phone: c.phone || '' }
  const since = today ? new Date(Date.parse(today) - 90 * 864e5).toISOString().slice(0, 10) : ''
  const live = quotes.filter(q => q && String(q.createdDate || '').slice(0, 10) >= since)
  const old = earlierQuote({ ...who, interestedModel: td }, live)
  const ti = tradeInForCustomer(tradeIns, { customerId: c.id, name }), net = ti?.net || 0
  const say = m => m ? `ออกใบเสนอ ${String(c.phone || '').replace(/\D/g, '') || name} ${m}`.slice(0, 300) : ''
  if (old) {
    if (res.category === 'trade_in' && net > 0 && Math.abs((Number(old.tradeIn) || 0) - net) >= 1) {
      return { kind: 'redo', id: old.id, label: `📄 ทำใบเสนอใหม่ หักรถเทิร์น ${baht(net)}`, prefill: { ...reuseQuote(old, who), tradeIn: net }, line: say([old.model, old.variant].filter(Boolean).join(' ')) }
    }
    return res.category === 'customer_doc' ? null : { kind: 'open', id: old.id, label: '📄 เปิดใบเสนอราคาที่ทำไว้', prefill: null, line: '' }
  }
  const car = td || carWanted(c)
  return {
    kind: 'new', id: '', label: `📄 ทำใบเสนอราคา${net > 0 ? ` (หักรถเทิร์น ${baht(net)})` : ''}`,
    prefill: { ...who, email: c.email || '', lineId: c.lineId || '', interestedModel: car, ...(c.interestedColor && !td ? { interestedColor: c.interestedColor } : {}) },
    line: say(car),
  }
}
