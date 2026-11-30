// (v1.0.1661) LINE ตอบคำถามแบบ LAMI เองได้ (เดิมได้แค่ลิงก์ไปเปิด LAMI) — ใช้ฟังก์ชันคำตอบชุดเดียวกับ LAMI (utils/opsQuestions.js)
// แต่ละ kind: cols = { collection: ช่องชื่อผู้ดูแล (กรองให้เซลส์เห็นของตัวเอง) | null (ไม่กรอง) } · run(data, spec, today, ctx)
// (v1.0.1662) รองรับหลาย collection + ownerOnly (เรื่องของทั้งร้าน เช่น ลูกค้าที่ยังไม่มีผู้ดูแล)
import * as oq from '../src/utils/opsQuestions.js'
import { cancelRisk, cancelRiskText } from '../src/utils/cancelRisk.js'
import { heuristicScore } from '../src/utils/leadScore.js'

export const SOURCE_LABEL = { event: '🎪 ออกบูธ/อีเวนต์', walkin: '🚶 Walk-in', line: '💬 LINE', facebook: '📘 Facebook', phone: '📞 โทรเข้า', referral: '🤝 แนะนำ', web: '🌐 เว็บ/ฟอร์ม' }
const B = { bookings: 'salesName' }, C = { customers: 'assignedTo' }

