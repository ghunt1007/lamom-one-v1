// (v1.0.1661) LINE ตอบคำถามแบบ LAMI เองได้ (เดิมได้แค่ลิงก์ไปเปิด LAMI) — ใช้ฟังก์ชันคำตอบชุดเดียวกับ LAMI (utils/opsQuestions.js)
// แต่ละ kind: cols = { collection: ช่องชื่อผู้ดูแล (กรองให้เซลส์เห็นของตัวเอง) | null (ไม่กรอง) } · run(data, spec, today, ctx)
// (v1.0.1662) รองรับหลาย collection + ownerOnly (เรื่องของทั้งร้าน เช่น ลูกค้าที่ยังไม่มีผู้ดูแล)
import { referrerPayRows } from '../src/utils/freelance.js'
import { assetCosts, assetGains } from '../src/utils/bookValue.js'
import { giftSpendAnswer } from '../src/utils/giftSpend.js'
import { unifyInsurance, INS_COLS } from '../src/utils/insuranceAll.js'
import { commIncome } from '../src/utils/partnerIncome.js'
import { closedDayAnswer } from '../src/utils/closedDay.js'
import { callTimeAnswer } from '../src/utils/callTimes.js'
import { serviceForecastAnswer } from '../src/utils/serviceForecast.js'
const addDaysIso = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10)
import { dutyAnswer, withPii } from '../src/utils/dutyAsk.js'
import { rivalBrandsAnswer } from '../src/utils/rivalBrands.js'
import { paydayAnswer } from '../src/utils/payDue.js'
import { festivalAnswer } from '../src/utils/festivalTemplates.js'
import { waitFins, waitSlipList } from '../src/utils/docWait.js'
import { signDayAnswer } from '../src/utils/signDay.js'
import { finDayAnswer } from '../src/utils/finDay.js'
import { discountAnswer } from '../src/utils/discountWatch.js'
import { carTaxAnswer, carDamageAnswer, monthVsAnswer, depSumAnswer } from '../src/utils/monthVs.js'
import { custIncomeAnswer } from '../src/utils/custIncome.js'
import { condFinAnswer } from '../src/utils/finCond.js'
import * as boss from '../src/utils/bossAsk.js'
import * as look from '../src/utils/shopLook.js'
import { giftPrepAnswer } from '../src/utils/giftPrep.js'
import * as pa from '../src/utils/planAsk.js'
import * as da from '../src/utils/dayAsk.js'
import { HOUSE_OPS } from './houseLine.js'
import { leftButActive } from '../src/utils/leftActive.js'
import { consentBook } from '../src/utils/pdpaBook.js'
import { photoRows } from '../src/utils/carPhotos.js'
import { byPerson, staffName } from '../src/utils/courseBook.js'
import { isCancelled } from '../src/utils/bookingStatus.js'
import { ymdBangkok } from '../src/utils/format.js'
import { insOfferAnswer } from '../src/utils/insOffer.js'
import { carQueueAnswer } from '../src/utils/carQueue.js'
import { VEHICLES as CATALOG } from '../src/data/vehicleList.js'
let BODY_OF = null
import { reviewAskAnswer } from '../src/utils/reviewAsk.js'
import { custWorkAnswer } from '../src/utils/custWork.js'
import { stockCountAnswer, demoCarAnswer, demoFleetAnswer } from '../src/utils/stockCountAsk.js'
import { bookingTargets, bookingListIntro, bookingListCommands } from '../src/utils/bookingQuestions.js'
import * as more from '../src/utils/moreAsk.js'
import { pickVehicle } from '../src/utils/quoteCopy.js'
import { carWanted } from '../src/utils/carWanted.js'
import { AFFORD_PCT } from '../src/utils/payQuestions.js'
import { partsBills } from '../src/utils/payables.js'
import * as oq from '../src/utils/opsQuestions.js'
import * as hr from '../src/utils/hrAsk.js'
import { custGroupAnswer } from '../src/utils/custGroupAsk.js'
import { oldCarAnswer } from '../src/utils/oldCarAsk.js'
import { calledWhoAnswer } from '../src/utils/calledWho.js'
import { docAskAnswer, idExpAnswer, finDocsWhoAnswer } from '../src/utils/docAsk.js'
import { docWorkAnswer } from '../src/utils/docWork.js'
import { DOC_CATEGORIES, NO_KB_CATEGORIES, PERSON_CATEGORIES } from '../src/utils/docReader.js'
import { cancelRisk, cancelRiskText } from '../src/utils/cancelRisk.js'
import { dealRiskAnswer } from '../src/utils/dealRisk.js'
import { heuristicScore } from '../src/utils/leadScore.js'
import { findSeller } from '../src/utils/monthBrief.js'
import { speedToLead } from '../src/utils/speedToLead.js'
import { leadSpeedText } from '../src/utils/leadSpeedText.js'
import { opexEntries, payrollOpexEntries, otherIncome } from '../src/utils/opex.js'
import { saleCost } from '../src/utils/saleCost.js'
import { salesRowsFromBookings } from '../src/utils/salesRows.js'
import { modelFunnel, modelFunnelText, modelInterestText } from '../src/utils/modelFunnel.js'
import { spendSummary, accountResults } from '../src/utils/socialAccounts.js'
import { knownPeopleNames } from '../src/utils/bookingDataCheck.js'
import { eventMetrics } from '../src/utils/marketingEvents.js'
import { warrantyRows } from '../src/utils/warrantyRows.js'
import { visibleTradeIns } from '../src/utils/tradeInOwner.js'
import { finBankRateLines } from '../src/utils/finDocList.js'

export const SOURCE_LABEL = { event: '🎪 ออกบูธ/อีเวนต์', walkin: '🚶 Walk-in', line: '💬 LINE', facebook: '📘 Facebook', phone: '📞 โทรเข้า', referral: '🤝 แนะนำ', web: '🌐 เว็บ/ฟอร์ม' }
const B = { bookings: 'salesName' }, C = { customers: 'assignedTo' }

