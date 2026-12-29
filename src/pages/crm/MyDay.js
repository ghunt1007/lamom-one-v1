import { leaveBalance } from '../../utils/leavePolicy.js'
import { loadLeavePolicy } from '../../utils/leaveForm.js'
import { tdReplyBadge, apptAsTd, quoteAskNeed } from '../../utils/tdShare.js'
import { collectText } from '../../utils/saleDoc.js'
import { quickResultsHtml, bindQuickResults } from '../../utils/quickResults.js'
import { carOf, colorLabel } from '../../utils/carLabel.js'
// งานของฉันวันนี้ — Route: /crm/my-day
// เปิดมาเจอทันทีว่าวันนี้ต้องโทรใคร/ทำอะไร (เกณฑ์เดียวกับข้อความเตือน 9 โมงเช้า ดู utils/myDay.js) และกดทำได้จากหน้านี้เลย
// เซลส์เห็นเฉพาะงานตัวเอง/ลูกทีม (getVisibilityScope) — เจ้าของ/ผู้จัดการเลือกดูรายคนได้
import { listAllDocs, listDocs, listLive, updateDocData, readDoc } from '../../core/db.js'
import { companyScopeFilters, myEffectiveCompanyId } from '../../core/companyScope.js'
import { getVisibilityScope, scopeIncludesRecord, normName } from '../../core/hierarchy.js'
import { showToast, getState } from '../../core/store.js'
import { formatDate, formatDateTime, formatCurrency, todayBangkok, hm } from '../../utils/format.js'
import { festiveGreeting } from '../../utils/festiveGreeting.js'
import { openModal } from '../../utils/modal.js'
import { navigate } from '../../core/router.js'
import { viewedQuotesToChase, SHARE_REPLIES, viewedFollowText } from '../../utils/quoteShare.js'
import { canPickDelivery, deliveryConfirmText } from '../../utils/bookingShare.js'
import { commandRows, DEPTS, deptsFor, mySentHandoffs, lastHandoffFor } from '../../utils/commandCenter.js'
import { ackHandoff } from '../../utils/handoffModal.js'
import { askDeliveryIncome } from '../../utils/deliveryIncome.js'
import { QUICK_SOURCES } from '../../utils/quickLead.js'
import { SALES_TARGETS_COLLECTION, targetFor, goalProgress } from '../../utils/salesTargets.js'
import { DELIVERED_STATUSES } from '../../utils/deliveryIncome.js'
import { staffChoices, findStaffCompany, assignCustomer } from '../../utils/leadAssign.js'
import { bangkokDate, buildMyDay, spokenBriefing, topPriorities, teamToday, leadWait, STALE_LEAD_DAYS, STUCK_BOOKING_DAYS, UPCOMING_DELIVERY_DAYS, FINANCE_WAIT_DAYS } from '../../utils/myDay.js'
import { followupWindowFilters } from '../../utils/customerFollowups.js'
import { openAddFollowup, offerNextFollowup } from '../../utils/addFollowupModal.js'
import { touchCustomerContact, logLineSent } from '../../utils/customerContact.js'
import { armCallLog } from '../../utils/callLogger.js'
import { lineNameKey } from '../../utils/lineRegistration.js'
import { buildBatchNudgePrompt, parseBatchNudgeReply } from '../../utils/salesAi.js'
import { revisitMessage } from '../../utils/bookingNotify.js'
import { classifyLostReason } from '../../utils/lostReason.js'
import { openReplan, bookingTotal } from '../../utils/replanModal.js'
import { copyText } from '../../utils/copyText.js'
import { canPushLine, pushLineToCustomer, lineSendBtnHtml } from '../../utils/customerLinePush.js'
import { escHtml } from '../../utils/escape.js'
import { deliveryForecast } from '../../utils/deliveryForecast.js'
import { incomeForecast, incomeForecastNote } from '../../utils/incomeForecast.js'
import { openQuickDatePop, QUICK_DAYS } from '../../utils/quickDatePop.js'
import { normalizeProgram, nextMonthGap, monthLabelTh, programEarnings, myBonusProgress } from '../../utils/salesPrograms.js'
import { isManagerRole } from '../../utils/managerRole.js'
import { campaignLeads, campaignMessage } from '../../utils/campaignLeads.js'
import { modelMatches } from '../../utils/salesAi.js'
import { getVehicles } from '../../data/vehicleDatabase.js'
import { quoteFollowItems, tdNeedQuote, hotNeedQuote, hasRecentQuote, rivalNeedQuote } from '../../utils/quoteQuestions.js'
import { approvedNoQuote } from '../../utils/quoteLineCmd.js'
import { matchReadyCars } from '../../utils/orderNeeds.js'
import { newArrivalLeadRows, newArrivalMessage } from '../../utils/stockLeads.js'
import { docWorkRows } from '../../utils/docWork.js'
import { finDocsPending, finDocsReady, finDocsMissingText, pickFinApp, finApprovedNoBooking, finApprovedText, quoteNeedsFinApp, quoteFinPrefill, finRejectedOpen, aiDocsReadyNoApp } from '../../utils/finDocList.js'
import { tradeInsWaiting, payoffExpiring, payoffLeftText } from '../../utils/tradeInQuote.js'
import { myRecentRequests, waitLabel } from '../../utils/approvals.js'
import { speedImpact } from '../../utils/speedImpact.js'
import { cancelRisk } from '../../utils/cancelRisk.js'
import { stripTitle } from '../../../workers/greetName.js'
import { buildCallQueue, openCallQueue } from '../../utils/callQueue.js'
import { callStats, callStatsLine, isMyLog, getCallGoal, setCallGoal, callGoalProgress, CALL_GOAL_OPTIONS } from '../../utils/callStats.js'
import { myName } from '../../utils/myName.js'
import { promoRisk, promoRiskWhy } from '../../utils/promoRisk.js'
import { risingQuotes } from '../../utils/priceNext.js'
import { serviceVisitsForSales, serviceVisitTip } from '../../utils/serviceVisitSales.js'
import { canReopenDoc } from '../../utils/docReader.js'
import { syncHomeWidget } from '../../core/homeWidget.js'

const NUDGE_MAX = 8
const SECTION_PREVIEW = 5
// ชื่อสั้นบนแถบกระโดดไปหมวด (ตาม icon ของหมวด)
const JUMP_LABEL = { '✅': 'ไฟแนนซ์ผ่าน', '🔁': 'ไฟแนนซ์ไม่ผ่าน', '🗂': 'เอกสารไฟแนนซ์', '🚘': 'รถเทิร์น', '🔑': 'ได้รถแล้ว', '📞': 'นัดติดตาม', '🚙': 'ลองขับ', '🏬': 'นัดโชว์รูม', '🧲': 'Lead ใหม่', '🔴': 'Hot', '⏰': 'ไม่ได้ตาม', '🔄': 'ติดต่อใหม่', '📆': 'ยังไม่นัดส่ง', '🚗': 'ส่งมอบ', '🏦': 'ไฟแนนซ์', '💰': 'กรอกรายได้', '⏳': 'ใบจองค้าง', '🎁': 'โปรใกล้หมด', '💬': 'LINE รอตอบ', '📄': 'ใบเสนอราคา', '🆕': 'รถเข้าใหม่', '📝': 'บันทึกผลลองขับ', '🔥': 'Hot ไม่มีใบเสนอ', '🏪': 'มาแล้วไม่มีใบเสนอ', '🎂': 'วันเกิด', '📥': 'เอกสารรอบันทึก' }

const UNASSIGNED = '(ยังไม่มีผู้ดูแล)'

const SOURCE_LABEL = Object.fromEntries(QUICK_SOURCES)
const tel = p => String(p || '').replace(/[^\d+]/g, '')

