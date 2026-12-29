// (v1.0.3318) คำถามเรื่องในร้านที่ LAMI ตอบได้ ให้ไลน์ตอบด้วยข้อความเดียวกัน (houseAsk + moneyAsk)
import * as ha from '../src/utils/houseAsk.js'
import * as ca from '../src/utils/carAsk.js'
import * as bk from '../src/utils/buyAsk.js'
import * as ma from '../src/utils/moneyAsk.js'
import { mergePartners, partnerStats } from '../src/utils/partnerBook.js'
import { voiceRows, voiceStats } from '../src/utils/voiceRows.js'
import { challengeView } from '../src/utils/challenge.js'
import { provinceRows, buyerCount } from '../src/utils/provinceBook.js'
import { salesRowsFromBookings, soldRows } from '../src/utils/salesRows.js'
import { reportAsk, reportText, needsBoss } from '../src/utils/reportAsk.js'
import { subjectRows } from '../src/utils/reportMaker.js'

const VOICE = { csat: null, customer_reviews: null, marketing_reviews: null, customer_feedback: null, feedback_responses: null }
const voices = d => voiceRows({ csat: d.csat, reviews: d.customer_reviews, mkReviews: d.marketing_reviews, feedback: d.customer_feedback, responses: d.feedback_responses })
// ตัวเลขที่ต้องรวมข้อมูลเกือบทั้งร้าน คำนวณในแอปเท่านั้น จึงบอกหน้าแทนการเดา
const APP = { budget: ['🧮 งบกับที่ใช้จริง', 'งบประมาณ'], kpi: ['🎯 ตัวชี้วัดเทียบเป้า', 'ตัวชี้วัดของร้าน'], cash: ['💸 เงินเข้าออกและยอดคงเหลือ', 'กระแสเงินสด'], owed: ['💰 เงินที่ยังไม่เข้าร้าน', 'ลูกหนี้'], position: ['🏦 ฐานะร้านวันนี้', 'กำไรขาดทุน แล้วกดฐานะร้านวันนี้'], close: ['📅 สถานะปิดงบ', 'ปิดงบรายเดือน'], ahead: ['🔭 เงินที่ต้องจ่ายข้างหน้า', 'กระแสเงินสด'], vatcheck: ['🔎 เรื่องที่ควรดูก่อนยื่น ภ.พ.30', 'ภาษีมูลค่าเพิ่ม'] }

// (v1.0.3320) รายงานแยกตาม... ชุดเดียวกับหน้าสร้างรายงานเอง
const rep = (d, o, today) => o.subject ? ({ text: reportText(subjectRows(o.subject, { sold: o.subject === 'sold' ? soldRows(salesRowsFromBookings(d.bookings)) : [], bookings: d.bookings, customers: d.customers, jobs: d.job_cards }), o, today) }) : null

