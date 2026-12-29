// (v1.0.3303) โหลดข้อมูลให้ houseAsk.js — ใช้ตัวคำนวณเดียวกับหน้านั้น ๆ ตัวเลขจึงตรงกัน
import { listLive, listDocs, getSalesData, readDoc } from '../core/db.js'
import { companyScopeFilters } from '../core/companyScope.js'
import { getVisibilityScope } from '../core/hierarchy.js'
import { todayBangkok } from './format.js'
import * as ha from './houseAsk.js'
import * as pa from './planAsk.js'

const VISITED = new Set(['arrived', 'done', 'completed'])
const go = (path, label) => ({ path, label })

export async function houseAnswer(m) {
  const f = companyScopeFilters(), today = todayBangkok(), year = today.slice(0, 4)
  if (ha.MANAGER_KINDS.has(m.kind)) {
    const v = await getVisibilityScope().catch(() => null)
    if (!v || !(v.unrestricted || v.companyOnly)) return { text: '🔒 ข้อมูลนี้ดูได้เฉพาะผู้จัดการและเจ้าของ', next: [] }
  }
  if (m.kind === 'budget') {
    const [bb, { loadMoney }, docs] = await Promise.all([import('./budgetBook.js'), import('./moneyLoad.js'), listDocs('budget_planning', [['year', '==', +year], ...f], 'createdAt', 'asc', 1)])
    const v = bb.budgetView(bb.budgetRows(docs[0]), bb.budgetActuals(await loadMoney(['claims', 'petty', 'partners', 'approvals', 'bills', 'payroll', 'manual', 'assets']), +year), 1, 12, +today.slice(5, 7))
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
  if (m.kind === 'svcplan') return { text: pa.svcPlanText(await listLive('maintenance_schedules', [], 'intervalKm', 'asc', 500), m), next: [], go: go('/service/maintenance-schedule', '🔧 เปิดตารางเช็กระยะ') }
  if (m.kind === 'plans') {
    const [{ isManagerRole }, { myName }, rows] = await Promise.all([import('./managerRole.js'), import('./myName.js'), listLive('action_plans', f, 'dueDate', 'asc', 2000)])
    const boss = isManagerRole(), k = x => String(x || '').replace(/\s+/g, ''), me = k(myName(''))
    return { text: pa.plansText(boss ? rows : rows.filter(r => me && k(r.salesName) === me), { today, week: m.week, day: m.today, boss }), next: ['วันนี้ต้องทำอะไรบ้าง'], go: go('/crm/action-plan', '📋 เปิดแผนงานขาย') }
  }
  if (m.kind === 'leftlogin') {
    const [{ leftButActive }, staff, users] = await Promise.all([import('./leftActive.js'), listLive('staff', f, 'createdAt', 'desc', 1000), listLive('users', [], 'createdAt', 'desc', 500)])
    return { text: pa.leftText(leftButActive(staff, users)), next: [], go: go('/settings/users-manage', '👥 เปิดหน้าผู้ใช้') }
  }
  if (m.kind === 'noconsent') {
    const [{ consentBook }, cs, reg] = await Promise.all([import('./pdpaBook.js'), listLive('customers', f, 'createdAt', 'desc', 10000), listLive('pdpa_consents', f, 'updatedAt', 'desc', 5000).catch(() => [])])
    return { text: pa.consentText(consentBook(cs, reg).rows), next: [], go: go('/quality/pdpa', '🛡 เปิดหน้า PDPA') }
  }
  if (['buyincome', 'closedays', 'longown'].includes(m.kind)) {
    const [bk, { mineRows }] = await Promise.all([import('./buyAsk.js'), import('./sellerView.js')])
    const [bs, cs] = await Promise.all([mineRows(listLive('bookings', f, 'createdAt', 'desc', 10000), 'salesName'), m.kind === 'longown' ? [] : mineRows(listLive('customers', f, 'createdAt', 'desc', 10000), 'assignedTo')])
    if (m.kind === 'longown') return { text: bk.longOwnText(bs, m.years, today), next: ['ลูกค้าเก่าคนไหนควรโทรหา'], go: go('/crm/churn', '🤝 เปิดลูกค้าที่ควรดูแล') }
    return { text: m.kind === 'buyincome' ? bk.buyIncomeText(cs, bs, m.car) : bk.closeDaysText(cs, bs, today), next: ['ลูกค้ามาจากช่องทางไหนมากสุด'], go: m.kind === 'buyincome' ? go('/analytics/customers', '👥 เปิดรู้จักลูกค้า') : go('/analytics/funnel', '🔽 เปิดเส้นทางการขาย') }
  }
  if (m.kind === 'repairdays') return { text: (await import('./buyAsk.js')).repairDaysText(await listLive('job_cards', f, 'createdAt', 'desc', 5000), today), next: ['ผลงานช่างเดือนนี้'], go: go('/service/tech-kpi', '🛠 เปิดผลงานช่าง') }
  if (m.kind === 'wht') return { text: (await import('./buyAsk.js')).whtText(await listLive('withholding_tax_certs', f, 'paymentDate', 'desc', 3000), m, today), next: ['ต้องยื่นภาษีอะไรบ้าง'], go: go('/finance/tax', '🧾 เปิดหน้าภาษี') }
  if (m.kind === 'openwork') return { text: (await import('./buyAsk.js')).openWorkText(await listLive('tasks', f, 'dueDate', 'asc', 3000), today), next: [], go: go('/tasks', '📋 เปิดหน้างาน') }
  if (m.kind === 'bays') { const [bk, a, b] = await Promise.all([import('./buyAsk.js'), listLive('service_bays', [], 'id', 'asc', 200).catch(() => []), listLive('job_cards', f, 'createdAt', 'desc', 3000)]); return { text: bk.baysText(a, b), next: ['งานซ่อมที่ค้างอยู่'], go: go('/service/bay', '🔧 เปิดช่องซ่อม') } }
  if (m.kind === 'partsbuy') { const [{ monthBangkok }, bk, a, b] = await Promise.all([import('./format.js'), import('./buyAsk.js'), listLive('parts_orders', [], 'createdDate', 'desc', 3000), listLive('purchase_orders', f, 'requestDate', 'desc', 3000).catch(() => [])]); return { text: bk.partsBuyText(a, b, monthBangkok(m.prev ? -1 : 0), m.prev ? 'เดือนก่อน' : 'เดือนนี้'), next: ['อะไหล่ตัวไหนใกล้หมด'], go: go('/service/parts-order', '🛒 เปิดใบสั่งอะไหล่') } }
  // (v1.0.3320) รถจากเลขตัวถัง · คิวรอรถ · แบตที่ควรดู
  if (m.kind === 'rival') { const [ca, vd] = await Promise.all([import('./carAsk.js'), import('../data/vehicleDatabase.js')]); return { text: ca.rivalText(m.car, vd.getVehicles()), next: [`ผ่อน ${m.car} เดือนละเท่าไหร่`], go: go('/training/competitor', '🥊 เปิดเทียบคู่แข่ง') } }
  if (m.kind === 'acctop') { const [ca, { monthBangkok }] = await Promise.all([import('./carAsk.js'), import('./format.js')]); return { text: ca.accTopText(await listLive('accessory_sales', f, 'createdAt', 'desc', 3000), monthBangkok(m.prev ? -1 : 0), m.prev ? 'เดือนที่แล้ว' : 'เดือนนี้', m.item), next: ['ใครขายเก่งสุดเดือนนี้'], go: go('/dms/accessories', '🛍 เปิดร้านของแต่ง') } }
  if (['carvin', 'waitcar', 'battery', 'pushcar'].includes(m.kind)) {
    const ca = await import('./carAsk.js'), cars = m.kind === 'battery' ? [] : await listLive('vehicles', f, 'arrivedAt', 'desc', 3000)
    if (m.kind === 'carvin') return { text: ca.carVinText(cars, m.vin), next: [`เลขตัวถัง ${m.vin} ของใคร`], go: go('/dms/vin-lookup', '🔎 ค้นรถ') }
    if (m.kind === 'pushcar') return { text: ca.pushCarText(cars, await listLive('bookings', f, 'createdAt', 'desc', 5000), today), next: ['รถค้างสต็อกนานมีคันไหน', 'โปรเดือนนี้มีอะไรบ้าง'], go: go('/dms/aging', '⏳ เปิดรถค้างสต็อก') }
    if (m.kind === 'waitcar') return { text: ca.waitCarText(await listLive('vehicle_reservations', [], 'created', 'desc', 1000), cars, today), next: ['ต้องสั่งรถรุ่นไหนเพิ่ม'], go: go('/dms/reservation', '📋 เปิดคิวรถ') }
    const [a, b] = await Promise.all([listLive('ev_battery_checks', [], 'checkDate', 'desc', 3000), listLive('ev_battery_vehicles', [], 'plate', 'asc', 1000).catch(() => [])])
    return { text: ca.batteryText(a, b, today), next: [], go: go('/service/ev-battery', '🔋 เปิดสุขภาพแบต') }
  }
  if (['clash', 'ottop', 'webreview', 'posts', 'jobsdone', 'docsn'].includes(m.kind)) {
    const da = await import('./dayAsk.js')
    if (m.kind === 'clash') {
      const { mineRows } = await import('./sellerView.js'), [a, t] = await Promise.all([mineRows(listLive('appointments', f, 'date', 'desc', 2000), 'salesperson'), mineRows(listLive('test_drives', f, 'date', 'desc', 2000), 'staff')])
      return { text: da.clashText(da.clashes(a, t, today)), next: ['พรุ่งนี้มีนัดใครบ้าง'], go: go('/calendar', '📅 เปิดปฏิทิน') }
    }
    if (m.kind === 'ottop') { const { monthBangkok } = await import('./format.js'), ym = monthBangkok(m.prev ? -1 : 0); return { text: da.otTopText(await listLive('overtime_records', [], 'date', 'desc', 3000), ym, m.prev ? 'เดือนก่อน' : 'เดือนนี้'), next: [], go: go('/hr/overtime', '🕘 เปิดหน้าโอที') } }
    if (m.kind === 'webreview') return { text: da.webReviewText(await listLive('marketing_reviews', [], 'createdAt', 'desc', 2000)), next: ['ความพอใจได้กี่คะแนน'], go: go('/marketing/reviews', '⭐ เปิดหน้ารีวิว') }
    if (m.kind === 'posts') return { text: da.postsText(await listLive('content_calendar', [], 'publishDate', 'desc', 1000), today), next: [], go: go('/marketing/content', '🗓 เปิดปฏิทินโพสต์') }
    if (m.kind === 'docsn') { const { monthBangkok } = await import('./format.js'); return { text: da.docsNText(await listLive('invoices', f, 'date', 'desc', 3000), m.one ? today : monthBangkok(m.prev ? -1 : 0), m.one ? 'วันนี้' : m.prev ? 'เดือนก่อน' : 'เดือนนี้'), next: ['ลูกหนี้ค้างเท่าไหร่'], go: go('/finance/invoice', '🧾 เปิดเอกสารการเงิน') } }
    const d = m.prev ? new Date(Date.parse(today + 'T00:00:00Z') - 864e5).toISOString().slice(0, 10) : today
    return { text: da.jobsDoneText(await listLive('job_cards', f, 'createdAt', 'desc', 3000), d, m.prev ? 'เมื่อวาน' : 'วันนี้'), next: ['รถค้างในศูนย์'], go: go('/service/jobs', '🔧 เปิดงานซ่อม') }
  }
  if (m.kind === 'pricey') return { text: pa.priceyText(await listLive('vehicles', f, 'arrivedAt', 'desc', 3000), m.low), next: [m.low ? 'รถคันไหนแพงสุดในสต็อก' : 'รถคันไหนถูกสุดในสต็อก'], go: go('/dms/stock', '📦 เปิดสต็อก') }
  if (m.kind === 'cpdue') return { text: pa.checksText(await listLive('compliance_checklist', f, 'nextCheck', 'asc', 500), today), next: [], go: go('/quality/compliance', '✅ เปิดรายการตรวจ') }
  if (m.kind === 'reportok') return { text: pa.reportOkText(await readDoc('system_integrations', 'report_status')), next: [], go: go('/settings/daily-report', '📨 เปิดหน้ารายงาน') }
  if (m.kind === 'accexp') return { text: pa.accountExpText(await listLive('users', [], 'createdAt', 'desc', 500), today), next: [], go: go('/settings/users-manage', '👥 เปิดหน้าผู้ใช้') }
  if (m.kind === 'welfare') return { text: pa.welfareText(await listLive('welfare_items', [], 'name', 'asc', 200)), next: ['วันลาเหลือกี่วัน'], go: go('/hr/welfare', '🏥 เปิดสวัสดิการ') }
  if (m.kind === 'svcnext') return { text: pa.nextServiceText(await listLive('service_reminders', [], 'dueDate', 'desc', 5000), m.who, today), next: [], go: go('/service/reminders', '🔔 เปิดเตือนเข้าศูนย์') }
  if (m.kind === 'tasksof') return { text: pa.tasksOfText(await listLive('tasks', f, 'dueDate', 'asc', 3000), m.who, today), next: [], go: go('/tasks', '📋 เปิดหน้างาน') }
  if (m.kind === 'revisit') {
    const [{ isManagerRole }, { myName }, { isCancelled }, { ymdBangkok }, walks, appts, books] = await Promise.all([import('./managerRole.js'), import('./myName.js'), import('./bookingStatus.js'), import('./format.js'), listLive('walk_ins', [], 'visitTime', 'desc', 3000), listLive('appointments', f, 'date', 'desc', 3000).catch(() => []), listLive('bookings', f, 'createdAt', 'desc', 5000)])
    const boss = isManagerRole(), k = x => String(x || '').replace(/\s+/g, ''), me = k(myName(''))
    const visits = [...walks.map(w => ({ name: w.name, phone: w.phone, at: ymdBangkok(w.visitTime), staff: w.staff })), ...appts.filter(a => VISITED.has(a.status)).map(a => ({ name: a.custName || a.customerName || a.name, phone: a.phone, at: a.date, staff: a.salesperson || a.salesName || a.staff }))].filter(v => boss || (me && k(v.staff) === me))
    return { text: pa.revisitText(visits, new Set(books.filter(b => !isCancelled(b)).map(b => String(b.phone || '').replace(/\D/g, '').slice(-9))), { boss }), next: ['ลูกค้า hot ที่ยังไม่จอง'], go: go('/crm/walkin', '🚶 เปิดลูกค้าเดินเข้า') }
  }
  if (m.kind === 'nophoto') {
    const [{ photoRows }, cars, docs] = await Promise.all([import('./carPhotos.js'), listLive('vehicles', f, 'arrivedAt', 'desc', 3000), listLive('car_photos', [], 'lastShoot', 'desc', 3000).catch(() => [])])
    const ready = cars.filter(c => (c.status || 'available') === 'available'), ids = new Set(ready.map(c => c.id))
    return { text: pa.photoText(photoRows(cars, docs).filter(r => ids.has(r.vehicleId))), next: [], go: go('/dms/photos', '📷 เปิดหน้ารูปรถ') }
  }
  if (m.kind === 'untrained') {
    const [cb, courses, staff] = await Promise.all([import('./courseBook.js'), listLive('training_courses', [], 'startDate', 'desc', 1000), listLive('staff', f, 'firstName', 'asc', 1000)])
    return { text: pa.untrainedText(staff.filter(x => !['inactive', 'resigned'].includes(x.status)).map(cb.staffName).filter(Boolean), cb.byPerson(courses, today)), next: [], go: go('/training/courses', '🎓 เปิดหลักสูตรอบรม') }
  }
  if (m.kind === 'branch') {
    const { monthBangkok } = await import('./format.js'), ym = monthBangkok(m.prev ? -1 : 0)
    const [bs, cos] = await Promise.all([getSalesData(), listLive('org_companies', [], 'name', 'asc', 50)])
    return { text: pa.branchText(bs.filter(r => r.delivered !== false && String(r.soldDate || '').startsWith(ym)), cos, m.prev ? 'เดือนก่อน' : 'เดือนนี้'), next: ['ยอดเดือนนี้เป็นไง'], go: go('/crm', '📊 เปิดภาพรวมการขาย') }
  }
  // ตัวชี้วัด: ชุดข้อมูลเดียวกับหน้า /analytics/kpi
  const [ck, { listVoices }, { loadDebts }, { loadSalesBudget }] = await Promise.all([import('./companyKpi.js'), import('./voiceLoad.js'), import('./debtLoad.js'), import('./salesBudget.js')])
  const safe = p => p.catch(() => []), p = ck.kpiPeriods(today)[0]
  const [sales, bookings, customers, jobs, voices, attendance, debts, own, budget] = await Promise.all([safe(getSalesData()), safe(listLive('bookings', f, 'createdAt', 'desc', 5000)), safe(listLive('customers', f, 'createdAt', 'desc', 5000)), safe(listLive('job_cards', f, 'createdAt', 'desc', 5000)), safe(listVoices()), safe(listLive('attendance', [], 'date', 'desc', 5000)), safe(loadDebts()), readDoc('service_settings', 'kpi').catch(() => null), loadSalesBudget(+year)])
  const act = ck.kpiActuals({ sales, bookings, customers, jobs, voices, attendance, debts }, p, today)
  return { text: ha.kpiAskText(ck.ALL_KPIS.map(k => ({ label: k.label || k.name, text: ck.kpiText(k, act[k.key]), score: ck.kpiScore(k, act[k.key], ck.kpiTarget(k, p, { budget, own: own || {} }, today)) })), p.label), next: [], go: go('/analytics/kpi', '🎯 เปิดตัวชี้วัด') }
}
