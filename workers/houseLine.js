// (v1.0.3318) คำถามเรื่องในร้านที่ LAMI ตอบได้ ให้ไลน์ตอบด้วยข้อความเดียวกัน (houseAsk + moneyAsk)
import * as ha from '../src/utils/houseAsk.js'
import * as ma from '../src/utils/moneyAsk.js'
import { mergePartners, partnerStats } from '../src/utils/partnerBook.js'
import { voiceRows, voiceStats } from '../src/utils/voiceRows.js'
import { challengeView } from '../src/utils/challenge.js'
import { provinceRows, buyerCount } from '../src/utils/provinceBook.js'
import { salesRowsFromBookings } from '../src/utils/salesRows.js'

const VOICE = { csat: null, customer_reviews: null, marketing_reviews: null, customer_feedback: null, feedback_responses: null }
const voices = d => voiceRows({ csat: d.csat, reviews: d.customer_reviews, mkReviews: d.marketing_reviews, feedback: d.customer_feedback, responses: d.feedback_responses })
// ตัวเลขที่ต้องรวมข้อมูลเกือบทั้งร้าน คำนวณในแอปเท่านั้น จึงบอกหน้าแทนการเดา
const APP = { budget: ['🧮 งบกับที่ใช้จริง', 'งบประมาณ'], kpi: ['🎯 ตัวชี้วัดเทียบเป้า', 'ตัวชี้วัดของร้าน'], cash: ['💸 เงินเข้าออกและยอดคงเหลือ', 'กระแสเงินสด'], close: ['📅 สถานะปิดงบ', 'ปิดงบรายเดือน'] }

export const HOUSE_OPS = {
  hs_partsvalue: { cols: { parts: null }, ownerOnly: true, run: d => ({ text: ha.partsValueText(d.parts) }) },
  hs_partnertop: { cols: { b2b_partners: null, b2b_corporate_partners: null, partner_commissions: null }, ownerOnly: true, run: d => ({ text: ha.partnerTopText(mergePartners(d.b2b_partners, d.b2b_corporate_partners).map(p => ({ name: p.name, ...partnerStats(p, d.partner_commissions) }))) }) },
  hs_loaner: { cols: { loaner_cars: null, loaner_loans: null }, run: (d, o, today) => ({ text: ha.loanerText(d.loaner_cars, d.loaner_loans, today) }) },
  hs_lease: { cols: { leasing_contracts: null }, ownerOnly: true, run: (d, o, today) => ({ text: ha.leaseText(d.leasing_contracts, today) }) },
  hs_praise: { cols: VOICE, run: d => ({ text: ha.praiseText(voices(d)) }) },
  hs_voice: { cols: VOICE, run: d => ({ text: ha.voiceText(voiceStats(voices(d))) }) },
  hs_contest: { cols: { gamification_challenges: null, bookings: null }, run: (d, o, today) => { const sales = salesRowsFromBookings(d.bookings); return { text: ha.contestText(d.gamification_challenges.map(c => ({ c, v: challengeView(c, sales, today) }))) } } },
  hs_bonus: { cols: { payroll_records: null }, ownerOnly: true, run: (d, o, today) => { const pre = o.month ? today.slice(0, 7) : today.slice(0, 4); return { text: ha.bonusText(d.payroll_records.filter(r => String(r.month || '') >= (o.month ? pre : `${pre}-01`)), pre, o.month ? 'เดือนนี้' : `ปี ${+pre + 543}`) } } },
  hs_consign: { cols: { consignments: null }, ownerOnly: true, run: (d, o, today) => ({ text: ma.consignText(d.consignments, today, { money: true }) }) },
  hs_partner: { cols: { partner_commissions: null }, ownerOnly: true, run: d => ({ text: ma.partnerText(d.partner_commissions) }) },
  hs_paytype: { cols: { bookings: null }, ownerOnly: true, run: (d, o, today) => ({ text: ma.payTypeText(d.bookings, today.slice(0, 4)) }) },
  hs_province: { cols: { bookings: null }, run: (d, o, today) => ({ text: ma.provinceText(provinceRows(d.bookings, new Date(today + 'T05:00:00Z')), buyerCount(d.bookings)) }) },
  hs_rewards: { cols: { reward_redemptions: null }, run: d => ({ text: ma.rewardText(d.reward_redemptions) }) },
  ...Object.fromEntries(Object.entries(APP).map(([k, [what, page]]) => ['hs_' + k, { cols: {}, ownerOnly: true, run: () => ({ text: `${what} ดูได้ในแอป หน้า "${page}"\nหรือถาม LAMI ในแอปด้วยประโยคเดิมได้เลย` }) }])),
}
export const HOUSE_FIRST = new Set(['hs_partsvalue', 'hs_budget'])
/** ข้อความ → คำสั่ง ops ของไลน์ หรือ null */
export function houseLine(q) {
  const m = ma.moneyAsk(q) || ha.houseAsk(q)
  if (!m || !HOUSE_OPS['hs_' + m.kind]) return null
  const { kind, ...spec } = m
  return { type: 'ops', kind: 'hs_' + kind, spec, q }
}