export const LINE_OPS = {
  ...HOUSE_OPS, // (v1.0.3318)
  meetings: { cols: { calendar_events: null, team_meetings: null, meeting_minutes: null }, run: (d, o, today) => oq.meetingsAnswer(oq.allMeetings(d.calendar_events, d.team_meetings, d.meeting_minutes), { today, day: o.day }) },
  workdays: { cols: { holidays: null }, run: (d, o, today) => oq.workdaysAnswer(d.holidays, { today }) }, // (v1.0.3261)
  calevents: { cols: { calendar_events: null, holidays: null }, run: (d, o, today) => oq.calEventsAnswer(d.calendar_events, d.holidays, { today, period: o.period, only: o.only }) },
  delivered: { cols: B, run: (d, o, today) => oq.deliveredAnswer(d.bookings, { today, period: o.period }) },
  withdrawn: { cols: B, run: (d, o, today) => (o.bySeller ? oq.withdrawnBySellerAnswer(d.bookings, { today }) : o.byModel ? oq.withdrawnByModelAnswer(d.bookings, { today }) : oq.withdrawnAnswer(d.bookings, { today, prev: o.prev, reasons: !!o.reasons })) },
  // (v1.0.2131) + อัตราผ่านจากใบยื่นไฟแนนซ์ในแอป
  finbank: { cols: { ...B, finance_applications: null }, run: (d, o, today) => { const r = oq.finBankAnswer(d.bookings, { today, speed: !!o.speed }); const x = finBankRateLines(d.finance_applications, today); if (!x.length) return r; return { n: (r.n || 0) + 1, text: (r.n ? r.text + '\n\n' : '') + x.join('\n') } } },
  bookday: { cols: B, run: (d, o, today) => oq.bookDayAnswer(d.bookings, { today, day: o.day, wd: o.wd }) },
  calltime: { cols: { comm_logs: null }, limit: { comm_logs: 3000 }, run: d => callTimeAnswer(d.comm_logs) }, // (v1.0.3219) "ช่วงไหนโทรหาลูกค้าติดง่าย" (เดิม LINE ไม่ตอบ)
  apptidle: { cols: { appointments: 'salesperson', test_drives: 'staff', customers: 'assignedTo' }, run: (d, o, today) => oq.apptIdleAnswer(d.appointments, d.test_drives, { today, day: o.day, staff: d.customers.filter(c => !c.deleted && ymdBangkok(c.createdAt || c.updatedAt) >= addDaysIso(today, -120)).map(c => c.assignedTo) }) }, // (v1.0.3221) เซลส์ที่ยังมีลูกค้าใหม่ใน 120 วัน (ไม่นับคนที่ออกไปแล้ว)
  svcfc: { cols: { service_reminders: null, job_cards: null }, ownerOnly: true, run: (d, o, today) => serviceForecastAnswer(d.service_reminders, d.job_cards, { today }) }, // (v1.0.3222) "ลูกค้าที่ต้องเช็คระยะเดือนหน้า" (เดิม LINE ไม่ตอบ)
  peak: { cols: { ...B, walk_ins: 'staff' }, run: (d, o, today) => oq.peakAnswer({ bookings: d.bookings, walkins: d.walk_ins, today }) }, // (v1.0.3219)
  delivery: { cols: B, run: (d, o, today) => oq.deliveryAnswer(d.bookings, { today, day: o.day, wd: o.wd, next: o.next, dom: o.dom, mon: o.mon }) },
  income: { cols: B, run: (d, o, today) => oq.incomeMissingAnswer(d.bookings, { today }) },
  giftspend: { cols: B, run: (d, o, today) => giftSpendAnswer(d.bookings, { today, prev: o.prev, by: o.by }) },
  downavg: { cols: B, run: (d, o, today) => oq.downAvgAnswer(d.bookings, { today, rank: o.rank }) },
  anniv: { cols: { ...B, ...C }, run: (d, o, today, ctx) => oq.annivAnswer(d.bookings, { today, plus: o.plus || 0, range: o.range, asked: ctx.q, nextMonth: !!o.nextMonth, customers: (d.customers || []).filter(c => ctx.mine(c, 'assignedTo')) }) },
  collect: { cols: B, run: (d, o, today) => oq.collectAnswer(d.bookings, { today, day: o.day }) }, // (v1.0.2912)
  cancelrisk: { cols: { bookings: null }, run: (d, o, today, ctx) => { const r = cancelRisk(d.bookings, today); return { n: r?.risky?.filter(x => ctx.mine(x.b, 'salesName')).length || 0, text: cancelRiskText(r, { mine: (_n, b) => ctx.mine(b, 'salesName') }) } } },
  dealrisk: { cols: { bookings: null, customers: null }, run: (d, o, today, ctx) => dealRiskAnswer({ bookings: d.bookings, customers: d.customers, today, mineB: b => ctx.mine(b, 'salesName'), mineC: c => ctx.mine(c, 'assignedTo') }) }, // (v1.0.3253)
  newcust: { cols: C, run: (d, o, today) => oq.newCustomerAnswer(d.customers, { today, period: o.period, source: o.source, nofollow: !!o.nofollow, compare: !!o.compare, sourceLabel: SOURCE_LABEL }) },
  stale: { cols: C, run: (d, o, today) => oq.staleProspectAnswer(d.customers, { today, ...(o.min ? { min: o.min } : {}), silent: !!o.silent }) },
  lost: { cols: C, run: (d, o, today) => oq.lostAnswer(d.customers, { today, prev: o.prev, comp: o.comp }) },
  hotbyseller: { cols: C, run: d => oq.hotBySellerAnswer(d.customers) },
  // (v1.0.2119) คะแนนรวมงานขายจริง: ไฟแนนซ์/ใบเสนอ/ทดลองขับ/รถเทิร์น
  topscore: { cols: { ...C, finance_applications: null, quotations: null, test_drives: null, trade_ins: null }, run: d => { const sales = { finApps: d.finance_applications, quotes: d.quotations, testDrives: d.test_drives, tradeIns: d.trade_ins }; return oq.topScoreAnswer(d.customers, { scoreOf: c => heuristicScore(c, Date.now(), { sales }) }) } },
  qrleads: { cols: C, run: (d, o, today) => oq.qrLeadsAnswer(d.customers, { today, period: o.period }) },
  adleads: { cols: C, run: (d, o, today) => oq.adLeadsAnswer(d.customers, { today, period: o.period }) },
  back: { cols: C, run: (d, o, today) => oq.backAnswer(d.customers, { today, days: o.days }) },
  unassigned: { cols: { customers: null }, ownerOnly: true, run: d => oq.unassignedAnswer(d.customers) },
  custgroup: { cols: { ...C, sales_programs: null }, run: (d, o, today) => custGroupAnswer(d.customers, o, { programs: d.sales_programs, today }) }, // (v1.0.2925)
  notd: { cols: { ...C, test_drives: null }, run: (d, o) => oq.noTestDriveAnswer(d.customers, d.test_drives, { model: o.model, temp: o.temp }) },
  closerate: { cols: { ...C, ...B }, run: (d, o, today) => oq.closeRateAnswer(d.customers, d.bookings, { today, prev: o.prev, bySeller: o.bySeller, fast: o.fast, bySource: o.bySource, sourceLabel: SOURCE_LABEL }) },
  walkin: { cols: { walk_ins: 'staff' }, run: (d, o, today) => oq.walkinAnswer(d.walk_ins, { today, day: o.day }) },
  tradein: { cols: { trade_ins: null, customers: null }, run: (d, o, today, { mine }) => oq.tradeInAnswer(visibleTradeIns(d.trade_ins, d.customers, c => !c.assignedTo || mine(c, 'assignedTo')), { today, month: !!o.month }) },
  insurance: { cols: { insurance_renewals: null, insurance_policies: null, policy_renewals: null }, run: (d, o, today) => oq.insuranceAnswer(unifyInsurance(d), { today, range: o.range }) },
  arrived: { cols: { vehicles: null }, run: (d, o, today) => oq.arrivedAnswer(d.vehicles, { today, days: o.days }) },
  incoming: { cols: { vehicles: null, vehicle_orders: null }, run: (d, o, today) => oq.incomingAnswer(d.vehicles, d.vehicle_orders, { today, model: o.model, color: o.color }) },
  // (v1.0.1663) ชุดที่ 3
  latemonth: { cols: { attendance: null }, ownerOnly: true, run: (d, o, today) => oq.lateMonthAnswer(d.attendance, { today, prev: !!o.prev }) }, // (v1.0.3154) ใครมาสายบ่อยสุด
  complaint: { cols: { complaints: null }, run: (d, o, today) => oq.complaintAnswer(d.complaints, { today }) },
  csat: { cols: { csat: null }, run: (d, o, today) => oq.csatAnswer(d.csat, { today, prev: o.prev, low: o.low }) },
  debt: { cols: { debts: null, debt_settlements: null, invoices: null, billing_runs: null, cashier_pending_bills: null, installment_plans: null }, ownerOnly: true, run: (d, o, today) => oq.debtAnswer([...d.debts, ...d.debt_settlements], today, { invoices: d.invoices, runs: d.billing_runs, bills: d.cashier_pending_bills, plans: d.installment_plans, inv: o.inv }) },
  cashday: { cols: { cashier_payments: null, payment_transactions: null, deposits: null }, ownerOnly: true, run: (d, o, today) => oq.cashDayAnswer({ payments: d.cashier_payments, txns: d.payment_transactions, deposits: d.deposits }, { day: o.prev ? addDaysIso(today, -1) : today, label: o.prev ? 'เมื่อวาน' : 'วันนี้' }) }, // (v1.0.3286)
  customopen: { cols: { custom_orders: null }, run: (d, o, today) => oq.customOpenAnswer(d.custom_orders, today) },
  owed: { cols: { followups: 'salesperson' }, run: (d, o, today) => oq.owedAnswer(d.followups, { today }) }, // (v1.0.2733)
  aftersales: { cols: { followups: 'salesperson' }, run: (d, o, today) => oq.afterSalesAnswer(d.followups, { today }) },
  wdcomp: { cols: B, run: (d, o, today) => oq.wdCompAnswer(d.bookings, { today }) },
  repeat: { cols: B, run: d => oq.repeatAnswer(d.bookings) },
  apptunconf: { cols: { appointments: 'salesperson', test_drives: 'staff' }, run: (d, o, today) => oq.apptUnconfAnswer(d.appointments, d.test_drives, { today, top: !!o.top }) }, // (v1.0.3134)
  noshow: { cols: { appointments: 'salesperson', test_drives: 'staff' }, run: (d, o, today) => oq.noShowAnswer(d.appointments, d.test_drives, { today, range: o.range, cancelled: o.cancelled }) },
  mycust: { cols: C, run: (d, o, today) => oq.myCustomersAnswer(d.customers, { today }) },
  custbudget: { cols: C, run: (d, o) => oq.custBudgetAnswer(d.customers, { min: o.min, max: o.max }) }, // (v1.0.2873)
  oldcar: { cols: { trade_ins: null }, run: (d, o) => oldCarAnswer(d.trade_ins, o) }, // (v1.0.2918) ราคาอ้างอิง ไม่มีชื่อลูกค้า
  calledwho: { cols: { comm_logs: 'createdBy', ...C }, limit: { comm_logs: 1500 }, run: (d, o, today) => calledWhoAnswer(d.comm_logs, d.customers, { today, ...o }) },
  idexp: { cols: { ...B, ...C }, run: (d, o, today) => idExpAnswer(d.customers, { today, done: c => (d.bookings || []).some(b => b && !b.deleted && b.customerId === c.id && b.status === 'ส่งมอบแล้ว') }) }, // (v1.0.2917)
  rivalbrands: { cols: { bookings: null, ...C, ai_documents: null }, limit: { ai_documents: 500 }, run: (d, o, today) => rivalBrandsAnswer({ docs: d.ai_documents, bookings: d.bookings, customers: d.customers }, { today }) }, // (v1.0.3116)
  slipwait: { cols: { ...B, ...C, ai_documents: null }, limit: { ai_documents: 300 }, run: (d, o, today) => { const r = oq.slipWaitAnswer(d.bookings, { today }), w = waitSlipList(d.ai_documents, d.customers); return w ? { n: r.n + 1, text: `${r.text}\n\n${w}` } : r } }, // (v1.0.2874)
  // เอกสารที่โยนให้ AI: เซลส์เห็นของตัวเอง + ประกาศ/แคมเปญ (เอกสารลูกค้าของคนอื่นไม่โชว์)
  docask: { cols: { ai_documents: null, tasks: null }, limit: { ai_documents: 200, tasks: 1000 }, run: (d, o, today, { mine }) => docAskAnswer({ docs: d.ai_documents, tasks: d.tasks, cats: DOC_CATEGORIES }, o, { today, mine: x => mine(x, 'byName'), see: x => mine(x, 'byName') || !NO_KB_CATEGORIES.includes(x.category) }) },
  // (v1.0.2875) รายการใบจองตามเงื่อนไข (ยังไม่มัดจำ/ไม่มีสี/ค้างนาน …) — กรองตามเซลส์ในใบจองแล้ว จึงผูกลูกค้าจำลองจากใบจองเอง
  booklist: { cols: B, run: (d, spec, today) => {
    const o = spec?.statuses !== undefined || spec?.allOpen ? spec : { allOpen: true, statuses: null }
    const res = bookingTargets({ bookings: d.bookings, customers: d.bookings.map(b => ({ id: b.customerId || b.id, bookingId: b.id })), today, spec: o })
    return { n: res.total, text: [bookingListIntro(o, res).replace(' · กดเปิดใบจองได้เลย', '').replace(' ในใบจองที่คุณดูแลตอนนี้', 'ตอนนี้'), ...bookingListCommands(res.list).map(c => `• ${c.label.replace(/^📝\s*/u, '')} · ${c.desc}`)].join('\n') }
  } },
  findocswho: { cols: { finance_applications: 'salesperson' }, run: (d, o, today) => finDocsWhoAnswer(d.finance_applications, { ready: !!o?.ready, today, doc: o?.doc || '' }) },
  collect: { cols: B, run: (d, o, today) => oq.collectAnswer(d.bookings, { today, day: o.day }) },
  leadmodel: { cols: C, run: (d, o) => oq.leadModelAnswer(d.customers, { model: o.model, color: o.color, optout: o.optout, bodyOf: oq.bodyWord(o.model) ? (BODY_OF ||= oq.bodyOfModelFn(CATALOG)) : null }) }, // (v1.0.3148) SUV/เก๋ง/กระบะ
  nophone: { cols: C, run: d => oq.noPhoneAnswer(d.customers) },
  noquote: { cols: { ...C, quotations: null }, run: (d, o) => oq.noQuoteAnswer(d.customers, d.quotations, { hot: !!o.hot }) },
  duty: { cols: { shift_schedules: null, staff: null, leave_requests: null, content_calendar: null, sales_budgets: null, sales_targets: null, tasks: null }, run: (d, o, today) => o.me || o.m === 'myoff' ? { n: 0, text: 'ℹ️ ถามข้อมูลพนักงานของตัวเองได้ใน LAMI ในแอป (LINE ยังไม่รู้ว่าคุณคือพนักงานคนไหน)' } : dutyAnswer(o, d, today) }, // (v1.0.2941) · (v1.0.3110) me
  bankin: { cols: { bank_transactions: null }, ownerOnly: true, run: (d, o, today) => dutyAnswer({ m: 'bankin' }, d, today) },
  greeting: { cols: { company_profile: null }, run: (d, o, today) => festivalAnswer(o, d.company_profile, today) }, // (v1.0.2939)
  signday: { cols: B, run: (d, o, today) => signDayAnswer(o, d.bookings, today) }, // (v1.0.2942)
  finday: { cols: { ...B, ...C, finance_applications: 'salesperson', ai_documents: null }, limit: { ai_documents: 300 }, run: (d, o, today) => finDayAnswer(o, { bookings: d.bookings, apps: d.finance_applications, waits: waitFins(d.ai_documents, d.customers) }, today) }, // (v1.0.2938)
  discount: { cols: { bookings: null }, ownerOnly: true, run: (d, o, today) => discountAnswer(d.bookings, { today }) }, // (v1.0.2974)
  discsum: { cols: B, run: (d, o, today) => boss.discSumAnswer(d.bookings, { ...o, today }) }, // (v1.0.2974)
  collectsum: { cols: B, run: (d, o, today) => boss.collectSumAnswer(d.bookings, { ...o, today }) },
  closedday: { cols: { ...B, appointments: 'salesperson', test_drives: 'staff', holidays: null }, run: (d, o, today) => closedDayAnswer({ holidays: d.holidays, bookings: d.bookings, drives: d.test_drives, appts: d.appointments, m: o.m }, today) }, // (v1.0.2998)
  docwork: { cols: { ...C, bookings: null, ai_documents: null, finance_applications: null, quotations: null }, limit: { ai_documents: 500 }, run: (d, o, today, { mine }) => docWorkAnswer({ docs: d.ai_documents, customers: d.customers, bookings: d.bookings, apps: d.finance_applications, quotations: d.quotations }, { ...o, today, mine: x => mine(x, 'byName'), person: k => PERSON_CATEGORIES.includes(k) }) }, // (v1.0.2988)
  custincome: { cols: C, run: (d, o) => custIncomeAnswer(d.customers, o) }, // (v1.0.2986)
  cartax: { cols: { followups: 'salesperson' }, run: (d, o, today) => carTaxAnswer(d.followups, { today }) }, // (v1.0.2985)
  cardamage: { cols: { ...B, pdi: null }, limit: { pdi: 300 }, run: d => carDamageAnswer(d.pdi, d.bookings) }, // (v1.0.2984)
  monthvs: { cols: { ...B, ...C }, run: (d, o, today) => monthVsAnswer(d.bookings, d.customers, { today }) },
  depsum: { cols: B, run: (d, o, today) => depSumAnswer(d.bookings, { ...o, today }) },
  condfin: { cols: { ...C, finance_applications: 'salesperson', ai_documents: null, customer_notes: null }, limit: { ai_documents: 500, customer_notes: 1500 }, run: (d, o) => condFinAnswer(o, { apps: d.finance_applications, docs: d.ai_documents, notes: d.customer_notes, customers: d.customers }) }, // (v1.0.2983)
  shortloan: { cols: { ...B, finance_applications: 'salesperson' }, run: (d, o, today) => boss.shortLoanAnswer(d.finance_applications, d.bookings, { today }) }, // (v1.0.2981)
  modelsales: { cols: B, run: (d, o, today) => boss.modelSalesAnswer(d.bookings, { ...o, today }) },
  sellervs: { cols: { bookings: null, customers: null }, ownerOnly: true, run: (d, o, today) => boss.sellerVsAnswer(d.bookings, d.customers, { ...o, today }) },
  visitnobook: { cols: { walk_ins: 'staff', appointments: 'salesperson', test_drives: 'staff', bookings: null, customers: null }, run: (d, o, today) => look.visitNoBookAnswer({ walkIns: d.walk_ins, appointments: d.appointments, drives: d.test_drives, bookings: d.bookings, customers: d.customers }, { today }) }, // (v1.0.2973)
  licexp: { cols: C, run: (d, o, today) => look.licExpAnswer(d.customers, { today }) }, // (v1.0.2972)
  insured: { cols: { insurance_renewals: null, insurance_policies: null, policy_renewals: null }, run: (d, o, today) => look.insuredAnswer(unifyInsurance(d), [], { today }) },
  redplates: { cols: { bookings: null }, run: (d, o, today) => look.redPlatesAnswer(d.bookings, { today }) },
  nocost: { cols: { bookings: null }, ownerOnly: true, run: (d, o, today) => look.noCostAnswer(d.bookings, { today }) },
  giftprep: { cols: B, run: (d, o, today) => giftPrepAnswer(o, d.bookings, today) }, // (v1.0.2970)
  insoffer: { cols: { insurance_proposals: null }, run: (d, o, today) => insOfferAnswer(o, d.insurance_proposals, today) }, // (v1.0.2938)
  carqueue: { cols: { ...C, bookings: null, vehicles: null, vehicle_orders: null }, run: (d, o, today, ctx) => carQueueAnswer(o, { customers: d.customers, bookings: d.bookings, vehicles: d.vehicles, orders: d.vehicle_orders }, { today, mine: b => ctx.mine(b, 'salesName') }) }, // (v1.0.2937)
  reviewask: { cols: { ...C, ...B, complaints: null, company_profile: null }, run: (d, o) => reviewAskAnswer(o, d) }, // (v1.0.2936)
  custwork: { cols: { ...C, ...B, insurance_claims: null, complaints: null, service_appointments: null, job_cards: null, pdi: null, vehicle_warranties: null, service_rights: null }, run: (d, o, today) => custWorkAnswer(o, d, today) }, // (v1.0.2932)
  democar: { cols: { vehicles: null }, run: d => demoCarAnswer(d.vehicles) },
  demofleet: { cols: { demo_fleet: null }, run: (d, o, today) => demoFleetAnswer(d.demo_fleet, { today }) }, // (v1.0.3117)
  stockcount: { cols: { stock_audits: null }, limit: { stock_audits: 200 }, run: (d, o, today) => stockCountAnswer(d.stock_audits, today) },
  topcolor: { cols: { bookings: null }, run: (d, o, today) => oq.topColorAnswer(d.bookings, { today, period: o.period }) },
  topmodel: { cols: { bookings: null }, run: (d, o, today) => oq.topModelAnswer(d.bookings, { today, period: o.period }) },
  wake: { cols: { ...C }, run: (d, o, today) => oq.wakeAnswer(d.customers, { today }) },
  nofu: { cols: { ...C, followups: null }, run: (d, o, today) => oq.noFollowupAnswer(d.customers, d.followups, { today, hot: !!o.hot }) },
  discapproved: { cols: { price_negotiations: 'sales', quotations: null }, run: (d, o, today) => oq.discApprovedAnswer(d.price_negotiations, d.quotations, { today }) },
  tdnoquote: { cols: { test_drives: 'staff', quotations: null, bookings: null, customers: null }, run: (d, o, today) => oq.tdNoQuoteAnswer(d.test_drives, d.quotations, d.bookings, { today, customers: d.customers }) },
  reminder: { cols: { service_reminders: null }, run: (d, o, today) => oq.reminderAnswer(d.service_reminders, { today, range: o.range }) },
  noanswer: { cols: { ...C, comm_logs: null, followups: null }, run: (d, o, today) => oq.noAnswerAnswer(d.customers, d.comm_logs, d.followups, { today }) },
  notesearch: { cols: { ...C, customer_notes: null, comm_logs: null, followups: null }, run: (d, o) => oq.noteSearchAnswer({ customers: d.customers, notes: d.customer_notes, logs: d.comm_logs, followups: d.followups, term: o.term }) },
  showroom: { cols: { appointments: 'salesperson' }, run: (d, o, today) => oq.showroomAnswer(d.appointments, { today, day: o.day, wd: o.wd, next: o.next, dom: o.dom, mon: o.mon }) },
  custappt: { cols: { customers: 'assignedTo', appointments: 'salesperson', test_drives: 'staff', followups: null }, run: (d, o, today) => oq.custApptAnswer(o.who, d, today) || { n: 0, text: `🔍 ไม่พบลูกค้าชื่อ "${o.who}" ที่คุณดูแล` } },
  // (v1.0.1664) นัดรายวัน/รายคน · แชท LINE รอตอบ · สรุปการโทร (เจ้าของเห็นรายคน)
  apptday: { cols: { appointments: 'salesperson', test_drives: 'staff', customers: 'assignedTo', followups: null }, run: (d, o, today, ctx) => {
    const date = oq.apptDate(today, o)
    let ap = d.appointments, dr = d.test_drives, cs = d.customers, seller = ''
    if (o.who) {
      seller = findSeller(ctx.q, [...ap.map(a => a.salesperson), ...dr.map(t => t.staff), ...cs.map(c => c.assignedTo)])
      if (!seller) return oq.custApptAnswer(o.who, d, today) || { n: 0, text: `👤 ไม่พบเซลส์ชื่อ "${o.who}" ในนัดหรือลูกค้า — ลองพิมพ์ชื่อให้ตรงกับในระบบ` }
      const eq = n => String(n || '').trim() === seller
      ap = ap.filter(a => eq(a.salesperson)); dr = dr.filter(t => eq(t.staff)); cs = cs.filter(c => eq(c.assignedTo))
    }
    const ids = new Set(cs.map(c => c.id))
    const fuDue = d.followups.filter(x => x.status === 'pending' && ids.has(x.customerId) && String(x.dueDate || '').slice(0, 10) === date).length
    return oq.apptDayAnswer(ap, dr, { today, day: o.day, wd: o.wd, next: o.next, dom: o.dom, mon: o.mon, fuDue, seller })
  } },
  line: { cols: { social_threads: null, customers: null }, run: (d, o, today, ctx) => {
    const ids = new Set(d.customers.filter(c => ctx.mine(c, 'assignedTo')).map(c => c.lineUserId).filter(Boolean))
    const all = d.customers.length && d.customers.every(c => ctx.mine(c, 'assignedTo'))
    return oq.lineWaitingAnswer(d.social_threads.filter(t => all || ids.has(t.userId)), d.customers)
  } },
  calls: { cols: { comm_logs: null }, ownerOnly: true, run: (d, o, today) => oq.callsAnswer(d.comm_logs, { today, day: o.day, team: true, staff: [] }) },
  profit: { cols: { bookings: null, expense_claims: null, petty_cash: null, payroll_records: null, partner_commissions: null, referrers: null, energy_readings: null, expense_approvals: null, cash_flow: null, consignments: null, used_cars: null, job_cards: null, accessory_sales: null, refund_requests: null, assets: null, ...Object.fromEntries(INS_COLS.map(c => [c, null])) }, ownerOnly: true, run: (d, o, today) => oq.moneyMonthAnswer({ sales: salesRowsFromBookings(d.bookings), opex: [...assetCosts(d.assets || []), ...opexEntries(d.expense_claims, d.petty_cash, [...(d.partner_commissions || []), ...referrerPayRows(d.referrers || [])], d.energy_readings || [], d.expense_approvals || [], d.cash_flow || []), ...payrollOpexEntries(d.payroll_records || [])], other: [...otherIncome(d.cash_flow, d.consignments || [], d.used_cars || [], commIncome(d.bookings, unifyInsurance(d, { withOld: true })), d.job_cards || [], d.accessory_sales || [], d.refund_requests || []), ...assetGains(d.assets || [])], today, prev: o.prev, kind: 'profit', saleCost, perUnit: !!o.perUnit, low: !!o.low, byModel: !!o.byModel }) },
  expense: { cols: { expense_claims: null, petty_cash: null, payroll_records: null, partner_commissions: null, referrers: null, energy_readings: null, expense_approvals: null, cash_flow: null }, ownerOnly: true, run: (d, o, today) => oq.moneyMonthAnswer({ sales: [], opex: [...opexEntries(d.expense_claims, d.petty_cash, [...(d.partner_commissions || []), ...referrerPayRows(d.referrers || [])], d.energy_readings || [], d.expense_approvals || [], d.cash_flow || []), ...(o.cat || o.byWho ? [] : payrollOpexEntries(d.payroll_records || []))], today, prev: o.prev, kind: 'expense', saleCost: () => 0, cat: o.cat || '', byWho: !!o.byWho }) },
  servicerev: { cols: { job_cards: null }, ownerOnly: true, run: (d, o, today) => oq.serviceRevAnswer(d.job_cards, { today, prev: o.prev }) },
  yesterday: { cols: { ...C, ...B, walk_ins: 'staff', test_drives: 'staff' }, run: (d, o, today) => oq.yesterdayAnswer({ customers: d.customers, bookings: d.bookings, walkins: d.walk_ins, drives: d.test_drives }, { today }) },
  weeksum: { cols: { ...C, ...B, walk_ins: 'staff', test_drives: 'staff' }, run: (d, o, today) => oq.weekSummaryAnswer({ customers: d.customers, bookings: d.bookings, walkins: d.walk_ins, drives: d.test_drives }, { today, prev: o.prev }) },
  // (v1.0.1665) ชุดที่ 5 — งานบริการ/รถ/ลูกค้าเก่า + ของเจ้าของ
  leave: { cols: { leave_requests: null }, ownerOnly: true, run: (d, o, today) => oq.leaveAnswer(d.leave_requests, { today, day: o.day, wd: o.wd, next: o.next, dom: o.dom, mon: o.mon, rank: !!o.rank, prev: !!o.prev }) },
  claim: { cols: { insurance_claims: null }, run: (d, o, today) => oq.claimAnswer(d.insurance_claims, { today }) },
  parts: { cols: { parts: null }, run: d => oq.partsLowAnswer(d.parts) },
  pdi: { cols: { pdi: null }, run: (d, o, today) => oq.pdiAnswer(d.pdi, { today }) },
  jobready: { cols: { job_cards: null }, run: (d, o, today) => oq.jobReadyAnswer(d.job_cards, { today }) },
  payday: { cols: { settings: null }, run: (d, o, today) => paydayAnswer((d.settings || []).find(x => x.id === 'payroll')?.payDay || 'last', today) }, // (v1.0.3127)
  // (v1.0.3315) คำถามชุดเดียวกับ LAMI (planAsk) · ชื่อที่ถามอยู่ใน spec.nm
  pa_svcplan: { cols: { maintenance_schedules: null }, run: (d, o) => ({ text: pa.svcPlanText(d.maintenance_schedules, o) }) },
  pa_plans: { cols: { action_plans: 'salesName' }, run: (d, o, today) => ({ text: pa.plansText(d.action_plans, { today, week: o.week, day: o.today }) }) },
  pa_pricey: { cols: { vehicles: null }, run: (d, o) => ({ text: pa.priceyText(d.vehicles, o.low) }) },
  pa_cpdue: { cols: { compliance_checklist: null }, run: (d, o, today) => ({ text: pa.checksText(d.compliance_checklist, today) }) },
  pa_accexp: { cols: { users: null }, ownerOnly: true, run: (d, o, today) => ({ text: pa.accountExpText(d.users, today) }) },
  pa_clash: { cols: { appointments: 'salesperson', test_drives: 'staff' }, run: (d, o, today) => ({ text: da.clashText(da.clashes(d.appointments, d.test_drives, today)) }) }, // (v1.0.3318)
  pa_docsn: { cols: { invoices: null }, ownerOnly: true, run: (d, o, today) => ({ text: da.docsNText(d.invoices, o.one ? today : o.prev ? new Date(Date.UTC(+today.slice(0, 4), +today.slice(5, 7) - 2, 1)).toISOString().slice(0, 7) : today.slice(0, 7), o.one ? 'วันนี้' : o.prev ? 'เดือนก่อน' : 'เดือนนี้') }) },
  pa_webreview: { cols: { marketing_reviews: null }, run: d => ({ text: da.webReviewText(d.marketing_reviews) }) },
  pa_posts: { cols: { content_calendar: null }, run: (d, o, today) => ({ text: da.postsText(d.content_calendar, today) }) },
  pa_jobsdone: { cols: { job_cards: null }, run: (d, o, today) => ({ text: da.jobsDoneText(d.job_cards, o.prev ? new Date(Date.parse(today + 'T00:00:00Z') - 864e5).toISOString().slice(0, 10) : today, o.prev ? 'เมื่อวาน' : 'วันนี้') }) },
  pa_welfare: { cols: { welfare_items: null }, run: d => ({ text: pa.welfareText(d.welfare_items) }) },
  pa_svcnext: { cols: { service_reminders: null, customers: 'assignedTo' }, run: (d, o, today, { mine }) => { const all = mine({}, 'assignedTo'), own = new Set(d.customers.map(c => [c.firstName, c.lastName].filter(Boolean).join(' ')).filter(Boolean)); return { text: pa.nextServiceText(d.service_reminders.filter(r => all || own.has(String(r.customer || r.customerName || '').trim())), o.nm, today) } } },
  pa_tasksof: { cols: { tasks: null }, ownerOnly: true, run: (d, o, today) => ({ text: pa.tasksOfText(d.tasks, o.nm, today) }) },
  pa_nophoto: { cols: { vehicles: null, car_photos: null }, run: d => { const ready = new Set(d.vehicles.filter(v => (v.status || 'available') === 'available').map(v => v.id)); return { text: pa.photoText(photoRows(d.vehicles, d.car_photos).filter(r => ready.has(r.vehicleId))) } } },
  pa_untrained: { cols: { training_courses: null, staff: null }, ownerOnly: true, run: (d, o, today) => ({ text: pa.untrainedText(d.staff.filter(x => !['inactive', 'resigned'].includes(x.status)).map(staffName).filter(Boolean), byPerson(d.training_courses, today)) }) },
  pa_leftlogin: { cols: { staff: null, users: null }, ownerOnly: true, run: d => ({ text: pa.leftText(leftButActive(d.staff, d.users)) }) },
  pa_noconsent: { cols: { customers: null, pdpa_consents: null }, ownerOnly: true, run: d => ({ text: pa.consentText(consentBook(d.customers, d.pdpa_consents).rows) }) },
  pa_branch: { cols: { bookings: null, org_companies: null }, ownerOnly: true, run: (d, o, today) => { const ym = o.prev ? new Date(Date.UTC(+today.slice(0, 4), +today.slice(5, 7) - 2, 1)).toISOString().slice(0, 7) : today.slice(0, 7); return { text: pa.branchText(salesRowsFromBookings(d.bookings).filter(r => r.delivered && r.soldDate.startsWith(ym)), d.org_companies, o.prev ? 'เดือนก่อน' : 'เดือนนี้') } } },
  pa_revisit: { cols: { walk_ins: 'staff', appointments: 'salesperson', bookings: null }, run: d => ({ text: pa.revisitText([...d.walk_ins.map(w => ({ name: w.name, phone: w.phone, at: ymdBangkok(w.visitTime), staff: w.staff })), ...d.appointments.filter(a => ['arrived', 'done', 'completed'].includes(a.status)).map(a => ({ name: a.custName, phone: a.phone, at: a.date, staff: a.salesperson }))], new Set(d.bookings.filter(b => !isCancelled(b)).map(b => String(b.phone || '').replace(/\D/g, '').slice(-9)))) }) },
  service: { cols: { job_cards: null, service_appointments: null }, run: (d, o, today) => oq.serviceAnswer(d.service_appointments, d.job_cards, { today, day: o.day || 'today', parts: !!o.parts, slow: !!o.slow, dom: o.dom, mon: o.mon }) }, // (v1.0.3126) เฉพาะที่ type service ไม่รับ (slow)
  servicetop: { cols: { job_cards: null }, run: (d, o, today) => oq.serviceTopAnswer(d.job_cards, { today, by: o.by, free: !!o.free }) },
  floorplan: { cols: { floor_plan: null, bookings: null }, ownerOnly: true, run: (d, o, today) => oq.floorPlanAnswer(d.floor_plan, { today, bookings: d.bookings }) },
  petty: { cols: { petty_cash: null, finance_settings: null }, ownerOnly: true, run: (d, o, today) => oq.pettyAnswer(d.petty_cash, { today, float: (d.finance_settings || []).find(x => x.id === 'petty_cash')?.float }) },
  vat: { cols: { bookings: null, purchase_orders: null, parts_orders: null }, ownerOnly: true, run: (d, o, today) => oq.vatAnswer({ sales: salesRowsFromBookings(d.bookings), pos: [...(d.purchase_orders || []), ...partsBills(d.parts_orders)], today, prev: o.prev }) },
  schedposts: { cols: { broadcasts: null }, ownerOnly: true, run: d => oq.schedPostsAnswer({ posts: null, broadcasts: d.broadcasts }) },
  tdpending: { cols: { test_drives: 'staff' }, run: (d, o, today) => oq.tdPendingAnswer(d.test_drives, { today }) },
  tdnobook: { cols: { test_drives: 'staff', bookings: null, customers: null }, run: (d, o, today) => oq.tdNoBookAnswer(d.test_drives, d.bookings, { today, range: o.range, customers: d.customers }) },
  tdconv: { cols: { test_drives: 'staff', bookings: null, customers: null }, run: (d, o, today) => oq.tdConvAnswer(d.test_drives, d.bookings, d.customers, { today }) }, // (v1.0.3215) "ทดลองขับแล้วจองกี่คน"
  tdmodel: { cols: { test_drives: 'staff' }, run: (d, o, today) => oq.tdModelAnswer(d.test_drives, { today }) },
  deposits: { cols: B, run: (d, o, today) => oq.depositsAnswer(d.bookings, { today, month: o.month || '' }) },
  addonsales: { cols: B, run: (d, o, today) => oq.addonSalesAnswer(d.bookings, { today, period: o.period, focus: o.focus, missing: !!o.missing }) }, // (v1.0.3208)
  upgrade: { cols: B, run: (d, o, today) => oq.upgradeAnswer(d.bookings, { today }) },
  // (v1.0.2959)
  findraft: { cols: { finance_applications: null }, run: (d, o, today, { mine }) => more.finDraftAnswer(d.finance_applications.filter(a => !a.salesperson || mine(a, 'salesperson')), today) },
  finsent: { cols: { finance_applications: null }, run: (d, o, today, { mine }) => more.finSentAnswer(d.finance_applications.filter(a => !a.salesperson || mine(a, 'salesperson')), { day: o.day, today }) },
  canafford: { cols: C, catalog: true, run: (d, o, today, { catalog }) => more.canAffordAnswer(d.customers, { no: o.no, priceOf: c => pickVehicle(catalog, carWanted(c))?.price, pct: AFFORD_PCT }) },
  usedcars: { cols: { used_cars: null }, run: (d, o, today) => more.usedCarsAnswer(d.used_cars, { today, month: !!o.month }) },
  commrule: { cols: { commission_rules: null, ...B }, run: (d, o, today) => more.commRuleAnswer(d.commission_rules, { units: o.units || 0, more: !!o.more, sold: o.more ? more.soldThisMonth(d.bookings, today) : null }) },
  referpay: { cols: { referrals: null, bookings: null }, run: d => more.referPayAnswer(d.referrals, d.bookings) },
  referrank: { cols: { referrals: null }, run: d => more.referRankAnswer(d.referrals) },
  referask: { cols: { ...B, complaints: null }, run: (d, o, today) => oq.referAskAnswer(d.bookings, { today, complainedNames: new Set(d.complaints.map(c => String(c.customerName || c.customer || c.name || '').replace(/\s+/g, '')).filter(Boolean)) }) },
  campaignbest: { cols: B, run: (d, o, today) => oq.campaignBestAnswer(d.bookings, { today }) },
  bookmodel: { cols: B, run: (d, o, today) => oq.bookingsByModelAnswer(d.bookings, { today, model: o.model, period: o.period, color: o.color }) },
  vip: { cols: B, run: d => oq.vipAnswer(d.bookings) },
  noservice: { cols: { ...B, job_cards: null }, run: (d, o, today) => oq.noServiceAnswer(d.bookings, d.job_cards, { today }) },
  dup: { cols: C, run: d => oq.dupAnswer(d.customers) },
  nomodel: { cols: C, run: d => oq.noModelAnswer(d.customers) },
  custbyseller: { cols: C, run: d => oq.custBySellerAnswer(d.customers) },
  // (v1.0.1666) รุ่นที่ขายยาก/ถามเยอะ · บูธที่ได้ลีดเยอะ · ของเจ้าของ: ค่าการตลาด, เงินเดือน, ตรวจข้อมูลใบจอง
  modelfunnel: { cols: C, run: (d, o, today) => {
    if (o.period) {
      const first = today.slice(0, 7) + '-01'
      const from = o.period === 'today' ? today : o.period === 'week' ? oq.addDaysIso(today, -6) : o.period === 'prevmonth' ? oq.addDaysIso(first, -1).slice(0, 7) + '-01' : first
      const to = o.period === 'prevmonth' ? oq.addDaysIso(first, -1) : today
      return modelInterestText(d.customers, { fromYmd: from, toYmd: to, label: { today: 'วันนี้', week: 'ใน 7 วัน', prevmonth: 'เดือนก่อน', month: 'เดือนนี้' }[o.period] })
    }
    const r = modelFunnel(d.customers); return { n: r ? r.n : 0, text: modelFunnelText(r) }
  } },
  mktspend: { cols: { social_channels: null, marketing_events: null, customers: null }, ownerOnly: true, run: (d, o, today) => oq.mktSpendAnswer({ accounts: d.social_channels, events: d.marketing_events, customers: d.customers, today, prev: o.prev, spendSummary, accountResults }) },
  // (v1.0.3104) คนพ้นสภาพ / เงินกู้พนักงาน — เฉพาะเจ้าของใน LINE (ใบเตือนไม่ส่งทาง LINE)
  staffbday: { cols: { staff: null, staff_pii: null }, ownerOnly: true, run: (d, o, today) => dutyAnswer({ m: 'bday', next: !!o.next }, { staff: withPii(d.staff, d.staff_pii) }, today) }, // (v1.0.3114)
  resigned: { cols: { offboarding_staff: null }, ownerOnly: true, run: (d, o, today) => ({ n: 1, text: hr.resignedText(d.offboarding_staff || [], today, o.period) }) },
  staffcount: { cols: { staff: null }, ownerOnly: true, run: (d, o, today) => oq.staffCountAnswer(d.staff || [], { today }) }, // (v1.0.3156) "พนักงานทั้งหมดกี่คน" (เดิมตอบการลงเวลา)
  warnings: { cols: { disciplinary_records: null }, ownerOnly: true, run: (d, o, today) => ({ n: 1, text: hr.warningsText(d.disciplinary_records || [], today) }) }, // (v1.0.3156)
  loans: { cols: { staff_loans: null }, ownerOnly: true, run: d => ({ n: 1, text: hr.loansText(d.staff_loans || []) }) },
  payroll: { cols: { payroll_records: null }, ownerOnly: true, run: (d, o, today) => {
    const [y, m] = today.slice(0, 7).split('-').map(Number)
    const month = o.prev ? `${m === 1 ? y - 1 : y}-${String(m === 1 ? 12 : m - 1).padStart(2, '0')}` : today.slice(0, 7)
    return oq.payrollAnswer(d.payroll_records.filter(r => r.month === month), { month, label: o.prev ? 'เดือนก่อน' : 'เดือนนี้', focus: o.focus || '' })
  } },
  datacheck: { cols: { bookings: null, staff: null, users: null }, ownerOnly: true, run: (d, o, today) => oq.dataCheckAnswer(d.bookings, { today, knownNames: d.staff.length || d.users.length ? knownPeopleNames(d.staff, d.users) : null }) },
  eventbest: { cols: { marketing_events: null, customers: null, bookings: null, test_drives: null }, run: (d, o, today) => oq.eventBestAnswer(d.marketing_events, e => eventMetrics(e, { customers: d.customers, bookings: d.bookings, testDrives: d.test_drives }), { today }) },
  testdrive: { cols: { test_drives: 'staff' }, run: (d, o, today) => oq.testDriveAnswer(d.test_drives, { today, day: o.day, wd: o.wd, next: o.next, model: o.model, dom: o.dom, mon: o.mon }) },
  // (v1.0.1687) รับประกันรถใกล้หมด — เอกสารจริง + คำนวณจากใบจองส่งมอบแล้ว (เซลส์เห็นเฉพาะรถที่ตัวเองขาย)
  warranty: { cols: { vehicle_warranties: null, bookings: 'salesName', service_settings: null }, run: (d, o, today, ctx) => {
    const ids = new Set(d.bookings.map(b => b.id))
    const stored = d.vehicle_warranties.filter(w => !w.sourceBookingId || ids.has(w.sourceBookingId) || ctx.mine(w, 'salesName'))
    return oq.warrantyAnswer(warrantyRows(stored, d.bookings, (d.service_settings || []).find(x => x.id === 'warranty_terms')), { today, range: o.range })
  } },
  hotlist: { cols: C, run: (d, o, today) => oq.hotListAnswer(d.customers, { today, temp: o.temp }) },
  // (v1.0.3147) ใครติดต่อลีดใหม่ช้า/เร็ว รายเซลส์ (เหมือน LAMI)
  leadspeed: { cols: C, run: (d, o, today) => {
    const prevYm = oq.addDaysIso(today.slice(0, 7) + '-01', -1).slice(0, 7)
    let ym = o.prev ? prevYm : today.slice(0, 7), rows = speedToLead(d.customers, ym)
    if (!rows.length && !o.prev) { rows = speedToLead(d.customers, prevYm); if (rows.length) ym = prevYm }
    return { n: rows.length, text: leadSpeedText(rows, ym) }
  } },
  metachat: { cols: {}, run: () => oq.metaChatAnswer() },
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
  const res = d.run(data, o || {}, (o && o.asOf) || today, { mine, q, catalog: raw?.catalog || [] })
  return res && res.text ? oq.asOfText(res.text, o) : null
}