export default async function MyDayPage(container) {
  const myGen = container.__routerGen
  const me = getState('user') || {}
  let data = { customers: [], followups: [], bookings: [] }
  let seller = 'all'
  let targets = {}
  let lineRegistered = true
  let staff = []
  let programs = []
  let events = []
  let quotes = []
  let unsavedDocs = [] // (v1.0.2659) เอกสารที่ฉันโยนให้ AI อ่านแล้วยังไม่บันทึก
  let aiReadyPre = new Map()
  let bookDocs = [], bookWork = []
  let aiCustDocs = [] // (v1.0.2707) เอกสารลูกค้าที่ AI อ่านเข้าแฟ้มแล้ว → ครบแต่ยังไม่มีใบยื่นไฟแนนซ์
  let rivalDocs = [] // (v1.0.2521) ใบเสนอราคาคู่แข่งที่โยนให้ AI อ่าน
  let svcAppts = [] // (v1.0.3329) นัดเข้าศูนย์ → ลูกค้าที่เราขายมาศูนย์วันนี้/พรุ่งนี้
  let tradeIns = [] // (v1.0.2114) รถเทิร์นที่ยังไม่ได้ให้ราคา
  let finApps = [] // (v1.0.2088) ใบยื่นไฟแนนซ์ — หาเอกสารที่ลูกค้ายังไม่ส่ง
  let speedHint = ''
  let myReqData = {}
  let myLeavePolicy
  let myStaffRec = null // (v1.0.3081) ประวัติพนักงานของฉัน (ผูก uid) — ใช้บอกพักร้อนที่เหลือช่วงท้ายปี
  let readyCars = null // (v1.0.1242) รถว่างในสต็อก — จับคู่กับลูกค้าที่จองรอ

  container.innerHTML = `<div class="page-content"><div class="empty-state"><div class="empty-icon">⏳</div><div class="empty-title">กำลังโหลด...</div></div></div>`
  const scope = await getVisibilityScope()
  const canPick = !!(scope.unrestricted || scope.companyOnly || scope.hasSubordinates)

  let callsToday = new Map()
  let myCalls = [] // (v1.0.2199) บันทึกโทรของฉันวันนี้
  async function load() {
    const f = companyScopeFilters()
    // (v1.0.2326) ยิงทุกคำขอพร้อมกันตั้งแต่ต้น (เดิมรอทีละอันต่อกันกว่า 10 รอบ — เน็ตมือถือช้าแล้วเปิดหน้านี้นานมาก)
    // แต่ละอันยังพลาดแยกกันได้เหมือนเดิม: got() โยน error ของอันนั้นให้ try/catch เดิมของมันจัดการ
    const P = {
      logs: listDocs('comm_logs', f, 'createdAt', 'desc', 800).then(v => ({ v }), e => ({ e })),
      targets: readDoc(SALES_TARGETS_COLLECTION, todayBangkok().slice(0, 7)).then(v => ({ v }), e => ({ e })),
      programs: listDocs('sales_programs', [], 'dateFrom', 'desc', 1000).then(v => ({ v }), e => ({ e })),
      events: listDocs('marketing_events', [], 'startDate', 'desc', 100).then(v => ({ v }), e => ({ e })),
      quotes: listDocs('quotations', f, 'createdDate', 'desc', 500).then(v => ({ v }), e => ({ e })),
      rivals: listDocs('ai_documents', [...companyScopeFilters(), ['category', '==', 'rival_quote']], 'createdAt', 'desc', 300).then(v => ({ v }), e => ({ e })),
      unsaved: listDocs('ai_documents', [...companyScopeFilters(), ['status', '==', 'read']], 'createdAt', 'desc', 100).then(v => ({ v }), e => ({ e })),
      // (v1.0.2991) สลิป/ผลไฟแนนซ์ที่โยนไว้ก่อนมีใบจอง
      bookdocs: Promise.all(['payment_slip', 'finance_result'].map(k => listDocs('ai_documents', [...companyScopeFilters(), ['category', '==', k]], 'createdAt', 'desc', 200))).then(v => ({ v: v.flat() }), e => ({ e })),
      custdocs: listDocs('ai_documents', [...companyScopeFilters(), ['category', '==', 'customer_doc']], 'createdAt', 'desc', 400).then(v => ({ v }), e => ({ e })),
      cars: listDocs('vehicles', f, 'arrivedAt', 'desc', 1000).then(v => ({ v }), e => ({ e })),
      fin: listDocs('finance_applications', f, 'submittedDate', 'desc', 300).then(v => ({ v }), e => ({ e })),
      ti: listLive('trade_ins', f, 'date', 'desc', 300).then(v => ({ v }), e => ({ e })),
      staff: listDocs('staff', companyScopeFilters(), 'firstName', 'asc', 1000).then(v => ({ v }), e => ({ e })),
      regs: listDocs('line_sales_targets', [], 'registeredAt', 'desc', 500).then(v => ({ v }), e => ({ e })),
      svc: listDocs('service_appointments', f, 'date', 'desc', 300).then(v => ({ v }), e => ({ e })),
    }
    const got = async k => { const r = await P[k]; if (r.e) throw r.e; return r.v }
    const [customers, followups, bookings, testDrives, appointments, lineThreads] = await Promise.all([
      listAllDocs('customers', f, 'createdAt', 'desc').catch(() => null),
      listDocs('followups', [...f, ...followupWindowFilters(todayBangkok())], 'dueDate', 'asc', 2000).catch(() => null),
      listAllDocs('bookings', f, 'createdAt', 'desc').catch(() => null),
      listDocs('test_drives', f, 'date', 'desc', 200).catch(() => []),
      listDocs('appointments', f, 'date', 'desc', 200).catch(() => []),
      listDocs('social_threads', [], 'lastAt', 'desc', 200).catch(() => []),
    ])
    // (v1.0.1467) หัวหน้า/เจ้าของ: นับสายที่บันทึกผลวันนี้รายคน (โชว์ในการ์ดทีมวันนี้)
    callsToday = new Map(); myCalls = []
    {
      try {
        const t0 = todayBangkok()
        const logs = await got('logs')
        myCalls = (logs || []).filter(l => l && !l.deleted && l.type === 'call' && bangkokDate(l.createdAt) === t0 && isMyLog(l, me))
        if (canPick) for (const l of logs || []) if (l && !l.deleted && l.type === 'call' && bangkokDate(l.createdAt) === t0) { const k = String(l.createdBy || '').toLowerCase().replace(/\s+/g, ''); if (k) callsToday.set(k, (callsToday.get(k) || 0) + 1) }
      } catch { callsToday = new Map() }
    }
    if (!customers || !followups || !bookings) showToast('โหลดข้อมูลบางส่วนไม่สำเร็จ', 'warning')
    // (v1.0.1452) ตัวเลขจริงของร้าน: ลีดที่โทรภายใน 1 ชม. ปิดได้กี่ % เทียบช้ากว่า 24 ชม. (ข้อมูลไม่พอ = ใช้ข้อความเดิม)
    try { const sp = speedImpact(customers || []); speedHint = sp && sp.fast.rate > sp.slow.rate ? `โทรภายใน 1 ชม. ปิดได้ ${Math.round(sp.fast.rate * 100)}% · ช้ากว่า 24 ชม. ${Math.round(sp.slow.rate * 100)}% (ข้อมูลร้าน)` : '' } catch { speedHint = '' }
    data = { customers: customers || [], followups: followups || [], bookings: bookings || [], testDrives: testDrives || [], appointments: appointments || [], lineThreads: lineThreads || [] }
    try { targets = (await got('targets'))?.targets || {} } catch { targets = {} }
    // แคมเปญเดือนนี้ → หา Lead ที่ควรโทรบอกโปร (โหลดไม่ได้ = ไม่แสดงหมวดนี้)
    try { programs = (await got('programs')).filter(r => !r.deleted).map(r => ({ ...normalizeProgram(r), id: r.id })) } catch { programs = [] }
    // (v1.0.987) งานออกบูธ/อีเวนต์ที่กำลังจัด → ใครมีเวรวันนี้ ขึ้นเตือนบนหน้านี้
    try { events = (await got('events')).filter(e => !e.deleted && e.status !== 'cancelled') } catch { events = [] }
    // (v1.0.1075) ใบเสนอราคาที่ลูกค้ายอมรับแล้วแต่ยังไม่จอง / ใกล้หมดอายุ → ขึ้นเป็นงานวันนี้
    try { quotes = (await got('quotes')).filter(q => !q.deleted) } catch { quotes = [] }
    try { readyCars = await got('cars') } catch { readyCars = null }
    try { finApps = (await got('fin')).filter(x => !x.deleted) } catch { finApps = [] }
    try { tradeIns = (await got('ti')).filter(x => !x.deleted) } catch { tradeIns = [] }
    try { svcAppts = (await got('svc')).filter(x => x && !x.deleted) } catch { svcAppts = [] }
    try { const myN = myName(''); unsavedDocs = myN ? (await got('unsaved')).filter(d => d && d.byName === myN && canReopenDoc(d)) : [] } catch { unsavedDocs = [] }
    try { bookDocs = (await got('bookdocs')).filter(x => x && !x.deleted) } catch { bookDocs = [] }
    try { aiCustDocs = (await got('custdocs')).filter(x => x && !x.deleted) } catch { aiCustDocs = [] }
    try { rivalDocs = (await got('rivals')).filter(x => x && x.category === 'rival_quote') } catch { rivalDocs = [] }
    try { const rawStaff = await got('staff'); staff = staffChoices(rawStaff); myStaffRec = (rawStaff || []).find(x => x && !x.deleted && me.uid && x.uid === me.uid) || null } catch { staff = [] }
    // (v1.0.1840) คำขอของฉัน (ลา/เบิก/ส่วนลด — คอลเลกชันที่พนักงานอ่านได้) โหลดไม่ได้ = ไม่แสดงการ์ด
    try {
      const [lv, ex, dc] = await Promise.all([
        listDocs('leave_requests', f, 'createdAt', 'desc', 300).catch(() => []),
        listDocs('expense_claims', f, 'date', 'desc', 300).catch(() => []),
        listDocs('price_negotiations', f, 'date', 'desc', 300).catch(() => []),
      ])
      myReqData = { leave: lv, expense: ex, discount: dc }
    } catch { myReqData = {} }
    // ลงทะเบียนรับงานทาง LINE แล้วหรือยัง (ทัก LINE OA พิมพ์ "ลงทะเบียน ชื่อ") — โหลดไม่ได้ = ไม่แสดงคำแนะนำ
    try {
      const regs = await got('regs')
      lineRegistered = !me.displayName || regs.some(r => lineNameKey(r.name) === lineNameKey(me.displayName)) // เทียบแบบเดียวกับ worker
    } catch { lineRegistered = true }
  }
  await load()
  if (container.__routerGen !== myGen) return
  if (myStaffRec && +todayBangkok().slice(5, 7) >= 10) { try { myLeavePolicy = await loadLeavePolicy() } catch { myLeavePolicy = null } }

  const mine = (name, rec) => {
    if (!scopeIncludesRecord(scope, name, rec)) return false
    if (seller === 'all') return true
    if (seller === UNASSIGNED) return !String(name || '').trim()
    return normName(name) === normName(seller)
  }
  const sellerNames = () => {
    const s = new Set()
    data.customers.forEach(c => !c.deleted && s.add((c.assignedTo || '').trim() || UNASSIGNED))
    data.bookings.forEach(b => !b.deleted && b.salesName && s.add(b.salesName.trim()))
    data.followups.forEach(f => !f.deleted && f.salesperson && s.add(f.salesperson.trim()))
    return [...s].filter(n => n === UNASSIGNED || scopeIncludesRecord(scope, n, {})).sort((a, b) => a.localeCompare(b, 'th'))
  }

  const expanded = new Set() // หมวดที่กด "ดูอีก" แล้ว — คงเปิดไว้หลังกดปุ่มอื่นที่ทำให้หน้าวาดใหม่
  let otherCallsP = null // (v1.0.2238) จำนวนงานโทรเช็คระยะ/ต่อประกัน — โหลดครั้งเดียวต่อการเปิดหน้า
  // (v1.0.2147) มือถือ: หน้านี้ยาวเกือบ 6,000px → หมวดที่ 3 เป็นต้นไปพับเหลือแค่หัว (ชื่อ + จำนวน) แตะหัวเพื่อเปิด
  const secOpen = new Set(), secShut = new Set()
  const isPhone = () => globalThis.document?.documentElement?.dataset?.device === 'mobile'
  let calls = [], curWhy = '' // (v1.0.2193) ทุกปุ่ม 📞 ในหน้า (ตามลำดับหมวด) → คิว "โทรไล่ทีละคน"
  let jumps = [] // หมวดที่มีงาน → แถบปุ่มกระโดดไปหมวดนั้น (หน้ายาวมากบนมือถือ)
  let cleared = [] // หัวข้อที่ไม่มีงานค้าง — ย่อรวมไว้บรรทัดเดียวท้ายหน้าแทนการ์ดว่างๆ ยาวทั้งหน้า
  function section(icon, title, hint, items, row, color = 'primary') {
    if (!items.length) { cleared.push(`${icon} ${title}`); return '' }
    // หน้ายาวเกินไปบนมือถือ — แต่ละหมวดโชว์ 5 รายการแรก (เรียงด่วนสุดก่อนแล้ว) กดดูที่เหลือได้
    const open = expanded.has(title) || items.length <= SECTION_PREVIEW + 1
    const id = `md-sec-${jumps.length}`
    const shut = isPhone() && !secOpen.has(title) && (jumps.length >= 2 || secShut.has(title))
    jumps.push({ id, label: `${icon} ${JUMP_LABEL[icon] || title}`, n: items.length, color, title })
    curWhy = JUMP_LABEL[icon] || title
    const shownN = open ? 50 : SECTION_PREVIEW
    // รายการที่ยังพับอยู่ (ดูอีก N) ก็เข้าคิวโทรด้วย — เรียก row เพื่อเก็บปุ่มโทรเท่านั้น ไม่ได้แสดงผล
    const restHtml = () => { items.slice(shownN, 50).forEach(row) }
    const html = items.slice(0, shownN).map(row).join('')
    restHtml()
    curWhy = ''
    return `<div class="card md-sec${shut ? ' md-shut' : ''}" id="${id}" data-title="${escHtml(title)}" style="padding:0;margin-bottom:14px;overflow:hidden;--c:var(--${color})">
      <div class="md-sec-h" style="padding:12px 16px;display:flex;align-items:center;gap:8px;border-bottom:1px solid var(--border)">
        <span class="fx-chip">${icon}</span><b>${title}</b>
        <span class="badge badge-${items.length ? color : 'secondary'}">${items.length}</span>
        <span style="margin-left:auto;font-size:0.7rem;color:var(--text-muted);min-width:0;text-align:right;overflow-wrap:anywhere">${hint}</span>
      </div>
      ${html}
      ${!open && items.length > SECTION_PREVIEW ? `<button type="button" class="md-more" data-key="${escHtml(title)}">ดูอีก ${Math.min(items.length, 50) - SECTION_PREVIEW} รายการ ▾</button>` : ''}
      ${items.length > 50 && open ? `<div style="padding:8px 16px;font-size:0.75rem;color:var(--text-muted)">…และอีก ${items.length - 50} รายการ</div>` : ''}
    </div>`
  }
  const line = (main, sub, actions) => `<div class="md-row" style="display:flex;align-items:center;gap:10px;padding:11px 16px;flex-wrap:wrap">
      <div style="flex:1;min-width:180px"><div class="md-row-t">${main}</div><div class="md-row-s">${String(sub || '').replace(/^\s*·\s*/, '')}</div></div>
      <div class="md-row-a" style="display:flex;gap:6px;flex-wrap:wrap">${actions}</div></div>`
  // cid = รหัสลูกค้า → กลับมาที่แอปหลังวางสาย ระบบถามผลการโทรให้บันทึก (utils/callLogger.js)
  const callBtn = (phone, cid = '') => (cid && tel(phone) && calls.push({ cid, why: curWhy }), tel(phone)) ? `<a class="btn btn-secondary btn-xs${cid ? ' md-call' : ''}" data-cid="${escHtml(cid)}" href="tel:${escHtml(tel(phone))}">📞 โทร</a>` : ''
  const takeBtns = c => String(c.assignedTo || '').trim() ? '' : `${me.displayName ? `<button class="btn btn-primary btn-xs md-take" data-id="${escHtml(c.id)}">🙋 รับดูแล</button>` : ''}${canPick && staff.length ? `<button class="btn btn-secondary btn-xs md-give" data-id="${escHtml(c.id)}">👉 มอบให้</button>` : ''}`
  // ⏱ Lead ใหม่รอมานานแค่ไหน (ยังไม่ได้ติดต่อ) — เขียว < 15 นาที, เหลือง < 1 ชม., แดง ชั่วโมงขึ้นไป
  const waitTag = c => { const w = leadWait(c); return w ? ` <span class="badge badge-${{ ok: 'success', warn: 'warning', late: 'danger' }[w.level]}" style="font-size:0.62rem">⏱ ${w.label}</span>` : '' }
  const ownerTag = n => seller === 'all' && canPick ? ` · 👤 ${escHtml((n || '').trim() || UNASSIGNED)}` : ''
  // (v1.0.2620) ลูกค้าตอบอะไรในลิงก์นัด (ยืนยัน/ขอเลื่อน/ให้โทร/เปิดดู)
  const mdReply = t => { const rb = tdReplyBadge(t, todayBangkok()); return rb ? ` · <b class="md-reply" style="color:${rb.startsWith('✅') ? 'var(--success,#15803d)' : rb.startsWith('👀') ? 'inherit' : 'var(--warning-text,#b45309)'}">${escHtml(rb)}</b>` : '' }

  // เป้าส่งมอบเดือนนี้ของคนที่เลือก (ตัวเอง ถ้าดูทุกคน) — ตั้งเป้าได้ที่หน้ารายได้รายเซลส์
  function goalCard(today) {
    const who = seller !== 'all' && seller !== UNASSIGNED ? seller : me.displayName
    const t = targetFor(targets, who)
    const month = today.slice(0, 7)
    const myBookings = data.bookings.filter(b => !b.deleted && normName(b.salesName) === normName(who))
    // (v1.0.1384) คาดการณ์ส่งมอบสิ้นเดือนของคนนี้ (สูตรเดียวกับหน้าคาดการณ์ส่งมอบ) + ใบที่ควรเร่ง
    const fc = who ? deliveryForecast({ bookings: myBookings, today, target: t || null, fmt: formatDate }) : null
    const push = fc ? fc.items.filter(i => i.tier === 'likely' || i.tier === 'maybe' || (i.risk && i.p >= 0.15)).slice(0, 3) : []
    // (v1.0.1416) คาดคอมเซลส์สิ้นเดือนของคนนี้ — จากคอมเฉลี่ยต่อคันของตัวเอง 3 เดือนก่อน (ประวัติไม่ถึง 3 คัน = ไม่แสดง)
    let ifc = null
    if (fc && fc.open && fc.daysLeft > 1) { try { ifc = incomeForecast({ bookings: myBookings, today, fc }) } catch { ifc = null } }
    const comHtml = ifc && ifc.per.com70 > 0 ? `<div id="md-ifc" style="margin-top:4px" title="${escHtml(incomeForecastNote(ifc))}">💰 คาดคอมเซลส์เดือนนี้ <b style="color:var(--accent)">≈ ${formatCurrency(ifc.com70)}</b></div>` : ''
    const fcHtml = fc && fc.open && fc.daysLeft > 1 ? `<div style="margin-top:8px;padding-top:8px;border-top:1px solid var(--border-subtle);font-size:0.78rem">
        🔮 คาดว่าเดือนนี้ได้ <b style="color:var(--primary)">≈ ${fc.expected} คัน</b> <span style="color:var(--text-muted)">(แย่สุด ${fc.worst} · ดีสุด ${fc.best})</span>
        ${comHtml}
        ${push.length ? `<div style="font-size:0.72rem;color:var(--text-muted);margin:4px 0 2px">เร่งใบนี้ให้ทันเดือนนี้:</div>
          ${push.map(i => `<button type="button" class="btn btn-ghost btn-xs md-bk" data-id="${escHtml(i.id)}" style="display:flex;width:100%;justify-content:space-between;gap:8px;text-align:left"><span style="min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${escHtml(i.name)} · ${escHtml(i.status)}${i.risk ? ' ⚠️' : ''}</span><b style="flex-shrink:0">${Math.round(i.p * 100)}%</b></button>`).join('')}` : ''}
      </div>` : ''
    if (!t && !fcHtml) return ''
    const done = myBookings.filter(b => DELIVERED_STATUSES.includes(b.status) && (b.cutDate || b.actualDeliveryDate || '').startsWith(month)).length
    const [y, m, dd] = today.split('-').map(Number)
    const daysLeft = new Date(Date.UTC(y, m, 0)).getUTCDate() - dd
    const g = t ? goalProgress(done, t) : null
    return `<div class="card" style="padding:14px 16px;margin-bottom:14px;display:flex;align-items:flex-start;gap:14px;flex-wrap:wrap">
      <div style="font-size:1.6rem">${t ? '🎯' : '🚚'}</div>
      <div style="flex:1;min-width:200px">
        ${g ? `<div style="font-weight:800">เป้าส่งมอบเดือนนี้${who !== me.displayName ? ` · ${escHtml(who)}` : ''}: <span style="color:var(--${g.color})">${done}/${t} คัน (${g.pct}%)</span></div>
        <div style="height:8px;background:var(--surface-2);border-radius:4px;margin:6px 0"><div style="height:100%;width:${Math.min(100, g.pct)}%;background:var(--${g.color});border-radius:4px"></div></div>
        <div style="font-size:0.75rem;color:var(--text-muted)">${g.left ? `เหลืออีก ${g.left} คัน ใน ${daysLeft} วัน` : 'ถึงเป้าแล้ว เยี่ยมมาก! 🎉'}</div>`
        : `<div style="font-weight:800">ส่งมอบเดือนนี้${who !== me.displayName ? ` · ${escHtml(who)}` : ''}: <span style="color:var(--success)">${done} คัน</span></div>`}
        ${fcHtml}
      </div></div>`
  }

  // (v1.0.993) ผู้จัดการ: มาร์จิ้นโชว์รูม · ค่าบริหาร ผจก.ทีม/ฝ่าย · รางวัลพิเศษรวม ของเดือนนี้ (ข้อมูลภายใน เห็นเฉพาะผู้จัดการ)
  function mgrEarnCard(today) {
    const list = programs.filter(p => ['margin', 'mgmtfee', 'bonus'].includes(p.type))
    if (!list.length) return ''
    const e = programEarnings(list, data.bookings.filter(b => !b.deleted), { month: today.slice(0, 7), staff: sellerNames(), isManager: true })
    const baht = n => '฿' + Math.round(n || 0).toLocaleString('en-US')
    const has = t => list.some(p => p.type === t)
    const bonusTotal = e.bonuses.reduce((a, b) => a + b.total, 0)
    const tiles = [
      has('margin') ? ['💹 มาร์จิ้นโชว์รูม', e.margin.amount, `${e.margin.units} คัน`] : null,
      list.some(p => p.type === 'mgmtfee' && p.role !== 'salesManager') ? ['🧑‍💼 ค่าบริหาร ผจก.ทีม', e.mgmt.teamManager.amount, `${e.mgmt.teamManager.units} คัน`] : null,
      list.some(p => p.type === 'mgmtfee' && p.role === 'salesManager') ? ['🧑‍💼 ค่าบริหาร ผจก.ฝ่าย', e.mgmt.salesManager.amount, `${e.mgmt.salesManager.units} คัน`] : null,
      has('bonus') ? ['🏆 รางวัลพิเศษที่ทีมได้', bonusTotal, `${e.bonuses.length} รางวัล`] : null,
    ].filter(Boolean)
    if (!tiles.length) return ''
    return `<div class="card" style="padding:12px 16px;margin-bottom:14px;--tone:var(--primary)">
      <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:8px"><div style="font-weight:800;flex:1 1 200px;min-width:0">💰 ผลตอบแทนจากแคมเปญเดือนนี้ <small style="font-weight:500;color:var(--text-muted)">นับจากใบจองจริง · เห็นเฉพาะผู้จัดการ</small></div><button class="btn btn-secondary btn-xs" id="md-bonus-more">ดูรายละเอียด</button></div>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(88px,1fr));gap:6px">${tiles.map(([l, v, sub]) => `<div style="padding:8px 10px;border-radius:10px;background:var(--surface-2);min-width:0"><div style="font-size:0.7rem;color:var(--text-muted);line-height:1.3">${l}</div><div style="font-weight:800;font-size:1rem;white-space:nowrap">${baht(v)}</div><div style="font-size:0.7rem;color:var(--text-muted)">${sub}</div></div>`).join('')}</div>
    </div>`
  }

  // (v1.0.990) เงินรางวัลพิเศษของฉันเดือนนี้ — เห็นทันทีว่าขาดอีกกี่คันจะได้เงิน (นับจากใบจองจริง แบบเดียวกับหน้าโปร & เงินพิเศษ)
  function bonusCard(today) {
    // หัวหน้าที่ดู "ทุกคน" เห็นสรุปผลตอบแทนเดือนนี้ของโชว์รูม/ผู้จัดการแทน (มาร์จิ้น ค่าบริหาร รางวัลรวม) — เลือกชื่อเซลส์แล้วเห็นของคนนั้น
    if (seller === 'all' && canPick && isManagerRole()) return mgrEarnCard(today)
    const who = seller !== 'all' && seller !== UNASSIGNED ? seller : me.displayName
    if (!who) return ''
    const month = today.slice(0, 7)
    const bonus = programs.filter(p => p.type === 'bonus' && (p.bonusFor === 'all' || p.bonusFor === 'person' || !p.bonusFor))
    if (!bonus.length) return ''
    const rows = myBonusProgress(programEarnings(bonus, data.bookings.filter(b => !b.deleted), { month, staff: [who] }), who)
    if (!rows.length) return ''
    const baht = n => '฿' + Math.round(n || 0).toLocaleString('en-US')
    const total = rows.reduce((a, x) => a + (x.row.earned || 0), 0)
    return `<div class="card" style="padding:12px 16px;margin-bottom:14px;--tone:#F5A524">
      <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:6px"><div style="font-weight:800;flex:1 1 200px;min-width:0">🏆 เงินรางวัลพิเศษ${who !== me.displayName ? ` · ${escHtml(who)}` : 'ของฉัน'} <span style="white-space:nowrap">เดือนนี้</span>${total ? ` <span style="color:var(--success)">ได้แล้ว ${baht(total)}</span>` : ''}</div><button class="btn btn-secondary btn-xs" id="md-bonus-more">ดูทั้งหมด</button></div>
      ${rows.slice(0, 4).map(({ p, row }) => `<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;padding:4px 0;border-top:1px solid var(--border)">
        <div style="flex:1 1 180px;min-width:0;font-size:0.85rem">${escHtml(p.title || 'รางวัลพิเศษ')}</div>
        <div style="font-size:0.82rem;white-space:nowrap"><b>${row.units}</b>${row.target ? `/${row.target}` : ''} คัน · ${row.earned ? `<span style="color:var(--success)">✅ ${baht(row.earned)}</span>` : row.target ? `อีก <b style="color:var(--warning)">${row.left}</b> คัน ได้ ${baht(p.amount)}` : `คันละ ${baht(p.amount)}`}</div>
        ${row.target ? `<div style="flex-basis:100%;height:6px;background:var(--surface-2);border-radius:3px"><div style="height:100%;width:${Math.max(3, row.pct || 0)}%;background:var(--${row.earned ? 'success' : 'warning'});border-radius:3px"></div></div>` : ''}
      </div>`).join('')}
    </div>`
  }

  // "ทำ 3 อย่างนี้ก่อน" — เปิดหน้ามาเห็นทันทีว่าควรเริ่มจากอะไร (จัดลำดับด้วย topPriorities ใน utils/myDay.js)
  // (v1.0.1723) ฝ่ายการเงิน/ผู้จัดการ: คิวงานของฝ่ายตัวเองจากศูนย์บัญชาการ (ใบจองที่ค้างอยู่ที่ฝ่ายนี้) — กดแถวเปิดใบจอง
  function deptQueueCard(today) {
    const depts = deptsFor(getState('role') || me.role, [me.displayName, String(me.displayName || '').split(/\s+/)[0]])
    if (!depts.length) return ''
    let rows = []
    try { rows = commandRows(data.bookings, { today }) } catch { return '' }
    return depts.map(dept => {
      const waitAck = r => { const h = lastHandoffFor(r); return h && !h.ackAt ? 1 : 0 }
      const mine = rows.filter(r => r.dept === dept).sort((a, b) => ((b.b.ccUrgent ? 1 : 0) - (a.b.ccUrgent ? 1 : 0)) || (waitAck(b) - waitAck(a)) || (b.current.late - a.current.late) || ((b.stuck || 0) - (a.stuck || 0)))
      const dd = DEPTS[dept]
      if (!mine.length) return `<div class="card" style="padding:10px 14px;margin-bottom:12px;--tone:var(--success)">${dd.icon} คิวฝ่าย${escHtml(dd.label)}: ไม่มีใบจองค้าง ✅</div>`
      const late = mine.filter(r => r.current.late).length
      return `<div class="card" style="padding:10px 14px;margin-bottom:12px;--tone:var(--${late ? 'danger' : 'primary'})">
        <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:6px"><div style="flex:1 1 200px;min-width:0;font-weight:700">${dd.icon} คิวฝ่าย${escHtml(dd.label)} ${mine.length} ใบ${late ? ` <span style="color:var(--danger)">· ⚠️ เลยกำหนด ${late}</span>` : ''}</div>
          <button class="btn btn-secondary btn-xs md-ccq" data-dept="${dept}">🛰️ ดูทั้งหมด</button></div>
        ${mine.slice(0, 5).map(r => `<div class="md-ccrow" data-id="${escHtml(r.b.id)}" style="cursor:pointer;padding:5px 0;border-top:1px dashed var(--border);display:flex;gap:8px;align-items:flex-start">
          <div style="flex:1;min-width:0;font-size:0.82rem;overflow-wrap:anywhere">${r.b.ccUrgent ? '🔥 ' : ''}${r.current.late ? '⚠️ ' : ''}<b>${escHtml(r.b.bookingNo || '-')}</b> ${escHtml(String(r.b.custName || '').trim().split(/\s+/)[0])} · ${escHtml(r.b.model || '')}${r.b.salesName ? ' · ' + escHtml(r.b.salesName) : ''}
            <div style="font-size:0.74rem;color:var(--text-muted)">${escHtml(r.current.label)}${r.current.note ? ' — ' + escHtml(r.current.note) : ''}</div>${waitAck(r) ? `<div style="font-size:0.74rem;color:var(--warning)">📣 ${escHtml(lastHandoffFor(r).by || 'มีคน')}แจ้งมา${lastHandoffFor(r).note ? ': ' + escHtml(String(lastHandoffFor(r).note).slice(0, 80)) : ''} <button class="btn btn-ghost btn-xs md-ack" data-id="${escHtml(r.b.id)}" style="color:var(--success);padding:1px 6px">✋ รับเรื่อง</button></div>` : ''}</div>
          <div style="font-size:0.76rem;white-space:nowrap;font-weight:700;color:${(r.stuck || 0) >= 7 ? 'var(--danger)' : 'var(--text-primary)'}">${r.stuck != null ? r.stuck + ' วัน' : ''}</div></div>`).join('')}
        ${mine.length > 5 ? `<div style="font-size:0.74rem;color:var(--text-muted);margin-top:4px">…และอีก ${mine.length - 5} ใบ</div>` : ''}
      </div>`
    }).join('')
  }

  // (v1.0.1735) 📣 เรื่องที่ฉันแจ้งฝ่าย — ฝ่ายรับเรื่องหรือยัง ตอบกลับว่าอะไร
  function sentHandoffCard() {
    let list = []
    try { list = mySentHandoffs(data.bookings, { uid: me.uid, names: [me.displayName] }) } catch { return '' }
    if (!list.length) return ''
    const wait = list.filter(x => !x.acked).length
    const ago = h => h < 1 ? 'เมื่อสักครู่' : h < 24 ? h + ' ชม.ก่อน' : Math.floor(h / 24) + ' วันก่อน'
    return `<div class="card" style="padding:10px 14px;margin-bottom:12px;--tone:var(--${wait ? 'warning' : 'success'})">
      <div style="font-weight:700;margin-bottom:6px">📣 เรื่องที่ฉันแจ้งฝ่าย ${list.length} เรื่อง${wait ? ` <span style="color:var(--warning)">· ⏳ ยังไม่มีคนรับ ${wait}</span>` : ' · ✋ รับครบแล้ว'}</div>
      ${list.slice(0, 5).map(x => { const d = DEPTS[x.h.dept] || { icon: '📣', label: x.h.dept || '' }; return `<div class="md-ccrow" data-id="${escHtml(x.b.id)}" style="cursor:pointer;padding:5px 0;border-top:1px dashed var(--border);font-size:0.82rem;overflow-wrap:anywhere">
        ${x.acked ? '✋' : '⏳'} <b>${escHtml(x.b.bookingNo || '-')}</b> ${escHtml(String(x.b.custName || '').trim().split(/\s+/)[0])} → ${d.icon} ${escHtml(d.label)} <span style="color:var(--text-muted);font-size:0.74rem">· แจ้ง ${ago(x.hoursAgo)}</span>
        <div style="font-size:0.74rem;color:var(--text-muted)">${x.acked ? 'รับเรื่องแล้ว' + (x.h.ackBy ? ' โดย ' + escHtml(x.h.ackBy) : '') : 'ยังไม่มีคนกดรับเรื่อง'}${x.h.ackNote ? ` · <span style="color:var(--text-primary)">💬 ${escHtml(x.h.ackNote)}</span>` : ''}</div></div>` }).join('')}
      ${list.length > 5 ? `<div style="font-size:0.74rem;color:var(--text-muted);margin-top:4px">…และอีก ${list.length - 5} เรื่อง</div>` : ''}
    </div>`
  }

  // (v1.0.3081) ต.ค.–ธ.ค.: พักร้อนของฉันปีนี้เหลือกี่วัน (ใช้ก่อน 31/12 หรือยกไปตามนโยบาย)
  function myAnnualCard(today) {
    if (!myStaffRec || +String(today).slice(5, 7) < 10 || myLeavePolicy === undefined) return ''
    const nm = `${myStaffRec.firstName || ''} ${myStaffRec.lastName || ''}`.trim()
    const b = leaveBalance({ name: nm, leaves: myReqData.leave || [], year: +String(today).slice(0, 4), policy: myLeavePolicy, startDate: myStaffRec.startDate || '' }).annual
    if (!b || !b.total || b.left <= 0) return ''
    const cm = Number(myLeavePolicy?.annualCarryMax) || 0
    return `<div class="card" style="padding:9px 14px;margin-bottom:12px;--tone:var(--primary);font-size:0.82rem;display:flex;gap:8px;align-items:center;flex-wrap:wrap">
      <span>🏖 พักร้อนปี ${+String(today).slice(0, 4) + 543} ของคุณเหลือ <b>${b.left}</b> จาก ${b.total} วัน${b.pending ? ` (รออนุมัติ ${b.pending})` : ''} — ${cm ? `ยกไปปีหน้าได้ไม่เกิน ${cm} วัน` : 'ควรใช้ก่อน 31/12'}</span>
      <button type="button" class="btn btn-xs btn-secondary" data-nav-leave="1" style="margin-left:auto">ขอลา ›</button>
    </div>`
  }

  // (v1.0.1840) 📨 คำขอของฉัน: รออนุมัติ + ผลที่เพิ่งออก 3 วัน (ไม่ต้องเปิดหลายหน้าไปดูเอง)
  function myRequestsCard(today) {
    let list = []
    try { list = myRecentRequests(myReqData, [me.displayName], today) } catch { return '' }
    if (!list.length) return ''
    const np = list.filter(x => x.pend).length
    const lab = x => x.pend ? `⏳ รออนุมัติ${waitLabel(x.at) && waitLabel(x.at) !== 'เพิ่งยื่น' ? ' · ' + waitLabel(x.at) : ''}` : x.status === 'approved' ? '✅ อนุมัติแล้ว' : x.status === 'paid' ? '💸 จ่ายแล้ว' : '❌ ไม่อนุมัติ'
    return `<div class="card" style="padding:10px 14px;margin-bottom:12px;--tone:var(--${np ? 'warning' : 'success'})">
      <div style="font-weight:700;margin-bottom:6px">📨 คำขอของฉัน${np ? ` <span style="color:var(--warning)">· รออนุมัติ ${np}</span>` : ' · มีผลแล้ว'}</div>
      ${list.slice(0, 5).map(x => `<div class="md-myreq" data-path="${escHtml(x.path)}" style="cursor:pointer;padding:5px 0;border-top:1px dashed var(--border);font-size:0.82rem;overflow-wrap:anywhere">${x.icon} ${escHtml(x.what)} <span style="font-size:0.74rem;color:var(--${x.pend ? 'warning' : x.status === 'rejected' ? 'danger' : 'success'})">— ${lab(x)}</span></div>`).join('')}
      ${list.length > 5 ? `<div style="font-size:0.74rem;color:var(--text-muted);margin-top:4px">…และอีก ${list.length - 5} เรื่อง</div>` : ''}
      ${np ? `<div style="font-size:0.72rem;color:var(--text-muted);margin-top:4px">ถอนคำขอทาง LINE: พิมพ์ "คำขอของฉัน" แล้ว "ยกเลิกคำขอ รหัส"</div>` : ''}
    </div>`
  }

  function focusCard(d) {
    const top = topPriorities(d, 3)
    if (!top.length) return ''
    curWhy = '🎯 ทำก่อน'
    const html = `<div class="card fx-focus" style="padding:0;margin-bottom:14px;overflow:hidden">
      <div style="padding:14px 16px;background:linear-gradient(135deg, color-mix(in srgb, var(--primary) 18%, transparent), transparent);display:flex;align-items:center;gap:10px">
        <span class="fx-chip fx-chip-lg">🎯</span>
        <div style="flex:1;min-width:0"><div style="font-weight:800;font-size:1rem">ทำ ${top.length} อย่างนี้ก่อน</div>
        <div style="font-size:0.72rem;color:var(--text-muted)">ระบบเลือกจากงานทั้งหมด ${d.total} รายการ ตามโอกาสปิดการขายและความเร่งด่วน</div></div>
      </div>
      ${top.map((t, i) => `<div class="fx-row" style="display:flex;align-items:center;gap:12px;padding:12px 16px;border-top:1px solid var(--border);flex-wrap:wrap">
        <div class="fx-num">${i + 1}</div>
        <div style="flex:1;min-width:180px"><div style="font-weight:700;font-size:0.88rem">${t.icon} ${escHtml(t.title)}</div><div style="font-size:0.72rem;color:var(--text-muted)">${escHtml(t.why)}</div></div>
        <div style="display:flex;gap:6px;flex-wrap:wrap">${callBtn(t.phone, t.customerId)}${t.lineThread ? `<button class="btn btn-success btn-xs md-line" data-id="${escHtml(t.lineThread)}">💬 ตอบ</button>` : ''}${/^(new|stl):/.test(t.key) ? `<button class="btn btn-success btn-xs md-touch" data-id="${escHtml(t.customerId)}" title="คุยกับลูกค้าแล้ว — ระบบจะเลือกงานถัดไปให้">✅ เสร็จ</button>` : ''}${t.key.startsWith('hot:') ? `<button class="btn btn-secondary btn-xs md-plan" data-id="${escHtml(t.customerId)}">📅 นัด</button>` : ''}${t.customerId ? `<button class="btn btn-secondary btn-xs md-ai" data-id="${escHtml(t.customerId)}" title="ให้ AI คิดว่าควรพูดอะไร และร่างข้อความ LINE ให้">🤖 AI ช่วย</button><button class="btn btn-secondary btn-xs md-open" data-id="${escHtml(t.customerId)}">เปิดลูกค้า ›</button>` : t.key.startsWith('inc:') ? `<button class="btn btn-warning btn-xs md-inc" data-id="${escHtml(t.bookingId)}">💰 กรอกรายได้</button>` : t.key.startsWith('uns:') ? `<button class="btn btn-primary btn-xs md-dlv" data-id="${escHtml(t.bookingId || '')}">📅 นัดวันส่งมอบ</button>` : `<button class="btn btn-secondary btn-xs md-bk" data-id="${escHtml(t.bookingId || '')}">ใบจอง</button>`}</div>
      </div>`).join('')}
    </div>`
    curWhy = ''
    return html
  }

  // ทีมวันนี้ — เฉพาะหัวหน้า/เจ้าของตอนดู "ทุกคน" กดชื่อเพื่อดูงานของคนนั้น
  function teamCard(today) {
    if (!canPick || seller !== 'all') return ''
    const rows = teamToday(data, { today, names: sellerNames().filter(n => n !== UNASSIGNED), same: (a, b) => normName(a) === normName(b), allowed: (n, rec) => scopeIncludesRecord(scope, n, rec) })
    if (rows.length < 2) return ''
    const max = Math.max(...rows.map(r => r.total + r.newUntouched + (r.back || 0)), 1)
    const sq = v => String(v || '').toLowerCase().replace(/\s+/g, '')
    const callsOf = n => { const f = sq(n), w = sq(String(n || '').trim().split(/\s+/)[0]); let c = null; for (const [k, v] of callsToday) if (k === f || k.includes(f) || (w.length >= 2 && k.startsWith(w))) c = (c || 0) + v; return c }
    const showCalls = callsToday.size > 0 && rows.some(r => callsOf(r.name) != null) // ชื่อในบันทึกโทรจับคู่กับเซลส์ได้จริง ถึงจะโชว์ (กันอีเมลแล้วขึ้น 0 ผิดๆ)
    return `<div class="card" style="padding:0;margin-bottom:14px;overflow:hidden">
      <div style="padding:12px 16px;border-bottom:1px solid var(--border);display:flex;align-items:center;gap:8px"><span class="fx-chip">👥</span><b>ทีมวันนี้</b>
        <span style="margin-left:auto;font-size:0.7rem;color:var(--text-muted)">กดชื่อเพื่อดูงานของคนนั้น</span></div>
      ${rows.map(r => `<div class="md-who" data-name="${escHtml(r.name)}" style="display:flex;align-items:center;gap:10px;padding:8px 16px;border-bottom:1px solid var(--border);cursor:pointer;flex-wrap:wrap">
        <div style="width:130px;font-weight:600;font-size:0.84rem;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${escHtml(r.name)}</div>
        <div style="flex:1;min-width:90px;height:8px;background:var(--surface-2);border-radius:4px;overflow:hidden"><div style="height:100%;width:${Math.round((r.total + r.newUntouched + (r.back || 0)) / max * 100)}%;background:var(--warning)"></div></div>
        <div class="md-who-stats" style="font-size:0.74rem;color:var(--text-muted);white-space:nowrap">📋 ค้าง <b style="color:var(--text)">${r.total}</b>${r.newUntouched ? ` · 🧲 Lead ใหม่ยังไม่โทร <b style="color:var(--danger)">${r.newUntouched}</b>` : ''}${r.back ? ` · 📣 ทักกลับมา <b style="color:var(--danger)">${r.back}</b>` : ''}${showCalls ? ` · 📞 โทรวันนี้ <b style="color:${callsOf(r.name) ? 'var(--text)' : 'var(--danger)'}">${callsOf(r.name) || 0}</b>` : ''} · 💪 ติดต่อแล้ว <b style="color:var(--success)">${r.contacted}</b></div>
      </div>`).join('')}
    </div>`
  }

  let promoRows = []
  let lastDay = { stale: [], revisit: [] }
  let arrivalRows = [] // (v1.0.1806) แถว 🆕 รถเข้าใหม่ — ใช้กับปุ่ม 💬 ข้อความ
  // (v1.0.1365) ลูกค้าที่ผูก LINE แล้ว = ปุ่ม 💚 ส่ง LINE ส่งเข้าแชตให้เลย + บันทึกว่าติดต่อแล้ว (พนักงานกดเองเท่านั้น)
  const rawCust = id => (data.customers || []).find(x => x.id === id)
  async function pushAndTouch(id, text, btn) {
    const c = rawCust(id)
    if (btn) btn.disabled = true
    try { await pushLineToCustomer(c, text) } catch (e) { if (btn) btn.disabled = false; showToast('❌ ส่ง LINE ไม่สำเร็จ: ' + (e?.message || e), 'error'); return false }
    showToast(`💚 ส่งเข้า LINE ของ ${c.firstName || 'ลูกค้า'} แล้ว`, 'success')
    if (await logLineSent(id, text)) { c.updatedAt = new Date().toISOString(); c.lastContactAt = c.updatedAt }
    return true
  }
  // AI ร่างข้อความ LINE ทักลูกค้าที่เงียบหลายคนพร้อมกัน — เซลส์อ่าน/แก้ แล้วคัดลอกไปส่งเอง (ไม่ส่งอัตโนมัติ)
  async function openNudgeDrafts(list) {
    if (!list.length) return
    const ai = await import('../../utils/ai.js')
    if (!ai.isAiEnabled()) { showToast('ต้องล็อกอินด้วยบัญชีจริงเพื่อใช้ AI', 'warning'); return }
    const { el, close } = openModal({
      title: `✨ ข้อความทักลูกค้า ${list.length} คน`, size: 'md',
      body: `<div id="nd-body" style="padding:20px;text-align:center;color:var(--text-muted)"><span class="spinner spinner-sm"></span> AI กำลังร่างข้อความ...</div>`,
      footer: `<button class="btn btn-secondary" id="nd-close">ปิด</button>`,
    })
    el.querySelector('#nd-close').addEventListener('click', close)
    let drafts = []
    try { drafts = parseBatchNudgeReply(await ai.askJsonPrompt(buildBatchNudgePrompt(list), 4000), list.length) } catch {}
    const body = el.querySelector('#nd-body')
    if (!body) return
    if (!drafts.length) { body.innerHTML = '<div style="color:var(--danger)">AI ร่างไม่สำเร็จ ลองใหม่อีกครั้ง</div>'; return }
    body.style.cssText = 'display:flex;flex-direction:column;gap:10px;text-align:left'
    body.innerHTML = '<div style="font-size:0.74rem;color:var(--text-muted)">อ่าน/แก้ได้ก่อนส่ง · กด 📋 แล้ววางในแชท LINE ของลูกค้า · ส่งแล้วกด ✅</div>' + drafts.map(({ i, msg }) => {
      const c = list[i - 1]
      return `<div class="card" style="padding:10px 12px">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:6px">
          <b style="font-size:0.85rem">${escHtml(c.name)}</b><span style="font-size:0.7rem;color:var(--text-muted)">${escHtml(c.interestedModel || '')} · เงียบ ${c.days} วัน</span>
        </div>
        <textarea class="input nd-msg" data-i="${i}" rows="3" style="width:100%;font-size:0.84rem">${escHtml(msg)}</textarea>
        <div style="display:flex;justify-content:flex-end;gap:6px;margin-top:6px">
          <button class="btn btn-secondary btn-xs nd-copy" data-i="${i}">📋 คัดลอก</button>
          ${canPushLine(rawCust(c.id)) ? `<button class="btn btn-primary btn-xs nd-line" data-i="${i}">💚 ส่ง LINE</button>` : ''}
          <button class="btn btn-success btn-xs nd-sent" data-i="${i}">✅ ส่งแล้ว</button>
        </div>
      </div>`
    }).join('')
    body.querySelectorAll('.nd-copy').forEach(b => b.addEventListener('click', async () => {
      const t = body.querySelector(`.nd-msg[data-i="${b.dataset.i}"]`)?.value || ''
      await copyText(t, '📋 คัดลอกแล้ว วางใน LINE ได้เลย', 'คัดลอกไม่สำเร็จ — กดค้างที่ข้อความแล้วคัดลอกเอง')
    }))
    body.querySelectorAll('.nd-line').forEach(b => b.addEventListener('click', async () => {
      const c = list[Number(b.dataset.i) - 1]
      const t = body.querySelector(`.nd-msg[data-i="${b.dataset.i}"]`)?.value || ''
      if (await pushAndTouch(c.id, t, b)) {
        b.textContent = '✔ ส่งแล้ว'
        const done = body.querySelector(`.nd-sent[data-i="${b.dataset.i}"]`)
        if (done) { done.disabled = true; done.textContent = '✔ บันทึกแล้ว' }
        render()
      }
    }))
    body.querySelectorAll('.nd-sent').forEach(b => b.addEventListener('click', async () => {
      const c = list[Number(b.dataset.i) - 1]
      b.disabled = true
      if (await touchCustomerContact(c.id)) {
        const cc = data.customers.find(x => x.id === c.id)
        if (cc) { cc.updatedAt = new Date().toISOString(); cc.lastContactAt = cc.updatedAt }
        b.textContent = '✔ บันทึกแล้ว'
        render()
      } else { b.disabled = false; showToast('บันทึกไม่สำเร็จ', 'error') }
    }))
  }

  function render() {
    const today = todayBangkok()
    const d = buildMyDay(data, { today, mine })
    // Native Android home widget shows counts only; never expose customer names or phone numbers.
    syncHomeWidget({
      leads: (d.newLeads || []).length,
      followups: (d.followups || []).length + (d.stale || []).length,
      deliveries: (d.deliveries || []).length,
      income: (d.income || []).length,
      dateLabel: formatDate(today),
    })
    lastDay = d
    cleared = []
    jumps = []
    calls = []
    // ลูกค้า Hot ที่อยู่ในหมวด "Lead ใหม่วันนี้" / "ไม่ได้ติดตาม" แล้ว ไม่ต้องขึ้นซ้ำอีกหมวด (มีปุ่ม 📅 นัด อยู่แล้ว)
    const listed = new Set([...d.newLeads, ...d.stale].map(c => c.id))
    const hotOnly = d.hotNoPlan.filter(c => !listed.has(c.id))
    // (v1.0.2392) โหลดรายการรถครั้งเดียว + จำยี่ห้อต่อรุ่น — เดิมเรียง catalog ใหม่ทุกลูกค้า (ลูกค้าเยอะแล้วหน้าค้าง ~1 วินาที)
    const vehiclesNow = getVehicles(), brandMemo = new Map()
    const brandOf = m => { if (!brandMemo.has(m)) brandMemo.set(m, modelMatches(m, vehiclesNow, 1)[0]?.brand || ''); return brandMemo.get(m) }
    promoRows = campaignLeads(programs, data.customers, { today, mine, brandOf })
    // ความคืบหน้าวันนี้ = ลูกค้าที่ติดต่อแล้ว เทียบกับ (ติดต่อแล้ว + งานค้าง)
    const doneToday = d.contactedToday || 0
    const pct = doneToday + d.total ? Math.round(doneToday / (doneToday + d.total) * 100) : 100
    // (v1.0.2268) หน้าตาใหม่: hero ทักทายตามช่วงเวลา + ตัวเลขใหญ่ (สไตล์ใน futura.css)
    const stat = (icon, label, value, color) => `<div class="fx-stat" style="--c:var(--${color})"><div class="fx-stat-l"><span class="fx-stat-i" aria-hidden="true">${icon}</span>${label}</div><div class="fx-stat-v">${value}</div></div>`
    const hr = +new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Bangkok', hour: '2-digit', hourCycle: 'h23' }).format(new Date())
    const greet = festiveGreeting(todayBangkok()) || (hr < 5 ? 'สวัสดีตอนดึก' : hr < 12 ? 'อรุณสวัสดิ์' : hr >= 12 && hr < 17 ? 'สวัสดีตอนบ่าย' : 'สวัสดีตอนเย็น')
    const hello = me.displayName ? `${greet} <em>คุณ${escHtml(stripTitle(me.displayName))}</em>` : greet
    const pill = (icon, text) => `<span class="fx-pill">${icon} ${text}</span>`
    container.innerHTML = `
      <div class="page-content animate-slide fx-page">
        <section class="fx-hero md-fx-hero">
        <div class="page-header">
          <div class="fx-hero-text"><div class="fx-kicker"><span class="page-title">☀️ งานของฉันวันนี้</span><span class="fx-date">${formatDate(today)}</span></div>
            <h1 class="fx-hero-greet">${hello}</h1>
            <div class="fx-hero-sub">${d.total ? '' : pill('🎉', 'ไม่มีงานค้าง')}${d.testDrives.length + d.appts.length ? pill('🤝', `วันนี้มีนัดลูกค้า <b>${d.testDrives.length + d.appts.length}</b> ราย`) : ''}${d.tomorrow ? pill('📅', `พรุ่งนี้มีนัด <b>${d.tomorrow}</b> ราย`) : ''}${d.contactedToday ? pill('💪', `ติดต่อแล้ว <b>${d.contactedToday}</b> ราย`) : ''}</div></div>
          <div class="page-actions">
            ${canPick ? `<select class="input" id="md-seller" style="width:auto"><option value="all">ทุกคน</option>${sellerNames().map(n => `<option value="${escHtml(n)}" ${n === seller ? 'selected' : ''}>${escHtml(n)}</option>`).join('')}</select>` : ''}
            ${me.uid && me.displayName ? '<button class="btn btn-secondary btn-sm" id="md-card" title="QR ให้ลูกค้าสแกนฝากชื่อ-เบอร์ ลีดเข้าชื่อคุณทันที (พิมพ์ติดนามบัตร/ส่งทาง LINE)">📇 QR ของฉัน</button>' : ''}
            <button class="btn btn-secondary btn-sm" id="md-programs" title="แคมเปญ ดอกเบี้ย มาร์จิ้น ค่าบริหาร เงินรางวัล">🎯 โปร & เงินพิเศษ</button>
            <button class="btn btn-secondary btn-sm" id="md-speak" title="ให้ LAMI อ่านงานวันนี้ให้ฟัง (ฟังตอนขับรถได้)">🔊 ฟังงานวันนี้</button>
            <button class="btn btn-secondary btn-sm" id="md-reload">🔄 รีเฟรช</button>
          </div>
        </div>

        <div class="fx-stats">
          <div class="fx-ringrow"><div class="fx-ring" style="--p:${pct}" role="img" aria-label="ความคืบหน้าวันนี้ ${pct}%"><div class="fx-ring-in"><b>${pct}%</b><span>วันนี้</span></div></div>
            <div class="fx-ringtxt"><b>ความคืบหน้าวันนี้ ${pct}%</b>${d.total ? `ติดต่อแล้ว ${doneToday} จาก ${doneToday + d.total} ราย` : 'เคลียร์งานครบแล้ว'}</div></div>
          ${stat('📋', 'งานค้าง', d.total, d.total ? 'warning' : 'success')}
          ${stat('💪', 'ทำแล้ว', doneToday, 'success')}
          ${stat('📅', 'นัดพรุ่งนี้', d.tomorrow || 0, 'primary')}
        </div>
        </section>
        ${/* วิธีใช้ LINE ย่อเหลือบรรทัดเดียว กดเปิดดูได้ (เดิมกล่องยาวกินที่ครึ่งจอแรกบนมือถือทุกวัน) */ ''}
        ${lineRegistered ? `<details class="md-tip" style="margin:-6px 0 10px"><summary>💬 คำสั่งใน LINE OA</summary><div><code>งาน</code> · <code>พรุ่งนี้</code> · <code>ยอด</code> · <code>คาดการณ์ส่งมอบ</code> · <code>สถานะ</code> · <code>หา เบอร์</code> · <code>โทรแล้ว เบอร์</code> · <code>นัด เบอร์ พรุ่งนี้</code> · <code>เสียดีล เบอร์ เหตุผล</code></div></details>` : `<details class="md-tip card mb-4" style="padding:10px 16px;--tone:var(--success)"><summary>📲 รับงานค้างทาง LINE ทุก 9 โมงเช้า — ดูวิธีตั้งค่า</summary>
          <div>ทัก LINE OA ของบริษัท แล้วพิมพ์ <code>ลงทะเบียน ${escHtml(me.displayName)}</code> · หลังจากนั้นพิมพ์ <code>งาน</code> เพื่อดูงานได้ทุกเวลา, <code>โทรแล้ว เบอร์</code> บันทึกการติดต่อ, <code>นัด เบอร์ พรุ่งนี้</code> นัดติดตาม</div></details>`}
        <div id="md-jump"></div>
        <div id="md-callq"></div>
        <div id="md-othercalls"></div>
        ${(() => { const g = isManagerRole() && nextMonthGap(programs, today); return g ? `<div class="card" style="padding:10px 14px;margin-bottom:12px;--tone:var(--warning);display:flex;gap:8px;align-items:center;flex-wrap:wrap"><div style="flex:1 1 220px;min-width:0">🎯 <b>${monthLabelTh(g.month)}</b> ยังไม่มีโปร/ดอกเบี้ย · เดือนนี้มี ${g.carry} รายการ ใช้ต่อได้ในปุ่มเดียว</div><button class="btn btn-primary btn-sm" id="md-nextmonth" data-month="${g.month}">📄 ตั้งโปรเดือนหน้า</button></div>` : '' })()}
        ${(() => { const mine_ = events.filter(e => (e.shifts?.[today] || []).some(n => normName(n) === normName(me.displayName || ''))); const all_ = events.filter(e => (e.shifts?.[today] || []).length); const show = mine_.length ? mine_ : (canPick ? all_ : []); return show.length ? `<div class="card" style="padding:10px 14px;margin-bottom:12px;--tone:#F5A524">${show.map(e => `<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><div style="flex:1 1 220px;min-width:0">🗓 <b>${mine_.length ? 'วันนี้คุณมีเวร' : 'เวรวันนี้'}</b> ${escHtml(e.title || 'งานออกบูธ')}${e.venue ? ` · 📍 ${escHtml(e.venue)}` : ''}<div style="font-size:0.76rem;color:var(--text-muted)">${escHtml(e.shifts[today].join(', '))}</div></div><button class="btn btn-secondary btn-xs" data-nav-ev="${escHtml(e.id)}">ดูงาน</button></div>`).join('')}</div>` : '' })()}
        ${deptQueueCard(today)}
        ${sentHandoffCard()}
        ${myRequestsCard(today)}
        ${myAnnualCard(today)}
        ${focusCard(d)}
        ${teamCard(today)}
        ${goalCard(today)}
        ${bonusCard(today)}
        <div class="md-grid">
        ${section('📞', 'นัดติดตามวันนี้/เลยกำหนด', 'กด ✅ เมื่อติดต่อแล้ว', d.followups, f => line(
          `${!(f.late > 0) && /^\d{2}:\d{2}$/.test(f.time || '') ? `<b>${escHtml(f.time)}</b> ` : ''}${escHtml(f.customerName || 'ลูกค้า')}${f.late > 0 ? ` <span class="badge badge-danger" style="font-size:0.62rem">เลย ${f.late} วัน</span>` : ''}${f.also?.length ? ` <span class="badge badge-secondary" style="font-size:0.62rem" title="ลูกค้าคนนี้มีนัดค้างอีก ${f.also.length} นัด — กดทำแล้วครั้งเดียวปิดทั้งหมด">+${f.also.length} นัด</span>` : ''}`,
          `${escHtml(f.purpose || '')}${f.vehicleModel ? ` · ${escHtml(f.vehicleModel)}` : ''}${(() => { const t = String(f.note || '').replace(/^ตามผล:\s*/, '').replace(/\s*\(บันทึกผ่าน LINE\)$/, '').trim(); return t && !/^(?:นัดผ่าน LINE|เลื่อนจาก)/.test(t) ? ` · 📝 ${escHtml(t.length > 60 ? t.slice(0, 60) + '…' : t)}` : '' })()}${ownerTag(f.salesperson)}`, // (v1.0.2046) โน้ตของนัด
          `${callBtn(f.phone, f.customerId)}${f.sourceQuotationId ? `<button class="btn btn-secondary btn-xs" data-nav-qt="${escHtml(f.sourceQuotationId)}" title="เปิดใบเสนอราคา บันทึกว่าลูกค้าตกลง/ไม่เอา (ปิดนัดนี้ให้)">📄 ผลใบเสนอ</button>` : ''}${f.draft ? `<button class="btn btn-secondary btn-xs md-fudraft" data-id="${escHtml(f.id)}" title="คัดลอกข้อความที่ AI ร่างไว้ส่งลูกค้า">📋 ข้อความ</button>` : ''}<button class="btn btn-success btn-xs md-fu" data-id="${escHtml(f.id)}" data-also="${escHtml((f.also || []).join(','))}">✅ ทำแล้ว</button>`), 'danger')}

        ${(d.tdNoResult || []).length ? section('📝', 'ทดลองขับแล้วยังไม่บันทึกผล', 'บันทึกผลแล้วระบบนัดโทรตามให้ + รู้ว่าขับแล้วจองไหม', d.tdNoResult, t => line(
          `${escHtml(t.customerName || 'ลูกค้า')}`,
          `${formatDate(t.date)}${t.model ? ' · ' + escHtml(t.model) : ''}${ownerTag(t.staff)}`,
          `<button class="btn btn-primary btn-xs md-tdres" data-id="${escHtml(t.id)}">✅ บันทึกผล</button>`), 'warning') : ''}
        ${d.testDrives.length ? section('🚙', 'นัดทดลองขับวันนี้', 'บันทึกผลที่หน้า Test Drive แล้วระบบนัดโทรตามให้', d.testDrives, t => line(
          `${escHtml(t.time || '')} · ${escHtml(t.customerName || 'ลูกค้า')}${hasRecentQuote(t, quotes, today) ? '' : ' <span class="badge badge-warning" style="font-size:0.62rem">ยังไม่มีใบเสนอ</span>'}${t.licenseOk === false ? ' <span class="badge badge-danger" style="font-size:0.62rem" title="AI อ่านจากรูปใบขับขี่">ใบขับขี่หมดอายุ</span>' : t.licenseOk === true ? ' <span class="badge badge-success" style="font-size:0.62rem">🪪✓</span>' : ''}`,
          `${escHtml(t.model || '')}${ownerTag(t.staff)}${mdReply(t)}`,
          `${callBtn(t.phone)}<button class="btn btn-secondary btn-xs md-td">🚗 ทดลองขับ</button>${hasRecentQuote(t, quotes, today) ? '' : `<button class="btn btn-ghost btn-xs md-tdq" title="เตรียมใบเสนอไว้ก่อนลูกค้ามา" data-cid="${escHtml(t.customerId || '')}" data-name="${escHtml(t.customerName || '')}" data-model="${escHtml(t.model || '')}" data-sales="${escHtml(t.staff || '')}" data-phone="${escHtml(t.phone || '')}">📄 เตรียมใบเสนอ</button>`}`), 'primary') : ''}

        ${d.appts.length ? section('🏬', 'นัดลูกค้าเข้าโชว์รูมวันนี้', 'ลูกค้ามาถึงแล้วกด 🏪 มาแล้ว (ใน LINE พิมพ์: มาแล้ว <ชื่อ>)', d.appts, a => line(
          `${escHtml(a.time || '')} · ${escHtml(a.custName || 'ลูกค้า')}${a.status === 'confirmed' ? ' <span class="badge badge-success" style="font-size:0.62rem">ยืนยันแล้ว</span>' : ''}${hasRecentQuote({ customerId: a.customerId, phone: a.phone, customerName: a.custName }, quotes, today) ? '' : ' <span class="badge badge-warning" style="font-size:0.62rem">ยังไม่มีใบเสนอ</span>'}`,
          `${escHtml(a.purpose || '')}${a.interestedIn ? ` · ${escHtml(a.interestedIn)}` : ''}${ownerTag(a.salesperson)}${mdReply(apptAsTd(a))}`,
          `${callBtn(a.phone)}<button class="btn btn-success btn-xs md-arrive" data-id="${escHtml(a.id)}">🏪 มาแล้ว</button><button class="btn btn-secondary btn-xs md-appt">📅 นัดหมาย</button>${hasRecentQuote({ customerId: a.customerId, phone: a.phone, customerName: a.custName }, quotes, today) ? '' : `<button class="btn btn-ghost btn-xs md-tdq" title="เตรียมใบเสนอไว้ก่อนลูกค้ามา" data-cid="${escHtml(a.customerId || '')}" data-name="${escHtml(a.custName || '')}" data-model="${escHtml(a.interestedIn || '')}" data-sales="${escHtml(a.salesperson || '')}" data-phone="${escHtml(a.phone || '')}">📄 เตรียมใบเสนอ</button>`}`), 'primary') : ''}

        ${d.lineWaiting?.length ? section('💬', 'ลูกค้าทัก LINE รอตอบ', 'ตอบในแอปได้เลย (นับโควตา LINE OA)', d.lineWaiting, w => line(
          escHtml(w.name),
          `${escHtml(String(w.text).slice(0, 80))}${ownerTag(w.owner)}`,
          `<button class="btn btn-primary btn-xs md-line" data-id="${escHtml(w.id)}">💬 ตอบ</button>`), 'success') : ''}

        ${(() => { const pr = readyCars ? matchReadyCars({ bookings: data.bookings, vehicles: readyCars }).filter(p => mine(p.booking.salesName, p.booking)) : []; return pr.length ? section('🔑', 'ลูกค้าได้รถแล้ว — โทรแจ้ง', 'รถว่างรุ่น+สีตรงกับที่จอง (จองก่อนได้ก่อน) · ใส่เลขตัวถังในใบจอง', pr, ({ booking: b, vehicle: v }) => line(
          `${escHtml(String(b.custName || '').trim() || 'ลูกค้า')}`,
          `${escHtml([carOf(v) || v.model || '', colorLabel(v.color)].filter(Boolean).join(' '))}${v.vin ? ` · ตัวถัง ${escHtml(v.vin)}` : ''}${ownerTag(b.salesName)}`,
          `${callBtn(b.phone, b.customerId || '')}<button class="btn btn-primary btn-xs md-bk" data-id="${escHtml(b.id)}">📝 ใบจอง</button>`), 'success') : '' })()}
        ${(() => { let na = []; try { na = readyCars ? newArrivalLeadRows(readyCars, data.customers, today).filter(r => mine(r.c.assignedTo, r.c)) : [] } catch { na = [] } arrivalRows = na; return na.length ? section('🆕', 'รถเข้าใหม่ ตรงรุ่นที่ลูกค้าสนใจ', 'รถเพิ่งเข้าสต็อก 3 วันล่าสุด — โทรบอกก่อนคนอื่นจองไป', na, r => line(
          `${escHtml(String(r.c.firstName || r.c.name || '').trim() || 'ลูกค้า')}${r.c.temperature === 'hot' ? ' 🔥' : ''}${r.colorHit ? ` <span class="badge badge-success" style="font-size:0.62rem">🎨 มีสี${escHtml(r.colorHit)}ที่อยากได้</span>` : ''}`,
          `${escHtml(r.model)} เข้า ${r.n} คัน${r.colors.length ? ` · สี${escHtml(r.colors.slice(0, 3).join('/'))}` : ''}${ownerTag(r.c.assignedTo)}`,
          `${callBtn(r.c.phone, r.c.id)}<button class="btn btn-primary btn-xs md-arrive" data-id="${escHtml(r.c.id)}">💬 ข้อความ</button><button class="btn btn-ghost btn-xs md-open" data-id="${escHtml(r.c.id)}">เปิด</button>`), 'success') : '' })()}
        ${(() => { let cr = null; try { cr = cancelRisk(data.bookings, today) } catch { cr = null } const rk = cr?.threshold ? cr.risky.filter(x => mine(x.b.salesName, x.b)).slice(0, 10) : []; return rk.length ? section('⚠️', 'ใบจองค้างนาน เสี่ยงถอน', `ใบที่ค้างเกิน ${cr.threshold.age} วัน ในอดีตถอน ${Math.round(cr.threshold.rate * 100)}% (ร้านเฉลี่ย ${Math.round(cr.overall * 100)}%) — โทรเช็กความตั้งใจ/อัปเดตกำหนดรถ`, rk, ({ b, age }) => line(
          `${escHtml(String(b.custName || '').trim() || 'ลูกค้า')} <span class="badge badge-warning" style="font-size:0.62rem">จองมา ${age} วัน</span>`,
          `${escHtml(carOf(b) || b.model || '')}${b.status ? ` · ${escHtml(b.status)}` : ''}${ownerTag(b.salesName)}`,
          `${callBtn(b.phone, b.customerId || '')}<button class="btn btn-primary btn-xs md-bk" data-id="${escHtml(b.id)}">📝 ใบจอง</button>`), 'warning') : '' })()}
        ${(() => { const qd = quoteFollowItems(quotes.filter(q => mine(q.salesperson, q)), today, { bookings: data.bookings, customers: data.customers, followups: data.followups }); return qd.length ? section('📄', 'ใบเสนอราคาต้องปิด', 'ตกลงแล้ว = ทำใบจอง · ใกล้หมด/เงียบ = โทรถามผล', qd, q => line(
          `${escHtml(q.customerName || 'ลูกค้า')} <span class="badge badge-${q._why === 'book' ? 'success' : q._why === 'quiet' ? 'secondary' : 'warning'}" style="font-size:0.62rem">${q._why === 'book' ? 'ตกลงแล้ว รอใบจอง' : q._why === 'quiet' ? `ส่งไป ${q._days} วัน ยังเงียบ` : q._why === 'expired' ? `หมดอายุแล้ว ${q._ago} วัน` : q._why === 'promo' ? (q._promoLeft === 0 ? '🎯 แคมเปญหมดวันนี้' : `🎯 แคมเปญหมดใน ${q._promoLeft} วัน`) : q._left === 0 ? 'หมดวันนี้' : `หมดใน ${q._left} วัน`}</span>`,
          `${escHtml(q.vehicleLabel || '')}${ownerTag(q.salesperson)}${q._why === 'book' && quoteNeedsFinApp(q, finApps) ? ' · <span style="color:var(--warning)">🏦 ยังไม่ยื่นไฟแนนซ์</span>' : ''}`,
          `${callBtn(q.phone, q.customerId || "")}${q._why === 'book' && quoteNeedsFinApp(q, finApps) ? `<button class="btn btn-secondary btn-xs md-qfin" data-id="${escHtml(q.id)}">🏦 ยื่น</button>` : ''}<button class="btn btn-primary btn-xs md-quote" data-id="${escHtml(q.id)}">${q._why === 'book' ? '📝 ทำใบจอง' : '📄 เปิด'}</button>`), 'success') : '' })()}
        ${(() => {
          // (v1.0.2121) ไฟแนนซ์อนุมัติแล้วแต่ยังไม่มีใบจอง — ดีลที่ใกล้ปิดที่สุด (ผู้ดูแลจากลูกค้าที่ผูก)
          const byId = new Map((data.customers || []).map(c => [c.id, c]))
          const ownerOf = a => { if (a.customerId && byId.has(a.customerId)) return byId.get(a.customerId); return (data.customers || []).find(c => pickFinApp([a], c, { withRejected: true })) || null }
          let fo = []
          try { fo = finApprovedNoBooking(finApps, { bookings: data.bookings, customers: data.customers, today }).map(x => ({ ...x, c: ownerOf(x.a) })).filter(x => mine(x.c?.assignedTo || x.a.salesperson || '', x.c || x.a)) } catch { fo = [] }
          return fo.length ? section('✅', 'ไฟแนนซ์ผ่านแล้ว ยังไม่ทำใบจอง', 'โทรแจ้งข่าวดี นัดวันเซ็นสัญญา/ทำใบจอง · กด 📋 ได้ข้อความแจ้งลูกค้า', fo, x => line(
          `${escHtml(x.a.custName || 'ลูกค้า')} <span class="badge badge-success" style="font-size:0.62rem">ผ่านมา ${x.d} วัน</span>`,
          `${escHtml(x.a.vehicle || '')}${x.a.bank ? (x.a.vehicle ? ' · ' : '') + escHtml(x.a.bank) : ''}${x.c ? ownerTag(x.c.assignedTo) : ''}`,
          `${callBtn(x.a.phone || x.c?.phone, x.c?.id || '')}<button class="btn btn-secondary btn-xs md-fokmsg" data-id="${escHtml(x.a.id)}">📋 ข้อความ</button><button class="btn btn-primary btn-xs md-fdopen">🏦 เปิด</button>`), 'success') : '' })()}
        ${(() => {
          // (v1.0.2991) ส่งสลิป/ไฟแนนซ์ผ่านแล้ว (จากเอกสารที่โยน) แต่ยังไม่มีใบจอง → เปิดฟอร์มจองที่เติมให้
          try { bookWork = docWorkRows({ docs: bookDocs, customers: data.customers, bookings: data.bookings, apps: [] }, { today }).filter(x => x.step === 'book' && mine(x.c.assignedTo || '', x.c)).slice(0, 8) } catch { bookWork = [] }
          return bookWork.length ? section('📝', 'ส่งสลิปหรือไฟแนนซ์ผ่านแล้ว ยังไม่มีใบจอง', 'จากเอกสารที่โยนให้ AI กดปุ่มเดียวเปิดใบจองที่เติมข้อมูลให้', bookWork, x => line(
          escHtml(x.name),
          `${escHtml(x.text)}${ownerTag(x.c.assignedTo)}`,
          `${callBtn(x.c.phone, x.c.id)}<button class="btn btn-primary btn-xs md-bookdoc" data-cid="${escHtml(x.c.id)}">📝 ทำใบจอง</button>`), 'success') : '' })()}
        ${(() => {
          // (v1.0.2145) ไฟแนนซ์ไม่ผ่าน 14 วันล่าสุด ยังไม่มีใบยื่นใหม่ → ลองธนาคารอื่น (ปุ่มเปิดหน้าไฟแนนซ์ กด 🔁 ในใบนั้น)
          const byId = new Map((data.customers || []).map(c => [c.id, c]))
          const ownerOf = a => { if (a.customerId && byId.has(a.customerId)) return byId.get(a.customerId); return (data.customers || []).find(c => pickFinApp([a], c, { withRejected: true })) || null }
          let fr = []
          try { fr = finRejectedOpen(finApps, today).map(x => ({ ...x, c: ownerOf(x.a) })).filter(x => !(x.c && (x.c.bookingId || x.c.isLost)) && mine(x.c?.assignedTo || x.a.salesperson || '', x.c || x.a)) } catch { fr = [] }
          return fr.length ? section('🔁', 'ไฟแนนซ์ไม่ผ่าน — ลองธนาคารอื่น', 'เปิดใบยื่นแล้วกด 🔁 ยื่นธนาคารอื่น (ข้อมูล+เอกสารเดิมติดไปให้) · หรือเพิ่มดาวน์/ผู้ค้ำ', fr, x => line(
          `${escHtml(x.a.custName || 'ลูกค้า')} <span class="badge badge-danger" style="font-size:0.62rem">${x.d ? `ไม่ผ่าน ${x.d} วันก่อน` : 'ไม่ผ่านวันนี้'}</span>`,
          `${escHtml(x.a.bank || '')}${x.a.vehicle ? (x.a.bank ? ' · ' : '') + escHtml(x.a.vehicle) : ''}${x.c ? ownerTag(x.c.assignedTo) : ''}`,
          `${callBtn(x.a.phone || x.c?.phone, x.c?.id || '')}<button class="btn btn-primary btn-xs md-fdopen">🏦 เปิด</button>`), 'warning') : '' })()}
        ${(() => {
          // (v1.0.2632) ใบยื่นไฟแนนซ์ฉบับร่างที่เอกสารครบแล้ว → ส่งธนาคารได้วันนี้
          const byId = new Map((data.customers || []).map(c => [c.id, c]))
          const ownerOf = a => { if (a.customerId && byId.has(a.customerId)) return byId.get(a.customerId); return (data.customers || []).find(c => pickFinApp([a], c)) || null }
          const fr = finDocsReady(finApps, today).map(x => ({ ...x, c: ownerOf(x.a) })).filter(x => mine(x.c?.assignedTo || x.a.salesperson || '', x.c || x.a))
          return fr.length ? section('📨', 'เอกสารไฟแนนซ์ครบแล้ว ยังไม่ได้ส่งธนาคาร', 'ส่งวันนี้ ลูกค้าจะได้ผลเร็ว แล้วเปลี่ยนสถานะใบยื่นเป็น "ส่งแล้ว"', fr, x => line(
          `${escHtml(x.a.custName || 'ลูกค้า')} <span class="badge badge-success" style="font-size:0.62rem">ครบ ${x.pg.need.length}/${x.pg.need.length}</span>`,
          `${x.a.bank ? escHtml(x.a.bank) : 'ยังไม่เลือกธนาคาร'}${x.days ? ` · ร่างไว้ ${x.days} วัน` : ''}${x.c ? ownerTag(x.c.assignedTo) : ''}`,
          `${callBtn(x.a.phone || x.c?.phone, x.c?.id || '')}<button class="btn btn-primary btn-xs md-fdopen">🏦 ส่งไฟแนนซ์</button>`), 'success') : '' })()}
        ${(() => {
          // (v1.0.2707) เอกสารที่ AI อ่านเข้าแฟ้มครบแล้ว แต่ยังไม่มีใบยื่นไฟแนนซ์ → เปิดใบยื่น (ติ๊กเอกสารให้)
          let ar = []
          try { ar = aiDocsReadyNoApp(data.customers, aiCustDocs, finApps, { today }).filter(x => mine(x.c.assignedTo || '', x.c)).slice(0, 8) } catch { ar = [] }
          aiReadyPre = new Map(ar.map(x => [x.c.id, x.pre]))
          return ar.length ? section('🏦', 'เอกสารครบแล้ว ยังไม่เปิดใบยื่นไฟแนนซ์', 'ลูกค้าส่งเอกสารให้ AI อ่านครบตามอาชีพแล้ว — เปิดใบยื่น ระบบติ๊กเอกสารให้ ส่งธนาคารได้เลย', ar, x => line(
          `${escHtml([x.c.firstName, x.c.lastName].filter(Boolean).join(' ') || 'ลูกค้า')} <span class="badge badge-success" style="font-size:0.62rem">ครบ ${x.pre.documents.length} อย่าง</span>`,
          `${x.c.interestedModel ? escHtml(x.c.interestedModel) : 'จาก 📥 โยนเอกสารให้ AI'}${ownerTag(x.c.assignedTo)}`,
          `${callBtn(x.c.phone, x.c.id)}<button class="btn btn-primary btn-xs md-finnew" data-cid="${escHtml(x.c.id)}">🏦 เปิดใบยื่น</button>`), 'success') : '' })()}
        ${unsavedDocs.length ? section('📥', 'เอกสารที่ AI อ่านแล้ว ยังไม่ได้บันทึก', 'ตรวจแล้วกดบันทึก ข้อมูลจะเข้าแฟ้มลูกค้า/แคมเปญ — เกิน 3 วันระบบล้างทิ้งเอง', unsavedDocs.slice(0, 8), d => line(
          `${escHtml(d.title || d.fileName || 'เอกสาร')}`,
          `${escHtml([d.customerName ? `ลูกค้า ${d.customerName}` : '', d.lineUserId ? 'ส่งทาง LINE' : '', formatDateTime(d.createdAt)].filter(Boolean).join(' · '))}`,
          `<button class="btn btn-primary btn-xs md-docopen" data-id="${escHtml(d.id)}">✅ เปิดมาบันทึก</button>`), 'info') : ''}
        ${(() => {
          // (v1.0.3339) จองแล้วแต่อาจรับรถไม่ทันแคมเปญ · ใบเสนอที่ราคากำลังจะขึ้น
          const pr = promoRisk(programs, data.bookings, today).filter(r => mine(r.b.salesName, r.b)), up = risingQuotes(quotes, getVehicles(), today).filter(x => mine(x.q.salesperson, x.q))
          return (pr.length ? section('🏁', 'อาจรับรถไม่ทันแคมเปญ', 'แคมเปญนี้ต้องรับรถภายในวันสิ้นสุด นัดวันรับให้ทัน หรือคุยเรื่องส่วนลดกับลูกค้าก่อน', pr.slice(0, 12), r => line(
            `${escHtml(r.b.custName || 'ลูกค้า')} <span class="badge badge-${r.left <= 3 ? 'danger' : 'warning'}" style="font-size:0.62rem">${r.left < 0 ? 'หมดแล้ว' : r.left === 0 ? 'วันสุดท้าย' : `เหลือ ${r.left} วัน`}</span>`,
            `${escHtml(r.b.model || '')} · ${escHtml(promoRiskWhy(r, today))} · ${escHtml(r.titles.join(', '))}${ownerTag(r.b.salesName)}`,
            `${callBtn(r.b.phone, r.b.customerId || '')}<button class="btn btn-primary btn-xs md-bk" data-id="${escHtml(r.b.id)}">📝 เปิดใบจอง</button>`), 'warning') : '')
          + (up.length ? section('⏫', 'ราคารถกำลังจะขึ้น', 'ลูกค้ากลุ่มนี้ถือใบเสนอราคาเดิมอยู่ โทรบอกก่อนราคาเปลี่ยน', up.slice(0, 12), x => line(
            `${escHtml(x.q.customerName || 'ลูกค้า')} <span class="badge badge-warning" style="font-size:0.62rem">ขึ้นอีก ${formatCurrency(x.next.diff)}</span>`,
            `${escHtml(x.q.vehicleLabel || '')} · ราคาใหม่เริ่ม ${formatDate(x.next.from)} (อีก ${x.left} วัน)${ownerTag(x.q.salesperson)}`,
            `${callBtn(x.q.phone, x.q.customerId || '')}`), 'warning') : '') })()}
        ${(() => {
          // (v1.0.3329) ลูกค้าที่เราขายเอารถเข้าศูนย์วันนี้/พรุ่งนี้ → แวะไปทัก (แบบ Service to Sales ของโปรแกรมดีลเลอร์ต่างประเทศ)
          let sv = []
          try { sv = serviceVisitsForSales({ appts: svcAppts, bookings: data.bookings, today }).filter(v => mine(v.seller, { salesName: v.seller })).slice(0, 10) } catch { sv = [] }
          return sv.length ? section('🔧', 'ลูกค้าของคุณเข้าศูนย์', 'แวะไปทักตอนลูกค้ารอรถ — ถามความพอใจ ขอแนะนำเพื่อน · ใช้รถมานานชวนดูรุ่นใหม่', sv, v => line(
          `${escHtml(v.name)} <span class="badge badge-${v.when === 'today' ? 'warning' : 'info'}" style="font-size:0.62rem">${v.when === 'today' ? 'วันนี้' : 'พรุ่งนี้'}${v.time ? ' ' + escHtml(v.time) : ''}</span>${v.upgrade ? ` <span class="badge badge-success" style="font-size:0.62rem">ใช้มา ${v.years} ปี</span>` : ''}`,
          `${escHtml([v.model, v.plate, v.type].filter(Boolean).join(' · ') || 'นัดเข้าศูนย์')} · ${escHtml(serviceVisitTip(v))}${ownerTag(v.seller)}`,
          `${callBtn(v.phone, v.customerId || "")}`), "info") : "" })()}
        ${(() => {
          // (v1.0.2641) วันเกิดลูกค้าวันนี้ (จากบัตรประชาชนที่โยนให้ AI / แฟ้มลูกค้า) → อวยพร
          const md = today.slice(5, 10)
          const bd = (data.customers || []).filter(c => !c.deleted && /^\d{4}-\d{2}-\d{2}/.test(c.birthDate || '') && c.birthDate.slice(5, 10) === md && mine(c.assignedTo || '', c))
          return bd.length ? section('🎂', 'วันเกิดลูกค้าวันนี้', 'ส่งคำอวยพรสั้นๆ ทางไลน์หรือโทรหา ลูกค้าจำได้นาน', bd, c => line(
          `${escHtml([c.firstName, c.lastName].filter(Boolean).join(' ') || 'ลูกค้า')} <span class="badge badge-info" style="font-size:0.62rem">${+today.slice(0, 4) - +c.birthDate.slice(0, 4)} ปี</span>`,
          `${c.interestedModel ? escHtml(c.interestedModel) : 'วันเกิดวันนี้'}${ownerTag(c.assignedTo)}`,
          `${callBtn(c.phone, c.id)}<button class="btn btn-primary btn-xs md-bday">🎂 อวยพร</button>`), 'info') : '' })()}
        ${(() => {
          // (v1.0.2088) ลูกค้าที่ยื่นไฟแนนซ์แล้วยังส่งเอกสารไม่ครบ — ผู้ดูแลหาจากลูกค้าที่ผูกกับใบ (customerId / ชื่อ / เบอร์)
          const byId = new Map((data.customers || []).map(c => [c.id, c]))
          const ownerOf = a => { if (a.customerId && byId.has(a.customerId)) return byId.get(a.customerId); return (data.customers || []).find(c => pickFinApp([a], c)) || null }
          const fd = finDocsPending(finApps).map(x => ({ ...x, c: ownerOf(x.a) })).filter(x => mine(x.c?.assignedTo || '', x.c || {}))
          return fd.length ? section('🗂', 'เอกสารไฟแนนซ์ที่ลูกค้ายังไม่ส่ง', 'กด 📋 ได้ข้อความขอเอกสารที่ขาด · ได้แล้วติ๊กในใบยื่นไฟแนนซ์ หรือพิมพ์ LINE "ชื่อ+ได้บัตรประชาชนแล้ว"', fd, x => line(
          `${escHtml(x.a.custName || 'ลูกค้า')} <span class="badge badge-warning" style="font-size:0.62rem">ขาด ${x.pg.missing.length}/${x.pg.need.length}</span>`,
          `${escHtml(x.pg.missing.slice(0, 3).join(' · '))}${x.pg.missing.length > 3 ? ' …' : ''}${x.a.bank ? ' · ' + escHtml(x.a.bank) : ''}${x.c ? ownerTag(x.c.assignedTo) : ''}`,
          `${callBtn(x.a.phone || x.c?.phone, x.c?.id || '')}<button class="btn btn-secondary btn-xs md-fdmsg" data-id="${escHtml(x.a.id)}">📋 ข้อความ</button><button class="btn btn-primary btn-xs md-fdopen">🏦 เปิด</button>`), 'warning') : '' })()}
        ${(() => {
          // (v1.0.2114) รถเทิร์นที่รอประเมินเกิน 2 วัน (ยังไม่ได้ให้ราคา) — ผู้ดูแลจากลูกค้าที่ผูก
          const byId = new Map((data.customers || []).map(c => [c.id, c]))
          const nm = v => String(v || '').replace(/\s+/g, '')
          const ownerOf = t => (t.customerId && byId.get(t.customerId)) || (data.customers || []).find(c => nm([c.firstName, c.lastName].filter(Boolean).join(' ')) === nm(t.customer)) || null
          const tw = tradeInsWaiting(tradeIns, today).map(x => ({ ...x, c: ownerOf(x.t) })).filter(x => mine(x.c?.assignedTo || '', x.c || {}))
          // (v1.0.2873) ใบแจ้งยอดปิดบัญชีรถเก่าใกล้หมดอายุ
          const pe = payoffExpiring(tradeIns, today).map(x => ({ ...x, c: ownerOf(x.t) })).filter(x => mine(x.c?.assignedTo || '', x.c || {}))
          const peHtml = pe.length ? section('🏦', 'ยอดปิดบัญชีรถเก่าใกล้หมดอายุ', 'ขอยอดใหม่จากไฟแนนซ์เดิม แล้วโยนรูปใบแจ้งยอดให้ AI ระบบเปลี่ยนยอดให้เอง', pe, x => line(
            `${escHtml(x.t.customer || 'ลูกค้า')} <span class="badge badge-${x.left < 0 ? 'danger' : 'warning'}" style="font-size:0.62rem">${payoffLeftText(x.left)}</span>`,
            `ยอดปิด ${formatCurrency(Number(x.t.outstandingLoan) || 0)} · ถึง ${formatDate(x.t.payoffUntil)}${x.c ? ownerTag(x.c.assignedTo) : ''}`,
            `${callBtn(x.c?.phone, x.c?.id || '')}<button class="btn btn-primary btn-xs md-tiopen">🚘 เปิด</button>`), 'warning') : ''
          return peHtml + (tw.length ? section('🚘', 'รถเทิร์นยังไม่ได้ให้ราคา', 'ขอรูปรถจากลูกค้า แล้วกด 🤖 ประเมินจากรูปในหน้ารถเทิร์น · ได้ราคาแล้วพิมพ์ LINE "รถเทิร์น+ชื่อ 3 แสน"', tw, x => line(
            `${escHtml(x.t.customer || 'ลูกค้า')} <span class="badge badge-warning" style="font-size:0.62rem">รอ ${x.days} วัน</span>`,
            `${escHtml(String(x.t.oldCar || '').replace(/^—$/, '') || 'ยังไม่ระบุรุ่น')}${x.c ? ownerTag(x.c.assignedTo) : ''}`,
            `${callBtn(x.c?.phone, x.c?.id || '')}<button class="btn btn-primary btn-xs md-tiopen">🚘 เปิด</button>`), 'warning') : '') })()}
        ${(() => { const dq = approvedNoQuote((myReqData.discount || []).filter(n => mine(n.sales, n)), quotes, today); return dq.length ? section('💰', 'ส่วนลดอนุมัติแล้ว ยังไม่ออกใบเสนอราคา', 'ส่งราคาที่อนุมัติให้ลูกค้าเร็ว ก่อนลูกค้าไปเทียบที่อื่น', dq, x => line(
          `${escHtml(x.name)} <span class="badge badge-success" style="font-size:0.62rem">ลด ${formatCurrency(x.discount)}</span>`,
          `อนุมัติเมื่อ ${formatDate(x.date)}${x.model ? ' · ' + escHtml(x.model) : ''}${ownerTag(x.sales)}`,
          `<button class="btn btn-primary btn-xs md-dq" data-name="${escHtml(x.name)}" data-model="${escHtml(x.model || '')}" data-disc="${x.discount}" data-sales="${escHtml(x.sales || '')}">📄 ออกใบเสนอ</button>`), 'success') : '' })()}
        ${(() => { const nowMs = Date.now(); const ta = data.bookings.filter(b => !b.deleted && b.trackAsk?.text && nowMs - Date.parse(b.trackAsk.at || '') <= 3 * 864e5 && mine(b.salesName, b)).sort((a, b) => String(b.trackAsk.at).localeCompare(String(a.trackAsk.at))); return ta.length ? section('❓', 'ลูกค้าที่จองแล้วถามมา (หน้าติดตามรถ)', 'ภายใน 3 วัน — โทรหรือทักตอบลูกค้า', ta, b => line(
          escHtml(b.custName || 'ลูกค้า'),
          `${escHtml([b.brand, b.model].filter(Boolean).join(' '))} · ${escHtml(b.status || '')}${ownerTag(b.salesName)}<br><span style="font-weight:600">❓ "${escHtml(String(b.trackAsk.text).slice(0, 200))}"</span>`,
          `${callBtn(b.phone, b.customerId)}<button class="btn btn-secondary btn-xs md-dwish" data-id="${escHtml(b.id)}">📝 เปิดใบจอง</button>`), 'warning') : '' })()}
        ${(() => { const dw = data.bookings.filter(b => !b.deleted && b.deliveryWish?.date && canPickDelivery(b) && mine(b.salesName, b)); return dw.length ? section('📅', 'ลูกค้าเลือกวันรับรถแล้ว รอโทรยืนยัน', 'เลือกจากลิงก์ติดตามรถ — ยืนยันแล้วใส่วันส่งมอบในใบจอง', dw, b => line(
          escHtml(b.custName || 'ลูกค้า'),
          `${escHtml([b.brand, b.model].filter(Boolean).join(' '))} · <b>${escHtml(formatDate(b.deliveryWish.date))}${b.deliveryWish.time ? ' ' + escHtml(b.deliveryWish.time) : ''}</b>${ownerTag(b.salesName)}`,
          `${callBtn(b.phone, b.customerId)}<button class="btn btn-secondary btn-xs md-dwish" data-id="${escHtml(b.id)}">📝 เปิดใบจอง</button>`), 'primary') : '' })()}
        ${(() => { const vq = viewedQuotesToChase(quotes.filter(q => mine(q.salesperson, q)), Date.now()); return vq.length ? section('👀', 'ลูกค้าเปิดดูใบเสนอราคา / กดปุ่มตอบ', 'ลูกค้ากำลังสนใจอยู่ตอนนี้ — โทรเลยได้ผลที่สุด', vq, x => line(
          `${escHtml(x.name)}${x.act ? ` <span class="badge badge-${x.act === 'think' ? 'warning' : 'success'}" style="font-size:0.62rem">🙋 ${escHtml(SHARE_REPLIES[x.act].say)}</span>` : ''}`,
          `${escHtml(x.car || '')}${x.views ? ` · เปิดดู ${x.views} ครั้ง` : ''}${ownerTag(x.q.salesperson)}${x.ask ? `<br><span style="font-weight:600">❓ "${escHtml(x.ask)}"</span>` : ''}`,
          `${callBtn(x.q.phone, x.q.customerId)}<button class="btn btn-secondary btn-xs md-qmsg" data-id="${escHtml(x.q.id)}" title="คัดลอกข้อความทักลูกค้า">💬 ข้อความ</button><button class="btn btn-secondary btn-xs md-qopen" data-id="${escHtml(x.q.id)}">📄 เปิดใบ</button>`), 'success') : '' })()}
        ${(() => { const qa = quoteAskNeed([...(data.testDrives || []).filter(t => mine(t.staff, t)), ...(data.appointments || []).filter(a => mine(a.salesperson, a)).map(apptAsTd)], quotes, today, hasRecentQuote); return qa.length ? section('📄', 'ลูกค้ากดขอใบเสนอราคาในลิงก์นัด', 'ลูกค้าขอเองหลังทดลองขับ/มาโชว์รูม — ส่งใบเสนอตอนยังอุ่น', qa, x => line(
          `${escHtml(x.customerName || 'ลูกค้า')} <span class="badge badge-success" style="font-size:0.62rem">🙋 ขอใบเสนอ</span>`,
          `${x.kind === 'showroom' ? 'มาโชว์รูม' : 'ทดลองขับ'} ${formatDate(x.date)}${x.model ? ' · ' + escHtml(x.model) : ''}${ownerTag(x.staff)}`,
          `${callBtn(x.phone, x.customerId)}<button class="btn btn-primary btn-xs md-tdq" data-cid="${escHtml(x.customerId || '')}" data-name="${escHtml(x.customerName || '')}" data-model="${escHtml(x.kind === 'showroom' ? '' : (x.model || ''))}" data-sales="${escHtml(x.staff || '')}" data-phone="${escHtml(x.phone || '')}">📄 ออกใบเสนอ</button>`), 'success') : '' })()}
        ${(() => { const tq = tdNeedQuote((data.testDrives || []).filter(t => mine(t.staff, t)), quotes, today, { customers: data.customers, bookings: data.bookings }); return tq.length ? section('🧾', 'ทดลองขับแล้วสนใจ ยังไม่ได้ออกใบเสนอราคา', 'ออกใบเสนอตอนลูกค้ายังอุ่นอยู่ — กดแล้วกรอกชื่อ/รุ่นให้', tq, x => line(
          `${escHtml(x.name)}${x.result === 'interested' ? ' <span class="badge badge-success" style="font-size:0.62rem">สนใจมาก</span>' : ''}`,
          `ขับเมื่อ ${formatDate(x.date)}${x.model ? ' · ' + escHtml(x.model) : ''}${ownerTag(x.staff)}`,
          `<button class="btn btn-primary btn-xs md-tdq" data-cid="${escHtml(x.customerId || '')}" data-name="${escHtml(x.name)}" data-model="${escHtml(x.model || '')}" data-sales="${escHtml(x.staff || '')}">📄 ออกใบเสนอ</button>`), 'success') : '' })()}
        ${(() => { const tqIds = tdNeedQuote((data.testDrives || []).filter(t => mine(t.staff, t)), quotes, today, { customers: data.customers, bookings: data.bookings }).map(x => x.customerId); const hq = hotNeedQuote((data.customers || []).filter(c => mine(c.assignedTo, c)), quotes, today, { bookings: data.bookings, skip: tqIds }); return hq.length ? section('🔥', 'ลูกค้า Hot ยังไม่มีใบเสนอราคา', 'ลูกค้าพร้อมซื้อแต่ยังไม่เห็นตัวเลข — ส่งใบเสนอให้ก่อนคู่แข่ง', hq, x => line(
          `${escHtml(String(x.c.firstName || x.c.name || '').trim() || 'ลูกค้า')} 🔥`,
          `${escHtml(x.c.interestedModel || 'ยังไม่ระบุรุ่น')}${x.since ? ' · ล่าสุด ' + formatDate(x.since) : ''}${ownerTag(x.c.assignedTo)}`,
          `${callBtn(x.c.phone, x.c.id)}<button class="btn btn-primary btn-xs md-tdq" data-cid="${escHtml(x.c.id)}" data-name="${escHtml(String(x.c.firstName || x.c.name || ''))}" data-model="${escHtml(x.c.interestedModel || '')}" data-sales="${escHtml(x.c.assignedTo || '')}">📄 ออกใบเสนอ</button>`), 'danger') : '' })()}
        ${(() => { const rq = rivalNeedQuote(rivalDocs, quotes, data.customers || [], today).filter(x => x.c ? mine(x.c.assignedTo, x.c) : mine(x.by)); return rq.length ? section('🥊', 'ลูกค้าเอาใบเสนอร้านอื่นมา ยังไม่มีใบเสนอของเรา', 'กำลังเทียบราคาอยู่ — ส่งใบเสนอของเราก่อนลูกค้าตัดสินใจ', rq, x => line(
          `${escHtml(x.name)} <span class="badge badge-danger" style="font-size:0.62rem">🥊 ${escHtml(x.dealer || 'ร้านอื่น')}</span>`,
          `${escHtml(x.model || '')}${x.discount ? ' · ร้านอื่นลด ' + formatCurrency(x.discount) : ''} · ได้ใบเมื่อ ${formatDate(x.date)}${ownerTag(x.c?.assignedTo || x.by)}`,
          `${x.c ? callBtn(x.c.phone, x.c.id) : ''}<button class="btn btn-primary btn-xs md-tdq" data-cid="${escHtml(x.c?.id || '')}" data-name="${escHtml(x.name)}" data-model="${escHtml(x.model || x.c?.interestedModel || '')}" data-sales="${escHtml(x.c?.assignedTo || '')}" data-phone="${escHtml(x.c?.phone || '')}">📄 ใบเสนอสู้</button>`), 'danger') : '' })()}
        ${(() => { const vq = (data.appointments || []).filter(a => a && !a.deleted && String(a.date || '').slice(0, 10) === today && ['arrived', 'done'].includes(a.status) && mine(a.salesperson, a) && !hasRecentQuote({ customerId: a.customerId, phone: a.phone, customerName: a.custName }, quotes, today)); return vq.length ? section('🏪', 'มาโชว์รูมวันนี้ ยังไม่มีใบเสนอราคา', 'ให้ใบเสนอก่อนลูกค้ากลับ หรือส่งตามไปวันนี้ ก่อนไปดูที่อื่น', vq, a => line(
          `${escHtml(a.custName || 'ลูกค้า')} <span class="badge badge-warning" style="font-size:0.62rem">${a.status === 'done' ? 'คุยเสร็จแล้ว' : 'มาถึงแล้ว'}</span>`,
          `${escHtml(a.interestedIn || a.purpose || '')}${ownerTag(a.salesperson)}`,
          `${callBtn(a.phone)}<button class="btn btn-primary btn-xs md-tdq" data-cid="${escHtml(a.customerId || '')}" data-name="${escHtml(a.custName || '')}" data-model="${escHtml(a.interestedIn || '')}" data-sales="${escHtml(a.salesperson || '')}" data-phone="${escHtml(a.phone || '')}">📄 ออกใบเสนอ</button>`), 'warning') : '' })()}
        ${promoRows.length ? section('🎁', 'บอกโปรลูกค้า (โปรใกล้หมด/โปรใหม่)', 'กด 💬 ได้ข้อความพร้อมส่ง', promoRows, r => line(
          `${escHtml(r.name)} <span class="badge badge-${r.reason === 'ending' ? 'danger' : r.reason === 'lost' ? 'warning' : 'success'}" style="font-size:0.62rem">${r.reason === 'ending' ? (r.left === 0 ? 'หมดวันนี้' : `หมดใน ${r.left} วัน`) : r.reason === 'lost' ? `🔁 ${r.lostWhy} — มีโปรใหม่` : 'โปรใหม่'}</span>`,
          `${escHtml(r.model)} · ${escHtml(r.lines.join(' · '))}${ownerTag(r.c.assignedTo)}`,
          `${callBtn(r.c.phone, r.c.id)}<button class="btn btn-primary btn-xs md-promo" data-id="${escHtml(r.c.id)}">💬 ข้อความ</button><button class="btn btn-ghost btn-xs md-open" data-id="${escHtml(r.c.id)}">เปิด</button>`), 'warning') : ''}
        ${d.returning?.length ? section('📣', 'ลูกค้าเดิมทักกลับมา', 'กรอกฟอร์ม/สแกน QR เข้ามาอีกครั้ง — โทรกลับก่อนคนอื่น', d.returning, c => line(
          `${escHtml(c.name)}${c.reEnquiredModel || c.interestedModel ? ` · ${escHtml(c.reEnquiredModel || c.interestedModel)}` : ''} <span class="badge badge-danger" style="font-size:0.62rem">${c.backDays ? (c.backDays === 1 ? 'เมื่อวาน' : `${c.backDays} วันก่อน`) : `วันนี้ ${hm(c.reEnquiredAt)}`}</span>${c.isLost ? ' <span class="badge badge-secondary" style="font-size:0.62rem">เคยเสียดีล</span>' : ''}`,
          `${c.reEnquiredVia ? `ทาง ${escHtml({ website: '🌐 ฟอร์ม/QR', event: '🎪 ออกบูธ', referral: '🤝 ลิงก์แนะนำ' }[c.reEnquiredVia] || SOURCE_LABEL[c.reEnquiredVia] || c.reEnquiredVia)}` : ''}${c.phone ? ` · ${escHtml(c.phone)}` : ''}${ownerTag(c.assignedTo)}`,
          `${callBtn(c.phone, c.id)}${takeBtns(c)}<button class="btn btn-success btn-xs md-touch" data-id="${escHtml(c.id)}">✅ ติดต่อแล้ว</button><button class="btn btn-secondary btn-xs md-plan" data-id="${escHtml(c.id)}">📅 นัด</button><button class="btn btn-secondary btn-xs md-open" data-id="${escHtml(c.id)}">เปิด</button>`), 'danger') : ''}
        ${section('🧲', d.newLeads.some(c => c.waitDays) ? 'Lead ใหม่ + ค้างยังไม่มีใครโทร' : 'Lead ใหม่วันนี้', speedHint || 'โทรหาภายในวันนี้ โอกาสปิดสูงสุด', d.newLeads, c => line(
          `${escHtml(c.name)}${c.interestedModel ? ` · ${escHtml(c.interestedModel)}` : ''}${waitTag(c)}`,
          `${escHtml(SOURCE_LABEL[c.source] || c.source || '')}${c.phone ? ` · ${escHtml(c.phone)}` : c.lineId ? ` · ${escHtml(c.lineId)}` : ''}${ownerTag(c.assignedTo)}`,
          `${callBtn(c.phone, c.id)}${takeBtns(c)}${bangkokDate(c.lastContactAt) === today ? '<span class="badge badge-success" style="font-size:0.62rem">ติดต่อแล้ว</span>' : `<button class="btn btn-success btn-xs md-touch" data-id="${escHtml(c.id)}">✅ ติดต่อแล้ว</button>`}<button class="btn btn-secondary btn-xs md-plan" data-id="${escHtml(c.id)}">📅 นัด</button><button class="btn btn-secondary btn-xs md-open" data-id="${escHtml(c.id)}">เปิด</button>`), 'success')}

        ${hotOnly.length ? section('🔴', 'ลูกค้า Hot ที่ยังไม่มีนัดติดตาม', 'โอกาสปิดสูง — นัดครั้งถัดไปไว้เลย', hotOnly, c => line(
          `${escHtml(c.name)}${c.interestedModel ? ` · ${escHtml(c.interestedModel)}` : ''}`,
          `${c.phone ? escHtml(c.phone) : c.lineId ? escHtml(c.lineId) : 'ไม่มีเบอร์'}${ownerTag(c.assignedTo)}`,
          `${callBtn(c.phone, c.id)}<button class="btn btn-primary btn-xs md-plan" data-id="${escHtml(c.id)}">📅 นัด</button><button class="btn btn-secondary btn-xs md-open" data-id="${escHtml(c.id)}">เปิด</button>`), 'danger') : ''}

        ${d.stale.length ? `<div class="md-nudge-row" style="display:flex;justify-content:flex-end;margin:0 0 8px"><button class="btn btn-primary btn-sm md-ai-nudge fx-ai">✨ ให้ AI ร่างข้อความ LINE ทัก ${Math.min(NUDGE_MAX, d.stale.length)} คนที่เงียบ</button></div>` : ''}
        ${section('⏰', `Lead ไม่ได้ติดตามเกิน ${STALE_LEAD_DAYS} วัน`, 'กด "ติดตามแล้ว" เพื่อบันทึกว่าคุยแล้ววันนี้', d.stale, c => line(
          `${c.temperature === 'hot' ? '🔴 ' : ''}${escHtml(c.name)}${c.interestedModel ? ` · ${escHtml(c.interestedModel)}` : ''} <span class="badge badge-warning" style="font-size:0.62rem">${c.days} วัน</span>`,
          `${c.phone ? escHtml(c.phone) : c.lineId ? escHtml(c.lineId) : 'ไม่มีเบอร์'}${ownerTag(c.assignedTo)}`,
          `${callBtn(c.phone, c.id)}${takeBtns(c)}<button class="btn btn-success btn-xs md-touch" data-id="${escHtml(c.id)}">✅ ติดตามแล้ว</button><button class="btn btn-secondary btn-xs md-plan" data-id="${escHtml(c.id)}">📅 นัด</button><button class="btn btn-secondary btn-xs md-open" data-id="${escHtml(c.id)}">เปิด</button>`), 'warning')}

        ${d.revisit.length ? section('🔄', 'ลองติดต่อใหม่ (เสียดีลไปแล้ว 30 วัน+)', 'เหตุผลเดิมอาจเปลี่ยนแล้ว เช่น ไฟแนนซ์/ยังไม่พร้อม', d.revisit, c => line(
          `${escHtml(c.name)}${c.interestedModel ? ` · ${escHtml(c.interestedModel)}` : ''} <span class="badge badge-secondary" style="font-size:0.62rem">${c.days} วัน</span>`,
          `เหตุผล: ${escHtml(c.lostReason || '-')}${c.phone ? ` · ${escHtml(c.phone)}` : ''}${ownerTag(c.assignedTo)}`,
          `${callBtn(c.phone, c.id)}<button class="btn btn-secondary btn-xs md-revisit" data-id="${escHtml(c.id)}" title="ข้อความทักกลับตามเหตุผลที่เสียดีล">💬 ข้อความ</button><button class="btn btn-success btn-xs md-touch" data-id="${escHtml(c.id)}">✅ ติดต่อแล้ว</button><button class="btn btn-secondary btn-xs md-open" data-id="${escHtml(c.id)}">เปิด</button>`), 'primary') : ''}

        ${d.unscheduled.length ? section('📆', 'รถพร้อมส่งแต่ยังไม่ได้นัดวันส่งมอบ', 'โทรนัดลูกค้า แล้วกด 📅 นัดวันส่งมอบ ได้เลย', d.unscheduled, b => line(
          `${escHtml(b.custName || 'ลูกค้า')} · ${escHtml(carOf(b) || '—')}`,
          `${escHtml(b.status || '')}${b.missed ? ` · <b style="color:var(--danger)">เลยวันนัด ${formatDate(b.deliveryDate)}</b>` : b.deliveryWish?.date ? ` · <b style="color:var(--primary)">ลูกค้าเลือก ${escHtml(formatDate(b.deliveryWish.date))}${b.deliveryWish.time ? ' ' + escHtml(b.deliveryWish.time) : ''}</b>` : ' · ยังไม่มีวันนัด'}${ownerTag(b.salesName)}`,
          `${callBtn(b.phone || b.custPhone)}<button class="btn btn-primary btn-xs md-dlv" data-id="${escHtml(b.id)}" title="ลงวันส่งมอบได้เลย ไม่ต้องเปิดปฏิทิน">📅 นัดวันส่งมอบ</button>`), 'warning') : ''}

        ${section('🚗', `นัดส่งมอบ ${UPCOMING_DELIVERY_DAYS} วันข้างหน้า`, 'เตรียมรถ/เอกสารให้พร้อม', d.deliveries, b => line(
          `${escHtml(b.custName || 'ลูกค้า')} · ${escHtml(carOf(b) || '—')}`,
          `${formatDate(b.deliveryDate)}${b.deliveryTime ? ' ' + escHtml(b.deliveryTime) : ''} · ${b.inDays === 0 ? '<b style="color:var(--danger)">วันนี้</b>' : b.inDays === 1 ? 'พรุ่งนี้' : `อีก ${b.inDays} วัน`} · ${escHtml(b.status || '')}${ownerTag(b.salesName)}${(b.prepMissing || []).length ? `<br><span style="color:var(--warning);font-weight:600">ยังขาด: ${escHtml(b.prepMissing.join(', '))}</span>` : ''}${b.inDays <= 3 && collectText(b) ? `<br>💵 เก็บเงินวันรับรถ <b>${escHtml(collectText(b))}</b>` : ''}`,
          `${callBtn(b.phone || b.custPhone)}${b.inDays <= 3 ? `<button class="btn btn-success btn-xs md-dmsg" data-id="${escHtml(b.id)}" title="คัดลอกข้อความยืนยันนัด + สิ่งที่ต้องเตรียม ส่งลูกค้าทาง LINE">💬 ข้อความนัดรับรถ</button>` : ''}<button class="btn btn-secondary btn-xs md-bk" data-id="${escHtml(b.id)}">ใบจอง</button>`))}

        ${d.finance.length ? section('🏦', `ไฟแนนซ์รอผลเกิน ${FINANCE_WAIT_DAYS} วัน / ไม่ผ่าน`, 'ตามผลกับไฟแนนซ์ หรือหาไฟแนนซ์ใหม่ให้ลูกค้า', d.finance, b => line(
          `${escHtml(b.custName || 'ลูกค้า')} · ${escHtml(carOf(b) || '—')} ${b.rejected ? '<span class="badge badge-danger" style="font-size:0.62rem">ไม่ผ่าน</span>' : `<span class="badge badge-warning" style="font-size:0.62rem">รอ ${b.days} วัน</span>`}`,
          `${escHtml(b.financeCo || 'ไม่ระบุไฟแนนซ์')}${ownerTag(b.salesName)}`,
          `${callBtn(b.phone || b.custPhone)}${b.rejected && bookingTotal(b) > 0 ? `<button class="btn btn-primary btn-xs md-replan" data-id="${escHtml(b.id)}">💡 แผนผ่อนใหม่</button>` : ''}<button class="btn btn-secondary btn-xs md-bk" data-id="${escHtml(b.id)}">ใบจอง</button>`), 'warning') : ''}

        ${section('💰', 'ส่งมอบแล้วยังไม่กรอกรายได้ (เดือนนี้)', 'รายงานรายได้จะไม่ครบถ้าไม่กรอก', d.income, b => line(
          `${escHtml(b.custName || 'ลูกค้า')} · ${escHtml(carOf(b) || '—')}`,
          `ส่งมอบ ${formatDate(b.cutDate || b.actualDeliveryDate)}${ownerTag(b.salesName)}`,
          `<button class="btn btn-warning btn-xs md-inc" data-id="${escHtml(b.id)}">💰 กรอกรายได้</button>`), 'danger')}

        ${section('⏳', `ใบจองค้างเกิน ${STUCK_BOOKING_DAYS} วัน`, 'ตามไฟแนนซ์/รถ/เอกสาร', d.stuck, b => line(
          `${escHtml(b.custName || 'ลูกค้า')} · ${escHtml(carOf(b) || '—')} <span class="badge badge-warning" style="font-size:0.62rem">${b.days} วัน</span>`,
          `${escHtml(b.status || '—')} · จอง ${formatDate(b.bookingDate)}${ownerTag(b.salesName)}`,
          `${callBtn(b.phone || b.custPhone)}<button class="btn btn-secondary btn-xs md-bk" data-id="${escHtml(b.id)}">ใบจอง</button>`), 'warning')}
        </div>
        ${cleared.length ? `<div style="font-size:0.75rem;color:var(--text-muted);padding:4px 2px 12px">✅ เคลียร์แล้ว ไม่มีงานค้าง: ${cleared.map(escHtml).join(' · ')}</div>` : ''}
      </div>`

    const jumpEl = container.querySelector('#md-jump')
    if (jumpEl && jumps.length >= 3) {
      jumpEl.className = 'md-jump chip-scroll'
      jumpEl.innerHTML = jumps.map(j => `<button type="button" class="btn btn-secondary btn-xs" data-jump="${j.id}" style="border-radius:999px;flex-shrink:0">${escHtml(j.label)} <b style="color:var(--${j.color})">${j.n}</b></button>`).join('')
      jumpEl.addEventListener('click', e => {
        const b = e.target.closest('[data-jump]')
        const sec = b && container.querySelector('#' + b.dataset.jump)
        if (sec?.classList.contains('md-shut')) { sec.classList.remove('md-shut'); secOpen.add(sec.dataset.title); secShut.delete(sec.dataset.title) }
        if (sec) sec.scrollIntoView({ behavior: 'smooth', block: 'start' })
      })
    }
    // (v1.0.2238) หัวหน้า/เจ้าของ: งานโทรหลังการขายที่ค้าง (เช็คระยะ/ต่อประกัน) → ปุ่มเปิดคิวในหน้านั้น
    if (isManagerRole()) {
      const oc = container.querySelector?.('#md-othercalls')
      if (typeof oc?.querySelector === 'function') {
        if (!otherCallsP) otherCallsP = Promise.all([
          import('../../utils/serviceCallQueue.js').then(m => listDocs('service_reminders', [], 'dueDate', 'asc', 1000).then(r => m.serviceCallQueue(r.filter(x => !x.deleted), today).length)).catch(() => 0),
          import('../../utils/insuranceRenewal.js').then(m => import('../../utils/insuranceLoad.js').then(m => m.listInsurance()).then(r => m.insCallQueue(r, today).length)).catch(() => 0),
        ])
        otherCallsP.then(([sv, ins]) => {
          if (!oc.isConnected || (!sv && !ins)) return
          oc.innerHTML = `<div style="display:flex;gap:6px;flex-wrap:wrap;margin:-4px 0 12px">${sv ? `<button type="button" class="btn btn-secondary btn-sm" data-go="/service/reminders?callq=1">🔧 โทรนัดเช็คระยะ · ${sv}</button>` : ''}${ins ? `<button type="button" class="btn btn-secondary btn-sm" data-go="/insurance/renewal?callq=1">🛡 โทรตามต่อประกัน · ${ins}</button>` : ''}</div>`
          oc.querySelectorAll('[data-go]').forEach(b => b.addEventListener('click', () => navigate(b.dataset.go)))
        })
      }
    }
    // (v1.0.2193) 📞 โทรไล่ทีละคน — คิวจากทุกปุ่มโทรในหน้า (ตัดคนซ้ำ) โทร → บันทึกผล → คนถัดไป
    const cq = buildCallQueue(calls, data.customers)
    const cqEl = container.querySelector('#md-callq')
    const cst = callStats(myCalls)
    const csl = callStatsLine(cst)
    // (v1.0.2219) เป้าโทรต่อวัน (ตั้งเองในเครื่อง) + แถบความคืบหน้า
    const goal = getCallGoal(), gp = callGoalProgress(cst.total, goal)
    const statsHtml = (csl || cq.length >= 2) ? `<div class="md-callstats" style="font-size:0.85rem;color:var(--text-muted);margin:0 0 8px;overflow-wrap:anywhere">
        <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><span style="flex:1 1 180px;min-width:0">${escHtml(csl || '📊 วันนี้ยังไม่ได้บันทึกผลโทร')}</span>
        <select class="input md-cgoal" aria-label="เป้าโทรต่อวัน" style="width:auto;flex:none;padding:4px 8px;font-size:0.8rem;min-height:0"><option value="0">🎯 ตั้งเป้าโทร</option>${CALL_GOAL_OPTIONS.map(n => `<option value="${n}"${n === goal ? ' selected' : ''}>🎯 ${n} สาย/วัน</option>`).join('')}</select></div>
        ${gp ? `<div style="margin-top:6px"><div style="height:6px;border-radius:3px;background:var(--surface-2)"><div style="height:100%;width:${gp.pct}%;border-radius:3px;background:${gp.done ? 'var(--success)' : 'var(--primary)'}"></div></div><div style="margin-top:3px;font-size:0.8rem;${gp.done ? 'color:var(--success);font-weight:700' : ''}">${escHtml(gp.text)}</div></div>` : ''}</div>` : ''
    if (cqEl) cqEl.innerHTML = statsHtml + (cq.length >= 2 ? `<button type="button" class="btn btn-primary" id="md-callq-btn" style="width:100%;margin-bottom:12px;padding:12px;font-size:0.95rem">📞 โทรไล่ทีละคน · ${cq.length} คน</button>` : '')
    if (typeof cqEl?.querySelector === 'function') cqEl.querySelector('.md-cgoal')?.addEventListener('change', e => { setCallGoal(+e.target.value); render() })
    if (cqEl && cq.length >= 2) {
      // (v1.0.2208) /crm/my-day?callq=1 (LAMI "วันนี้ต้องโทรใคร" → 📞 เริ่มโทรไล่ทีละคน) = เปิดคิวให้เลยครั้งเดียว
      if (new URLSearchParams(globalThis.location?.search || '').get('callq') === '1') {
        globalThis.history?.replaceState(globalThis.history.state, '', globalThis.location.pathname)
        setTimeout(() => container.querySelector('#md-callq-btn')?.click(), 50)
      }
      cqEl.querySelector('#md-callq-btn').addEventListener('click', () => openCallQueue(buildCallQueue(calls, data.customers), {
        hasPending: c => data.followups.some(x => x.customerId === c.id && x.status === 'pending' && !x.deleted),
        onSaved: nf => { if (nf?.log !== undefined) myCalls.push({ type: 'call', note: nf.log }); if (nf?.id && nf.dueDate) data.followups.push(nf); render() },
        onOpen: c => navigate(`/crm/customers?id=${encodeURIComponent(c.id)}`),
        onNext: c => navigate(`/crm/customers?id=${encodeURIComponent(c.id)}&next=1`),
        ctx: { finApps, quotes, testDrives: data.testDrives || [], tradeIns },
      }))
    }
    const $$ = sel => container.querySelectorAll(sel)
    container.querySelector('#md-seller')?.addEventListener('change', e => { seller = e.target.value; render() })
    // มือถือ: แตะหัวหมวดเพื่อพับ/เปิด (จำไว้ตอนหน้าวาดใหม่)
    if (isPhone()) $$('.md-sec-h').forEach(h => h.addEventListener('click', e => {
      if (e.target.closest('a,button,select,input')) return
      const sec = h.parentElement, t = sec.dataset.title
      const shut = sec.classList.toggle('md-shut')
      if (shut) { secOpen.delete(t); secShut.add(t) } else { secOpen.add(t); secShut.delete(t) }
    }))
    $$('.md-more').forEach(b => b.addEventListener('click', () => { expanded.add(b.dataset.key); const y = window.scrollY; render(); window.scrollTo(0, y) }))
    container.querySelector('#md-programs')?.addEventListener('click', () => navigate('/crm/programs'))
    container.querySelectorAll('.md-ccq').forEach(b => b.addEventListener('click', () => navigate('/crm/command?dept=' + b.dataset.dept)))
    container.querySelectorAll('.md-ack').forEach(btn => btn.addEventListener('click', async e => {
      e.stopPropagation(); btn.disabled = true
      const b = (data.bookings || []).find(x => x.id === btn.dataset.id)
      try { if (b && await ackHandoff(b)) render(); else btn.disabled = false } catch { btn.disabled = false }
    }))
    container.querySelectorAll('.md-ccrow').forEach(r => r.addEventListener('click', () => navigate('/crm/bookings?id=' + encodeURIComponent(r.dataset.id))))
    container.querySelectorAll('.md-myreq').forEach(r => r.addEventListener('click', () => navigate(r.dataset.path)))
    container.querySelectorAll('[data-nav-leave]').forEach(b => b.addEventListener('click', () => navigate('/hr/leave')))
    container.querySelector('#md-card')?.addEventListener('click', async () => {
      const [{ openQrModal }, { sellerCardUrl }] = await Promise.all([import('../../utils/qrModal.js'), import('../../utils/publicLinks.js')])
      openQrModal({ title: 'QR ของ ' + me.displayName, url: sellerCardUrl(me.uid, me.displayName), filename: 'QR-' + me.displayName,
        note: 'ลูกค้าสแกนแล้วฝากชื่อ-เบอร์ ลีดเข้าเป็นลูกค้าของคุณทันทีและแจ้งเตือนทาง LINE (ฟอร์มต้องเปิดรับอยู่) · บันทึกรูปไปใส่นามบัตร/ส่งในแชตได้',
        poster: { heading: 'สแกนฝากชื่อ-เบอร์', lines: ['ติดต่อ ' + me.displayName, 'รับข้อมูลรถและข้อเสนอพิเศษ'] } })
    })
    container.querySelector('#md-bonus-more')?.addEventListener('click', () => navigate('/crm/programs'))
    container.querySelectorAll('[data-nav-ev]').forEach(b => b.addEventListener('click', () => navigate('/marketing/events')))
    // (v1.0.1947) นัดตามใบเสนอราคา → เปิดใบนั้น (กดตกลง/ไม่เอาแล้วนัดนี้ปิดเอง)
    container.querySelectorAll('[data-nav-qt]').forEach(b => b.addEventListener('click', () => navigate('/crm/quotation?open=' + encodeURIComponent(b.dataset.navQt))))
    container.querySelector('#md-nextmonth')?.addEventListener('click', e => navigate('/crm/programs?month=' + e.currentTarget.dataset.month))
    container.querySelector('#md-reload').addEventListener('click', async () => { await load(); render() })
    container.querySelector('#md-speak')?.addEventListener('click', async e => {
      const btn = e.currentTarget
      const v = await import('../../utils/voice.js')
      const reset = () => { delete btn.dataset.on; btn.textContent = '🔊 ฟังงานวันนี้' }
      if (btn.dataset.on) { v.stopSpeaking(); reset(); return }
      btn.dataset.on = '1'; btn.textContent = '⏹ หยุด'
      v.speak(spokenBriefing(d, String(me.displayName || '').split(/\s+/)[0]), {
        onEnd: reset,
        onNoVoice: () => { reset(); showToast('เครื่องนี้ไม่มีเสียงภาษาไทย', 'warning') },
      })
    })
    // (v1.0.1909) ทดลองขับแล้วสนใจ → เปิดฟอร์มใบเสนอราคาที่กรอกลูกค้า/รุ่นให้ (ส่วนลดที่อนุมัติแล้วฟอร์มเสนอให้เอง)
    $$('.md-dq').forEach(b => b.addEventListener('click', () => {
      try { sessionStorage.setItem('lamom_quote_prefill', JSON.stringify({ customerName: b.dataset.name, interestedModel: b.dataset.model, discount: Number(b.dataset.disc) || 0, salesperson: b.dataset.sales || '' })) } catch { /* เปิดฟอร์มเปล่า */ }
      navigate('/crm/quotation')
    }))
    $$('.md-tdq').forEach(b => b.addEventListener('click', () => {
      const c = b.dataset.cid ? data.customers.find(x => x.id === b.dataset.cid) : null
      try { sessionStorage.setItem('lamom_quote_prefill', JSON.stringify({ customerId: c?.id || '', customerName: c ? [c.firstName, c.lastName].filter(Boolean).join(' ') : b.dataset.name, phone: c?.phone || b.dataset.phone || '', email: c?.email || '', lineId: c?.lineId || '', interestedModel: b.dataset.model || c?.interestedModel || '', salesperson: b.dataset.sales || '' })) } catch { /* เปิดฟอร์มเปล่า */ }
      navigate('/crm/quotation')
    }))
    $$('.md-quote').forEach(b => b.addEventListener('click', () => navigate(`/crm/quotation?open=${encodeURIComponent(b.dataset.id)}`)))
    $$('.md-fdopen').forEach(b => b.addEventListener('click', () => navigate('/finance/application')))
    $$('.md-bday').forEach(b => b.addEventListener('click', () => navigate('/crm/birthdays')))
    // (v1.0.2673) นัดจากแชต/เสียงคุย → คัดลอกข้อความที่ AI ร่างไว้
    $$('.md-fudraft').forEach(b => b.addEventListener('click', () => { const f = (data.followups || []).find(x => x.id === b.dataset.id); if (f?.draft) copyText(f.draft) }))
    $$('.md-bookdoc').forEach(b => b.addEventListener('click', async () => {
      const r = bookWork.find(x => x.c.id === b.dataset.cid)
      if (!r) return
      const [{ docWorkGo }, { getVehicles }, { getSalesStaff }] = await Promise.all([import('../../utils/docWorkGo.js'), import('../../data/vehicleDatabase.js'), import('../../data/masterData.js')])
      const g = docWorkGo(r, { today, vehicles: getVehicles(), staff: getSalesStaff(), me: getState('user')?.role === 'sales' ? myName('') : '' })
      if (g.key) { try { sessionStorage.setItem(g.key, JSON.stringify(g.prefill)) } catch { /* เปิดฟอร์มเปล่า */ } }
      navigate(g.path)
    }))
    $$('.md-finnew').forEach(b => b.addEventListener('click', () => { const pre = aiReadyPre.get(b.dataset.cid); try { if (pre) sessionStorage.setItem('lamom_finance_prefill', JSON.stringify(pre)) } catch {} navigate('/finance/application') }))
    $$('.md-docopen').forEach(b => b.addEventListener('click', () => navigate(`/ai/doc-reader?open=${encodeURIComponent(b.dataset.id)}`)))
    $$('.md-tiopen').forEach(b => b.addEventListener('click', () => navigate('/dms/tradein')))
    $$('.md-qfin').forEach(b => b.addEventListener('click', () => { const q = quotes.find(x => x.id === b.dataset.id); if (!q) return; try { sessionStorage.setItem('lamom_finance_prefill', JSON.stringify(quoteFinPrefill(q))) } catch {} navigate('/finance/application') }))
    $$('.md-fokmsg').forEach(b => b.addEventListener('click', () => { const a = finApps.find(x => x.id === b.dataset.id); if (a) copyText(finApprovedText(a), '📋 คัดลอกแล้ว — วางใน LINE ส่งลูกค้าได้เลย') }))
    $$('.md-fdmsg').forEach(b => b.addEventListener('click', () => { const a = finApps.find(x => x.id === b.dataset.id); const pg = a && finDocsPending([a])[0]; if (pg) copyText(finDocsMissingText(pg.pg.missing, a.custName), '📋 คัดลอกแล้ว — วางใน LINE ส่งลูกค้าได้เลย') }))
    $$('.md-open').forEach(b => b.addEventListener('click', () => navigate(`/crm/customers?id=${encodeURIComponent(b.dataset.id)}`)))
    // (v1.0.2593) คัดลอกข้อความยืนยันนัดรับรถ + สิ่งที่ต้องเตรียม
    $$('.md-dmsg').forEach(b => b.addEventListener('click', () => { const x = (d.deliveries || []).find(y => y.id === b.dataset.id); if (x) copyText(deliveryConfirmText(x), '📋 คัดลอกแล้ว — วางใน LINE ส่งลูกค้าได้เลย') }))
    $$('.md-qmsg').forEach(b => b.addEventListener('click', () => { const q = quotes.find(x => x.id === b.dataset.id); if (q) copyText(viewedFollowText(q, todayBangkok()), '📋 คัดลอกแล้ว — วางใน LINE ส่งลูกค้าได้เลย') }))
    $$('.md-dwish').forEach(b => b.addEventListener('click', () => navigate(`/crm/bookings?id=${encodeURIComponent(b.dataset.id)}`)))
    $$('.md-qopen').forEach(b => b.addEventListener('click', () => navigate(`/crm/quotation?open=${encodeURIComponent(b.dataset.id)}`)))
    $$('.md-call').forEach(a => a.addEventListener('click', () => {
      const c = data.customers.find(x => x.id === a.dataset.cid)
      if (c) armCallLog(c, {
        hasPending: () => data.followups.some(x => x.customerId === c.id && x.status === 'pending' && !x.deleted),
        onSaved: nf => { if (nf?.id && nf.dueDate) data.followups.push(nf); render() },
      })
    }))
    $$('.md-who').forEach(b => b.addEventListener('click', () => { seller = b.dataset.name; render(); window.scrollTo({ top: 0, behavior: 'smooth' }) }))
    $$('.md-ai').forEach(b => b.addEventListener('click', () => navigate(`/crm/customers?id=${encodeURIComponent(b.dataset.id)}&ai=1`)))
    $$('.md-bk').forEach(b => b.addEventListener('click', () => navigate(b.dataset.id ? `/crm/bookings?id=${encodeURIComponent(b.dataset.id)}` : '/crm/bookings')))
    $$('.md-cal').forEach(b => b.addEventListener('click', () => navigate('/dms/delivery-calendar')))
    // (v1.0.1042) นัดวันส่งมอบแตะเดียว: พรุ่งนี้ / อีก 3 วัน / สัปดาห์หน้า หรือเปิดปฏิทินเพื่อเลือกวันเอง
    $$('.md-dlv').forEach(b => b.addEventListener('click', e => {
      e.stopPropagation()
      const id = b.dataset.id
      if (!id) { navigate('/dms/delivery-calendar'); return }
      // (v1.0.2585) ลูกค้าเลือกวันรับรถจากลิงก์ไว้ → ตัวเลือกแรกคือวันนั้น (บันทึกเวลาที่ลูกค้าเลือกด้วย)
      const bw = data.bookings.find(x => x.id === id)?.deliveryWish
      const today0 = todayBangkok()
      const wn = bw?.date && bw.date >= today0 ? Math.round((Date.parse(bw.date + 'T00:00:00Z') - Date.parse(today0 + 'T00:00:00Z')) / 864e5) : -1
      openQuickDatePop(b, {
        options: wn >= 0 ? [[wn, `ที่ลูกค้าเลือก${bw.time ? ' ' + bw.time : ''}`], ...QUICK_DAYS.filter(([n]) => n !== wn)] : QUICK_DAYS,
        extra: { label: '🗓️ เลือกวันเอง (เปิดปฏิทินส่งมอบ)', onClick: () => navigate('/dms/delivery-calendar') },
        onPick: async to => {
          try {
            await updateDocData('bookings', id, { deliveryDate: to, ...(bw?.date === to && bw.time ? { deliveryTime: bw.time } : {}), updatedAt: new Date().toISOString() })
            showToast(`🚗 นัดส่งมอบวันที่ ${formatDate(to)} แล้ว — แก้เวลาได้ในปฏิทินส่งมอบ`, 'success')
            const bk = data.bookings.find(x => x.id === id)
            if (bk) bk.deliveryDate = to
            render()
          } catch (err) { showToast('บันทึกไม่สำเร็จ ลองใหม่อีกครั้ง', 'error') }
        },
      })
    }))
    $$('.md-td').forEach(b => b.addEventListener('click', () => navigate('/crm/testdrive')))
    $$('.md-tdres').forEach(b => b.addEventListener('click', () => navigate('/crm/testdrive?result=' + encodeURIComponent(b.dataset.id))))
    $$('.md-appt').forEach(b => b.addEventListener('click', () => navigate('/crm/showroom')))
    // (v1.0.1873) ลูกค้ามาถึงโชว์รูม → ปิดนัด + บันทึกว่าติดต่อลูกค้าวันนี้ (เบอร์ตรงกับรายชื่อลูกค้า)
    $$('.md-arrive').forEach(b => b.addEventListener('click', async () => {
      const a = data.appointments.find(x => x.id === b.dataset.id)
      if (!a) return
      b.disabled = true
      try {
        const now = new Date().toISOString()
        await updateDocData('appointments', a.id, { status: 'arrived', arrivedAt: now })
        a.status = 'arrived'; a.arrivedAt = now
        const ph = String(a.phone || '').replace(/\D/g, '').slice(-9)
        const c = ph.length === 9 ? data.customers.find(x => !x.deleted && String(x.phone || '').replace(/\D/g, '').endsWith(ph)) : null
        if (c && await touchCustomerContact(c.id, now)) c.lastContactAt = now
        showToast(`🏪 ${a.custName || 'ลูกค้า'} มาถึงแล้ว${c ? ' · บันทึกว่าติดต่อวันนี้' : ''}`, 'success'); render()
        // ยังไม่อยู่ในรายชื่อลูกค้า → เปิดฟอร์ม + Lead ที่กรอกชื่อ/เบอร์/รุ่นให้แล้ว (เหมือนหน้านัดหมายโชว์รูม)
        if (!c && a.phone) { const { openQuickLead } = await import('../../utils/quickLead.js'); openQuickLead({ name: a.custName || '', contact: a.phone, model: a.interestedIn || '', source: 'walk-in' }) }
      } catch { b.disabled = false; showToast('บันทึกไม่สำเร็จ', 'error') }
    }))
    $$('.md-line').forEach(b => b.addEventListener('click', () => navigate(`/marketing/channels?tab=inbox&open=${encodeURIComponent(b.dataset.id)}`)))
    $$('.md-plan').forEach(b => b.addEventListener('click', () => {
      const c = data.customers.find(x => x.id === b.dataset.id)
      if (c) openAddFollowup(c, { me: me.displayName || '', onSaved: f => { data.followups.push(f); render() } })
    }))
    $$('.md-revisit').forEach(b => b.addEventListener('click', () => {
      const c = (lastDay.revisit || []).find(x => x.id === b.dataset.id)
      if (!c) return
      const { el, close } = openModal({
        title: `💬 ทักกลับ ${escHtml(c.name)}`, size: 'sm',
        body: `<div style="font-size:0.74rem;color:var(--text-muted);margin-bottom:6px">เหตุผลเดิม: ${escHtml(c.lostReason || '-')} · แก้ข้อความได้ก่อนคัดลอก</div><textarea class="input" id="rv-msg" data-no-mic rows="4" style="width:100%;font-size:16px">${escHtml(revisitMessage(c, classifyLostReason(c.lostReason)))}</textarea>`,
        footer: `<button class="btn btn-secondary" id="rv-close">ปิด</button><button class="btn btn-${canPushLine(rawCust(c.id)) ? 'secondary' : 'primary'}" id="rv-copy">📋 คัดลอกไปส่ง</button>${lineSendBtnHtml(rawCust(c.id), 'rv-line').replace('btn-xs', '')}`,
      })
      el.querySelector('#rv-close').addEventListener('click', close)
      el.querySelector('#rv-copy').addEventListener('click', async () => {
        if (await copyText(el.querySelector('#rv-msg').value, '📋 คัดลอกแล้ว ส่งแล้วกด ✅ ติดต่อแล้ว', 'คัดลอกไม่สำเร็จ — กดค้างที่ข้อความแล้วคัดลอกเอง')) close()
      })
      el.querySelector('#rv-line')?.addEventListener('click', async e => { if (await pushAndTouch(c.id, el.querySelector('#rv-msg').value, e.currentTarget)) { close(); render() } })
    }))
    $$('.md-promo').forEach(b => b.addEventListener('click', () => {
      const r = promoRows.find(x => x.c.id === b.dataset.id)
      if (!r) return
      const { el, close } = openModal({
        title: `🎁 บอกโปร ${escHtml(r.name)}`, size: 'sm',
        body: `<div style="font-size:0.74rem;color:var(--text-muted);margin-bottom:6px">${escHtml(r.list.map(p => p.title).join(' · '))} · แก้ข้อความได้ก่อนคัดลอก</div><textarea class="input" id="pm-msg" data-no-mic rows="6" style="width:100%;font-size:16px">${escHtml(campaignMessage(r))}</textarea>`,
        footer: `<button class="btn btn-secondary" id="pm-close">ปิด</button><button class="btn btn-${canPushLine(r.c) ? 'secondary' : 'primary'}" id="pm-copy">📋 คัดลอกไปส่ง</button>${lineSendBtnHtml(r.c, 'pm-line').replace('btn-xs', '')}`,
      })
      el.querySelector('#pm-close').addEventListener('click', close)
      el.querySelector('#pm-copy').addEventListener('click', async () => {
        if (!(await copyText(el.querySelector('#pm-msg').value, '📋 คัดลอกแล้ว วางในแชต LINE ของลูกค้าได้เลย', 'คัดลอกไม่สำเร็จ — กดค้างที่ข้อความแล้วคัดลอกเอง'))) return
        close()
        // ส่งแล้ว = ติดต่อลูกค้าวันนี้ (ไม่ต้องกดบันทึกอีกรอบ)
        if (await touchCustomerContact(r.c.id)) { r.c.updatedAt = new Date().toISOString(); r.c.lastContactAt = r.c.updatedAt; render() }
      })
      el.querySelector('#pm-line')?.addEventListener('click', async e => {
        const btn = e.currentTarget
        btn.disabled = true
        try { await pushLineToCustomer(r.c, el.querySelector('#pm-msg').value) } catch (err) { btn.disabled = false; showToast('❌ ส่ง LINE ไม่สำเร็จ: ' + (err?.message || err), 'error'); return }
        close()
        showToast(`💚 ส่งโปรเข้า LINE ของ ${r.name} แล้ว`, 'success')
        if (await logLineSent(r.c.id, el.querySelector('#pm-msg')?.value)) { r.c.updatedAt = new Date().toISOString(); r.c.lastContactAt = r.c.updatedAt; render() }
      })
    }))
    $$('.md-arrive').forEach(b => b.addEventListener('click', () => {
      const r = arrivalRows.find(x => x.c.id === b.dataset.id)
      if (!r) return
      const nm = String(r.c.firstName || 'ลูกค้า').trim()
      const { el, close } = openModal({
        title: `🆕 บอก ${escHtml(nm)} ว่ารถเข้าแล้ว`, size: 'sm',
        body: `<div style="font-size:0.74rem;color:var(--text-muted);margin-bottom:6px">${escHtml(r.model)} เข้า ${r.n} คัน · แก้ข้อความได้ก่อนส่ง</div><textarea class="input" id="na-msg" data-no-mic rows="6" style="width:100%;font-size:16px">${escHtml(newArrivalMessage(r, me.displayName || ''))}</textarea>`,
        footer: `<button class="btn btn-secondary" id="na-close">ปิด</button><button class="btn btn-${canPushLine(r.c) ? 'secondary' : 'primary'}" id="na-copy">📋 คัดลอกไปส่ง</button>${lineSendBtnHtml(r.c, 'na-line').replace('btn-xs', '')}`,
      })
      el.querySelector('#na-close').addEventListener('click', close)
      el.querySelector('#na-copy').addEventListener('click', async () => {
        if (!(await copyText(el.querySelector('#na-msg').value, '📋 คัดลอกแล้ว วางในแชต LINE ของลูกค้าได้เลย', 'คัดลอกไม่สำเร็จ — กดค้างที่ข้อความแล้วคัดลอกเอง'))) return
        close()
        if (await touchCustomerContact(r.c.id)) { r.c.updatedAt = new Date().toISOString(); r.c.lastContactAt = r.c.updatedAt; render() }
      })
      el.querySelector('#na-line')?.addEventListener('click', async e => {
        if (await pushAndTouch(r.c.id, el.querySelector('#na-msg').value, e.currentTarget)) { close(); render() }
      })
    }))
    $$('.md-replan').forEach(btn => btn.addEventListener('click', () => {
      const b = (lastDay.finance || []).find(x => x.id === btn.dataset.id)
      if (b) openReplan(b)
    }))
    $$('.md-ai-nudge').forEach(b => b.addEventListener('click', () => openNudgeDrafts(lastDay.stale.slice(0, NUDGE_MAX))))
    $$('.md-touch').forEach(b => b.addEventListener('click', async () => {
      b.disabled = true
      try {
        if (!(await touchCustomerContact(b.dataset.id))) throw new Error('touch failed')
        const c = data.customers.find(x => x.id === b.dataset.id)
        if (c) { c.updatedAt = new Date().toISOString(); c.lastContactAt = c.updatedAt }
        showToast('✅ บันทึกการติดตามแล้ว', 'success'); render()
      } catch { showToast('บันทึกไม่สำเร็จ', 'error'); b.disabled = false }
    }))
    const giveTo = async (c, name) => {
      const n = await assignCustomer(c, name, findStaffCompany(staff, name) || (name === me.displayName ? myEffectiveCompanyId() : null), data.followups)
      if (n) await load() // โหลดนัดติดตามที่เพิ่งสร้างให้ขึ้นในหน้านี้
      return n
    }
    $$('.md-take').forEach(b => b.addEventListener('click', async () => {
      const c = data.customers.find(x => x.id === b.dataset.id)
      if (!c) return
      b.disabled = true
      try {
        const n = await giveTo(c, me.displayName)
        showToast(`🙋 รับดูแลลูกค้ารายนี้แล้ว${n ? ` · นัดติดตาม ${n} ครั้ง` : ''}`, 'success'); render()
      } catch { showToast('บันทึกไม่สำเร็จ', 'error'); b.disabled = false }
    }))
    $$('.md-give').forEach(b => b.addEventListener('click', () => {
      const c = data.customers.find(x => x.id === b.dataset.id)
      if (!c) return
      openModal({
        title: `👉 มอบ ${escHtml([c.firstName, c.lastName].filter(Boolean).join(' ') || 'ลูกค้า')} ให้เซลส์`, size: 'sm',
        body: `<div class="input-group"><label class="input-label">เลือกเซลส์</label><select class="input" id="md-give-name">${staff.map(x => `<option value="${escHtml(x.name)}">${escHtml(x.name)}${x.nickname ? ` (${escHtml(x.nickname)})` : ''}</option>`).join('')}</select></div>
          <div style="font-size:0.72rem;color:var(--text-muted);margin-top:8px">ระบบจะนัดติดตามวันที่ 1, 3, 7 ให้เซลส์คนนั้นด้วย (ถ้ายังไม่มีนัด)</div>`,
        async onConfirm() {
          const name = document.getElementById('md-give-name')?.value
          if (!name) return false
          try {
            const n = await giveTo(c, name)
            showToast(`👉 มอบให้ ${name} แล้ว${n ? ` · นัดติดตาม ${n} ครั้ง` : ''}`, 'success'); render()
          } catch { showToast('บันทึกไม่สำเร็จ', 'error'); return false }
        },
      })
    }))
    $$('.md-inc').forEach(btn => btn.addEventListener('click', async () => {
      const b = data.bookings.find(x => x.id === btn.dataset.id)
      if (b && await askDeliveryIncome(b)) { showToast('💰 บันทึกรายได้แล้ว', 'success'); render() }
    }))
    $$('.md-fu').forEach(btn => btn.addEventListener('click', () => {
      const f = data.followups.find(x => x.id === btn.dataset.id)
      if (!f) return
      openModal({
        title: `✅ ติดต่อ ${escHtml(f.customerName || 'ลูกค้า')} แล้ว`, size: 'sm',
        body: `<div class="input-group"><label class="input-label">ผลการติดต่อ *</label><textarea class="input" id="md-fu-result" rows="3" placeholder="เช่น สนใจ นัดทดลองขับเสาร์นี้"></textarea></div>${quickResultsHtml()}`,
        async onConfirm() {
          const result = document.getElementById('md-fu-result')?.value?.trim()
          if (!result) { showToast('❗ กรุณากรอกผลการติดต่อ', 'error'); return false }
          try {
            await updateDocData('followups', f.id, { status: 'done', result })
            // นัดค้างอื่นของลูกค้าคนเดียวกัน (รวมแถวไว้) ปิดพร้อมกันด้วยผลเดียวกัน
            for (const id of (btn.dataset.also || '').split(',').filter(Boolean)) {
              await updateDocData('followups', id, { status: 'done', result }).catch(() => {})
              const o = data.followups.find(x => x.id === id); if (o) { o.status = 'done'; o.result = result }
            }
            touchCustomerContact(f.customerId)
            const fc = data.customers.find(x => x.id === f.customerId)
            if (fc) fc.lastContactAt = new Date().toISOString()
            f.status = 'done'; f.result = result
            showToast('✅ บันทึกผล Follow-up แล้ว', 'success'); render()
            offerNextFollowup(fc, result, {
              me: me.displayName || '',
              quoteId: [f, ...(btn.dataset.also || '').split(',').map(id => data.followups.find(x => x.id === id))].find(x => x?.sourceQuotationId)?.sourceQuotationId,
              hasPending: data.followups.some(x => x.customerId === f.customerId && x.status === 'pending' && !x.deleted),
              onSaved: nf => { data.followups.push(nf); render() },
            })
          } catch { showToast('บันทึกไม่สำเร็จ', 'error'); return false }
        },
      })
      bindQuickResults(document.getElementById('md-fu-result'))
      setTimeout(() => document.getElementById('md-fu-result')?.focus(), 50)
    }))
  }
  render()
}