export const HOUSE_OPS = {
  hs_rep_sold: { cols: { bookings: 'salesName' }, run: rep }, hs_rep_booking: { cols: { bookings: 'salesName' }, run: rep }, hs_rep_boss: { cols: { bookings: null }, ownerOnly: true, run: rep },
  hs_rep_lead: { cols: { customers: 'assignedTo', bookings: 'salesName' }, run: rep }, hs_rep_service: { cols: { job_cards: null }, ownerOnly: true, run: rep },
  hs_carvin: { cols: { vehicles: null }, run: (d, o) => ({ text: ca.carVinText(d.vehicles, o.vin) }) },
  hs_waitcar: { cols: { vehicle_reservations: null, vehicles: null }, run: (d, o, today) => ({ text: ca.waitCarText(d.vehicle_reservations, d.vehicles, today) }) },
  hs_pushcar: { cols: { vehicles: null, bookings: null }, run: (d, o, today) => ({ text: ca.pushCarText(d.vehicles, d.bookings, today) }) },
  hs_acctop: { cols: { accessory_sales: null }, run: (d, o, today) => { const ym = o.prev ? new Date(Date.UTC(+today.slice(0, 4), +today.slice(5, 7) - 2, 1)).toISOString().slice(0, 7) : today.slice(0, 7); return { text: ca.accTopText(d.accessory_sales, ym, o.prev ? 'เดือนที่แล้ว' : 'เดือนนี้', o.item) } } },
  hs_battery: { cols: { ev_battery_checks: null, ev_battery_vehicles: null }, run: (d, o, today) => ({ text: ca.batteryText(d.ev_battery_checks, d.ev_battery_vehicles, today) }) },
  hs_buyincome: { cols: { customers: 'assignedTo', bookings: 'salesName' }, run: (d, o) => ({ text: bk.buyIncomeText(d.customers, d.bookings, o.car) }) },
  hs_closedays: { cols: { customers: 'assignedTo', bookings: 'salesName' }, run: (d, o, today) => ({ text: bk.closeDaysText(d.customers, d.bookings, today) }) },
  hs_longown: { cols: { bookings: 'salesName' }, run: (d, o, today) => ({ text: bk.longOwnText(d.bookings, o.years, today) }) },
  hs_repairdays: { cols: { job_cards: null }, run: (d, o, today) => ({ text: bk.repairDaysText(d.job_cards, today) }) },
  hs_wht: { cols: { withholding_tax_certs: null }, ownerOnly: true, run: (d, o, today) => ({ text: bk.whtText(d.withholding_tax_certs, o, today) }) },
  hs_openwork: { cols: { tasks: null }, ownerOnly: true, run: (d, o, today) => ({ text: bk.openWorkText(d.tasks, today) }) },
  hs_bays: { cols: { service_bays: null, job_cards: null }, run: d => ({ text: bk.baysText(d.service_bays, d.job_cards) }) },
  hs_partsbuy: { cols: { parts_orders: null, purchase_orders: null }, ownerOnly: true, run: (d, o, today) => { const ym = o.prev ? new Date(Date.UTC(+today.slice(0, 4), +today.slice(5, 7) - 2, 1)).toISOString().slice(0, 7) : today.slice(0, 7); return { text: bk.partsBuyText(d.parts_orders, d.purchase_orders, ym, o.prev ? 'เดือนก่อน' : 'เดือนนี้') } } },
  hs_partsvalue: { cols: { parts: null }, ownerOnly: true, run: d => ({ text: ha.partsValueText(d.parts) }) },
  hs_partnertop: { cols: { b2b_partners: null, b2b_corporate_partners: null, partner_commissions: null }, ownerOnly: true, run: d => ({ text: ha.partnerTopText(mergePartners(d.b2b_partners, d.b2b_corporate_partners).map(p => ({ name: p.name, ...partnerStats(p, d.partner_commissions) }))) }) },
  hs_loaner: { cols: { loaner_cars: null, loaner_loans: null }, run: (d, o, today) => ({ text: ha.loanerText(d.loaner_cars, d.loaner_loans, today) }) },
  hs_lease: { cols: { leasing_contracts: null }, ownerOnly: true, run: (d, o, today) => ({ text: ha.leaseText(d.leasing_contracts, today) }) },
  hs_praise: { cols: VOICE, run: d => ({ text: ha.praiseText(voices(d)) }) },
  hs_voice: { cols: VOICE, run: d => ({ text: ha.voiceText(voiceStats(voices(d))) }) },
  hs_contest: { cols: { gamification_challenges: null, bookings: null }, run: (d, o, today) => { const sales = salesRowsFromBookings(d.bookings); return { text: ha.contestText(d.gamification_challenges.map(c => ({ c, v: challengeView(c, sales, today) }))) } } },
  hs_bonus: { cols: { payroll_records: null }, ownerOnly: true, run: (d, o, today) => { const pre = o.month ? today.slice(0, 7) : today.slice(0, 4); return { text: ha.bonusText(d.payroll_records.filter(r => String(r.month || '') >= (o.month ? pre : `${pre}-01`)), pre, o.month ? 'เดือนนี้' : `ปี ${+pre + 543}`) } } },
  hs_consign: { cols: { consignments: null }, ownerOnly: true, run: (d, o, today) => ({ text: ma.consignText(d.consignments, today, { money: true }) }) },
  hs_dup: { cols: { expense_claims: null, petty_cash: null, expense_approvals: null, cash_flow: null }, ownerOnly: true, run: (d, o, today) => ({ text: ma.dupText({ claims: d.expense_claims, petty: d.petty_cash, approvals: d.expense_approvals, manual: d.cash_flow }, o.prev ? new Date(Date.UTC(+today.slice(0, 4), +today.slice(5, 7) - 2, 1)).toISOString().slice(0, 7) : today.slice(0, 7)) }) },
  hs_partner: { cols: { partner_commissions: null }, ownerOnly: true, run: d => ({ text: ma.partnerText(d.partner_commissions) }) },
  hs_paytype: { cols: { bookings: null }, ownerOnly: true, run: (d, o, today) => ({ text: ma.payTypeText(d.bookings, today.slice(0, 4)) }) },
  hs_province: { cols: { bookings: null }, run: (d, o, today) => ({ text: ma.provinceText(provinceRows(d.bookings, new Date(today + 'T05:00:00Z')), buyerCount(d.bookings)) }) },
  hs_rewards: { cols: { reward_redemptions: null }, run: d => ({ text: ma.rewardText(d.reward_redemptions) }) },
  ...Object.fromEntries(Object.entries(APP).map(([k, [what, page]]) => ['hs_' + k, { cols: {}, ownerOnly: true, run: () => ({ text: `${what} ดูได้ในแอป หน้า "${page}"\nหรือถาม LAMI ในแอปด้วยประโยคเดิมได้เลย` }) }])),
}
export const HOUSE_FIRST = new Set(['hs_buyincome', 'hs_repairdays', 'hs_rep_sold', 'hs_rep_booking', 'hs_rep_boss', 'hs_rep_lead', 'hs_rep_service', 'hs_partsvalue', 'hs_budget'])
/** ข้อความ → คำสั่ง ops ของไลน์ หรือ null */
export function houseLine(q) {
  const r = reportAsk(q)
  if (r) { const { kind, ...spec } = r; return { type: 'ops', kind: 'hs_rep_' + (needsBoss(r) ? 'boss' : r.subject), spec, q } }
  const m = ma.moneyAsk(q) || ha.houseAsk(q)
  if (!m || !HOUSE_OPS['hs_' + m.kind]) return null
  const { kind, ...spec } = m
  return { type: 'ops', kind: 'hs_' + kind, spec, q }
}
