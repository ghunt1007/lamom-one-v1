// (v1.0.1661) LINE ตอบคำถามแบบ LAMI เองได้ (เดิมได้แค่ลิงก์ไปเปิด LAMI) — ใช้ฟังก์ชันคำตอบชุดเดียวกับ LAMI (utils/opsQuestions.js)
// แต่ละ kind: ข้อมูลจาก collection ไหน · ช่องชื่อผู้ดูแล (กรองให้เซลส์เห็นของตัวเอง) · ฟังก์ชันคำตอบ
import * as oq from '../src/utils/opsQuestions.js'
import { cancelRisk, cancelRiskText } from '../src/utils/cancelRisk.js'

const SOURCE_LABEL = { event: '🎪 ออกบูธ/อีเวนต์', walkin: '🚶 Walk-in', line: '💬 LINE', facebook: '📘 Facebook', phone: '📞 โทรเข้า', referral: '🤝 แนะนำ', web: '🌐 เว็บ/ฟอร์ม' }

export const LINE_OPS = {
  delivered: { col: 'bookings', who: 'salesName', run: (rows, o, today) => oq.deliveredAnswer(rows, { today, period: o.period }) },
  withdrawn: { col: 'bookings', who: 'salesName', run: (rows, o, today) => (o.bySeller ? oq.withdrawnBySellerAnswer(rows, { today }) : oq.withdrawnAnswer(rows, { today, prev: o.prev })) },
  finbank: { col: 'bookings', who: 'salesName', run: (rows, o, today) => oq.finBankAnswer(rows, { today }) },
  bookday: { col: 'bookings', who: 'salesName', run: (rows, o, today) => oq.bookDayAnswer(rows, { today, day: o.day }) },
  delivery: { col: 'bookings', who: 'salesName', run: (rows, o, today) => oq.deliveryAnswer(rows, { today, day: o.day, wd: o.wd, next: o.next }) },
  income: { col: 'bookings', who: 'salesName', run: (rows, o, today) => oq.incomeMissingAnswer(rows, { today }) },
  cancelrisk: { col: 'bookings', who: 'salesName', all: true, run: (rows, o, today, mine) => { const r = cancelRisk(rows, today); return { n: r?.risky?.filter(x => mine(x.b)).length || 0, text: cancelRiskText(r, { mine: (_n, b) => mine(b) }) } } },
  newcust: { col: 'customers', who: 'assignedTo', run: (rows, o, today) => oq.newCustomerAnswer(rows, { today, period: o.period, source: o.source, nofollow: !!o.nofollow, sourceLabel: SOURCE_LABEL }) },
  stale: { col: 'customers', who: 'assignedTo', run: (rows, o, today) => oq.staleProspectAnswer(rows, { today, ...(o.min ? { min: o.min } : {}), silent: !!o.silent }) },
}

// rows = ข้อมูลทั้งหมดของ collection · mine(rec) = ผู้ถามเห็นใบนี้ไหม
export function lineOpsAnswer(kind, o, rows, today, mine) {
  const d = LINE_OPS[kind]
  if (!d) return null
  const live = (rows || []).filter(r => r && !r.deleted)
  const res = d.all ? d.run(live, o, today, mine) : d.run(live.filter(mine), o, today, mine)
  return res && res.text ? res.text : null
}