export const LINE_OPS = {
  delivered: { cols: B, run: (d, o, today) => oq.deliveredAnswer(d.bookings, { today, period: o.period }) },
  withdrawn: { cols: B, run: (d, o, today) => (o.bySeller ? oq.withdrawnBySellerAnswer(d.bookings, { today }) : oq.withdrawnAnswer(d.bookings, { today, prev: o.prev })) },
  finbank: { cols: B, run: (d, o, today) => oq.finBankAnswer(d.bookings, { today }) },
  bookday: { cols: B, run: (d, o, today) => oq.bookDayAnswer(d.bookings, { today, day: o.day }) },
  delivery: { cols: B, run: (d, o, today) => oq.deliveryAnswer(d.bookings, { today, day: o.day, wd: o.wd, next: o.next }) },
  income: { cols: B, run: (d, o, today) => oq.incomeMissingAnswer(d.bookings, { today }) },
  downavg: { cols: B, run: (d, o, today) => oq.downAvgAnswer(d.bookings, { today }) },
  anniv: { cols: B, run: (d, o, today, ctx) => oq.annivAnswer(d.bookings, { today, range: o.range, asked: ctx.q, nextMonth: !!o.nextMonth }) },
  cancelrisk: { cols: { bookings: null }, run: (d, o, today, ctx) => { const r = cancelRisk(d.bookings, today); return { n: r?.risky?.filter(x => ctx.mine(x.b, 'salesName')).length || 0, text: cancelRiskText(r, { mine: (_n, b) => ctx.mine(b, 'salesName') }) } } },
  newcust: { cols: C, run: (d, o, today) => oq.newCustomerAnswer(d.customers, { today, period: o.period, source: o.source, nofollow: !!o.nofollow, sourceLabel: SOURCE_LABEL }) },
  stale: { cols: C, run: (d, o, today) => oq.staleProspectAnswer(d.customers, { today, ...(o.min ? { min: o.min } : {}), silent: !!o.silent }) },
  lost: { cols: C, run: (d, o, today) => oq.lostAnswer(d.customers, { today, prev: o.prev, comp: o.comp }) },
  hotbyseller: { cols: C, run: d => oq.hotBySellerAnswer(d.customers) },
  topscore: { cols: C, run: d => oq.topScoreAnswer(d.customers, { scoreOf: c => heuristicScore(c) }) },
  qrleads: { cols: C, run: (d, o, today) => oq.qrLeadsAnswer(d.customers, { today, period: o.period }) },
  back: { cols: C, run: (d, o, today) => oq.backAnswer(d.customers, { today, days: o.days }) },
  unassigned: { cols: { customers: null }, ownerOnly: true, run: d => oq.unassignedAnswer(d.customers) },
  notd: { cols: { ...C, test_drives: null }, run: (d, o) => oq.noTestDriveAnswer(d.customers, d.test_drives, { model: o.model, temp: o.temp }) },
  closerate: { cols: { ...C, ...B }, run: (d, o, today) => oq.closeRateAnswer(d.customers, d.bookings, { today, prev: o.prev, bySeller: o.bySeller, fast: o.fast, bySource: o.bySource, sourceLabel: SOURCE_LABEL }) },
  walkin: { cols: { walk_ins: 'staff' }, run: (d, o, today) => oq.walkinAnswer(d.walk_ins, { today, day: o.day }) },
  tradein: { cols: { trade_ins: null }, run: (d, o, today) => oq.tradeInAnswer(d.trade_ins, { today, month: !!o.month }) },
  insurance: { cols: { insurance_renewals: null }, run: (d, o, today) => oq.insuranceAnswer(d.insurance_renewals, { today, range: o.range }) },
  arrived: { cols: { vehicles: null }, run: (d, o, today) => oq.arrivedAnswer(d.vehicles, { today, days: o.days }) },
  incoming: { cols: { vehicles: null, vehicle_orders: null }, run: (d, o, today) => oq.incomingAnswer(d.vehicles, d.vehicle_orders, { today }) },
  // (v1.0.1663) ชุดที่ 3
  complaint: { cols: { complaints: null }, run: (d, o, today) => oq.complaintAnswer(d.complaints, { today }) },
  csat: { cols: { csat: null }, run: (d, o, today) => oq.csatAnswer(d.csat, { today, prev: o.prev, low: o.low }) },
  debt: { cols: { debt_settlements: null }, ownerOnly: true, run: d => oq.debtAnswer(d.debt_settlements) },
  aftersales: { cols: { followups: 'salesperson' }, run: (d, o, today) => oq.afterSalesAnswer(d.followups, { today }) },
  wdcomp: { cols: B, run: (d, o, today) => oq.wdCompAnswer(d.bookings, { today }) },
  repeat: { cols: B, run: d => oq.repeatAnswer(d.bookings) },
  noshow: { cols: { appointments: 'salesperson', test_drives: 'staff' }, run: (d, o, today) => oq.noShowAnswer(d.appointments, d.test_drives, { today, range: o.range, cancelled: o.cancelled }) },
  mycust: { cols: C, run: (d, o, today) => oq.myCustomersAnswer(d.customers, { today }) },
  nophone: { cols: C, run: d => oq.noPhoneAnswer(d.customers) },
  noquote: { cols: { ...C, quotations: null }, run: d => oq.noQuoteAnswer(d.customers, d.quotations) },
  reminder: { cols: { service_reminders: null }, run: (d, o, today) => oq.reminderAnswer(d.service_reminders, { today, range: o.range }) },
  noanswer: { cols: { ...C, comm_logs: null, followups: null }, run: (d, o, today) => oq.noAnswerAnswer(d.customers, d.comm_logs, d.followups, { today }) },
  notesearch: { cols: { ...C, customer_notes: null }, run: (d, o) => oq.noteSearchAnswer({ customers: d.customers, notes: d.customer_notes, term: o.term }) },
  showroom: { cols: { appointments: 'salesperson' }, run: (d, o, today) => oq.showroomAnswer(d.appointments, { today, day: o.day, wd: o.wd, next: o.next }) },
  lowstock: { cols: { vehicles: null, bookings: null, vehicle_orders: null }, ownerOnly: true, run: d => oq.lowStockAnswer(d.vehicles, d.bookings, d.vehicle_orders) },
}

// raw = { collection: rows ทั้งหมด } · mine(rec, whoField) = ผู้ถามเห็นใบนี้ไหม
export function lineOpsAnswer(kind, o, raw, today, mine, q = '') {
  const d = LINE_OPS[kind]
  if (!d) return null
  const data = {}
  for (const [col, who] of Object.entries(d.cols)) {
    const live = (raw?.[col] || []).filter(r => r && !r.deleted)
    data[col] = who ? live.filter(r => mine(r, who)) : live
  }
  const res = d.run(data, o || {}, today, { mine, q })
  return res && res.text ? res.text : null
}
