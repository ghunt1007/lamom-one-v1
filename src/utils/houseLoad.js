// (v1.0.3303) โหลดข้อมูลให้ houseAsk.js — ใช้ตัวคำนวณเดียวกับหน้านั้น ๆ ตัวเลขจึงตรงกัน
import { listLive, listDocs, getSalesData, readDoc } from '../core/db.js'
import { companyScopeFilters } from '../core/companyScope.js'
import { getVisibilityScope } from '../core/hierarchy.js'
import { todayBangkok } from './format.js'
import * as ha from './houseAsk.js'

const go = (path, label) => ({ path, label })

export async function houseAnswer(m) {
  const f = companyScopeFilters(), today = todayBangkok(), year = today.slice(0, 4)
  if (ha.MANAGER_KINDS.has(m.kind)) {
    const v = await getVisibilityScope().catch(() => null)
    if (!v || !(v.unrestricted || v.companyOnly)) return { text: '🔒 ข้อมูลนี้ดูได้เฉพาะผู้จัดการและเจ้าของ', next: [] }
  }
  if (m.kind === 'budget') {
    const [bb, { loadMoney }, docs] = await Promise.all([import('./budgetBook.js'), import('./moneyLoad.js'), listDocs('budget_planning', [['year', '==', +year], ...f], 'createdAt', 'asc', 1)])
    const v = bb.budgetView(bb.budgetRows(docs[0]), bb.budgetActuals(await loadMoney(['claims', 'petty', 'partners', 'approvals', 'bills', 'payroll', 'manual']), +year), 1, 12, +today.slice(5, 7))
    return { text: bb.budgetText(v, +year), next: ['ค่าใช้จ่ายเดือนนี้เท่าไหร่'], go: go('/finance/budget', '🧮 เปิดงบประมาณ') }
  }
  if (m.kind === 'partsvalue') return { text: ha.partsValueText(await listLive('parts', f, 'name', 'asc', 2000)), next: ['อะไหล่ตัวไหนใกล้หมด'], go: go('/service/parts', '📦 เปิดคลังอะไหล่') }
  if (m.kind === 'partnertop') {
    const [pb, a, b, fees] = await Promise.all([import('./partnerBook.js'), listLive('b2b_partners', [], 'name', 'asc', 1000), listLive('b2b_corporate_partners', [], 'name', 'asc', 1000).catch(() => []), listLive('partner_commissions', [], 'date', 'desc', 1000).catch(() => [])])
    return { text: ha.partnerTopText(pb.mergePartners(a, b).map(p => ({ name: p.name, ...pb.partnerStats(p, fees) }))), next: ['ค่าแนะนำพาร์ทเนอร์ค้างจ่ายเท่าไหร่'], go: go('/b2b/partners', '🤝 เปิดพาร์ทเนอร์') }
  }
  if (m.kind === 'loaner') {
    const [cars, loans] = await Promise.all([listLive('loaner_cars', [], 'plate', 'asc', 200), listLive('loaner_loans', [], 'loanDate', 'desc', 500)])
    return { text: ha.loanerText(cars, loans, today), next: [], go: go('/service/loaner', '🚙 เปิดรถสำรอง') }
  }
  if (m.kind === 'lease') return { text: ha.leaseText(await listLive('leasing_contracts', [], 'startDate', 'desc', 500), today), next: [], go: go('/b2b/leasing', '🚘 เปิดสัญญาเช่ารถ') }
  if (m.kind === 'voice' || m.kind === 'praise') {
    const [{ listVoices }, { voiceStats }] = await Promise.all([import('./voiceLoad.js'), import('./voiceRows.js')]), rows = await listVoices()
    return { text: m.kind === 'praise' ? ha.praiseText(rows) : ha.voiceText(voiceStats(rows)), next: m.kind === 'praise' ? ['ความพอใจได้กี่คะแนน'] : ['ลูกค้าชมอะไรเราบ้าง'], go: go('/crm/csat', '⭐ เปิดความพึงพอใจลูกค้า') }
  }
  if (m.kind === 'contest') {
    const [{ challengeView }, cs, sales] = await Promise.all([import('./challenge.js'), listLive('gamification_challenges', [], 'createdAt', 'desc', 200), getSalesData()])
    return { text: ha.contestText(cs.map(c => ({ c, v: challengeView(c, sales, today) }))), next: [], go: go('/gamification/challenges', '🏁 เปิดการแข่งขัน') }
  }
  if (m.kind === 'bonus') {
    const prefix = m.month ? today.slice(0, 7) : year
    return { text: ha.bonusText(await listDocs('payroll_records', [['month', '>=', m.month ? prefix : `${year}-01`]], 'month', 'desc', 3000), prefix, m.month ? 'เดือนนี้' : `ปี ${+year + 543}`), next: [], go: go('/finance/payroll', '💵 เปิดเงินเดือน') }
  }
  // ตัวชี้วัด: ชุดข้อมูลเดียวกับหน้า /analytics/kpi
  const [ck, { listVoices }, { loadDebts }, { loadSalesBudget }] = await Promise.all([import('./companyKpi.js'), import('./voiceLoad.js'), import('./debtLoad.js'), import('./salesBudget.js')])
  const safe = p => p.catch(() => []), p = ck.kpiPeriods(today)[0]
  const [sales, bookings, customers, jobs, voices, attendance, debts, own, budget] = await Promise.all([safe(getSalesData()), safe(listLive('bookings', f, 'createdAt', 'desc', 5000)), safe(listLive('customers', f, 'createdAt', 'desc', 5000)), safe(listLive('job_cards', f, 'createdAt', 'desc', 5000)), safe(listVoices()), safe(listLive('attendance', [], 'date', 'desc', 5000)), safe(loadDebts()), readDoc('service_settings', 'kpi').catch(() => null), loadSalesBudget(+year)])
  const act = ck.kpiActuals({ sales, bookings, customers, jobs, voices, attendance, debts }, p, today)
  return { text: ha.kpiAskText(ck.ALL_KPIS.map(k => ({ label: k.label || k.name, text: ck.kpiText(k, act[k.key]), score: ck.kpiScore(k, act[k.key], ck.kpiTarget(k, p, { budget, own: own || {} }, today)) })), p.label), next: [], go: go('/analytics/kpi', '🎯 เปิดตัวชี้วัด') }
}
