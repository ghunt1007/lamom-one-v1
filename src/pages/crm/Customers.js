import { mountViews } from '../../utils/savedViews.js'
import { normSource } from '../../utils/sourcePerformance.js'
import { pickShopRate, rateVal } from '../../utils/shopRate.js'
import { loadShopRates } from '../../utils/shopRateLoad.js'
import { programRates, bestProgramRate } from '../../utils/liveRates.js'
import { carWanted } from '../../utils/carWanted.js'
import { bookingCar, quoteFitsCar } from '../../utils/quickBooking.js'
import { keepOpt } from '../../utils/keepOpt.js'
import { linkFinToBooking } from '../../utils/finBookingSync.js'
import { attachWaitingDocs } from '../../utils/waitingDocs.js'
import { quickResultsHtml, bindQuickResults } from '../../utils/quickResults.js'
import { carOf } from '../../utils/carLabel.js'
import { quoteViewBadge } from '../../utils/quoteShare.js'
// Unified Customer Workspace — merges the old Customers.js + Leads.js into one page/collection.
// Route: /crm/customers (also aliased from /crm/leads — see router.js)
// Collection: `customers` — single source of truth, stage-based pipeline (lead → pp → booking → delivered)
import { moreLabel } from '../../utils/showMore.js'
import { ENTRY_INFO, entryPointOf } from '../../utils/entryPoints.js'
import { syncCustomerContact } from '../../utils/contactSyncDb.js'
import { contactNote } from '../../utils/contactSync.js'
import { openTrash } from '../../utils/trash.js'
import { afterCustomerDeleted, openBookingsOf } from '../../utils/afterDelete.js'
import { listDocs, listLive, listAllDocs, watchDocs, createDoc, updateDocData, softDelete, readDoc, seedDemoData } from '../../core/db.js'
import { mergeFresh, readFresh } from '../../utils/freshEdit.js'
import { markCustomerBooked, openBookingOf, openBookingAsk } from '../../utils/bookingSync.js'
import { showToast, getState, on } from '../../core/store.js'
import { companyScopeFilters, myEffectiveCompanyId } from '../../core/companyScope.js'
import { getVisibilityScope, scopeIncludesRecord, normName, isProgramOwner } from '../../core/hierarchy.js'
import { openSheetReconcile } from '../../utils/sheetReconcileModal.js'
import { bookingNextStep } from '../../utils/bookingNext.js'
import { formatDate, timeAgo, formatPhone, formatCurrency, initials, fullName, todayBangkok, toDate } from '../../utils/format.js'
import { latestNegFor, negLine, negQuoteTip, quotesByCustomer } from '../../utils/customerSalesLines.js'
import { pickFinApp, finAppLine, finNextTip } from '../../utils/finDocList.js'
import { tradeInLine } from '../../utils/tradeInQuote.js'
import { customerCallHint } from '../../utils/callTimes.js'
import { openQuickDatePop } from '../../utils/quickDatePop.js'
import { newBookingNo } from '../../utils/bookingNo.js'
import { openModal, confirmDialog } from '../../utils/modal.js'
import { exportToExcel, openImportModal } from '../../utils/importExport.js'
import { renderSheetGrid } from './bookingSheetGrid.js'
import { customerColumns, customerPatch, withGridFields } from '../../utils/customerGrid.js'
import { isPhoneLayout } from '../../utils/phoneLayout.js'
import { navigate } from '../../core/router.js'
import { getSalesStaff } from '../../data/masterData.js'
import {
  getFollowUpRecommendation, getBookingDiagnosis, isModelInStock,
  deriveInitialStage, shouldAutoPromoteToPP,
} from '../../core/customerInsights.js'
import { aiSalesCloser, isAiEnabled, suggestCustomerReply } from '../../utils/ai.js'
import { buildCustomerBrief, addDaysIso, catalogContext, modelFacts, modelMatches } from '../../utils/salesAi.js'
import { flatMonthly } from '../../utils/installment.js'
import { normalizeProgram, carSummary, PROGRAM_TYPES } from '../../utils/salesPrograms.js'
import { customerPrograms, promoLines } from '../../utils/campaignLeads.js'
import { getVehicles } from '../../data/vehicleDatabase.js'
import { maskContacts } from '../../utils/leadText.js'
import { enhanceMics, bindMic, hasSpeechInput } from '../../utils/micInput.js'
import { matchesSearch, parseSmartQuery } from '../../utils/customerSearch.js'
import { stockLine } from '../../utils/stockLine.js'
import { heuristicScore, sourceConversion } from '../../utils/leadScore.js'
import { salesSignals, salesSteps } from '../../utils/salesBoost.js'
import { modelKey } from '../../utils/orderNeeds.js'
import { OCCUPATIONS } from '../../utils/financeMatch.js'
import { openQuickLead, findDuplicate } from '../../utils/quickLead.js'
import { openLineLinkQr, lineLinkState } from '../../utils/lineLink.js'
import { myName } from '../../utils/myName.js'
import { planLeadImport } from '../../utils/leadImport.js'
import { scheduleLeadFollowups, closeAutoLeadFollowups, closeQuotesForLostCustomer, closeQuoteFollowupsFor, settleAfterBooking } from '../../utils/leadFollowups.js'
import { pendingFollowupsFor, followupWindowFilters, followupStatusByCustomer, matchFollowupFilter, QUIET_DAYS, quietDays } from '../../utils/customerFollowups.js'
import { reasonChipsHtml, bindReasonChips } from '../../utils/lostReason.js'
import { mailHref } from '../../utils/callLink.js'
import { openAddFollowup, offerNextFollowup } from '../../utils/addFollowupModal.js'
import { touchCustomerContact, logLineSent } from '../../utils/customerContact.js'
import { pushRecentCustomer } from '../../utils/recentCustomers.js'
import { armCallLog } from '../../utils/callLogger.js'
import { buildCallQueue, openCallQueue } from '../../utils/callQueue.js'
import { callStats } from '../../utils/callStats.js'
import { openTestDriveForm, loadUpcomingTestDrive, loadTestDrivesFor, mentionsTestDrive } from '../../utils/testDriveForm.js'
import { moveFollowupsOnReassign } from '../../utils/leadAssign.js'
import { escHtml as __escA } from '../../utils/escape.js'
import { copyText } from '../../utils/copyText.js'
import { pushLineToCustomer, lineSendBtnHtml } from '../../utils/customerLinePush.js'
import { escHtml } from '../../utils/escape.js'
import { prepChipsHtml } from '../../utils/deliveryPrep.js'
import { bookingJourneyLine } from '../../utils/bookingJourney.js'
import { quickChips } from '../../utils/lamiCommands.js'
import { salesOptionsHtml } from '../../utils/defaultSalesperson.js'
import { stripTitle } from '../../../workers/greetName.js'

let readyByModel = new Map() // (v1.0.1425) modelKey → รถพร้อมขายในสต็อก
// (v1.0.2123) งานขายจริง (ไฟแนนซ์/ใบเสนอ/ทดลองขับ/รถเทิร์น) ปรับคะแนนโอกาสปิด — แคชต่อลูกค้า (ตารางเรียงตามคะแนนเรียกซ้ำบ่อย)
let salesCtx = null, salesCtxP = null
let boostCache = new WeakMap()
const boostOf = c => { if (!salesCtx || !c) return null; let b = boostCache.get(c); if (!b) { b = salesSignals(c, salesCtx); boostCache.set(c, b) } return b }
let leadConv = null // (v1.0.1417) อัตราปิดจริงรายช่องทาง คำนวณใหม่ทุกครั้งที่โหลดลูกค้า
const pendingFuCount = new WeakMap() // ลูกค้า → จำนวนนัดค้าง (ใช้ตัดสินว่าควรเสนอนัดครั้งถัดไปหลังโทรไหม)

// แถบ "โอกาสปิด" เล็กๆ ใต้อุณหภูมิ — เฉพาะ Lead/Prospect ที่ยังไม่เสียดีล (สูตรใน utils/leadScore.js)
function scoreBar(c) {
  if (c.isLost || !['lead', 'pp'].includes(c.stage)) return ''
  const { score, signals } = heuristicScore(c, Date.now(), { conv: leadConv, boost: boostOf(c) })
  const color = score >= 80 ? 'var(--danger)' : score >= 60 ? 'var(--warning)' : 'var(--text-muted)'
  return `<div title="โอกาสปิดการขาย ${score}%\n${escHtml(signals.join('\n'))}" style="margin-top:4px;display:flex;align-items:center;gap:4px;font-size:0.62rem;color:var(--text-muted)">
    <div style="width:44px;height:4px;border-radius:2px;background:var(--surface-2);overflow:hidden"><div style="height:100%;width:${score}%;background:${color}"></div></div>${score}%</div>`
}

// 🧮 คิดค่างวดคร่าวๆ ในหน้าลูกค้า (ลูกค้าถามบ่อยที่สุด "ผ่อนเดือนละเท่าไหร่") — ใช้ราคาจากฐานข้อมูลรถ
function calcHtml(c) {
  const vs = modelMatches(carWanted(c), getVehicles(), 6).filter(v => v.price > 0)
  if (!vs.length) return ''
  // มีงบในใจ → เลือกรุ่นย่อยแพงสุดที่ไม่เกินงบให้ก่อน (ไม่มีรุ่นไหนอยู่ในงบ = รุ่นถูกสุด)
  const budget = Number(c.budget) || 0
  const fit = budget ? vs.reduce((best, v, i) => v.price <= budget && (best < 0 || v.price > vs[best].price) ? i : best, -1) : -1
  const opt = (arr, sel, fmt) => arr.map(x => `<option value="${__escA(x)}" ${x === sel ? 'selected' : ''}>${fmt(x)}</option>`).join('')
  return `<div id="wk-calc" style="margin-top:6px;padding:8px;border:1px dashed var(--border);border-radius:8px">
    <div style="font-weight:600;margin-bottom:6px">🧮 ผ่อนเดือนละเท่าไหร่ (คร่าวๆ)</div>
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(120px,100%),1fr));gap:6px">
      <select class="input" id="wk-calc-v" style="font-size:0.76rem">${vs.map((v, i) => `<option value="${__escA(i)}" data-p="${v.price}" ${i === fit ? 'selected' : ''}>${escHtml(v.variant || v.model)} · ${Number(v.price).toLocaleString('en-US')}</option>`).join('')}</select>
      <select class="input" id="wk-calc-d" style="font-size:0.76rem">${opt([0, 10, 15, 20, 25, 30, 40], 20, x => `ดาวน์ ${x}%`)}</select>
      <select class="input" id="wk-calc-m" style="font-size:0.76rem">${opt([48, 60, 72, 84], 72, x => `${x} งวด`)}</select>
      <label style="display:flex;align-items:center;gap:4px;font-size:0.72rem;white-space:nowrap">ดอก <input class="input" id="wk-calc-r" type="number" step="0.01" min="0" placeholder="?" value="" style="width:72px;font-size:0.76rem" title="ดอกเบี้ยต่อปี (flat)"> %/ปี</label>
    </div>
    <div id="wk-calc-out" style="margin-top:6px"></div>
  </div>`
}
// (v1.0.1364) ปุ่ม 💚 ส่ง LINE ข้างปุ่มคัดลอก — ลูกค้าผูก LINE แล้วส่งเข้าแชตให้เลย ไม่ต้องคัดลอกไปวาง (พนักงานกดเองเท่านั้น)
async function sendLineFromDetail(c, text, btn) {
  if (btn) btn.disabled = true
  try {
    await pushLineToCustomer(c, text)
    showToast(`💚 ส่งเข้า LINE ของ ${c.firstName || 'ลูกค้า'} แล้ว`, 'success')
    logLineSent(c.id, text)
  } catch (e) { showToast('❌ ส่ง LINE ไม่สำเร็จ: ' + (e?.message || e), 'error') }
  finally { if (btn) btn.disabled = false }
}
function bindCalc(root, c) {
  const box = root.querySelector('#wk-calc')
  if (!box) return
  const $ = id => box.querySelector('#' + id)
  const run = () => {
    const sel = $('wk-calc-v').selectedOptions[0]
    const price = Number(sel?.dataset.p) || 0
    if (rateVal($('wk-calc-r').value) === null) { $('wk-calc-out').innerHTML = `<div style="color:var(--text-muted)">ดาวน์ ${Math.round(price * $('wk-calc-d').value / 100).toLocaleString('en-US')} บาท · ใส่ดอกเบี้ยเพื่อดูค่างวด</div>`; return }
    const r = flatMonthly(price, $('wk-calc-d').value, $('wk-calc-m').value, $('wk-calc-r').value)
    const txt = `${sel?.textContent.split(' · ')[0] || ''} ราคา ${price.toLocaleString('en-US')} บาท\nดาวน์ ${$('wk-calc-d').value}% (${r.down.toLocaleString('en-US')} บาท) ผ่อน ${$('wk-calc-m').value} งวด\nประมาณเดือนละ ${r.monthly.toLocaleString('en-US')} บาท (ดอกเบี้ย ${$('wk-calc-r').value}% ต่อปี)\n*ตัวเลขเบื้องต้น อัตราจริงขึ้นกับการอนุมัติของไฟแนนซ์`
    $('wk-calc-out').innerHTML = `<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap"><div>ยอดจัด ${r.loan.toLocaleString('en-US')} · <b style="font-size:1rem;color:var(--primary)">≈ ${r.monthly.toLocaleString('en-US')} บาท/เดือน</b></div><span style="display:flex;gap:6px;flex-wrap:wrap"><button type="button" class="btn btn-secondary btn-xs" id="wk-calc-show" title="หันจอให้ลูกค้าดูค่างวดตัวใหญ่">📺 โชว์ลูกค้า</button><button type="button" class="btn btn-secondary btn-xs" id="wk-calc-copy">📋 คัดลอกส่งลูกค้า</button>${lineSendBtnHtml(c, 'wk-calc-line')}</span></div>`
    // (v1.0.2156) 📺 โชว์ลูกค้า: รุ่นย่อย ราคา ค่างวด ตารางดาวน์ + โปรเดือนนี้ของรุ่นนี้ ตัวใหญ่
    $('wk-calc-show').addEventListener('click', () => {
      let promos = []
      try { promos = JSON.parse(root.querySelector('#wk-promos')?.dataset.lines || '[]') } catch { promos = [] }
      const title = [c.interestedModel, sel?.textContent.split(' · ')[0]].filter(Boolean).join(' ')
      import('../../utils/showCustomer.js').then(m => m.openShowCustomer(m.modelShowCard({ title, customerName: fullName(c), price, downPct: Number($('wk-calc-d').value), term: Number($('wk-calc-m').value), rate: Number($('wk-calc-r').value), promos })))
    })
    $('wk-calc-copy').addEventListener('click', async () => {
      await copyText(txt, '📋 คัดลอกแล้ว วางใน LINE ได้เลย', 'คัดลอกไม่สำเร็จ')
    })
    $('wk-calc-line')?.addEventListener('click', e => sendLineFromDetail(c, txt, e.currentTarget))
  }
  // (v1.0.3274) ดอกเบี้ยเริ่มจากเรทที่ร้านตั้งไว้ (แคมเปญของรุ่นนี้ทับทีหลังใน fillPromos) · ไม่มี = เว้นว่าง ไม่ใส่ 2.79 ให้เอง
  let banks = null, typed = false
  const fitShop = () => {
    if (!banks) return
    const r = pickShopRate({ banks }, { months: Number($('wk-calc-m').value) })
    if (r) $('wk-calc-r').dataset.shop = r.rate; else delete $('wk-calc-r').dataset.shop
    if (!typed && !$('wk-calc-r').dataset.camp) $('wk-calc-r').value = r?.rate ?? ''
  }
  $('wk-calc-r').addEventListener('input', e => { if (e.isTrusted) typed = true })
  $('wk-calc-m').addEventListener('input', fitShop)
  ;['wk-calc-v', 'wk-calc-d', 'wk-calc-m', 'wk-calc-r'].forEach(id => $(id).addEventListener('input', run))
  run()
  loadShopRates().then(r => { banks = r.banks; if (box.isConnected) { fitShop(); run() } }).catch(() => {})
}

// 🎁 แคมเปญที่ลูกค้าได้วันนี้สำหรับรุ่นที่สนใจ (โหลดครั้งเดียวต่อ 10 นาที) — เซลส์ตอบลูกค้าได้ทันทีไม่ต้องเปิดหน้าแคมเปญ
let __prepBk = null // (v1.0.1569) ใบจองล่าสุดไว้ดูว่าร้านใช้ช่องขั้นเตรียมส่งมอบช่องไหน
let __progCache = null
let __progAt = 0
function loadPrograms() {
  if (__progCache && Date.now() - __progAt < 600000) return __progCache
  __progAt = Date.now()
  __progCache = listDocs('sales_programs', [], 'dateFrom', 'desc', 1000)
    .then(rows => rows.filter(r => !r.deleted).map(r => ({ ...normalizeProgram(r), id: r.id })))
    .catch(() => { __progAt = 0; return [] })
  return __progCache
}
function customerPromos(c, programs) {
  const brand = modelMatches(c.interestedModel, getVehicles(), 1)[0]?.brand || ''
  const list = customerPrograms(programs, c.interestedModel, { brand, today: todayBangkok() })
  return list.length ? { list, s: carSummary(list), lines: promoLines(list) } : null
}
async function fillPromos(root, c) {
  const box = root.querySelector('#wk-promos')
  if (!box) return
  const r = customerPromos(c, await loadPrograms())
  if (!box.isConnected) return
  if (!r) { box.innerHTML = '<span style="font-size:0.7rem;color:var(--text-muted)">ไม่มีแคมเปญที่ใช้กับรุ่นนี้วันนี้</span>'; return }
  box.innerHTML = `<div style="padding:8px;border-radius:8px;background:color-mix(in srgb,var(--success) 10%,transparent);border:1px solid color-mix(in srgb,var(--success) 30%,transparent)">
    <div style="font-weight:600;margin-bottom:4px">🎁 แคมเปญวันนี้ (${r.list.length})</div>
    ${r.lines.map(x => `<div>• ${escHtml(x)}</div>`).join('')}
    <div style="margin-top:4px;font-size:0.68rem;color:var(--text-muted)">${r.list.map(p => escHtml(`${PROGRAM_TYPES[p.type]?.short || ''} ${p.title}`.trim())).join(' · ')}</div>
  </div>`
  box.dataset.lines = JSON.stringify(r.lines)
  const rate = root.querySelector('#wk-calc-r')
  if (r.s.bestRate && rate) {
    rate.dataset.camp = '1'
    rate.value = r.s.bestRate.rate
    const m = root.querySelector('#wk-calc-m'), d = root.querySelector('#wk-calc-d')
    if (m && [...m.options].some(o => +o.value === r.s.bestRate.months)) m.value = r.s.bestRate.months
    if (d && [...d.options].some(o => +o.value === r.s.bestRate.down)) d.value = r.s.bestRate.down
    rate.dispatchEvent(new Event('input'))
    // (v1.0.2940) เปลี่ยนดาวน์/งวด → ใช้ดอกเบี้ยที่เงื่อนไขนั้นได้จริง (เดิมลดดาวน์แล้วยังค้างเรทพิเศษที่บังคับดาวน์สูง) · พิมพ์ดอกเอง = ไม่แตะ
    let typed = false
    rate.addEventListener('input', e => { if (e.isTrusted) typed = true })
    ;[m, d].forEach(x => x?.addEventListener('input', () => {
      if (typed) return
      rate.value = bestProgramRate(programRates(r.list, { today: todayBangkok() }), m.value, d.value)?.rate ?? rate.dataset.shop ?? ''
      rate.dispatchEvent(new Event('input'))
    }))
  }
}

// (v1.0.1209) ลูกค้าเดิมกรอกฟอร์ม/สแกน QR เข้ามาอีกครั้งใน 3 วัน และยังไม่มีใครโทรกลับ (reEnquiredAt จากระบบรับลีด)
function backBadge(c) {
  const at = toDate(c.reEnquiredAt)
  if (!at || Date.now() - at.getTime() > 3 * 86400000) return ''
  const contacted = toDate(c.lastContactAt)
  if (contacted && contacted > at) return ''
  return `<div style="margin-top:3px"><span class="badge badge-danger" style="font-size:0.62rem" title="ทักเข้ามาอีกครั้ง ${escHtml(timeAgo(c.reEnquiredAt))}">📣 ทักกลับมา</span></div>`
}

// หมวดเหตุผลเสียดีลยอดนิยม (ปุ่มลัดในหน้าต่างมาร์คเสียดีล) — รายงานสัปดาห์นับรวมตามคำแรกก่อนเครื่องหมาย "-"

const STAGE = {
  lead:      { label: '🧲 Lead',        short: 'Lead',       badge: 'accent',  color: '#06B6D4' },
  pp:        { label: '📇 Prospect',    short: 'Prospect',   badge: 'primary', color: '#5B9BFF' },
  booking:   { label: '📝 จองแล้ว',     short: 'จองแล้ว',    badge: 'warning', color: '#F59E0B' },
  delivered: { label: '✅ ส่งมอบแล้ว',  short: 'ส่งมอบแล้ว', badge: 'success', color: '#10B981' },
}
const STAGE_ORDER = ['lead', 'pp', 'booking', 'delivered']
// (v1.0.2161) ปุ่ม "ขั้นต่อไป" ในรายละเอียดลูกค้า
const JOURNEY_GO = { contact: 'โทรหาลูกค้า', td: 'นัดทดลองขับ', quote: 'ทำใบเสนอราคา', fin: 'ยื่นไฟแนนซ์', book: 'ทำใบจอง' }

const TEMP = {
  hot:  { label: '🔴 Hot',  badge: 'danger' },
  warm: { label: '🟡 Warm', badge: 'warning' },
  cold: { label: '🔵 Cold', badge: 'accent' },
}

const SOURCE = {
  facebook: '📘 Facebook', line: '💚 LINE', tiktok: '🎵 TikTok', instagram: '📸 Instagram', 'walk-in': '🚶 Walk-in',
  referral: '🤝 คนแนะนำ', google: '🔍 Google', website: '🌐 เว็บไซต์', phone: '📱 โทรเข้า', event: '🎪 บูธ/อีเวนต์', other: '📌 อื่นๆ',
}

const URGENCY = {
  high:   { label: '🔥 ด่วน',    badge: 'danger' },
  medium: { label: '⏱ ปานกลาง', badge: 'warning' },
  low:    { label: '· ปกติ',    badge: 'secondary' },
}

const LOG_ICONS = { call: '📞', line: '💚', email: '📧', visit: '🚶', note: '📝' }
const LOG_LABELS = { call: 'โทรศัพท์', line: 'LINE', visit: 'เข้าโชว์รูม', email: 'อีเมล', note: 'บันทึก' }
const NOTE_TYPE_ICONS = { call: '📞', visit: '🤝', chat: '💬', email: '📧', internal: '📌' }
const NOTE_TYPE_LABELS = { call: 'โทรศัพท์', visit: 'เข้าพบ', chat: 'แชท/LINE', email: 'อีเมล', internal: 'บันทึกภายใน' }

// ผูกใบจองแล้วแต่ stage ยังค้างเป็น Lead/Prospect → แสดงว่าจองแล้ว (ใบจองถูกยกเลิก ระบบล้าง bookingId ให้เอง)
const shownStage = c => c.bookingId && ['lead', 'pp'].includes(c.stage) ? 'booking' : c.stage

export default async function CustomersPage(container) {
  const myGen = container.__routerGen
  seedDemoData()

  let customers = []
  let filtered = []
  let search = ''
  let stageFilter = 'all'
  let lostOnly = false
  let salesFilter = ''
  let sourceFilter = ''
  // (v1.0.991) เปิดจากหน้าช่องทางโซเชียล > บัญชี → ดูเฉพาะลูกค้าที่มาจากบัญชีนั้น (?acc=id&accName=ชื่อ)
  const accQ = new URLSearchParams(window.location.search)
  let accFilter = accQ.get('acc') || ''
  const accName = accQ.get('accName') || ''
  // (v1.0.1002) เปิดจากรายละเอียดงานออกบูธ → ลูกค้าจากงานนั้น (?event=id&eventName=ชื่อ&fu=quiet)
  let evFilter = accQ.get('event') || ''
  const evName = accQ.get('eventName') || ''
  let fuFilter = ['quiet', 'hot'].includes(accQ.get('fu')) ? accQ.get('fu') : ''
  let autoAiOnce = false // เปิดจากหน้า "งานของฉันวันนี้" ด้วย ?ai=1 → กด "AI ช่วยปิดการขาย" ให้อัตโนมัติครั้งเดียว
  let sortMode = 'urgent' // urgent = ด่วนก่อน (เดิม) · quiet = เงียบนานสุดก่อน · new = เพิ่มล่าสุดก่อน
  let fuStatus = null // โหลดนัดติดตามเฉพาะตอนเลือกตัวกรองนัดครั้งแรก (ไม่ให้ทุกคนเสียเวลาโหลด)
  // (v1.0.963) มุมมอง: 'sheet' = ตารางแบบ Google Sheet แก้ในช่องได้เลย · 'list' = รายการ/การ์ดเดิม (จำไว้ในเครื่อง)
  // ค่าเริ่มต้น: เจ้าของ/แอดมินบนจอคอม = Sheet (คนคีย์ข้อมูล) · เซลส์และมือถือ = รายการ (เรียงตามความด่วน)
  // (v1.0.2146) มือถือจำมุมมองแยกจากคอม (เคยกด "แบบ Sheet" บนคอม/มือถือครั้งเดียว ไม่ทำให้อีกเครื่องเปิดตารางกว้าง)
  const isPhoneView = () => globalThis.document?.documentElement?.dataset?.device === 'mobile'
  const moreMemo = {}
  const VIEW_KEY = globalThis.document?.documentElement?.dataset?.device === 'mobile' ? 'cust-view-m' : 'cust-view'
  let viewMode = (() => { try { return localStorage.getItem(VIEW_KEY) || '' } catch { return '' } })()
  const defaultView = () => (!isPhoneLayout() && window.innerWidth >= 768 &&
    (isProgramOwner() || ['owner', 'admin'].includes(getState('role') || getState('user')?.role)) ? 'sheet' : 'list')
  let sheetDraft = null, drawViews = null
  let sheetSort = { f: '', dir: 1 }
  let sheetHideEmpty = false
  const gridInstance = Math.random().toString(36).slice(2)
  const pendingCell = new Map() // ค่าก่อนแก้ (ตารางใส่ค่าใหม่ในแถวก่อนบันทึกเสร็จ) — ใช้ย้ายนัดเมื่อเปลี่ยนผู้ดูแล

  // (v1.0.467) เปลี่ยนจาก getMyTeamNames() (มี fallback ผ่อนปรนให้ manager ที่ไม่มีลูกทีมจริงเห็นทุกคนแทน)
  // มาใช้ getVisibilityScope() ตามนโยบายที่เจ้าของระบบยืนยันไว้เข้มงวด — "เห็นเฉพาะผู้ใต้บังคับบัญชาโดยตรง
  // ลงไปเท่านั้น ไม่สามารถดูข้ามทีม ข้ามบริษัทได้ ไม่มีข้อยกเว้น" — แอดมิน/เจ้าของบริษัท/groupWide/เจ้าของ
  // โปรแกรม เห็นทุกคนในขอบเขตที่อนุญาตอยู่แล้วจาก companyScopeFilters() ระดับ query (ownScopeActive=false
  // ไม่ต้องกรองซ้ำ) ส่วนคนอื่นทั้งหมด (รวม manager ที่ไม่มีลูกทีมเชื่อมไว้) ถูกจำกัดเห็นแค่ตัวเอง/ลูกทีมจริง
  // เสมอ ไม่มี fallback เห็นกว้างขึ้นอีกต่อไป — เทียบชื่อแบบ normalize เหมือนเดิมเพราะ assignedTo เป็นข้อความ
  // อิสระที่พิมพ์เอง ไม่ใช่ uid ผูกตรงๆ
  const myDisplayName = getState('user')?.displayName || ''
  const visScope = await getVisibilityScope()
  const ownScopeActive = !visScope.unrestricted && !visScope.companyOnly
  const myTeamNames = visScope.names || new Set([normName(myDisplayName)])

  async function loadData() {
    // softDelete() ไม่ได้ลบเอกสารจริง แค่ตั้ง deleted:true (กู้คืนได้ใน 30 วันตามที่แจ้งผู้ใช้) — ถ้าไม่กรอง
    // ออกตรงนี้ ลูกค้าที่ "ลบ" ไปแล้วจะยังโผล่กลับมาในตาราง/สถิติทุกครั้งที่โหลดใหม่หรือมี snapshot ใหม่เข้ามา
    try { customers = (await listDocs('customers', companyScopeFilters(), 'createdAt', 'desc', 400)).filter(c => !c.deleted) } catch { customers = [] }
    try { leadConv = sourceConversion(customers) } catch { leadConv = null }
    applyFilter()
  }

  // (v1.0.2123) โหลดงานขายจริงครั้งเดียวต่อการเปิดหน้า → คะแนนโอกาสปิดในตาราง/เรียงตามคะแนน
  salesCtx = null; boostCache = new WeakMap()
  salesCtxP = (async () => {
    try {
      const [finApps, quotes, testDrives, tradeIns] = await Promise.all([['finance_applications', 'submittedDate'], ['quotations', 'createdDate'], ['test_drives', 'date'], ['trade_ins', 'date']].map(([col, o]) => listDocs(col, companyScopeFilters(), o, 'desc', 1500).catch(() => undefined)))
      if (container.__routerGen !== myGen) return
      salesCtx = { finApps, quotes, testDrives, tradeIns }; boostCache = new WeakMap()
      applyFilter()
    } catch { /* ไม่มีสิทธิ์ = คะแนนแบบเดิม */ }
  })()

  // (v1.0.1425) รถพร้อมขายแยกรุ่น (ครั้งเดียวต่อการเปิดหน้า) → ป้าย "🚗 พร้อมขาย N คัน" ข้างรุ่นที่ลูกค้าสนใจ
  ;(async () => {
    try {
      const vs = await listDocs('vehicles', companyScopeFilters(), 'arrivedAt', 'desc', 1000)
      if (container.__routerGen !== myGen) return
      const m = new Map()
      vs.filter(v => v && !v.deleted && ['available', 'pdi'].includes(v.status)).forEach(v => { const k = modelKey(v); if (k) m.set(k, (m.get(k) || 0) + 1) })
      readyByModel = m
      if (m.size) applyFilter()
    } catch { /* ไม่มีสต็อก/ไม่มีสิทธิ์ = ไม่แสดงป้าย */ }
  })()

  // Real-time: อัปเดตสดเมื่อมีคนอื่นเพิ่ม/แก้ไขลูกค้าจากเครื่องอื่น — แค่รีเฟรชสถิติ+ตาราง ไม่แตะช่องค้นหา
  let unsubCustomers = () => {}
  // (v1.0.453) การกรองตามบริษัทย้ายเข้า query จริงแล้ว (companyScopeFilters()) — ต้องยกเลิก subscription
  // เก่าแล้วยิงใหม่ทุกครั้งที่ activeCompanyFilter (ตัวกรอง Topbar) เปลี่ยน ไม่งั้นตัวกรองจะหยุดทำงาน
  function startWatchCustomers() {
    unsubCustomers()
    unsubCustomers = watchDocs('customers', companyScopeFilters(), 'createdAt', 'desc', 400, rows => {
      if (container.__routerGen !== myGen) { unsubCustomers(); return }
      customers = rows.filter(c => !c.deleted)
      try { leadConv = sourceConversion(customers) } catch { leadConv = null }
      applyFilter()
    })
  }
  startWatchCustomers()
  const offCompanyFilter = on('activeCompanyFilter', startWatchCustomers)

  function quickUrgency(c) {
    try { return getFollowUpRecommendation(c, []).urgency } catch { return 'low' }
  }

  // (v1.0.1007) ชุดฐานที่ผู้ใช้คนนี้เห็นจริง (ขอบเขตทีม + ตัวกรองบัญชี/งานบูธจากลิงก์) — การ์ดตัวเลขต้องนับจากชุดนี้
  // เดิมการ์ดนับลูกค้าทั้งหมดที่ query ได้ เซลส์เห็น "ทั้งหมด 18" แต่รายการว่าง (ไม่มีลูกค้าของตัวเองเลย)
  function inBase(c) {
    return (!ownScopeActive || scopeIncludesRecord(visScope, c.assignedTo, c)) && (!accFilter || c.sourceAccountId === accFilter) && (!evFilter || c.eventId === evFilter)
  }

  function applyFilter() {
    // (v1.0.453) การกรองตามบริษัทย้ายเข้า query จริงแล้ว (companyScopeFilters() ใน loadData()/
    // startWatchCustomers()) — ไม่ต้องกรองซ้ำที่นี่อีก
    const today = todayBangkok()
    const smartOpts = { isQuiet: c => ['lead', 'pp'].includes(c.stage) && !c.isLost && (quietDays(c, today) ?? 0) >= QUIET_DAYS }
    // บอกผู้ใช้ว่าระบบเข้าใจคำพิมพ์ว่าอะไร (เช่น "ร้อน s07" → 🔴 ลูกค้าร้อน + หา "s07")
    const smartEl = document.getElementById('cust-smart')
    if (smartEl) {
      const { labels, text } = parseSmartQuery(search)
      smartEl.innerHTML = labels.length ? `🧠 เข้าใจว่า: ${labels.map(l => `<span class="badge badge-primary">${escHtml(l)}</span>`).join(' ')}${text.length ? ` + หา “${escHtml(text.join(' '))}”` : ''}` : ''
      smartEl.style.display = labels.length ? '' : 'none'
    }
    filtered = customers.filter(c => {
      const matchSearch = matchesSearch(c, search, fullName, smartOpts)
      // ตรงกับตัวเลขบนการ์ด: การ์ดสถานะไม่นับลูกค้าที่เสียดีลแล้ว (ดูได้ที่การ์ด ⬛ เสียดีล)
      const matchStage = stageFilter === 'all' || (c.stage === stageFilter && !c.isLost)
      const matchLost = !lostOnly || c.isLost
      // '__none' = ลูกค้าที่ยังไม่มีผู้ดูแล (เช่น ทัก LINE OA เข้ามาเอง) — มอบให้เซลส์ได้ที่หน้า "งานของฉันวันนี้"
      const matchSales = !salesFilter || (salesFilter === '__none' ? !String(c.assignedTo || '').trim() : c.assignedTo === salesFilter)
      // (v1.0.1205) 'qr:*' / 'qr:booth' … = ลีดจากลิงก์/QR ของเราเอง (ดู utils/entryPoints.js)
      const matchSource = !sourceFilter || (sourceFilter === 'back' ? (() => { const t = toDate(c.reEnquiredAt); return !!t && Date.now() - t.getTime() <= 7 * 86400000 })() : sourceFilter.startsWith('qr:') ? (sourceFilter === 'qr:*' ? !!entryPointOf(c) : entryPointOf(c) === sourceFilter.slice(3)) : sourceFilter === 'other' ? !SOURCE[normSource(c.source)] || normSource(c.source) === 'other' : normSource(c.source) === sourceFilter)
      const matchOwn = inBase(c)
      const matchFu = matchFollowupFilter(c, fuFilter, fuStatus, today)
      return matchSearch && matchStage && matchLost && matchSales && matchSource && matchOwn && matchFu
    })
    const rank = { high: 0, medium: 1, low: 2 }
    const qd = c => quietDays(c, today) ?? -1
    filtered.sort((a, b) => {
      if (!!a.isLost !== !!b.isLost) return a.isLost ? 1 : -1
      if (sortMode === 'quiet') return qd(b) - qd(a)
      const newer = (toDate(b.createdAt)?.getTime() || 0) - (toDate(a.createdAt)?.getTime() || 0) // createdAt เป็น Timestamp — new Date() ตรงๆ ได้ NaN
      if (sortMode === 'new') return newer
      if (sortMode === 'score') return heuristicScore(b, Date.now(), { conv: leadConv, boost: boostOf(b) }).score - heuristicScore(a, Date.now(), { conv: leadConv, boost: boostOf(a) }).score || newer
      const ua = rank[quickUrgency(a)], ub = rank[quickUrgency(b)]
      if (ua !== ub) return ua - ub
      return newer
    })
    renderStats()
    renderTable()
    drawViews?.()
  }

  function renderStats() {
    const base = customers.filter(inBase)
    STAGE_ORDER.forEach(k => {
      const el = document.getElementById(`stat-${k}`)
      if (el) el.textContent = base.filter(c => c.stage === k && !c.isLost).length
    })
    const lostEl = document.getElementById('stat-lost')
    if (lostEl) lostEl.textContent = base.filter(c => c.isLost).length
    const allEl = document.getElementById('stat-all')
    if (allEl) allEl.textContent = base.length
    const countEl = document.getElementById('cust-count')
    if (countEl) countEl.textContent = `${filtered.length} / ${base.length} รายการ`
    // (v1.0.2195) กรองแล้ว (เช่น Hot / ไม่ได้ติดต่อ / ค้นหา) → ปุ่มเดียวโทรไล่ทีละคนตามรายการที่เห็น
    const cqBtn = document.getElementById('cust-callq')
    if (cqBtn) {
      const n = filtered.length < base.length ? buildCallQueue(filtered.slice(0, 200).map(c => ({ cid: c.id })), filtered).length : 0
      cqBtn.style.display = n >= 2 ? '' : 'none'
      cqBtn.textContent = `📞 โทรไล่ทีละคน · ${n} คน (ตามที่กรองไว้)`
    }
  }

  function renderTable() {
    if (!viewMode) viewMode = defaultView()
    const tableWrap = container.querySelector('.cust-table-wrap')
    const sheetWrap = document.getElementById('sheet-view-wrap')
    if (tableWrap && sheetWrap) {
      tableWrap.style.display = viewMode === 'sheet' ? 'none' : ''
      sheetWrap.style.display = viewMode === 'sheet' ? '' : 'none'
      container.querySelectorAll('.cust-view-toggle [data-view]').forEach(b => { b.className = `btn btn-xs ${b.dataset.view === viewMode ? 'btn-primary' : 'btn-ghost'}` })
      if (viewMode === 'sheet') { renderCustSheet(sheetWrap); return }
    }
    const tbody = document.getElementById('cust-tbody')
    if (!tbody) return
    if (!filtered.length) {
      tbody.innerHTML = `<tr><td colspan="9"><div class="empty-state"><div class="empty-icon">👥</div><div class="empty-title">${customers.length ? 'ไม่มีใครตรงกับที่กรองไว้' : 'ยังไม่มีลูกค้า'}</div><div class="empty-desc">${customers.length ? 'ลองเปลี่ยนคำค้นหาหรือเอาตัวกรองออก' : 'เริ่มเพิ่มลูกค้าคนแรก'}</div></div></td></tr>`
      return
    }
    const today = todayBangkok()
    const quietBadge = c => {
      if (c.isLost || !['lead', 'pp'].includes(c.stage)) return ''
      const d = quietDays(c, today)
      return d != null && d >= QUIET_DAYS ? `<div style="color:var(--warning);font-size:0.68rem;margin-top:2px">💤 เงียบ ${d} วัน</div>` : ''
    }
    // (v1.0.2392) มือถือ: สร้างเฉพาะการ์ดที่แสดงจริง (25 แรก + ที่กดดูเพิ่ม) — เดิมสร้างครบ 400 ใบแล้วซ่อน หน้าค้าง ~1-2 วินาที
    const limit = isPhoneView() ? Math.max(25, moreMemo.shown || 0) : Infinity
    const rows = filtered.length > limit ? filtered.slice(0, limit) : filtered
    tbody.innerHTML = rows.map(c => {
      const st = STAGE[shownStage(c)] || { label: c.stage || 'ไม่ระบุ', badge: 'secondary' }
      const urgency = URGENCY[quickUrgency(c)]
      return `
      <tr class="cust-row ${c.isLost ? 'is-lost' : ''}" data-id="${c.id}"${TEMP[c.temperature] && !c.isLost ? ` data-temp="${c.temperature}"` : ''}>
        <td class="cc-name">
          <div style="display:flex;align-items:center;gap:10px">
            <div class="avatar avatar-md cust-row-avatar" style="background:${avatarColor(c)};color:#fff">${escHtml(initials(c.firstName, c.lastName))}</div>
            <div>
              <div style="font-weight:600;color:var(--text);white-space:nowrap">${escHtml(fullName(c))}${c.vip ? ' <span title="VIP">⭐</span>' : ''}${c.marketingConsent === 'no' ? ' <span title="ลูกค้าไม่รับข่าวสาร/โปรโมชัน (PDPA) — ส่งตามกลุ่มจะข้ามคนนี้">🔕</span>' : ''}</div>
              <div style="font-size:0.75rem;color:var(--text-muted)">${escHtml(c.email || '')}</div>
            </div>
          </div>
        </td>
        <td class="cc-contact${c.phone || c.lineId ? '' : ' cc-blank'}" style="white-space:nowrap">${formatPhone(c.phone) || '<span style="color:var(--text-muted)">-</span>'}${c.lineId ? `<div style="font-size:0.7rem;color:var(--text-muted)">💚 ${escHtml(c.lineId)}</div>` : ''}</td>
        <td class="cc-stage">
          <span class="badge badge-${st.badge}">${escHtml(st.label)}</span>
          ${c.isLost ? `<div style="margin-top:3px"><span class="badge badge-secondary" style="font-size:0.62rem">⬛ เสียดีล</span></div>` : ''}
          ${backBadge(c)}
        </td>
        <td class="cc-temp${c.temperature || scoreBar(c) ? '' : ' cc-blank'}">${c.temperature ? `<span class="badge badge-${TEMP[c.temperature]?.badge}" style="font-size:0.68rem">${TEMP[c.temperature]?.label ?? '-'}</span>` : scoreBar(c) ? '' : '<span style="color:var(--text-muted)">-</span>'}${scoreBar(c)}</td>
        <td class="cc-model${c.interestedModel ? '' : ' cc-blank'}" style="color:var(--text-2)">${escHtml(c.interestedModel || '-')}${c.interestedModel && c.interestedColor ? `<span style="color:var(--text-muted);font-size:0.72rem"> · ${escHtml(String(c.interestedColor).replace(/^สี/, ''))}</span>` : ''}${(() => { const n = c.interestedModel && !c.isLost && ['lead', 'pp'].includes(c.stage) ? readyByModel.get(modelKey({ model: c.interestedModel })) || 0 : 0
          return n ? `<div class="cc-ready" title="มีรถรุ่นนี้พร้อมขายในสต็อก — โทรปิดการขายได้เลย" style="font-size:0.66rem;color:var(--success);font-weight:700;white-space:nowrap">🚗 พร้อมขาย ${n} คัน</div>` : '' })()}</td>
        <td class="cc-src${c.source ? '' : ' cc-blank'}" style="color:var(--text-3);font-size:0.8rem">${c.source && SOURCE[normSource(c.source)] || escHtml(c.source) || '-'}</td>
        <td class="cc-urg">${!c.isLost ? `<span class="badge badge-${urgency.badge}" style="font-size:0.65rem">${urgency.label}</span>` : ''}</td>
        <td class="cc-age" style="color:var(--text-muted);font-size:0.8rem">${timeAgo(c.createdAt)}${quietBadge(c)}</td>
        <td class="cc-act">
          <div style="display:flex;gap:4px">
            ${!c.isLost && String(c.phone || '').replace(/[^\d+]/g, '').length >= 9 ? `<a class="btn btn-ghost btn-sm call-btn" href="tel:${String(c.phone).replace(/[^\d+]/g, '')}" title="โทรหา ${escHtml(fullName(c))}" aria-label="โทรหา ${escHtml(fullName(c))}">📞</a>` : ''}
            <button class="btn btn-ghost btn-sm edit-btn" data-id="${c.id}" title="แก้ไข">✏️</button>
            <button class="btn btn-ghost btn-sm del-btn" data-id="${c.id}" title="ลบ" style="color:var(--danger)">🗑</button>
          </div>
        </td>
      </tr>
    `}).join('')

    tbody.querySelectorAll('.cust-row').forEach(row => {
      row.addEventListener('click', e => {
        if (e.target.closest('.edit-btn,.del-btn,.call-btn')) return
        const c = filtered.find(x => x.id === row.dataset.id)
        if (c) openDetail(c)
      })
    })
    // (v1.0.2174) มือถือ: แสดง 25 รายแรก (เรียงด่วนก่อน) + ปุ่มดูเพิ่ม — ช่องค้นหายังหาได้ทุกคน
    if (rows.length < filtered.length) {
      const left = filtered.length - rows.length
      tbody.insertAdjacentHTML('beforeend', `<tr class="sm-more"><td colspan="99"><button type="button" class="btn btn-secondary sm-more" style="display:block;width:calc(100% - 24px);margin:10px 12px">⬇️ ${moreLabel(left, 25)}</button></td></tr>`)
      tbody.querySelector('button.sm-more').addEventListener('click', () => { moreMemo.shown = limit + 25; renderTable() })
    }
    // (v1.0.2163) ปุ่ม 📞 ในรายการ → วางสายกลับมาแล้วถามผลการโทรเหมือนในหน้ารายละเอียด
    tbody.querySelectorAll('.call-btn').forEach(a => a.addEventListener('click', () => {
      const c = customers.find(x => x.id === a.closest('.cust-row')?.dataset.id)
      if (c) armCallLog(c, { hasPending: () => (pendingFuCount.get(c) || 0) > 0 })
    }))
    tbody.querySelectorAll('.edit-btn').forEach(btn =>
      btn.addEventListener('click', () => {
        const c = customers.find(x => x.id === btn.dataset.id)
        if (c) openForm(c)
      })
    )
    tbody.querySelectorAll('.del-btn').forEach(btn =>
      btn.addEventListener('click', async () => {
        const c = customers.find(x => x.id === btn.dataset.id)
        const ok = await askDeleteCustomer(c)
        if (!ok) return
        try {
          await softDelete('customers', c.id)
        const calls = await afterCustomerDeleted(c)
          showToast(`ลบ ${fullName(c)} แล้ว${calls ? ` · ปิดนัดโทรที่ค้าง ${calls} นัด` : ''}`, 'success')
          await loadData()
        } catch { showToast('เกิดข้อผิดพลาด', 'error') }
      })
    )
  }

  // ── ตารางแบบ Sheet (v1.0.963) ─────────────────────────────────────────
  const CUST_COLS = customerColumns({ stage: STAGE, temp: TEMP, source: SOURCE })
  function setView(v) {
    viewMode = v
    try { localStorage.setItem(VIEW_KEY, v) } catch { /* */ }
    renderTable()
  }
  function renderCustSheet(wrap) {
    renderSheetGrid(wrap, {
      gridKey: 'customers', instance: gridInstance,
      columns: CUST_COLS, keyField: 'firstName', fixNo: null, fixName: 'firstName',
      keepCols: ['firstName', 'lastName', 'phone', 'stage'], totals: false,
      hint: 'กด # เพื่อเปิดแฟ้มลูกค้า (โทร นัด AI ประวัติ)',
      rows: withGridFields(filtered),
      draft: sheetDraft,
      get focusDraft() { return sheetDraft?.__focus },
      set focusDraft(v) { if (sheetDraft) sheetDraft.__focus = v },
      options: { models: modelSuggestions(), sales: getSalesStaff(), occupations: OCCUPATIONS },
      sort: sheetSort,
      hideEmpty: sheetHideEmpty,
      onSort: f => {
        sheetSort = sheetSort.f !== f ? { f, dir: 1 } : sheetSort.dir > 0 ? { f, dir: -1 } : { f: '', dir: 1 }
        renderTable()
      },
      onToggleEmpty: () => { sheetHideEmpty = !sheetHideEmpty; renderTable() },
      onAddRow: () => {
        if (!sheetDraft) sheetDraft = { __draft: true, firstName: '', stage: 'lead', assignedTo: myDisplayName || '' }
        sheetDraft.__focus = true
        renderTable()
      },
      onOpen: c => openDetail(c),
      onCancelDraft: () => { sheetDraft = null; renderTable() },
      patchFor: (c, col, v) => {
        const patch = customerPatch(c, col, v)
        pendingCell.set(c.id + '|' + col.f, { patch, prevOwner: c.assignedTo || '' })
        return patch
      },
      onSave: saveCustCell,
      onPasteMany: pasteCustCells,
      onCreate: createCustFromSheet,
    })
  }

  async function saveCustCell(c, col, value) {
    const key = c.id + '|' + col.f
    const pend = pendingCell.get(key)
    pendingCell.delete(key)
    const patch = pend?.patch || customerPatch(c, col, value)
    const prevOwner = pend ? pend.prevOwner : (c.assignedTo || ''), before = { ...c }
    await updateDocData('customers', c.id, patch)
    Object.assign(c, patch)
    const synced = await syncCustomerContact(c.id, before, c)
    if (synced) showToast(`📞${contactNote(synced)}`.replace(' · ', ' '), 'info')
    if (col.f === 'assignedTo' && value && normName(value) !== normName(prevOwner)) {
      const moved = await moveFollowupsOnReassign(c.id, prevOwner, value).catch(() => 0)
      if (moved) showToast(`ย้ายนัดติดตาม ${moved} นัดไปให้ ${value} แล้ว`, 'info')
    }
    if (col.f !== 'stage' && patch.stage === 'pp') showToast('🎉 อัปเกรดเป็น Prospect อัตโนมัติ (ได้เบอร์ติดต่อ/LINE แล้ว)', 'success')
    if ('stage' in patch) renderStats()
    return patch
  }

  // วางหลายช่องจาก Sheet/Excel: ถามยืนยันครั้งเดียว แล้วบันทึกทีละช่อง
  async function pasteCustCells(changes, badCount, lineCount) {
    if (!changes.length) { showToast(badCount ? `ข้อมูลที่วาง ${badCount} ช่องไม่ตรงกับตัวเลือก/ตัวเลข — ไม่ได้บันทึก` : 'ข้อมูลที่วางตรงกับของเดิมอยู่แล้ว', 'info'); return }
    const rowsTouched = new Set(changes.map(c => c.b.id)).size
    const ok = await confirmDialog({
      title: '📋 วางข้อมูลจาก Sheet',
      message: `จะแก้ ${changes.length} ช่อง ใน ${rowsTouched} แถว (วางมา ${lineCount} บรรทัด)` + (badCount ? `<br>ข้าม ${badCount} ช่องที่ไม่ตรงกับตัวเลือก/ตัวเลข` : ''),
      confirmText: 'วางเลย',
    })
    if (!ok) return
    let saved = 0, failed = 0
    for (const ch of changes) {
      try { await saveCustCell(ch.b, ch.col, ch.value); saved++ } catch { failed++ }
    }
    showToast(`✅ วางแล้ว ${saved} ช่อง${failed ? ` · ไม่สำเร็จ ${failed}` : ''}`, failed ? 'warning' : 'success')
    applyFilter()
  }

  // แถวใหม่: พิมพ์ชื่อแล้วบันทึกเป็นลูกค้าทันที (ทำเหมือนฟอร์มเพิ่มลูกค้า: สถานะเริ่มต้น บริษัท นัดติดตามอัตโนมัติ)
  async function createCustFromSheet(draft) {
    const { __draft, __focus, ...fields } = draft
    const base = {
      firstName: '', lastName: '', phone: '', lineId: '', email: '', interestedModel: '', budget: 0, occupation: '',
      monthlyIncome: 0, source: '', temperature: null, assignedTo: '', vip: false, notes: '', ...fields,
    }
    const stage = base.stage && base.stage !== 'lead' ? base.stage : deriveInitialStage(base)
    const payload = { ...base, stage, stageChangedAt: new Date().toISOString(), isLost: false, lostReason: '', lostAt: null, bookingId: null, tags: [], companyId: myEffectiveCompanyId() }
    try {
      const id = await createDoc('customers', payload)
      if (!customers.some(x => x.id === id)) customers.unshift({ ...payload, id })
      sheetDraft = null
      const fu = await scheduleLeadFollowups(payload, id).catch(() => 0)
      showToast(`✅ เพิ่ม ${payload.firstName} แล้ว${fu ? ` · นัดติดตาม ${fu} ครั้ง` : ''} — กรอกช่องอื่นต่อในแถวเดียวกันได้เลย`, 'success')
      applyFilter()
    } catch (err) {
      showToast('เพิ่มแถวไม่สำเร็จ — ' + (err?.message || 'ลองใหม่อีกครั้ง'), 'error')
      throw err
    }
  }

  // ── Detail Workspace — everything about this customer, one place, no page-hopping ──
  // รอหน้าต่างลูกค้าวาดเสร็จ แล้วกด "➡️ ขั้นต่อไป" (ลองสูงสุด ~3 วิ)
  function clickNextStep(tries = 0) {
    const b = [...document.querySelectorAll('.wk-js-go')].pop()
    if (b) { if (b.dataset.k !== 'contact') b.click(); return }
    if (tries < 15) setTimeout(() => clickNextStep(tries + 1), 200)
  }

  // (v1.0.2161) เส้นทางการขาย: ทำอะไรไปแล้ว ขั้นต่อไปคืออะไร (แตะขั้นต่อไปเพื่อทำเลย)
  // (v1.0.3254) ขั้นที่ข้ามไปโดยไม่มีบันทึก = ขีดสีเทา ไม่ติ๊กเขียว · วาดใหม่เมื่อใบจองโหลดเสร็จ (ดูผลไฟแนนซ์จากใบจอง)
  function journeyHtml(c, booking) {
    const j = salesSteps(c, { ...(salesCtx || {}), booking })
    if (!j.steps.length) return ''
    return `<div class="wk-journey">${j.steps.map(s => `<div class="wk-js${s.skipped ? ' skipped' : s.done ? ' done' : ''}${j.next?.key === s.key ? ' next' : ''}"${s.skipped && !s.unknown ? ` title="${s.label}: ไม่มีบันทึกในระบบ"` : ''}><span class="wk-js-i">${s.skipped ? '–' : s.done ? '✓' : s.icon}</span><span class="wk-js-l">${s.label}</span>${s.note ? `<span class="wk-js-n">${escHtml(s.note)}</span>` : s.skipped && !s.unknown ? '<span class="wk-js-n">ไม่มีบันทึก</span>' : ''}</div>`).join('')}</div>
            ${j.next && JOURNEY_GO[j.next.key] ? `<button type="button" class="btn btn-primary btn-sm wk-js-go" data-k="${j.next.key}">➡️ ขั้นต่อไป: ${JOURNEY_GO[j.next.key]}</button>` : ''}`
  }

  async function openDetail(c) {
    pushRecentCustomer(c) // (v1.0.2179) ➕ บนมือถือโชว์ลูกค้าที่เปิดล่าสุด
    const { el, close } = openModal({
      title: `👤 ${fullName(c)}`,
      size: 'xl',
      body: `
        ${/* (v1.0.2160) มือถือ: ปุ่มงานขายหลักอยู่บนสุด (เดิมใบเสนอ/ใบจองอยู่ท้ายหน้าต่าง ต้องเลื่อนลง ~1,500px) — คอมซ่อน (อยู่คอลัมน์ขวาแล้ว) */ ''}
        <div class="wk-quick">
          ${String(c.phone || '').replace(/[^\d+]/g, '') ? `<a class="wk-q" data-q="tel" href="tel:${String(c.phone).replace(/[^\d+]/g, '')}"><span>📞</span>โทร</a>` : ''}
          <button type="button" class="wk-q" data-q="wk-quote-btn"><span>📄</span>ใบเสนอ</button>
          ${!c.bookingId && !c.isLost ? '<button type="button" class="wk-q" data-q="wk-booking-btn"><span>📝</span>จอง</button>' : ''}
          ${!c.isLost ? '<button type="button" class="wk-q" data-q="wk-td-btn"><span>🚙</span>ลองขับ</button>' : ''}
          <button type="button" class="wk-q" data-q="note"><span>🗒️</span>บันทึก</button>
        </div>
        <div id="wk-journey-box">${journeyHtml(c)}</div>
        ${/* (v1.0.3264) มือถือ: คำแนะนำ+ช่องสั่งงานขึ้นก่อนรายละเอียด (ลำดับอยู่ใน mobile.css .wk-cols) */ ''}
        <div class="grid-2 wk-cols" style="gap:24px;align-items:flex-start">
          <div class="wk-col" style="display:flex;flex-direction:column;gap:18px">
            <div class="wk-main">
              <div class="c360-hero" data-temp="${c.isLost ? 'lost' : escHtml(c.temperature || '')}" style="display:flex;align-items:center;gap:14px;margin-bottom:10px">
                <div class="avatar avatar-xl c360-av" style="background:${avatarColor(c)};color:#fff;font-size:1.4rem">${escHtml(initials(c.firstName, c.lastName))}</div>
                <div style="min-width:0">
                  <div class="c360-name">${escHtml(fullName(c))}${c.vip ? ' ⭐' : ''}</div>
                  ${!c.isLost && !c.bookingId && ['lead', 'pp'].includes(c.stage) ? (sc => `<div title="${escHtml(sc.signals.join('\n'))}" style="font-size:0.72rem;color:var(--text-muted);margin-top:2px">🎯 โอกาสปิดการขาย <b style="color:${sc.score >= 80 ? 'var(--danger)' : sc.score >= 60 ? 'var(--warning)' : 'var(--text-2)'}">${sc.score}%</b></div>`)(heuristicScore(c)) : ''}
                  <div style="display:flex;gap:6px;margin-top:4px;flex-wrap:wrap">
                    <span class="badge badge-${STAGE[shownStage(c)]?.badge || 'secondary'}">${STAGE[shownStage(c)]?.label || escHtml(c.stage)}</span>
                    ${c.bookingId && !c.isLost ? '' : !c.isLost && ['lead', 'pp'].includes(c.stage)
                      ? `<span id="wk-temp" style="display:inline-flex;gap:3px" title="ความสนใจของลูกค้า — กดเพื่อเปลี่ยน">${Object.entries(TEMP).map(([k, v]) => `<button type="button" class="btn btn-xs wk-temp ${c.temperature === k ? `btn-${v.badge}` : 'btn-ghost'}" data-t="${k}">${v.label}</button>`).join('')}</span>`
                      : c.temperature ? `<span class="badge badge-${TEMP[c.temperature]?.badge}">${TEMP[c.temperature]?.label ?? '-'}</span>` : ''}
                    ${c.isLost ? `<span class="badge badge-secondary">⬛ เสียดีล</span>` : ''}
                  </div>
                </div>
              </div>
              <div class="c360-info" style="display:flex;flex-direction:column;gap:8px">
                ${c.nickname ? detail('🙂 ชื่อเล่น', escHtml(c.nickname)) : ''}
                ${detail('📱 โทร', c.phone && String(c.phone).replace(/[^\d+]/g, '') ? `<a id="wk-tel" href="tel:${String(c.phone).replace(/[^\d+]/g, '')}" style="color:var(--primary)">${formatPhone(c.phone)}</a>` : (formatPhone(c.phone) || '-'))}
                ${detail('💚 LINE', (c.lineId || c.lineUserId ? escHtml(c.lineId || 'LINE OA') : '<span style="color:var(--text-muted)">ยังไม่ผูก</span>') + (c.lineUserId ? ' <button class="btn btn-ghost btn-xs" id="wk-line-chat" title="เปิดห้องแชต LINE OA ของลูกค้าคนนี้">💬 แชต LINE</button>' : '') + (c.lineUserId ? `<div style="font-size:0.7rem;color:var(--text-muted)">${escHtml(lineLinkState(c).label)}</div>` : ' <button class="btn btn-ghost btn-xs" id="wk-line-link" title="ให้ลูกค้าสแกน QR ครั้งเดียว แล้วระบบส่งแจ้งสถานะรถ/นัดหมายทาง LINE ได้">🔗 ผูก LINE</button>'))}
                ${detail('📣 ข่าวสาร', c.marketingConsent === 'no'
                  ? `<span style="color:var(--warning)">🔕 ไม่รับข่าวสาร</span> <span style="font-size:0.7rem;color:var(--text-muted)">(ข้ามใน SMS/อีเมล/LINE ส่งตามกลุ่ม)</span> <button class="btn btn-ghost btn-xs" id="wk-consent" data-v="yes" title="ลูกค้าแจ้งว่ากลับมารับข่าวสารได้">↩️ ยินยอมอีกครั้ง</button>`
                  : `<span style="color:var(--text-muted)">รับได้</span> <button class="btn btn-ghost btn-xs" id="wk-consent" data-v="no" title="ลูกค้าแจ้งว่าไม่ต้องการรับข่าวสาร/โปรโมชัน (PDPA)">🔕 ลูกค้าขอไม่รับ</button>`)}
                ${c.email ? detail('📧 อีเมล', (() => { const h = mailHref(c.email, { subject: `สวัสดีคุณ${stripTitle(c.firstName || fullName(c))} — ${c.interestedModel ? 'ข้อมูลรถ ' + c.interestedModel : 'จากโชว์รูม'}`, body: `สวัสดีคุณ${stripTitle(c.firstName || fullName(c))}\n\n` }); return h ? `<a href="${escHtml(h)}" style="color:var(--primary);overflow-wrap:anywhere" title="เปิดแอปอีเมลพร้อมหัวเรื่อง">${escHtml(c.email)}</a> <a class="btn btn-ghost btn-xs" href="${escHtml(h)}">✉️ ส่งอีเมล</a>` : escHtml(c.email) })()) : ''}
                ${detail('🚗 สนใจ', escHtml(carWanted(c) || '-') + (c.interestedColor ? ` · สี${escHtml(c.interestedColor)}` : '') + (c.isLost ? '' : ' <button class="btn btn-ghost btn-xs" id="wk-td-btn" title="นัดลูกค้ามาทดลองขับ">🚙 นัดทดลองขับ</button>'))}
                ${(() => { const f = c.interestedModel ? modelFacts(carWanted(c), getVehicles(), 4) : []; return f.length ? `<details style="margin:-2px 0 2px;font-size:0.76rem"><summary style="cursor:pointer;color:var(--primary)">📋 ราคา/สเปครุ่นนี้ (ไว้ตอบลูกค้า)</summary><div style="display:flex;flex-direction:column;gap:4px;margin-top:6px">${f.map(x => `<div style="padding:6px 8px;border-radius:8px;background:var(--surface-2);line-height:1.45">${escHtml(x)}</div>`).join('')}<div id="wk-promos"></div><div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap"><span style="font-size:0.66rem;color:var(--text-muted)">ราคาตั้งจากฐานข้อมูลรถ</span><span style="display:flex;gap:6px"><button type="button" class="btn btn-secondary btn-xs" id="wk-facts-copy">📋 คัดลอกสเปคส่งลูกค้า</button>${lineSendBtnHtml(c, 'wk-facts-line')}</span></div>${calcHtml(c)}</div></details>` : '' })()}
                ${c.budget ? detail('💰 งบประมาณ', formatCurrency(c.budget)) : ''}
                ${c.occupation ? detail('💼 อาชีพ', escHtml(c.occupation)) : ''}
                ${c.monthlyIncome ? detail('💵 รายได้ต่อเดือน', formatCurrency(c.monthlyIncome)) : ''}
                ${c.monthlyDebt ? detail('➖ ผ่อนอยู่เดิมต่อเดือน', formatCurrency(c.monthlyDebt)) : ''}
                ${detail('📌 ที่มา', (c.source && SOURCE[normSource(c.source)] || escHtml(c.source) || '-') + (c.sourceAccountName ? ` · ${escHtml(c.sourceAccountName)}` : '') + (c.eventName ? ` · ${escHtml(c.eventName)}` : '') + (c.referralCode ? (c.referredByName ? ` · ${c.referredByFreelance ? '🧑‍💼 ฟรีแลนซ์' : 'แนะนำโดย'} ${escHtml(c.referredByName)} (${escHtml(c.referralCode)})` : ` · รหัสผู้แนะนำ ${escHtml(c.referralCode)}`) : '') + (c.utmCampaign && !c.eventName ? ` · ${c.utmMedium === 'qr' ? 'QR' : 'แคมเปญ'} ${escHtml(c.utmCampaign)}` : ''))}
                ${detail('👤 ผู้ดูแล', escHtml(c.assignedTo || '-'))}
                ${detail('📅 เพิ่มเมื่อ', formatDate(c.createdAt))}
                ${detail('📞 ติดต่อล่าสุด', `<span id="wk-last-contact">${c.lastContactAt ? timeAgo(c.lastContactAt) : 'ยังไม่มีบันทึก'}</span> <button class="btn btn-ghost btn-xs" id="wk-touch-btn" title="โทร/ทักลูกค้าแล้ว กดบันทึกไว้">✅ ติดต่อแล้ว</button>`)}
                ${c.reEnquiredAt && toDate(c.reEnquiredAt) ? detail('📣 ทักกลับมาล่าสุด', `${timeAgo(c.reEnquiredAt)}${c.reEnquiredModel ? ` · สนใจ ${escHtml(c.reEnquiredModel)}` : ''}${toDate(c.lastContactAt) && toDate(c.lastContactAt) > toDate(c.reEnquiredAt) ? ' · <span style="color:var(--success)">โทรกลับแล้ว</span>' : ' · <b style="color:var(--danger)">ยังไม่มีใครโทรกลับ</b>'}`) : ''}
                ${c.isLost ? detail('❌ เหตุผลเสียดีล', escHtml(c.lostReason || '-')) : ''}
                ${!c.isLost && c.prevLostReason ? detail('↩️ เคยเสียดีล', escHtml(c.prevLostReason)) : ''}
                ${(() => { /* ช่องที่ยังว่างรวมเป็นบรรทัดเดียว (เดิมขึ้น "-" ทีละแถว) กดแล้วเปิดแก้ไข */
                  const miss = [[c.lineId, '💚 LINE'], [c.budget, '💰 งบ'], [c.email, '📧 อีเมล'], [c.occupation, '💼 อาชีพ'], [c.monthlyIncome, '💵 รายได้']].filter(([v]) => !v).map(([, l]) => l)
                  return miss.length ? `<button type="button" id="wk-missing" class="btn btn-ghost btn-xs" style="justify-content:flex-start;text-align:left;white-space:normal;font-weight:400;color:var(--text-muted);border:1px dashed var(--border);padding:6px 10px">ยังไม่ได้กรอก: ${miss.join(' · ')} — กดเพื่อเติม</button>` : '' })()}
              </div>
              <div class="wk-acts" style="display:flex;gap:6px;flex-wrap:wrap;margin-top:12px">
                <button class="btn btn-secondary btn-sm" id="wk-edit-btn">✏️ แก้ไขข้อมูล</button>
                ${c.stage === 'lead' && (c.phone || c.lineId) ? `<button class="btn btn-primary btn-sm" id="wk-promote-btn">📇 มาร์คเป็น Prospect</button>` : ''}
                ${!c.isLost ? `<button class="btn btn-ghost btn-sm" id="wk-lost-btn" style="color:var(--danger)">⬛ มาร์คเสียดีล</button>` : `<button class="btn btn-ghost btn-sm" id="wk-unlost-btn">↩️ ยกเลิกเสียดีล</button>`}
              </div>
            </div>

            ${!c.isLost ? `<form id="wk-lami" class="lami-quick" autocomplete="off">
              <input class="input" id="wk-lami-in" maxlength="200" placeholder="${isPhoneView() ? '🪄 พิมพ์สั่งสั้นๆ' : '🪄 สั่งเร็ว เช่น พรุ่งนี้ 10 โมง hot'}" title="ตัวอย่าง: พรุ่งนี้ 10 โมง hot · โทรแล้ว สนใจผ่อน · ไม่รับสาย · จด ชอบสีขาว · ลองขับ เสาร์บ่าย 2" aria-label="สั่งงานลูกค้าคนนี้">
              ${hasSpeechInput() ? '<button type="button" class="btn btn-secondary btn-sm" id="wk-lami-mic" title="กดแล้วพูด เช่น พรุ่งนี้บ่ายสองโมง">🎤</button>' : ''}
              <button type="submit" class="btn btn-primary btn-sm">ทำ</button>
            </form>
            <div class="lami-chips" id="wk-lami-chips">${quickChips(c).map(t => `<button type="button" class="lami-chip" data-t="${escHtml(t)}">${escHtml(t.trim() || t)}</button>`).join('')}</div>
            <div id="wk-lami-slot" class="lp-cmdslot"></div>` : ''}

            <div id="wk-followup-panel">
              <div class="dash-h c360-h" style="font-weight:600;margin-bottom:6px;font-size:0.85rem"><span class="fx-chip fx-chip-sm">🧭</span> คำแนะนำการติดตาม</div>
              <div class="skeleton" style="height:56px;border-radius:10px"></div>
            </div>

            <div id="wk-fu-list-panel">
              <div class="dash-h c360-h" style="font-weight:600;margin-bottom:6px;font-size:0.85rem"><span class="fx-chip fx-chip-sm">📅</span> นัดติดตามที่ค้างอยู่</div>
              <div class="skeleton" style="height:40px;border-radius:10px"></div>
            </div>

            <div>
              <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px">
                <span class="dash-h c360-h" style="font-weight:600;font-size:0.85rem"><span class="fx-chip fx-chip-sm">📝</span> ไทม์ไลน์การติดต่อ</span>
                <button class="btn btn-secondary btn-xs" id="add-comm-btn">+ บันทึกการติดต่อ</button>
              </div>
              <div id="wk-timeline" style="display:flex;flex-direction:column;gap:8px;max-height:260px;overflow-y:auto">
                <div class="skeleton" style="height:48px;border-radius:10px"></div>
                <div class="skeleton" style="height:48px;border-radius:10px"></div>
              </div>
            </div>
          </div>

          <div style="display:flex;flex-direction:column;gap:18px">
            <div style="display:flex;gap:6px;flex-wrap:wrap">
              <button class="btn btn-primary btn-sm" id="wk-quote-btn">🧾 สร้างใบเสนอราคา</button>
              ${/* ลูกค้า walk-in จองเลยได้ตั้งแต่เป็น Lead ไม่ต้องย้ายเป็น Prospect ก่อน */ ''}${!c.bookingId && !c.isLost ? `<button class="btn btn-primary btn-sm" id="wk-booking-btn">📝 สร้างใบจอง</button>` : ''}
              <button class="btn btn-secondary btn-sm service-only" id="wk-jobcard-btn">🔧 เปิด Job Card</button>
              <button class="btn btn-secondary btn-sm" id="wk-docai-btn" title="ถ่ายรูป/โยนไฟล์เอกสารของลูกค้าคนนี้ ให้ AI อ่านแล้วบันทึกในแฟ้ม + ติ๊กเอกสารไฟแนนซ์">📎 ให้ AI อ่านเอกสาร</button>
              ${typeof MediaRecorder !== 'undefined' ? '<button class="btn btn-secondary btn-sm" id="wk-rec-btn" title="อัดเสียงคุยกับลูกค้าคนนี้ (แจ้งลูกค้าก่อน) AI สรุปความต้องการเข้าแฟ้ม + ร่างข้อความตาม">🎙 อัดเสียงคุย</button>' : ''}
            </div>
            <div id="wk-aidocs" style="display:none;font-size:0.78rem;color:var(--text-muted);margin-top:-10px;overflow-wrap:anywhere"></div>

            <div id="wk-booking-panel">
              <div class="dash-h c360-h" style="font-weight:600;margin-bottom:6px;font-size:0.85rem"><span class="fx-chip fx-chip-sm">🚗</span> ใบจองที่เชื่อมโยง</div>
              ${c.bookingId ? `<div class="skeleton" style="height:90px;border-radius:10px"></div>` : `<div class="empty-state" style="padding:16px"><div class="empty-icon" style="font-size:1.4rem">📋</div><div class="empty-title" style="font-size:0.82rem">ยังไม่มีใบจอง</div></div>`}
            </div>

            <div id="wk-quote-panel">
              <div class="dash-h c360-h" style="font-weight:600;margin-bottom:6px;font-size:0.85rem"><span class="fx-chip fx-chip-sm">🧾</span> ใบเสนอราคาที่เกี่ยวข้อง</div>
              <div class="skeleton" style="height:40px;border-radius:10px"></div>
            </div>

            <div id="wk-fin-panel" style="display:none"></div>

            <div id="wk-care-panel" style="display:none"></div>

            <div id="wk-jobcard-panel">
              <div class="dash-h c360-h" style="font-weight:600;margin-bottom:6px;font-size:0.85rem"><span class="fx-chip fx-chip-sm">🔧</span> ประวัติซ่อม/บริการ (Job Card)</div>
              <div class="skeleton" style="height:40px;border-radius:10px"></div>
            </div>

            <div id="wk-complaint-panel">
              <div class="dash-h c360-h" style="font-weight:600;margin-bottom:6px;font-size:0.85rem"><span class="fx-chip fx-chip-sm">⚠️</span> ประวัติร้องเรียน</div>
              <div class="skeleton" style="height:40px;border-radius:10px"></div>
            </div>
            <div id="wk-empty-summary" style="display:none;font-size:0.78rem;color:var(--text-muted);padding:8px 10px;border:1px dashed var(--border);border-radius:10px"></div>
          </div>
        </div>
      `,
      footer: `
        <button class="btn btn-ghost btn-sm" id="wk-delete-btn" style="color:var(--danger);margin-right:auto">🗑️ ลบ</button>
        <button class="btn btn-secondary" onclick="this.closest('.modal-overlay').remove()">ปิด</button>
        ${String(c.phone || '').replace(/[^\d+]/g, '') ? `<a class="btn btn-primary" id="wk-tel2" href="tel:${String(c.phone).replace(/[^\d+]/g, '')}">📞 โทรหาลูกค้า</a>` : ''}
      `,
    })

    bindCalc(el, c)
    fillPromos(el, c)
    el.querySelector('.wk-js-go')?.addEventListener('click', e => {
      const k = e.currentTarget.dataset.k
      if (k === 'contact') { const t = el.querySelector('#wk-tel2') || el.querySelector('#wk-tel'); if (t) t.click(); else el.querySelector('#wk-touch-btn')?.click(); return }
      if (k === 'td') { el.querySelector('#wk-td-btn')?.click(); return }
      if (k === 'quote') { el.querySelector('#wk-quote-btn')?.click(); return }
      if (k === 'book') { el.querySelector('#wk-booking-btn')?.click(); return }
      if (k === 'fin') {
        try { sessionStorage.setItem('lamom_finance_prefill', JSON.stringify({ customerId: c.id, custName: fullName(c), phone: c.phone || '', vehicle: carWanted(c), occupation: c.occupation || '' })) } catch { /* เปิดฟอร์มเปล่า */ }
        close(); navigate('/finance/application')
      }
    })
    // (v1.0.2160) ปุ่มลัดมือถือ → กดปุ่มเดิมในหน้าต่าง (ทำงานเหมือนกดปุ่มจริงทุกอย่าง)
    el.querySelectorAll('.wk-q[data-q]').forEach(b => b.addEventListener('click', () => {
      const k = b.dataset.q
      if (k === 'tel') { el.querySelector('#wk-tel')?.dispatchEvent(new Event('click')); return }
      if (k === 'note') { const t = el.querySelector('#wk-lami-in'); if (t) { t.scrollIntoView({ block: 'center', behavior: 'smooth' }); setTimeout(() => t.focus(), 300) } return }
      el.querySelector('#' + k)?.click()
    }))
    // ส่งราคา/สเปครุ่นที่สนใจให้ลูกค้าทาง LINE ในคลิกเดียว (ข้อมูลเดียวกับที่โชว์ ไม่มีข้อมูลลูกค้าปน)
    const factsText = () => {
      const lines = modelFacts(carWanted(c), getVehicles(), 4)
      let promo = []
      try { promo = JSON.parse(el.querySelector('#wk-promos')?.dataset.lines || '[]') } catch { promo = [] }
      return [`ข้อมูล ${c.interestedModel} ครับ`, ...lines.map(x => '• ' + x), ...(promo.length ? ['', '🎁 โปรเดือนนี้', ...promo.map(x => '• ' + x), '*เงื่อนไขเป็นไปตามที่บริษัทกำหนด'] : ['*ราคาตั้ง ยังไม่รวมโปรโมชั่น สอบถามโปรล่าสุดได้เลยครับ'])].join('\n')
    }
    el.querySelector('#wk-facts-copy')?.addEventListener('click', async () => {
      await copyText(factsText(), '📋 คัดลอกแล้ว วางใน LINE ได้เลย', 'คัดลอกไม่สำเร็จ')
    })
    el.querySelector('#wk-facts-line')?.addEventListener('click', e => sendLineFromDetail(c, factsText(), e.currentTarget))
    el.querySelector('#wk-td-btn')?.addEventListener('click', () => openTestDriveForm(c, { onSaved: showTd }))
    // ถ้ามีนัดลองขับอยู่แล้ว ให้เห็นทันทีว่านัดวันไหน (ไม่ต้องไปเปิดหน้า Test Drive)
    function showTd(t) {
      const b = el.querySelector('#wk-td-btn')
      if (b && t?.date) { b.textContent = `🚙 นัดลองขับ ${t.date === todayBangkok() ? 'วันนี้' : formatDate(t.date)}${t.time ? ' ' + t.time : ''}`; b.style.color = 'var(--success)' }
    }
    if (!c.isLost) loadUpcomingTestDrive(c).then(showTd).catch(() => {})
    el.querySelector('#wk-touch-btn')?.addEventListener('click', async e => {
      const b = e.currentTarget
      b.disabled = true
      const now = new Date().toISOString()
      if (await touchCustomerContact(c.id, now)) {
        c.lastContactAt = now
        const span = el.querySelector('#wk-last-contact')
        if (span) span.textContent = timeAgo(now)
        showToast('✅ บันทึกว่าติดต่อลูกค้าแล้ว', 'success')
      } else { b.disabled = false; showToast('บันทึกไม่สำเร็จ', 'error') }
    })
    // โทรจากเบอร์ในหน้านี้ → วางสายกลับมาที่แอป ระบบถามผลการโทร (utils/callLogger.js)
    const armCall = () => armCallLog(c, {
      hasPending: () => (pendingFuCount.get(c) || 0) > 0,
      onSaved: () => { refreshFollowupList(c); const span = document.getElementById('wk-last-contact'); if (span && c.lastContactAt) span.textContent = timeAgo(c.lastContactAt) },
    })
    el.querySelector('#wk-tel')?.addEventListener('click', armCall)
    // ปุ่มโทรใหญ่ด้านล่าง (บนมือถือเบอร์ด้านบนเลื่อนหายไปเร็ว) · ปุ่มลบย่อลงไว้ซ้าย กันกดพลาด
    el.querySelector('#wk-tel2')?.addEventListener('click', armCall)
    // ตั้งความสนใจ (Hot/Warm/Cold) ได้ในคลิกเดียว — กดซ้ำปุ่มเดิมเพื่อล้าง
    el.querySelectorAll('.wk-temp').forEach(btn => btn.addEventListener('click', async () => {
      const t = c.temperature === btn.dataset.t ? null : btn.dataset.t
      try {
        await updateDocData('customers', c.id, { temperature: t })
        c.temperature = t
        const row = customers.find(x => x.id === c.id)
        if (row) row.temperature = t
        el.querySelectorAll('.wk-temp').forEach(x => { x.className = `btn btn-xs wk-temp ${x.dataset.t === t ? `btn-${TEMP[t].badge}` : 'btn-ghost'}` })
        renderTable()
      } catch { showToast('บันทึกไม่สำเร็จ', 'error') }
    }))
    el.querySelector('#wk-edit-btn')?.addEventListener('click', () => {
      close(); openForm(c, { onSaved: updated => openDetail(updated) })
    })
    // (v1.0.1024) ลูกค้าที่ทักมาทาง LINE OA → เปิดห้องแชตในหน้าช่องทางโซเชียลได้เลย
    // (v1.0.1230) QR ผูก LINE — ลูกค้าสแกนแล้วกดส่ง ระบบใส่ LINE ให้แฟ้มนี้ (และใบจองที่เชื่อม) เอง
    el.querySelector('#wk-line-link')?.addEventListener('click', () => openLineLinkQr({ targets: [{ col: 'customers', id: c.id }, ...(c.bookingId ? [{ col: 'bookings', id: c.bookingId }] : [])], name: fullName(c), phone: c.phone }))
    // (v1.0.1285) PDPA: ทีมบันทึกเองได้เมื่อลูกค้าแจ้งทางโทรศัพท์/หน้าร้านว่าไม่ต้องการข่าวสาร — ส่งกลุ่ม/การตลาดจะข้ามคนนี้
    el.querySelector('#wk-consent')?.addEventListener('click', async e => {
      const v = e.currentTarget.dataset.v
      const ok = await confirmDialog(v === 'no'
        ? { title: '🔕 ลูกค้าขอไม่รับข่าวสาร', message: `บันทึกว่า ${escHtml(fullName(c))} ไม่ต้องการรับข่าวสาร/โปรโมชัน — SMS/อีเมล/LINE ที่ส่งตามกลุ่มลูกค้า ปลุกลีดเก่า และ SMS การตลาด (ลูกค้าเสี่ยงหนี/Upsell/อวยพร) จะข้ามคนนี้ · LINE Broadcast ถึงเพื่อน OA ทั้งหมดเลือกคนไม่ได้ ลูกค้าพิมพ์ "เลิกรับ" หรือบล็อก OA เองได้ · ข้อความเรื่องรถ/นัดหมายของลูกค้าเองยังส่งได้`, confirmText: 'บันทึก' }
        : { title: '↩️ ลูกค้ายินยอมรับข่าวสาร', message: `ยืนยันว่า ${escHtml(fullName(c))} แจ้งเองว่ากลับมารับข่าวสาร/โปรโมชันได้`, confirmText: 'ยืนยัน' })
      if (!ok) return
      try {
        const patch = { marketingConsent: v, marketingConsentAt: new Date().toISOString(), marketingConsentBy: myName() || '' }
        await updateDocData('customers', c.id, patch)
        Object.assign(c, patch)
        const row = customers.find(x => x.id === c.id)
        if (row) Object.assign(row, patch)
        showToast(v === 'no' ? '🔕 บันทึกแล้ว — ไม่ส่งข่าวสารถึงลูกค้าคนนี้' : '✅ บันทึกแล้ว — รับข่าวสารได้', 'success')
        close(); openDetail(c)
      } catch { showToast('บันทึกไม่สำเร็จ', 'error') }
    })
    el.querySelector('#wk-line-chat')?.addEventListener('click', () => { close(); navigate(`/marketing/channels?tab=inbox&open=${encodeURIComponent('line_' + String(c.lineUserId).replace(/[^A-Za-z0-9-]/g, ''))}`) })
    el.querySelector('#wk-promote-btn')?.addEventListener('click', async () => {
      try {
        const patch = { stage: 'pp', stageChangedAt: new Date().toISOString() }
        await updateDocData('customers', c.id, patch)
        Object.assign(c, patch)
        showToast('🎉 อัปเกรดเป็น Prospect อัตโนมัติ (ได้เบอร์ติดต่อ/LINE แล้ว)', 'success')
        close(); await loadData(); openDetail(c)
      } catch { showToast('เกิดข้อผิดพลาด', 'error') }
    })
    el.querySelector('#wk-lost-btn')?.addEventListener('click', () => openLostModal(c, () => { close(); loadData().then(() => openDetail(c)) }))
    el.querySelector('#wk-unlost-btn')?.addEventListener('click', async () => {
      const ok = await confirmDialog({ title: 'ยกเลิกสถานะเสียดีล', message: `นำ "${fullName(c)}" กลับมาเป็นลูกค้าที่ยังติดตามอยู่?`, confirmText: 'ยกเลิกเสียดีล' })
      if (!ok) return
      try {
        // เริ่มนับความเงียบใหม่จากวันนี้ (ไม่งั้นขึ้นว่า "เงียบ 60 วัน" ทันทีที่ดึงกลับมา) และเก็บเหตุผลเดิมไว้ดูย้อนหลัง
        const now = new Date().toISOString()
        const patch = { isLost: false, lostReason: '', lostAt: null, stageChangedAt: now, prevLostReason: c.lostReason || '', revivedAt: now }
        await updateDocData('customers', c.id, patch)
        Object.assign(c, patch)
        showToast('↩️ ยกเลิกสถานะเสียดีลแล้ว · นัดติดตามครั้งถัดไปได้เลย', 'success')
        close(); await loadData(); openDetail(c)
        openAddFollowup(c, { me: myDisplayName, onSaved: () => refreshFollowupList(c) })
      } catch { showToast('เกิดข้อผิดพลาด', 'error') }
    })
    el.querySelector('#wk-delete-btn')?.addEventListener('click', async () => {
      const ok = await askDeleteCustomer(c)
      if (!ok) return
      try {
        await softDelete('customers', c.id)
        const calls = await afterCustomerDeleted(c)
        showToast(`ลบ ${fullName(c)} แล้ว${calls ? ` · ปิดนัดโทรที่ค้าง ${calls} นัด` : ''}`, 'success')
        close(); await loadData()
      } catch { showToast('เกิดข้อผิดพลาด', 'error') }
    })
    el.querySelector('#add-comm-btn')?.addEventListener('click', () => openCommForm(c, () => refreshTimeline(c)))
    // (v1.0.1032) 🪄 สั่งเร็วเฉพาะลูกค้าคนนี้ — พิมพ์ประโยคเดียว กด ✅ ทำเลย (นัด/จด/ความสนใจ/ลองขับ)
    // พูดจบ = ส่งคำสั่งทันที (ไม่ต้องกด "ทำ" อีกครั้ง)
    bindMic(el.querySelector('#wk-lami-mic'), el.querySelector('#wk-lami-in'), { replace: true, onFinal: () => el.querySelector('#wk-lami')?.requestSubmit() })
    // ปุ่มลัด: ข้อความที่จบด้วยช่องว่าง (เช่น "จด ") = เติมแล้วรอพิมพ์ต่อ · นอกนั้นส่งทันทีให้เห็นการ์ดก่อนกดทำ
    el.querySelector('#wk-lami-chips')?.addEventListener('click', e => {
      const b = e.target.closest('[data-t]'); if (!b) return
      const inp = el.querySelector('#wk-lami-in'); inp.value = b.dataset.t
      if (/\s$/.test(b.dataset.t)) inp.focus(); else el.querySelector('#wk-lami')?.requestSubmit()
    })
    el.querySelector('#wk-lami')?.addEventListener('submit', async e => {
      e.preventDefault()
      const inp = el.querySelector('#wk-lami-in'), slot = el.querySelector('#wk-lami-slot')
      const [{ scopedCommand }, { mountCommandCard }, { todayBangkok }] = await Promise.all([import('../../utils/lamiCommands.js'), import('../../utils/lamiCommandCard.js'), import('../../utils/format.js')])
      const cmds = scopedCommand(inp.value, c, todayBangkok())
      if (!cmds.length) { slot.innerHTML = '<div class="lami-quick-hint">ยังไม่เข้าใจคำสั่งนี้ ลองพิมพ์ เช่น <b>พรุ่งนี้ 10 โมง</b> · <b>โทรแล้ว สนใจผ่อน</b> · <b>ไม่รับสาย</b> · <b>hot</b> · <b>จด รอโบนัส</b> · <b>ลองขับ เสาร์บ่าย 2</b></div>'; return }
      mountCommandCard(slot, cmds, { onDone: (msg, cmd) => {
        inp.value = ''
        if (['fu', 'log', 'move', 'unfu'].includes(cmd.kind)) refreshFollowupList(c)
        if (cmd.kind === 'deliv' || cmd.kind === 'stage') { document.querySelectorAll('.modal-overlay').forEach(m => m.remove()); openDetail(c) }
        if (cmd.kind === 'note' || cmd.kind === 'log') refreshTimeline(c)
        if (cmd.kind === 'log' && c.lastContactAt) { const sp = el.querySelector('#wk-last-contact'); if (sp) sp.textContent = timeAgo(c.lastContactAt) }
        if (cmd.kind === 'temp' || cmd.temp) {
          const row = customers.find(x => x.id === c.id); if (row) row.temperature = c.temperature
          el.querySelectorAll('.wk-temp').forEach(x => { x.className = `btn btn-xs wk-temp ${x.dataset.t === c.temperature ? `btn-${TEMP[c.temperature].badge}` : 'btn-ghost'}` })
          renderTable()
        }
      } })
    })
    el.querySelector('#wk-quote-btn')?.addEventListener('click', () => {
      sessionStorage.setItem('lamom_quote_prefill', JSON.stringify({
        customerId: c.id, customerName: fullName(c), phone: c.phone || '', email: c.email || '',
        lineId: c.lineId || '', interestedModel: c.interestedModel || '',
      }))
      document.querySelectorAll('.modal-overlay').forEach(m => m.remove())
      navigate('/crm/quotation')
    })
    el.querySelector('#wk-missing')?.addEventListener('click', () => el.querySelector('#wk-edit-btn')?.click())
    el.querySelector('#wk-booking-btn')?.addEventListener('click', () => openCreateBookingModal(c, updated => { close(); loadData().then(() => openDetail(updated)) }))
    el.querySelector('#wk-jobcard-btn')?.addEventListener('click', () => {
      sessionStorage.setItem('lamom_jobcard_prefill', JSON.stringify({
        customerId: c.id, custName: fullName(c), phone: c.phone || '',
      }))
      document.querySelectorAll('.modal-overlay').forEach(m => m.remove())
      navigate('/service/jobs')
    })
    // (v1.0.2506) เอกสารของลูกค้าคนนี้ → หน้าโยนเอกสาร ผูกลูกค้าให้แล้ว (ไม่ต้องเลือกซ้ำ)
    // (v1.0.2668) 🎙 คุยกับลูกค้าคนนี้ → หน้าโยนเอกสาร ผูกลูกค้า แล้วเริ่มอัดเสียงทันที
    el.querySelector('#wk-rec-btn')?.addEventListener('click', () => {
      document.querySelectorAll('.modal-overlay').forEach(m => m.remove())
      navigate(`/ai/doc-reader?customer=${encodeURIComponent(c.id)}&rec=1`)
    })
    el.querySelector('#wk-docai-btn')?.addEventListener('click', () => {
      document.querySelectorAll('.modal-overlay').forEach(m => m.remove())
      navigate(`/ai/doc-reader?customer=${encodeURIComponent(c.id)}`)
    })

    refreshAiDocs(c)
    refreshTimeline(c)
    refreshFollowup(c)
    refreshFollowupList(c)
    refreshBookingPanel(c)
    refreshQuotePanel(c)
    refreshFinTradePanel(c)
    refreshCarePanel(c)
    refreshJobCardPanel(c)
    refreshComplaintPanel(c)
  }

  // นัดติดตามที่ยังไม่ทำของลูกค้ารายนี้ + ปุ่มทำแล้ว/นัดใหม่ (ไม่ต้องสลับไปหน้า Follow-up)
  async function refreshFollowupList(c) {
    const el = document.getElementById('wk-fu-list-panel')
    if (!el) return
    const today = todayBangkok()
    let rows = []
    try { rows = await listDocs('followups', [...companyScopeFilters(), ...followupWindowFilters(today)], 'dueDate', 'asc', 2000) } catch {}
    const list = pendingFollowupsFor(rows, c.id, today)
    pendingFuCount.set(c, list.length)
    if (!document.getElementById('wk-fu-list-panel')) return
    el.innerHTML = `
      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:6px">
        <span class="dash-h c360-h" style="font-weight:600;font-size:0.85rem"><span class="fx-chip fx-chip-sm">📅</span> นัดติดตามที่ค้างอยู่${list.length ? ` (${list.length})` : ''}</span>
        <button class="btn btn-secondary btn-xs" id="wk-fu-add-btn">+ นัดติดตาม</button>
      </div>
      ${list.length ? `<div style="display:flex;flex-direction:column;gap:6px">${list.map(f => `
        <div style="display:flex;align-items:center;gap:8px;background:var(--surface-2);border-radius:var(--radius-md);padding:8px 10px">
          <div style="flex:1;min-width:0">
            <div style="font-size:0.8rem;font-weight:600">${escHtml(f.purpose || 'ติดตาม')}
              ${f.late > 0 ? `<span class="badge badge-danger" style="font-size:0.65rem">เลย ${f.late} วัน</span>` : f.late === 0 ? `<span class="badge badge-warning" style="font-size:0.65rem">วันนี้</span>` : ''}
            </div>
            <div style="font-size:0.72rem;color:var(--text-muted)">${formatDate(f.dueDate)}${/^\d{2}:\d{2}$/.test(f.time || '') ? ` ${escHtml(f.time)} น.` : ''}${f.salesperson ? ` · ${escHtml(f.salesperson)}` : ''}${f.note ? ` · ${escHtml(f.note)}` : ''}</div>
          </div>
          <button class="btn btn-ghost btn-xs wk-fu-snooze" data-id="${escHtml(f.id)}" title="เลื่อนนัดนี้">📅 เลื่อน</button>
          <button class="btn btn-ghost btn-xs wk-fu-done" data-id="${escHtml(f.id)}">✅ ทำแล้ว</button>
        </div>`).join('')}</div>`
        : `<div style="font-size:0.78rem;color:var(--text-muted);padding:6px 2px">ไม่มีนัดค้าง${!c.isLost && ['lead', 'pp'].includes(c.stage) ? ' — ควรนัดติดตามครั้งถัดไปไว้ จะได้ไม่ลืม' : ''}</div>`}
    `
    el.querySelector('#wk-fu-add-btn')?.addEventListener('click', () => openAddFollowup(c, { me: myDisplayName, onSaved: () => refreshFollowupList(c) }))
    // (v1.0.1044) เลื่อนนัดแตะเดียวจากหน้าลูกค้า (เหมือนหน้าติดตามลูกค้า)
    el.querySelectorAll('.wk-fu-snooze').forEach(btn => btn.addEventListener('click', e => {
      e.stopPropagation()
      const f = list.find(x => x.id === btn.dataset.id)
      if (!f) return
      openQuickDatePop(btn, { onPick: async to => {
        try {
          await updateDocData('followups', f.id, { dueDate: to, note: `${f.note ? f.note + ' · ' : ''}เลื่อนจาก ${formatDate(f.dueDate)}`.slice(0, 200) })
          showToast(`📅 เลื่อนไป ${formatDate(to)} แล้ว`, 'success'); refreshFollowupList(c)
        } catch { showToast('เลื่อนไม่สำเร็จ ลองใหม่อีกครั้ง', 'error') }
      } })
    }))
    el.querySelectorAll('.wk-fu-done').forEach(btn => btn.addEventListener('click', () => {
      const f = list.find(x => x.id === btn.dataset.id)
      if (!f) return
      openModal({
        title: '✅ บันทึกผลการติดตาม', size: 'sm',
        body: `<div class="input-group"><label class="input-label">ผลการติดต่อ *</label><textarea class="input" id="wk-fu-result" data-mic rows="3" placeholder="เช่น สนใจ นัดทดลองขับเสาร์นี้"></textarea></div>${quickResultsHtml()}`,
        async onConfirm() {
          const result = document.getElementById('wk-fu-result')?.value?.trim()
          if (!result) { showToast('❗ กรุณากรอกผลการติดต่อ', 'error'); return false }
          try {
            await updateDocData('followups', f.id, { status: 'done', result })
            touchCustomerContact(f.customerId)
            showToast('✅ บันทึกผลแล้ว', 'success'); refreshFollowupList(c)
            offerNextFollowup(c, result, { me: myDisplayName, quoteId: f.sourceQuotationId, hasPending: list.some(x => x.id !== f.id), onSaved: () => refreshFollowupList(c) })
          } catch { showToast('บันทึกไม่สำเร็จ', 'error'); return false }
        },
      })
      bindQuickResults(document.getElementById('wk-fu-result'))
      setTimeout(() => document.getElementById('wk-fu-result')?.focus(), 50)
    }))
  }

  // ไทม์ไลน์การติดต่อ (comm_logs + customer_notes) ใหม่สุดก่อน — ใช้ทั้งหน้าไทม์ไลน์และ AI ผู้ช่วยปิดการขาย
  async function loadHistory(c) {
    let logs = [], notes = []
    // (v1.0.2327) โหลดสองอย่างพร้อมกัน (เดิมรอทีละอัน)
    const [lr, nr] = await Promise.allSettled([
      listDocs('comm_logs', [['customerId', '==', c.id], ...companyScopeFilters()], 'createdAt', 'desc', 30),
      listDocs('customer_notes', [], 'time', 'desc', 2000),
    ])
    if (lr.status === 'fulfilled') logs = lr.value || []
    if (nr.status === 'fulfilled') notes = nr.value || []
    notes = notes.filter(n => n.customer === fullName(c))
    return [
      ...logs.map(l => ({ ts: l.createdAt, icon: LOG_ICONS[l.type] || '📌', label: LOG_LABELS[l.type] || l.type, text: l.note || '' })),
      ...notes.map(n => ({ ts: n.time, icon: NOTE_TYPE_ICONS[n.type] || '📌', label: NOTE_TYPE_LABELS[n.type] || n.type, text: n.text || '', pinned: n.pinned })),
    ].sort((a, b) => new Date(b.ts || 0) - new Date(a.ts || 0))
  }

  async function refreshTimeline(c) {
    const el = document.getElementById('wk-timeline')
    if (!el) return
    const merged = await loadHistory(c)
    if (!document.getElementById('wk-timeline')) return
    if (!merged.length) { el.innerHTML = `<div class="empty-state" style="padding:12px"><div class="empty-icon" style="font-size:1.5rem">📝</div><div class="empty-title" style="font-size:0.85rem">ยังไม่มีบันทึก</div></div>`; return }
    el.innerHTML = merged.map(m => `
      <div style="background:var(--surface-2);border-radius:var(--radius-md);padding:10px 12px">
        <div style="display:flex;align-items:center;gap:6px;margin-bottom:3px">
          <span>${m.icon}</span>
          <span style="font-weight:600;font-size:0.78rem">${escHtml(m.label)}</span>
          ${m.pinned ? '<span style="font-size:0.7rem">📌</span>' : ''}
          <span style="margin-left:auto;font-size:0.72rem;color:var(--text-muted)">${timeAgo(m.ts)}</span>
        </div>
        <div style="font-size:0.825rem;color:var(--text-2)">${escHtml(m.text)}</div>
      </div>
    `).join('')
  }

  async function refreshFollowup(c) {
    const el = document.getElementById('wk-followup-panel')
    if (!el) return
    let commLogs = []
    const vehP = listDocs('vehicles', companyScopeFilters(), 'arrivedAt', 'desc', 500) // (v1.0.2327) เริ่มพร้อมประวัติติดต่อ ไม่ต้องรอกัน
    vehP.catch(() => {})
    try { commLogs = await listDocs('comm_logs', [['customerId', '==', c.id], ...companyScopeFilters()], 'createdAt', 'desc', 30) } catch {}
    let stockAvailable = null
    let overBudget = false
    try {
      const vehicles = await vehP
      if (c.interestedModel) {
        stockAvailable = isModelInStock(c.interestedModel, vehicles)
        const needle = c.interestedModel.toLowerCase()
        const match = vehicles.find(v => `${v.brand || ''} ${v.model || ''} ${v.variant || ''}`.toLowerCase().includes(needle))
        if (c.budget && match?.price) overBudget = c.budget < match.price * 0.9
      }
    } catch {}
    const booking = c.bookingId ? await readDoc('bookings', c.bookingId).catch(() => null) : null // (v1.0.3254) จองแล้ว → แนะนำตามใบจอง
    const rec = getFollowUpRecommendation(c, commLogs, { stockAvailable, overBudget, booking })
    // ไม่เคยคุยได้ แต่มีบันทึกโทร → บอกตามจริง ไม่ใช่ "ยังไม่มีบันทึก"
    const lastCall = commLogs.find(l => l.type === 'call'), lcEl = document.getElementById('wk-last-contact')
    if (lcEl && !c.lastContactAt && lastCall) lcEl.textContent = `ยังไม่ได้คุย · โทรล่าสุด ${timeAgo(lastCall.createdAt)}`
    const callHint = customerCallHint(commLogs) // (v1.0.1448) ลูกค้าคนนี้เคยรับสายช่วงไหน
    const u = URGENCY[rec.urgency] || URGENCY.low
    if (!document.getElementById('wk-followup-panel')) return
    el.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px">
        <span class="dash-h c360-h" style="font-weight:600;font-size:0.85rem"><span class="fx-chip fx-chip-sm">🧭</span> คำแนะนำการติดตาม</span>
        <button class="btn btn-primary btn-xs fx-ai" id="wk-ai-analyze-btn">✨ AI ช่วยปิดการขาย</button>
      </div>
      <div class="card" style="padding:12px 14px;--tone:var(--${u.badge})">
        <div style="display:flex;align-items:center;gap:8px;margin-bottom:6px">
          <span class="badge badge-${u.badge}" style="font-size:0.68rem">${u.label}</span>
          ${rec.diagnosedProblem ? `<span style="font-size:0.72rem;color:var(--text-muted)">🔎 ${escHtml(rec.diagnosedProblem)}</span>` : ''}
        </div>
        <div style="font-size:0.82rem;color:var(--text-2);line-height:1.5">${escHtml(rec.recommendation)}</div>
        ${callHint ? `<div style="font-size:0.76rem;color:var(--text-muted);margin-top:6px;overflow-wrap:anywhere">${escHtml(callHint)}</div>` : ''}
        ${(st => st.total ? `<div class="wk-callstat" style="font-size:0.76rem;color:var(--text-muted);margin-top:4px;overflow-wrap:anywhere">📞 โทรแล้ว ${st.total} ครั้ง · คุยได้ ${st.talked}${st.noAnswer ? ` · ไม่รับ ${st.noAnswer}` : ''}${st.interested ? ` · สนใจ ${st.interested}` : ''}</div>` : '')(callStats(commLogs))}
      </div>
      <div id="wk-ai-analysis"></div>
      <details id="wk-ai-reply" style="margin-top:8px">
        <summary style="cursor:pointer;font-size:0.8rem;font-weight:600;color:var(--primary)">💬 ลูกค้าถามมา — ให้ AI ช่วยร่างคำตอบ</summary>
        <textarea id="wk-ai-reply-q" data-mic class="input" rows="3" style="margin-top:6px;width:100%;font-size:0.82rem" placeholder="วางข้อความที่ลูกค้าถาม เช่น &quot;S05 วิ่งได้กี่โล ชาร์จที่บ้านได้ไหม&quot;"></textarea>
        <div style="display:flex;justify-content:flex-end;margin-top:6px"><button class="btn btn-primary btn-xs" id="wk-ai-reply-btn">✨ ร่างคำตอบ</button></div>
        <div id="wk-ai-reply-out"></div>
      </details>
    `
    enhanceMics(el)
    document.getElementById('wk-ai-reply-btn')?.addEventListener('click', async () => {
      const btn = document.getElementById('wk-ai-reply-btn')
      const out = document.getElementById('wk-ai-reply-out')
      const q = maskContacts(document.getElementById('wk-ai-reply-q')?.value || '').trim()
      if (!q) { showToast('วางข้อความที่ลูกค้าถามก่อน', 'warning'); return }
      if (!isAiEnabled()) { showToast('ต้องล็อกอินด้วยบัญชีจริงเพื่อใช้ AI', 'warning'); return }
      btn.disabled = true; btn.innerHTML = '<span class="spinner spinner-sm"></span> กำลังร่าง...'
      try {
        const brief = buildCustomerBrief(c, { history: await loadHistory(c), today: todayBangkok(), vehicles: getVehicles(), testDrives: await loadTestDrivesFor(c).catch(() => null) })
        // รุ่นที่ลูกค้าถามอาจไม่ใช่รุ่นที่บันทึกไว้ → แนบข้อมูลรุ่นที่อยู่ในคำถามด้วย
        // แนบรถพร้อมขายแยกรุ่น/สี ด้วย — ลูกค้ามักถาม "สีขาวมีพร้อมส่งไหม" (โหลดไม่ได้ก็ร่างต่อโดยไม่มีข้อมูลสต็อก)
        const catalog = [catalogContext(q, getVehicles()), await stockLine()].filter(Boolean).join('\n')
        const draft = await suggestCustomerReply(q, { channel: 'LINE', sender: c.firstName || 'ลูกค้า', customerInfo: brief, catalog })
        if (!document.getElementById('wk-ai-reply-out')) return
        if (!draft) { out.innerHTML = `<div style="font-size:0.78rem;color:var(--danger);margin-top:6px">AI ร่างไม่สำเร็จ ลองใหม่อีกครั้ง</div>`; return }
        out.innerHTML = `<div class="card" style="padding:10px 12px;margin-top:6px;background:var(--primary-dim);border:1px solid var(--primary)">
          <div id="wk-ai-reply-text" style="font-size:0.84rem;line-height:1.55;white-space:pre-wrap">${escHtml(draft)}</div>
          <div style="display:flex;justify-content:flex-end;gap:6px;margin-top:8px"><button class="btn btn-secondary btn-xs" id="wk-ai-reply-copy">📋 คัดลอกไปวางใน LINE</button>${lineSendBtnHtml(c, 'wk-ai-reply-line')}</div>
        </div>`
        document.getElementById('wk-ai-reply-copy')?.addEventListener('click', async () => {
          await copyText(draft, '📋 คัดลอกแล้ว วางใน LINE ได้เลย', 'คัดลอกไม่สำเร็จ — กดค้างที่ข้อความแล้วคัดลอกเอง')
        })
        document.getElementById('wk-ai-reply-line')?.addEventListener('click', e => sendLineFromDetail(c, draft, e.currentTarget))
      } catch { if (out) out.innerHTML = `<div style="font-size:0.78rem;color:var(--danger);margin-top:6px">AI ร่างไม่สำเร็จ ลองใหม่อีกครั้ง</div>` }
      finally { if (document.getElementById('wk-ai-reply-btn')) { btn.disabled = false; btn.innerHTML = '✨ ร่างคำตอบ' } }
    })
    if (autoAiOnce) { autoAiOnce = false; setTimeout(() => document.getElementById('wk-ai-analyze-btn')?.click(), 0) }
    // AI ผู้ช่วยปิดการขาย (Gemini) — เรียกเฉพาะตอนกดปุ่ม ไม่เรียกอัตโนมัติทุกครั้งที่เปิดดูลูกค้า (แพง/ช้า และไม่ควร
    // ส่งข้อมูลลูกค้าออกไปโดยไม่จำเป็น) ส่งแค่สรุปสถานะ/ประวัติการติดต่อ ไม่ส่งเบอร์/อีเมล/LINE ID (ดู utils/salesAi.js)
    document.getElementById('wk-ai-analyze-btn')?.addEventListener('click', async () => {
      const btn = document.getElementById('wk-ai-analyze-btn')
      const box = document.getElementById('wk-ai-analysis')
      if (!isAiEnabled()) { showToast('ต้องล็อกอินด้วยบัญชีจริงเพื่อใช้ AI วิเคราะห์', 'warning'); return }
      btn.disabled = true; btn.innerHTML = '<span class="spinner spinner-sm"></span> AI กำลังคิด...'
      const fail = () => { if (document.getElementById('wk-ai-analysis')) box.innerHTML = `<div style="font-size:0.78rem;color:var(--danger);margin-top:6px">AI วิเคราะห์ไม่สำเร็จ ลองใหม่อีกครั้ง</div>` }
      try {
        const today = todayBangkok()
        let fuRows = []
        try { fuRows = await listDocs('followups', [...companyScopeFilters(), ...followupWindowFilters(today)], 'dueDate', 'asc', 2000) } catch {}
        const brief = buildCustomerBrief(c, { history: await loadHistory(c), followups: pendingFollowupsFor(fuRows, c.id, today), today, vehicles: getVehicles(), testDrives: await loadTestDrivesFor(c).catch(() => null) })
        const r = await aiSalesCloser(brief)
        if (!document.getElementById('wk-ai-analysis')) return
        if (!r) { fail(); return }
        const ch = { call: '📞 โทร', line: '💚 LINE', visit: '🏠 นัดพบ' }[r.channel] || ''
        const scoreColor = r.score >= 70 ? 'success' : r.score >= 40 ? 'warning' : 'danger'
        box.innerHTML = `<div class="card ai-closer" style="padding:12px 14px;margin-top:8px;background:var(--primary-dim);border:1px solid var(--primary)">
          <div style="display:flex;align-items:center;gap:8px;margin-bottom:6px">
            <span style="font-size:0.75rem;color:var(--primary);font-weight:700">🤖 AI ผู้ช่วยปิดการขาย</span>
            ${r.score !== null ? `<span class="badge badge-${scoreColor}" style="margin-left:auto">โอกาสปิด ${r.score}%</span>` : ''}
          </div>
          ${r.score !== null ? `<div style="height:5px;border-radius:3px;background:var(--surface-2);overflow:hidden;margin-bottom:8px"><div style="height:100%;width:${r.score}%;background:var(--${scoreColor})"></div></div>` : ''}
          ${r.summary ? `<div style="font-size:0.8rem;color:var(--text-2);line-height:1.5">${escHtml(r.summary)}</div>` : ''}
          ${r.nextAction ? `<div style="font-size:0.82rem;font-weight:600;color:var(--primary);margin-top:6px">→ ${escHtml(r.nextAction)}${r.when || ch ? `<span style="font-weight:400;color:var(--text-muted)"> · ${escHtml([ch, r.when].filter(Boolean).join(' · '))}</span>` : ''}</div>` : ''}
          ${r.objections.length ? `<div style="margin-top:8px;font-size:0.75rem;color:var(--text-muted)">ลูกค้าอาจกังวลเรื่อง:</div><ul style="margin:2px 0 0 18px;padding:0;font-size:0.78rem;color:var(--text-2);line-height:1.5">${r.objections.map(o => `<li>${escHtml(o)}</li>`).join('')}</ul>` : ''}
          ${r.lineMessage ? `<div style="margin-top:8px;font-size:0.75rem;color:var(--text-muted)">💚 ข้อความ LINE ที่ส่งได้เลย (แก้ได้):</div>
            <textarea class="input" id="wk-ai-line" rows="3" style="width:100%;margin-top:3px;font-size:0.8rem">${escHtml(r.lineMessage)}</textarea>` : ''}
          <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px">
            ${r.lineMessage ? `<button class="btn ${lineSendBtnHtml(c, 'x') ? 'btn-secondary' : 'btn-primary'} btn-xs" id="wk-ai-copy">📋 คัดลอกข้อความ</button>${lineSendBtnHtml(c, 'wk-ai-line-send')}` : ''}
            ${!c.isLost && mentionsTestDrive(r.nextAction + ' ' + (r.when || '')) ? `<button class="btn btn-secondary btn-xs" id="wk-ai-td">🚙 นัดทดลองขับเลย</button>` : ''}
            ${!c.isLost && r.followUpDays !== null ? `<button class="btn btn-secondary btn-xs" id="wk-ai-plan">📅 นัดตามที่ AI แนะนำ (${r.followUpDays === 0 ? 'วันนี้' : `อีก ${r.followUpDays} วัน`})</button>` : ''}
          </div>
        </div>`
        box.querySelector('#wk-ai-copy')?.addEventListener('click', async () => {
          const text = box.querySelector('#wk-ai-line')?.value || r.lineMessage
          await copyText(text, '📋 คัดลอกแล้ว วางใน LINE ได้เลย', 'คัดลอกไม่สำเร็จ — กดค้างที่ข้อความแล้วคัดลอกเอง')
        })
        box.querySelector('#wk-ai-line-send')?.addEventListener('click', e => sendLineFromDetail(c, box.querySelector('#wk-ai-line')?.value || r.lineMessage, e.currentTarget))
        // AI แนะนำให้ชวนลองขับ → เปิดฟอร์มนัดที่เติมวันจากคำแนะนำ (เช่น "พรุ่งนี้" "เสาร์นี้") ให้เลย
        box.querySelector('#wk-ai-td')?.addEventListener('click', () => openTestDriveForm(c, { hint: `ลองขับ ${r.when || ''}` }))
        box.querySelector('#wk-ai-plan')?.addEventListener('click', () => openAddFollowup(c, {
          me: myDisplayName, dueDate: addDaysIso(today, r.followUpDays), type: r.channel, note: r.nextAction.slice(0, 120),
          onSaved: () => refreshFollowupList(c),
        }))
      } catch (e) {
        if (e?.code === 'NOT_ENABLED') showToast('ต้องล็อกอินด้วยบัญชีจริงเพื่อใช้ AI วิเคราะห์', 'warning')
        fail()
      } finally {
        if (document.getElementById('wk-ai-analyze-btn')) { btn.disabled = false; btn.innerHTML = '✨ AI ช่วยปิดการขาย' }
      }
    })
  }

  // ส่วนที่ยังไม่มีข้อมูล (ใบจอง/ใบเสนอราคา/ซ่อม/ร้องเรียน) ไม่ต้องโชว์หัวข้อ + กล่องว่างทีละอัน ยาวเต็มจอ
  // รวมเป็นบรรทัดเดียว "ยังไม่มี: …" แทน — ส่วนที่มีข้อมูลยังแสดงเต็มเหมือนเดิม
  function markPanelEmpty(el, label) {
    el.innerHTML = ''
    el.style.display = 'none'
    el.dataset.emptyLabel = label
    const sum = document.getElementById('wk-empty-summary')
    if (!sum) return
    const labels = ['wk-booking-panel', 'wk-quote-panel', 'wk-jobcard-panel', 'wk-complaint-panel']
      .map(id => document.getElementById(id)?.dataset.emptyLabel).filter(Boolean)
    sum.textContent = 'ยังไม่มี: ' + labels.join(' · ')
    sum.style.display = labels.length ? '' : 'none'
  }

  async function refreshBookingPanel(c) {
    const el = document.getElementById('wk-booking-panel')
    if (!el) return
    if (!c.bookingId) {
      markPanelEmpty(el, '🚗 ใบจอง')
      return
    }
    let booking = null
    try { booking = await readDoc('bookings', c.bookingId) } catch {}
    if (!document.getElementById('wk-booking-panel')) return
    if (!booking) {
      el.innerHTML = `<div class="dash-h c360-h" style="font-weight:600;margin-bottom:6px;font-size:0.85rem"><span class="fx-chip fx-chip-sm">🚗</span> ใบจองที่เชื่อมโยง</div><div style="font-size:0.8rem;color:var(--text-muted)">⚠️ ไม่พบใบจอง (อาจถูกลบ)</div>`
      return
    }
    const diag = getBookingDiagnosis(booking)
    // (v1.0.1569) ขั้นเตรียมส่งมอบ/งานหลังส่งมอบตามช่องใน Sheet (ต้องรู้ว่าร้านใช้ช่องไหน → ใบจองล่าสุด 500 ใบ แคช 5 นาที)
    let prepHtml = ''
    try {
      if (!__prepBk || Date.now() - __prepBk.at > 300000) __prepBk = { at: Date.now(), rows: await listDocs('bookings', companyScopeFilters(), 'createdAt', 'desc', 500) }
      prepHtml = prepChipsHtml(booking, __prepBk.rows, todayBangkok(), escHtml)
      // (v1.0.1582) ใบจองถึงขั้นไหนแล้ว (จอง → ไฟแนนซ์ → เซ็นสัญญา → ตัดตัวเลข → ส่งมอบ)
      const jl = booking.status !== 'ส่งมอบแล้ว' ? bookingJourneyLine(booking, __prepBk.rows) : ''
      if (jl) prepHtml = `<div style="font-size:0.78rem;margin-top:6px;overflow-wrap:anywhere;color:var(--text-2)">${escHtml(jl)}</div>` + prepHtml
    } catch { prepHtml = '' }
    if (!document.getElementById('wk-booking-panel')) return
    // (v1.0.3254) นัดส่งมอบที่เลยวันต้องเห็นทันที และเลื่อนได้จากแฟ้มลูกค้าเลย ไม่ต้องสลับไปหน้าใบจอง
    const dlvDay = /^\d{4}-\d{2}-\d{2}/.test(String(booking.deliveryDate || '')) ? String(booking.deliveryDate).slice(0, 10) : ''
    const dlvOpen = !['ส่งมอบแล้ว', 'ถอนจอง', 'ยกเลิก'].includes(booking.status)
    const dlvLate = dlvOpen && dlvDay && dlvDay < todayBangkok() ? Math.round((Date.parse(todayBangkok()) - Date.parse(dlvDay)) / 864e5) : 0
    const drawJourney = () => { const jb = document.getElementById('wk-journey-box'); if (jb && document.getElementById('wk-booking-panel') === el) jb.innerHTML = journeyHtml(c, booking) }
    drawJourney(); if (!salesCtx) salesCtxP?.then(drawJourney)
    // (v1.0.3264) คำแนะนำชุดเดียวกับหน้าใบจอง (ไฟแนนซ์ไม่ผ่านยังขึ้นก่อนเสมอ)
    const nextStep = diag.blockerType === 'finance_rejected' ? null : bookingNextStep(booking, todayBangkok())
    if (nextStep) Object.assign(diag, { message: { danger: 'ต้องทำด่วน', warning: 'ต้องทำต่อ' }[nextStep.tone] || 'ขั้นต่อไป', suggestedAction: nextStep.text })
    const blockerBadge = nextStep ? { danger: 'danger', warning: 'warning' }[nextStep.tone] || 'info' : diag.blockerType === 'none' ? 'success' : diag.blockerType === 'finance_rejected' ? 'danger' : 'warning'
    el.innerHTML = `
      <div class="dash-h c360-h" style="font-weight:600;margin-bottom:6px;font-size:0.85rem"><span class="fx-chip fx-chip-sm">🚗</span> ใบจองที่เชื่อมโยง</div>
      <div class="card" style="padding:12px 14px">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px">
          <span style="font-weight:700;font-size:0.85rem;color:var(--primary)">${escHtml(booking.bookingNo || '')}</span>
          ${Number(booking.price) > 0 ? `<span style="font-size:0.78rem;font-weight:700;color:var(--accent)">${formatCurrency(booking.price)}</span>` : ''}
        </div>
        ${detail('รุ่นรถ', escHtml(carOf(booking, true) || '-'))}
        ${detail('สถานะ', escHtml(booking.status || '-'))}
        ${detail('ไฟแนนซ์', escHtml(booking.finStatus || '-'))}
        ${detail('นัดส่งมอบ', `${booking.deliveryDate ? formatDate(booking.deliveryDate) + (booking.deliveryTime ? ' ' + escHtml(booking.deliveryTime) + ' น.' : '') : 'ยังไม่นัด'}${dlvLate > 0 ? ` <b style="color:var(--danger)">เลยมา ${dlvLate} วัน</b>` : ''}`)}
        ${dlvOpen ? `<div class="wk-dlv"><input type="date" class="input" id="wk-dlv-date" aria-label="วันนัดส่งมอบใหม่" min="${todayBangkok()}" value="${dlvLate > 0 ? '' : escHtml(dlvDay)}"><button type="button" class="btn ${dlvLate > 0 ? 'btn-primary' : 'btn-secondary'} btn-sm" id="wk-dlv-save">📅 ${dlvDay ? 'เลื่อนนัดส่งมอบ' : 'นัดส่งมอบ'}</button></div>` : ''}
        ${booking.deliveryWish?.date && !booking.deliveryDate ? detail('ลูกค้าเลือกรับรถ', `<b>${escHtml(formatDate(booking.deliveryWish.date))}${booking.deliveryWish.time ? ' ' + escHtml(booking.deliveryWish.time) : ''}</b> · รอโทรยืนยัน`) : ''}
        ${Number(booking.rated?.score) >= 1 ? detail('คะแนนหลังรับรถ', `<span style="color:var(--warning)">${'★'.repeat(Math.min(5, Number(booking.rated.score)))}${'☆'.repeat(5 - Math.min(5, Number(booking.rated.score)))}</span> ${Number(booking.rated.score)}/5${booking.rated.comment ? ' · "' + escHtml(String(booking.rated.comment).slice(0, 200)) + '"' : ''}`) : ''}
        ${Number(booking.shareViews) > 0 ? `<div class="wk-track-viewed" style="font-size:0.75rem;color:var(--primary);margin-top:4px">📦 ลูกค้าเปิดลิงก์ติดตามรถ ${Number(booking.shareViews)} ครั้ง${booking.trackCallAt ? ' · ขอให้โทรกลับ ' + escHtml(formatDate(booking.trackCallAt)) : ''}${booking.trackAsk?.text ? ' · ❓ ถาม: "' + escHtml(String(booking.trackAsk.text).slice(0, 200)) + '"' : ''}</div>` : ''}
        ${prepHtml}
        <div style="margin-top:8px;padding-top:8px;border-top:1px solid var(--border)">
          <div style="display:flex;align-items:center;gap:8px;margin-bottom:4px">
            <span class="badge badge-${blockerBadge}" style="font-size:0.66rem">${escHtml(diag.message)}</span>
          </div>
          ${diag.suggestedAction && diag.suggestedAction !== '-' ? `<div style="font-size:0.78rem;color:var(--text-2)">💡 ${escHtml(diag.suggestedAction)}</div>` : ''}
          ${c.stage === 'delivered' ? `<div style="margin-top:6px;display:flex;gap:6px"><button class="btn btn-ghost btn-xs" id="wk-followup-link">📞 ติดตามหลังส่งมอบ</button><button class="btn btn-ghost btn-xs" id="wk-winback-link">💝 ชวนกลับมาซื้อ</button></div>` : ''}
        </div>
        <button class="btn btn-secondary btn-sm" id="wk-view-booking" style="margin-top:10px;width:100%;justify-content:center">🔗 เปิดใบจองนี้</button>
      </div>
    `
    document.getElementById('wk-dlv-save')?.addEventListener('click', async e => {
      const d = document.getElementById('wk-dlv-date')?.value || ''
      if (!d || d < todayBangkok()) { showToast('เลือกวันนัดส่งมอบ ตั้งแต่วันนี้เป็นต้นไป', 'warning'); return }
      if (d === dlvDay) { showToast('วันเดิมอยู่แล้ว เลือกวันใหม่ก่อน', 'warning'); return }
      e.currentTarget.disabled = true
      try {
        await updateDocData('bookings', c.bookingId, { deliveryDate: d, updatedAt: new Date().toISOString() })
        showToast(`📅 นัดส่งมอบ ${formatDate(d)} แล้ว — อย่าลืมแจ้งลูกค้า`, 'success')
        refreshBookingPanel(c); refreshFollowup(c)
      } catch { const b = document.getElementById('wk-dlv-save'); if (b) b.disabled = false; showToast('บันทึกไม่สำเร็จ ลองใหม่อีกครั้ง', 'error') }
    })
    document.getElementById('wk-view-booking')?.addEventListener('click', () => { document.querySelectorAll('.modal-overlay').forEach(m => m.remove()); navigate('/crm/bookings?id=' + encodeURIComponent(c.bookingId)) })
    document.getElementById('wk-followup-link')?.addEventListener('click', () => { document.querySelectorAll('.modal-overlay').forEach(m => m.remove()); navigate('/crm/followup') })
    document.getElementById('wk-winback-link')?.addEventListener('click', () => { document.querySelectorAll('.modal-overlay').forEach(m => m.remove()); navigate('/crm/churn') })
  }

  // (v1.0.2117) ไฟแนนซ์ + รถเทิร์นของลูกค้า (ไม่มีทั้งคู่ = ซ่อน)
  async function refreshFinTradePanel(c) {
    const el = document.getElementById('wk-fin-panel')
    if (!el) return
    const [apps, tis] = await Promise.all([
      listDocs('finance_applications', companyScopeFilters(), 'submittedDate', 'desc', 2000).catch(() => []),
      listLive('trade_ins', companyScopeFilters(), 'date', 'desc', 500).catch(() => []),
    ])
    if (!document.getElementById('wk-fin-panel')) return
    const fa = pickFinApp((apps || []).filter(a => !a.deleted), c, { withRejected: true })
    const fl = finAppLine(fa), tl = tradeInLine(tis || [], c)
    if (!fl && !tl) { el.style.display = 'none'; return }
    el.style.display = ''
    el.innerHTML = `<div class="dash-h c360-h" style="font-weight:600;margin-bottom:6px;font-size:0.85rem"><span class="fx-chip fx-chip-sm">🏦</span> ไฟแนนซ์ / รถเทิร์น</div>
      <div style="display:flex;flex-direction:column;gap:6px">
        ${fl ? `<button type="button" class="card" id="wk-fin-open" style="padding:8px 12px;text-align:left;cursor:pointer;width:100%;font-size:0.78rem;overflow-wrap:anywhere">${escHtml(fl)}</button>` : ''}
        ${tl ? `<button type="button" class="card" id="wk-ti-open" style="padding:8px 12px;text-align:left;cursor:pointer;width:100%;font-size:0.78rem;overflow-wrap:anywhere">${escHtml(tl)}</button>` : ''}
        ${(t => t ? `<div style="font-size:0.76rem;color:var(--warning);overflow-wrap:anywhere">${escHtml(t)}</div>` : '')(finNextTip(c, fa, []))}
      </div>`
    el.querySelector('#wk-fin-open')?.addEventListener('click', () => { document.querySelectorAll('.modal-overlay').forEach(m => m.remove()); navigate('/finance/application') })
    el.querySelector('#wk-ti-open')?.addEventListener('click', () => { document.querySelectorAll('.modal-overlay').forEach(m => m.remove()); navigate('/dms/tradein') })
  }

  // (v1.0.2686) เอกสารที่ลูกค้าคนนี้ส่งให้ AI อ่านเข้าแฟ้มแล้ว (บัตร สลิป ใบขับขี่ ใบเสนอร้านอื่น ...) — รู้ทันทีว่าไม่ต้องขอซ้ำ
  async function refreshAiDocs(c) {
    const docs = await listDocs('ai_documents', [...companyScopeFilters(), ['savedTo.customerId', '==', c.id]], 'createdAt', 'desc', 50).catch(() => [])
    const box = document.getElementById('wk-aidocs')
    if (!box) return
    const { customerDocsHad } = await import('../../utils/docReader.js')
    const had = customerDocsHad(docs, c.id, 8)
    // (v1.0.2745) ⭐ ความพึงพอใจล่าสุดของลูกค้าคนนี้
    let csatLine = '', csatLow = false
    try {
      const cs = await import('../../utils/csatStats.js')
      const x = cs.csatOfCustomer(await listDocs('csat', [], 'date', 'desc', 500).catch(() => []), c)
      if (x) { csatLine = cs.csatCustomerLine(x, formatDate); csatLow = x.low }
    } catch { csatLine = '' }
    if (!had.length) {
      if (csatLine && document.getElementById('wk-aidocs')) { box.innerHTML = `<div style="color:${csatLow ? 'var(--danger)' : 'var(--text-muted)'}">${escHtml(csatLine)}</div>`; box.style.display = '' }
      return
    }
    // (v1.0.2709) ยังไม่มีใบยื่นไฟแนนซ์ → บอกว่ายังขาดเอกสารอะไร (ตามอาชีพ) + ปุ่มเปิดใบยื่น (ติ๊กเอกสารให้)
    let missLine = '', pre = null
    try {
      const fd = await import('../../utils/finDocList.js')
      const apps = await listDocs('finance_applications', companyScopeFilters(), 'submittedDate', 'desc', 2000).catch(() => null)
      if (apps && !fd.pickFinApp(apps, c, { withRejected: true })) {
        const al = fd.aiDocsHaveLines(c, docs)
        const miss = al.find(l => /^⏳|^🎉/.test(l))
        if (miss) { missLine = miss; pre = fd.finAppPrefillFromDoc(c, '', docs.filter(d => d && !d.deleted && d.category === 'customer_doc' && d.status === 'saved' && !d.savedTo?.other).map(d => `${d.title || ''} ${d.summary || ''}`)) }
      }
    } catch { missLine = '' }
    // (v1.0.2990) ปุ่มก้าวถัดไปปุ่มเดียว (ใบจอง/ใบเสนอ/ยื่นไฟแนนซ์/ขอเอกสาร) จากเอกสารที่ได้แล้ว
    let work = null, workBtn = ''
    try {
      const [{ docWorkRows }, go, apps, quotations, bks] = await Promise.all([import('../../utils/docWork.js'), import('../../utils/docWorkGo.js'), listDocs('finance_applications', companyScopeFilters(), 'submittedDate', 'desc', 2000), listDocs('quotations', companyScopeFilters(), 'createdDate', 'desc', 2000), listDocs('bookings', companyScopeFilters(), 'bookingDate', 'desc', 3000)])
      const r = docWorkRows({ docs, customers: [c], bookings: bks, apps, quotations }, { today: todayBangkok(), days: 90 })[0]
      if (r && r.step !== 'wait' && r.step !== 'call') { work = { r, go }; workBtn = go.WORK_BTN[r.step] }
    } catch { work = null }
    if (!document.getElementById('wk-aidocs')) return
    box.innerHTML = `${csatLine ? `<div style="color:${csatLow ? 'var(--danger)' : 'var(--text-muted)'};margin-bottom:2px">${escHtml(csatLine)}</div>` : ''}📂 เอกสารที่ได้แล้ว (AI อ่านเข้าแฟ้ม): ${had.map(x => `<span style="display:inline-block;max-width:100%">${escHtml(x.icon)} ${escHtml(x.what)}${x.date ? ` <small>${escHtml(x.date)}</small>` : ''}</span>`).join(' · ')}${missLine && work?.r.step !== 'finance' ? `<div style="margin-top:4px">${escHtml(missLine)}${work ? '' : ' <button class="btn btn-ghost btn-xs" type="button" id="wk-aidocs-fin">🏦 เปิดใบยื่นไฟแนนซ์</button>'}</div>` : ''}${work ? `<div style="margin-top:6px;display:flex;gap:8px;flex-wrap:wrap;align-items:center"><span>👉 ${escHtml(missLine ? work.r.text.replace(/ · เอกสารยังขาด.*$/, '') : work.r.text)}</span><button class="btn btn-primary btn-xs" type="button" id="wk-aidocs-next">${workBtn}</button></div>` : ''}`
    box.style.display = ''
    document.getElementById('wk-aidocs-next')?.addEventListener('click', () => {
      const g = work.go.docWorkGo(work.r, { today: todayBangkok(), vehicles: getVehicles(), staff: getSalesStaff(), me: getState('user')?.role === 'sales' ? myName() : '' })
      if (g.copy) { copyText(g.copy, '📋 คัดลอกแล้ว วางใน LINE ส่งลูกค้าได้เลย'); return }
      if (g.key) { try { sessionStorage.setItem(g.key, JSON.stringify(g.prefill)) } catch { /* เปิดฟอร์มเปล่า */ } }
      document.querySelectorAll('.modal-overlay').forEach(m => m.remove()); navigate(g.path)
    })
    document.getElementById('wk-aidocs-fin')?.addEventListener('click', () => { try { sessionStorage.setItem('lamom_finance_prefill', JSON.stringify(pre || {})) } catch {} document.querySelectorAll('.modal-overlay').forEach(m => m.remove()); navigate('/finance/application') })
  }

  async function refreshQuotePanel(c) {
    const el = document.getElementById('wk-quote-panel')
    if (!el) return
    let quotes = []
    // (v1.0.1930) คำขอส่วนลดล่าสุดของลูกค้า (ลีด/Prospect) — อนุมัติแล้วยังไม่ออกใบ = ปุ่มทำใบเสนอพร้อมส่วนลด
    const negOn = !c.isLost && ['lead', 'pp'].includes(c.stage)
    let negs = []
    let recent = []
    let rivals = []
    ;[quotes, negs, recent, rivals] = await Promise.all([
      listDocs('quotations', [['customerId', '==', c.id], ...companyScopeFilters()], 'createdAt', 'desc', 20).catch(() => []),
      negOn ? listDocs('price_negotiations', companyScopeFilters(), 'date', 'desc', 2000).catch(() => []) : [],
      // (v1.0.1954) ใบที่ออกจาก LINE/Walk-in โดยไม่ได้ผูกรหัสลูกค้า → จับด้วยเบอร์ (9 หลักท้าย) จากใบล่าสุด 300 ใบ
      c.phone ? listDocs('quotations', companyScopeFilters(), 'createdDate', 'desc', 2000).catch(() => []) : [],
      // (v1.0.2527) ใบเสนอราคาร้านอื่นที่ลูกค้าคนนี้เอามา (โยนให้ AI อ่าน / ส่งรูปทาง LINE)
      c.isLost ? [] : listDocs('ai_documents', [...companyScopeFilters(), ['category', '==', 'rival_quote']], 'createdAt', 'desc', 300).catch(() => []),
    ])
    if (!document.getElementById('wk-quote-panel')) return
    let rivalHtml = '', rivalModel = ''
    if (rivals.length) {
      try {
        const dr = await import('../../utils/docReader.js')
        const rv = dr.rivalForCustomer(rivals, { customerId: c.id, name: fullName(c), today: todayBangkok() })
        if (rv) {
          rivalModel = [rv.rival.brand, rv.rival.model].filter(Boolean).join(' ')
          rivalHtml = `<div class="card" style="padding:8px 12px;margin-bottom:8px;display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:space-between">
            <div style="font-size:0.78rem;min-width:0;flex:1 1 180px;overflow-wrap:anywhere">${escHtml(dr.rivalLine(rv.rival))}</div>
            <button type="button" class="btn btn-secondary btn-xs" id="wk-rival-quote">📄 ใบเสนอสู้</button></div>`
        }
      } catch { rivalHtml = '' }
    }
    const bindRival = () => el.querySelector('#wk-rival-quote')?.addEventListener('click', () => {
      try { sessionStorage.setItem('lamom_quote_prefill', JSON.stringify({ customerId: c.id, customerName: fullName(c), phone: c.phone || '', email: c.email || '', lineId: c.lineId || '', interestedModel: rivalModel || c.interestedModel || '' })) } catch { /* เปิดฟอร์มเปล่า */ }
      document.querySelectorAll('.modal-overlay').forEach(m => m.remove())
      navigate('/crm/quotation')
    })
    quotes = quotesByCustomer([...quotes, ...recent])(c)
    const ng = negOn ? latestNegFor(negs, c, todayBangkok()) : null
    const ngTip = negQuoteTip(ng, quotes, c)
    const negHtml = ng ? `<div class="card" style="padding:8px 12px;margin-bottom:8px;display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:space-between">
        <div style="font-size:0.78rem;min-width:0;flex:1 1 180px">${escHtml(negLine(ng))}</div>
        ${ngTip ? `<button type="button" class="btn btn-primary btn-xs" id="wk-neg-quote">📄 ทำใบเสนอพร้อมส่วนลดนี้</button>` : ''}
      </div>` : ''
    if (!quotes.length && !ng && rivalHtml) {
      el.style.display = ''
      el.innerHTML = `<div class="dash-h c360-h" style="font-weight:600;margin-bottom:6px;font-size:0.85rem"><span class="fx-chip fx-chip-sm">🧾</span> ใบเสนอราคา — ลูกค้ากำลังเทียบกับร้านอื่น</div>${rivalHtml}`
      bindRival()
      return
    }
    if (!quotes.length && !ng) {
      // (v1.0.2504) ลูกค้า Hot ที่ยังไม่มีใบเสนอราคา → ชวนทำใบเลย (กรอกชื่อ/เบอร์/รุ่นให้)
      if (negOn && c.temperature === 'hot') {
        el.style.display = ''
        el.innerHTML = `<div class="card" style="padding:8px 12px;display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:space-between">
          <div style="font-size:0.82rem;min-width:0;flex:1 1 180px">🔥 ลูกค้า Hot แต่ยังไม่มีใบเสนอราคา — ส่งตัวเลขให้ก่อนคู่แข่ง</div>
          <button type="button" class="btn btn-primary btn-xs" id="wk-hot-quote">📄 ทำใบเสนอ</button></div>`
        el.querySelector('#wk-hot-quote')?.addEventListener('click', () => {
          try { sessionStorage.setItem('lamom_quote_prefill', JSON.stringify({ customerId: c.id, customerName: fullName(c), phone: c.phone || '', email: c.email || '', lineId: c.lineId || '', interestedModel: carWanted(c), interestedColor: c.interestedColor || '', salesperson: c.assignedTo || '' })) } catch { /* เปิดฟอร์มเปล่า */ }
          document.querySelectorAll('.modal-overlay').forEach(m => m.remove())
          navigate('/crm/quotation')
        })
        return
      }
      markPanelEmpty(el, '🧾 ใบเสนอราคา')
      return
    }
    // (v1.0.1078) เดิมโชว์รหัสเอกสารและไม่มีราคา (อ่านฟิลด์ผิดชื่อ) → วันที่ · รุ่น · สถานะ · ราคาสุทธิ · แตะเปิดใบนั้น
    const QS = { draft: ['ร่าง', 'secondary'], sent: ['ส่งแล้ว', 'primary'], accepted: ['ลูกค้ายอมรับ', 'success'], rejected: ['ลูกค้าปฏิเสธ', 'danger'], expired: ['หมดอายุ', 'secondary'] }
    el.innerHTML = `
      <div class="dash-h c360-h" style="font-weight:600;margin-bottom:6px;font-size:0.85rem"><span class="fx-chip fx-chip-sm">🧾</span> ใบเสนอราคาที่เกี่ยวข้อง</div>
      ${rivalHtml}${negHtml}
      <div style="display:flex;flex-direction:column;gap:6px">
        ${quotes.map(q => { const st = QS[q.status] || QS.draft; return `
          <button type="button" class="card wk-quote-open" data-id="${escHtml(q.id)}" style="padding:8px 12px;display:flex;justify-content:space-between;align-items:center;gap:8px;text-align:left;cursor:pointer;width:100%">
            <div style="min-width:0">
              <div style="font-size:0.8rem;font-weight:600">${escHtml(q.vehicleLabel || q.model || '-')}</div>
              <div style="font-size:0.7rem;color:var(--text-muted)">${q.createdDate ? formatDate(q.createdDate) + ' · ' : ''}<span class="badge badge-${st[1]}" style="font-size:0.62rem">${st[0]}</span>${q.status === 'rejected' && q.rejectReason ? ' · ' + escHtml(q.rejectReason) : ''}${q.bookingId ? ' · 📝 มีใบจองแล้ว' : ''}</div>${!q.bookingId && quoteViewBadge(q) ? `<div class="wk-q-viewed" style="font-size:0.7rem;color:var(--primary);overflow-wrap:anywhere">${escHtml(quoteViewBadge(q))}</div>` : ''}
            </div>
            <div style="font-size:0.78rem;font-weight:700;color:var(--accent);white-space:nowrap">${q.finalPrice ? formatCurrency(q.finalPrice) : ''}</div>
          </button>`}).join('')}
      </div>
    `
    el.querySelectorAll('.wk-quote-open').forEach(b => b.addEventListener('click', () => { document.querySelectorAll('.modal-overlay').forEach(m => m.remove()); navigate('/crm/quotation?open=' + encodeURIComponent(b.dataset.id)) }))
    bindRival()
    el.querySelector('#wk-neg-quote')?.addEventListener('click', () => {
      try { sessionStorage.setItem('lamom_quote_prefill', JSON.stringify({ customerId: c.id, customerName: fullName(c), phone: c.phone || '', email: c.email || '', lineId: c.lineId || '', interestedModel: ng.model || c.interestedModel || '', interestedColor: c.interestedColor || '', discount: Number(ng.discount) || 0, salesperson: ng.sales || c.assignedTo || '' })) } catch { /* เปิดฟอร์มเปล่า */ }
      document.querySelectorAll('.modal-overlay').forEach(m => m.remove())
      navigate('/crm/quotation')
    })
  }

  // (v1.0.2234) เช็คระยะครั้งถัดไป + ประกันหมดเมื่อไหร่ (จับคู่เบอร์) — เซลส์คุยต่อยอดหลังการขายได้ ไม่มีข้อมูล = ซ่อน
  async function refreshCarePanel(c) {
    const el = document.getElementById('wk-care-panel')
    if (!el || !c?.phone) return
    const [reminders, policies, { careDueItems }, allRights, { rightsOf, rightLive, rightLeft }] = await Promise.all([
      listDocs('service_reminders', [], 'dueDate', 'asc', 1000).catch(() => []),
      import('../../utils/insuranceLoad.js').then(m => m.listInsurance()).catch(() => []),
      import('../../utils/careDue.js'),
      listDocs('service_rights', [], 'createdAt', 'desc', 2000).catch(() => []),
      import('../../utils/serviceRights.js'),
    ])
    const items = careDueItems({ reminders, policies }, c.phone, todayBangkok(), formatDate)
    // (v1.0.3361) สิทธิ์บริการที่เหลือ และให้สิทธิ์เพิ่มได้จากตรงนี้
    items.push(...rightsOf({ phone: c.phone }, allRights).filter(r => rightLive(r, todayBangkok())).map(r => ({ key: 'right', warn: false, text: `🎫 ${r.name} เหลือ ${rightLeft(r)} ครั้ง${r.expires ? ' ใช้ได้ถึง ' + formatDate(r.expires) : ''}${r.plate ? ' · ' + r.plate : ''}` })))
    const canGive = ['booking', 'delivered'].includes(c.stage)
    if (!(items.length || canGive) || !document.getElementById('wk-care-panel')) return
    el.innerHTML = `<div class="dash-h c360-h" style="font-weight:600;margin-bottom:6px;font-size:0.85rem"><span class="fx-chip fx-chip-sm">🛠</span> หลังการขาย${canGive ? '<button class="btn btn-ghost btn-xs" id="wk-give" style="margin-left:auto">🎫 ให้สิทธิ์บริการ</button>' : ''}</div>
      <div style="display:flex;flex-direction:column;gap:6px">${items.map(x => `<a href="#" class="card wk-care-go" data-path="${x.key === 'ins' ? '/insurance/renewal' : x.key === 'right' ? '/service/packages?view=rights' : '/service/reminders'}" style="padding:8px 12px;font-size:0.8rem;color:${x.warn ? 'var(--warning)' : 'var(--text)'};overflow-wrap:anywhere;text-decoration:none">${escHtml(x.text)}</a>`).join('')}</div>`
    el.style.display = ''
    el.querySelector('#wk-give')?.addEventListener('click', async () => {
      const [{ RIGHT_FORM }, { openRecord }] = await Promise.all([import('../../utils/rightForm.js'), import('../../utils/recordForm.js')])
      openRecord({ ...RIGHT_FORM, defaults: () => ({ ...RIGHT_FORM.defaults(), customer: fullName(c), phone: c.phone, plate: c.plate || '' }) }, null, { rows: allRights, reload: () => refreshCarePanel(c) })
    })
    el.querySelectorAll('.wk-care-go').forEach(a => a.addEventListener('click', e => { e.preventDefault(); document.querySelectorAll('.modal-overlay').forEach(m => m.remove()); navigate(a.dataset.path) }))
  }

  // (v1.0.459) ประวัติ Job Card ของลูกค้าคนนี้ — job_cards ยังไม่มี field customerId มาก่อน (พึ่งเพิ่มใหม่)
  // เลยจับคู่แบบ best-effort ด้วยเบอร์โทร (เชื่อถือได้กว่าชื่อ เพราะพิมพ์ผิด/สะกดต่างกันได้) ควบกับ customerId
  // จริงสำหรับ Job Card ที่เปิดจากปุ่ม "🔧 เปิด Job Card" ในหน้านี้นับจากนี้ไป
  function normPhone(p) { const d = String(p || '').replace(/\D/g, ''); return d.startsWith('66') && d.length === 11 ? '0' + d.slice(2) : d } // +66 = 0
  async function refreshJobCardPanel(c) {
    const el = document.getElementById('wk-jobcard-panel')
    if (!el) return
    let jobs = []
    try { jobs = await listDocs('job_cards', companyScopeFilters(), 'createdAt', 'desc', 2000) } catch { jobs = [] }
    const myPhone = normPhone(c.phone)
    const matched = jobs.filter(j => !j.deleted && (j.customerId === c.id || (myPhone && normPhone(j.phone) === myPhone)))
    if (!document.getElementById('wk-jobcard-panel')) return
    if (!matched.length) {
      markPanelEmpty(el, '🔧 ประวัติซ่อม')
      return
    }
    el.innerHTML = `
      <div class="dash-h c360-h" style="font-weight:600;margin-bottom:6px;font-size:0.85rem"><span class="fx-chip fx-chip-sm">🔧</span> ประวัติซ่อม/บริการ (Job Card)</div>
      <div style="display:flex;flex-direction:column;gap:6px">
        ${matched.slice(0, 5).map(j => `
          <div class="card" style="padding:8px 12px;display:flex;justify-content:space-between;align-items:center">
            <div>
              <div style="font-size:0.8rem;font-weight:600">${escHtml(j.jobNo || '')}</div>
              <div style="font-size:0.7rem;color:var(--text-muted)">${escHtml(carOf(j) || '-')} · ${formatDate(j.createdAt)}</div>
            </div>
            <span class="badge badge-secondary" style="font-size:0.68rem">${escHtml(j.status || '-')}</span>
          </div>
        `).join('')}
        ${matched.length > 5 ? `<div style="font-size:0.72rem;color:var(--text-muted)">และอีก ${matched.length - 5} รายการ</div>` : ''}
      </div>
      <button class="btn btn-secondary btn-sm service-only" id="wk-view-jobcards" style="margin-top:8px;width:100%;justify-content:center">🔗 ดู Job Card ทั้งหมด</button>
    `
    document.getElementById('wk-view-jobcards')?.addEventListener('click', () => { document.querySelectorAll('.modal-overlay').forEach(m => m.remove()); navigate('/service/jobs') })
  }

  // (v1.0.478) ประวัติร้องเรียนของลูกค้าคนนี้ — collection 'complaints' ยังไม่มี field customerId เลย (เก็บแค่
  // custName/phone แบบพิมพ์เอง) เลยจับคู่แบบ best-effort ด้วยเบอร์โทรเหมือนแพทเทิร์น refreshJobCardPanel()
  // ด้านบน (v1.0.459) — เดิมเซลส์ที่คุยกับลูกค้าไม่มีทางรู้จากหน้านี้เลยว่าลูกค้าเคยร้องเรียนอะไรมาก่อน
  async function refreshComplaintPanel(c) {
    const el = document.getElementById('wk-complaint-panel')
    if (!el) return
    let complaints = []
    try { complaints = await listDocs('complaints', companyScopeFilters(), 'createdAt', 'desc', 2000) } catch { complaints = [] }
    const myPhone = normPhone(c.phone)
    const matched = complaints.filter(x => (x.customerId ? x.customerId === c.id : false) || (myPhone && normPhone(x.phone) === myPhone))
    if (!document.getElementById('wk-complaint-panel')) return
    if (!matched.length) {
      markPanelEmpty(el, '⚠️ ร้องเรียน')
      return
    }
    el.innerHTML = `
      <div class="dash-h c360-h" style="font-weight:600;margin-bottom:6px;font-size:0.85rem"><span class="fx-chip fx-chip-sm">⚠️</span> ประวัติร้องเรียน (${matched.length})</div>
      <div style="display:flex;flex-direction:column;gap:6px">
        ${matched.slice(0, 5).map(x => `
          <div class="card" style="padding:8px 12px;display:flex;justify-content:space-between;align-items:center">
            <div>
              <div style="font-size:0.8rem;font-weight:600">${escHtml(x.subject || '-')}</div>
              <div style="font-size:0.7rem;color:var(--text-muted)">${escHtml(x.openDate || '')}</div>
            </div>
            <span class="badge badge-secondary" style="font-size:0.68rem">${escHtml(x.status || '-')}</span>
          </div>
        `).join('')}
        ${matched.length > 5 ? `<div style="font-size:0.72rem;color:var(--text-muted)">และอีก ${matched.length - 5} รายการ</div>` : ''}
      </div>
      <button class="btn btn-secondary btn-sm" id="wk-view-complaints" style="margin-top:8px;width:100%;justify-content:center">🔗 ดูเรื่องร้องเรียนทั้งหมด</button>
    `
    document.getElementById('wk-view-complaints')?.addEventListener('click', () => { document.querySelectorAll('.modal-overlay').forEach(m => m.remove()); navigate('/crm/complaints') })
  }

  function openLostModal(c, onDone) {
    const { el, close } = openModal({
      title: `⬛ มาร์คเสียดีล — ${escHtml(fullName(c))}`, size: 'sm',
      body: `
        <div class="input-group"><label class="input-label">เหตุผลที่เสียดีล <span class="required">*</span></label>
          ${reasonChipsHtml('lost-chip')}
          <textarea class="input" id="lost-reason" data-mic rows="3" placeholder="เลือกเหตุผลด้านบน แล้วพิมพ์รายละเอียดต่อได้ เช่น ราคา - อีกร้านลดมากกว่า 20,000"></textarea>
          <span class="input-error" id="lost-reason-e"></span>
        </div>
      `,
      footer: `<button class="btn btn-secondary" id="lm-c">ยกเลิก</button><button class="btn btn-danger" id="lm-s">⬛ ยืนยันเสียดีล</button>`,
    })
    // ปุ่มเหตุผลยอดนิยม — ขึ้นต้นข้อความด้วยหมวดเดียวกันเสมอ รายงานสัปดาห์จะนับรวมตามหมวดได้
    bindReasonChips(el, 'lost-chip', el.querySelector('#lost-reason'))
    el.querySelector('#lm-c').addEventListener('click', close)
    el.querySelector('#lm-s').addEventListener('click', async () => {
      const reason = el.querySelector('#lost-reason').value.trim().replace(/\s*[-–—:]$/, '').trim()
      if (!reason) { el.querySelector('#lost-reason-e').textContent = 'กรุณาระบุเหตุผล'; return }
      try {
        const patch = { isLost: true, lostReason: reason, lostAt: new Date().toISOString() }
        await updateDocData('customers', c.id, patch)
        Object.assign(c, patch)
        closeAutoLeadFollowups(c.id, `ปิดอัตโนมัติ: เสียดีล (${reason})`)
        // (v1.0.1983) ปิดใบเสนอที่ค้างของลูกค้าคนนี้ด้วย
        const nq = await closeQuotesForLostCustomer(c, reason).catch(() => 0)
        close(); showToast(`⬛ มาร์คเป็นเสียดีลแล้ว${nq ? ` · ปิดใบเสนอที่ค้าง ${nq} ใบ` : ''}`, 'warning')
        onDone?.()
      } catch { showToast('เกิดข้อผิดพลาด', 'error') }
    })
  }

  function openCreateBookingModal(c, onDone, said = {}) { // said = รุ่น/สีที่พิมพ์สั่งมา
    const cbSales = c.assignedTo || (getState('user')?.role === 'sales' ? myDisplayName : '')
    const { el, close } = openModal({
      title: `📝 สร้างใบจอง — ${escHtml(fullName(c))}`, size: 'sm',
      body: `
        <div style="display:flex;flex-direction:column;gap:10px;font-size:0.8rem">
          <div id="cb-quote" style="display:none;background:var(--surface-2);border-radius:8px;padding:8px 10px;font-size:0.76rem;line-height:1.6"></div>
          <div><label style="font-size:0.72rem;color:var(--text-muted)">รุ่นรถ</label>
            <input class="input" id="cb-model" value="${escHtml(said.car || carWanted(c))}" placeholder="เช่น DEEPAL S07" style="width:100%;margin-top:4px"><div id="cb-vars" style="display:flex;flex-wrap:wrap;gap:6px;margin-top:6px"></div></div>
          <div><label style="font-size:0.72rem;color:var(--text-muted)">สีรถ</label>
            <input class="input" id="cb-color" value="${escHtml(said.color || c.interestedColor || '')}" placeholder="เช่น ขาว" style="width:100%;margin-top:4px"></div>
          <div><label style="font-size:0.72rem;color:var(--text-muted)">ราคาขาย (บาท)</label>
            <input class="input" id="cb-price" type="number" placeholder="0" style="width:100%;margin-top:4px"></div>
          <div><label style="font-size:0.72rem;color:var(--text-muted)">เงินจอง (บาท) *</label>
            <input class="input" id="cb-deposit" type="number" placeholder="5000" style="width:100%;margin-top:4px"></div>
          <div><label style="font-size:0.72rem;color:var(--text-muted)">พนักงานขาย</label>
            <select class="input" id="cb-sales" style="width:100%;margin-top:4px">${keepOpt(cbSales, getSalesStaff(), c)}${getSalesStaff().map(s => `<option ${s === cbSales ? 'selected' : ''}>${escHtml(s)}</option>`).join('')}</select></div>
          <span class="input-error" id="cb-err"></span>
        </div>
      `,
      footer: `<button class="btn btn-secondary" id="cb-c">ยกเลิก</button><button class="btn btn-primary" id="cb-s">📝 สร้างใบจอง</button>`,
    })
    el.querySelector('#cb-c').addEventListener('click', close)
    // (v1.0.2773) มีใบเสนอราคาค้างอยู่ → เติมรุ่น/ราคา/ส่วนลด/ของแถม/ไฟแนนซ์ให้ (เดิมเอางบลูกค้ามาเป็นราคาขาย และใบเสนอยังค้างให้โทรตามต่อ)
    let fromQ = null
    // (v1.0.2917) รู้รุ่นย่อย = เติมราคาตั้ง · ยังไม่รู้ = แตะเลือกรุ่นย่อย (เลิกเอางบลูกค้ามาเป็นราคาขาย)
    let listPrice = ''
    const fitCar = () => {
      const mo = el.querySelector('#cb-model'), pr = el.querySelector('#cb-price'), car = bookingCar(mo.value, getVehicles())
      if (pr.value === listPrice) pr.value = listPrice = car?.price ? String(car.price) : ''
      el.querySelector('#cb-vars').innerHTML = (car?.options || []).map(o => `<button type="button" class="btn btn-secondary btn-xs" data-car="${__escA(o.label)}">${escHtml(o.variant)} · ${formatCurrency(o.price)}</button>`).join('')
    }
    el.querySelector('#cb-model').addEventListener('input', fitCar)
    el.querySelector('#cb-vars').addEventListener('click', e => { const b = e.target.closest('[data-car]'); if (b) { el.querySelector('#cb-model').value = b.dataset.car; fitCar() } })
    fitCar()
    const priceAt = el.querySelector('#cb-price').value
    Promise.all([listDocs('quotations', companyScopeFilters(), 'createdAt', 'desc', 500), import('../../utils/quoteToBooking.js'), import('../../data/vehicleDatabase.js')]).then(([rows, m, vdb]) => {
      const q = m.openQuoteFor(rows, { customerId: c.id, phone: c.phone }, todayBangkok()), f = q && m.quoteToWizard(q, vdb.getVehicles())
      const mo = el.querySelector('#cb-model'), pr = el.querySelector('#cb-price'), box = el.querySelector('#cb-quote')
      if (!f?.model || !box?.isConnected || mo.value !== mo.defaultValue || pr.value !== priceAt) return
      if (!quoteFitsCar([f.brand, f.model, f.variant].filter(Boolean).join(' '), said.car, vdb.getVehicles())) return // พิมพ์มาคนละรุ่นกับใบเสนอเดิม
      const old = [mo.value, pr.value]
      mo.value = [f.brand, f.model, f.variant].filter(Boolean).join(' '); pr.value = f.price || ''; el.querySelector('#cb-vars').innerHTML = ''
      if (!said.color && f.colorOut) el.querySelector('#cb-color').value = f.colorOut
      fromQ = { f, label: mo.value, fields: m.quickBookingFields }
      const gifts = f.sale.items.filter(i => i.giftValue).length
      box.innerHTML = `📄 เติมจากใบเสนอราคาล่าสุด${q.createdDate ? ' ' + formatDate(q.createdDate) : ''}${f.discount ? ` · ส่วนลด ${formatCurrency(f.discount)}` : ''}${gifts ? ` · ของแถม ${gifts} ชิ้น` : ''}${f.down ? ` · ดาวน์ ${formatCurrency(f.down)}` : ''} <button type="button" class="btn btn-ghost btn-xs" id="cb-noquote">ไม่ใช้</button>`
      box.style.display = ''
      box.querySelector('#cb-noquote').addEventListener('click', () => { fromQ = null; box.style.display = 'none'; mo.value = old[0]; pr.value = old[1]; fitCar() })
    }).catch(() => {})
    el.querySelector('#cb-s').addEventListener('click', async () => {
      const model = el.querySelector('#cb-model').value.trim()
      const price = Number(el.querySelector('#cb-price').value) || 0
      const deposit = Number(el.querySelector('#cb-deposit').value) || 0, color = el.querySelector('#cb-color').value.trim()
      const carFields = t => { const k = bookingCar(t, getVehicles()); return k ? { brand: k.brand, model: k.model, variant: k.variant } : {} } // แยกยี่ห้อ/รุ่น/รุ่นย่อย ให้จับคู่สต็อกได้
      const salesName = el.querySelector('#cb-sales').value
      if (!model) { el.querySelector('#cb-err').textContent = '⚠️ กรุณาระบุรุ่นรถ'; return }
      if (!deposit) { el.querySelector('#cb-err').textContent = '⚠️ กรุณาระบุเงินจอง'; return }
      const btn = el.querySelector('#cb-s'); btn.disabled = true
      try {
        const used = await readFresh(() => listDocs('bookings', companyScopeFilters(), 'createdAt', 'desc', 100)) || [] // ใบล่าสุดพอ — เลขขึ้นต้นด้วยวันที่
        const had = openBookingOf({ customerId: c.id, phone: c.phone }, used) || openBookingOf({ customerId: c.id, phone: c.phone }, [c.bookingId ? await readFresh(() => readDoc('bookings', c.bookingId)) : null])
        if (had && !(await confirmDialog(openBookingAsk(had, escHtml)))) { btn.disabled = false; return }
        const bookingNo = newBookingNo(undefined, undefined, used.map(b => b.bookingNo))
        const bookingData = {
          // (v1.0.518) สร้างจากหน้า Customer Workspace เป็น flow แบบเร็ว เก็บแค่เงินจองตอนนี้ ยังไม่รู้เงินดาวน์
          // (จะกำหนดตอนเซ็นสัญญา) financeAmount จึงเท่ากับราคาเต็มไปก่อน แก้ไขยอดจัดไฟแนนซ์ได้อีกทีตอนกรอกเงินดาวน์จริง
          bookingNo, custName: fullName(c), phone: c.phone || '', customerId: c.id,
          model, price, cost: 0, bookingDeposit: deposit, down: 0, financeAmount: price, finStatus: '',
          salesName, source: c.source || '', status: 'ยอดจองคงค้าง',
          margin: 0, budgetUsed: 0, com70: 0, comFinance: 0, marginLeft: 0, totalIncome: 0,
          // เดิม new Date().toISOString().slice(0,10) คืนวันที่ตาม UTC เสมอ ทำให้ "วันนี้" ผิดไป 1 วันทุกครั้งที่
          // เวลาไทยยังไม่ถึง 07:00 น. (เที่ยงคืน UTC ตรงกับเวลาไทย 07:00 น.) — แก้ให้ยึดวันที่ไทยจริงจาก todayBangkok()
          bookingDate: todayBangkok(), notes: `สร้างจาก Customer Workspace (${fullName(c)})`,
          companyId: myEffectiveCompanyId(),
          ...(fromQ && fromQ.label === model ? fromQ.fields(fromQ.f, price) : carFields(model)),
          ...(color ? { colorOut: color } : {}),
        }
        const bookingId = await createDoc('bookings', bookingData)
        if (bookingData.quotationId) {
          await updateDocData('quotations', bookingData.quotationId, { status: 'accepted', bookingId }).catch(() => {})
          closeQuoteFollowupsFor(bookingData.quotationId, 'ลูกค้าจองแล้ว (' + bookingNo + ')')
          linkFinToBooking({ ...bookingData, id: bookingId }).then(() => attachWaitingDocs({ ...bookingData, id: bookingId }))
        } else settleAfterBooking({ ...bookingData, id: bookingId })
        Object.assign(c, await markCustomerBooked(c.id, bookingId) || {})
        closeAutoLeadFollowups(c.id, 'ปิดอัตโนมัติ: ลูกค้าจองแล้ว')
        close()
        showToast(`📝 สร้างใบจอง ${bookingNo} แล้ว — อัปเดตสถานะลูกค้าเป็น "จองแล้ว"`, 'success')
        onDone?.(c)
      } catch { btn.disabled = false; showToast('บันทึกไม่สำเร็จ', 'error') }
    })
  }

  function openCommForm(c, onSaved) {
    const { el, close } = openModal({
      title: '📝 บันทึกการติดต่อ', size: 'sm',
      body: `
        <div style="display:flex;flex-direction:column;gap:14px">
          <div class="input-group">
            <label class="input-label">ประเภท</label>
            <select class="input" id="log-type">
              ${Object.entries(LOG_ICONS).map(([k, v]) => `<option value="${__escA(k)}">${v} ${LOG_LABELS[k]}</option>`).join('')}
            </select>
          </div>
          <div class="input-group">
            <label class="input-label">รายละเอียด <span class="required">*</span></label>
            <textarea class="input" id="log-note" data-mic rows="3" placeholder="บันทึกสิ่งที่คุย..."></textarea>
            <span class="input-error" id="log-err"></span>
          </div>
        </div>
      `,
      footer: `<button class="btn btn-secondary" id="lc">ยกเลิก</button><button class="btn btn-primary" id="ls">💾 บันทึก</button>`,
    })
    el.querySelector('#lc').addEventListener('click', close)
    el.querySelector('#ls').addEventListener('click', async () => {
      const note = document.getElementById('log-note').value.trim()
      if (!note) { document.getElementById('log-err').textContent = 'กรุณาระบุรายละเอียด'; return }
      try {
        const me = getState('user') || {}
        await createDoc('comm_logs', { customerId: c.id, type: document.getElementById('log-type').value, note, createdBy: me.displayName || me.email || me.uid || '', companyId: myEffectiveCompanyId() })
        touchCustomerContact(c.id)
        close(); showToast('บันทึกแล้ว', 'success')
        onSaved?.()
      } catch { showToast('เกิดข้อผิดพลาด', 'error') }
    })
  }

  // รุ่นที่ลูกค้าโชว์รูมนี้สนใจบ่อยขึ้นก่อน ตามด้วยรุ่นจากฐานข้อมูลรถ (ช่วยพิมพ์ให้ชื่อรุ่นตรงกัน)
  function modelSuggestions() {
    const freq = new Map()
    customers.forEach(c => { const m = String(c.interestedModel || '').trim(); if (m) freq.set(m, (freq.get(m) || 0) + 1) })
    const top = [...freq.entries()].sort((a, b) => b[1] - a[1]).map(([m]) => m).slice(0, 15)
    return [...new Set([...top, ...getVehicles().map(v => carOf(v))])].slice(0, 60)
  }

  function openForm(existing = null, { onSaved, prefill } = {}) {
    const isEdit = !!existing
    const pre = existing || prefill || null // prefill = ค่าที่พิมพ์มาจากฟอร์ม Lead ด่วน (ยังเป็นการเพิ่มใหม่)
    const { el, close } = openModal({
      title: isEdit ? `✏️ แก้ไข ${fullName(existing)}` : '➕ เพิ่มลูกค้าใหม่', size: 'md',
      body: `
        <div style="display:flex;flex-direction:column;gap:14px">
          <div class="grid-2">
            <div class="input-group"><label class="input-label">ชื่อ <span class="required">*</span></label><input class="input" id="ff" value="${escHtml(pre?.firstName || '')}" placeholder="ชื่อ"><span class="input-error" id="ff-e"></span></div>
            <div class="input-group"><label class="input-label">นามสกุล</label><input class="input" id="fl" value="${escHtml(pre?.lastName || '')}" placeholder="ไม่รู้ก็เว้นไว้ได้"><span class="input-error" id="fl-e"></span></div>
          </div>
          <div class="grid-2">
            <div class="input-group"><label class="input-label">โทรศัพท์</label><input class="input" id="fp" type="tel" inputmode="tel" autocomplete="off" value="${escHtml(pre?.phone || '')}" placeholder="08x-xxx-xxxx"></div>
            <div class="input-group"><label class="input-label">LINE ID</label><input class="input" id="fl2" value="${escHtml(pre?.lineId || '')}" placeholder="@lineid"></div>
          </div>
          <div style="font-size:0.72rem;color:var(--text-muted);margin-top:-8px">💡 ถ้ายังไม่มีทั้งเบอร์โทรและ LINE ID ระบบจะเก็บเป็นสถานะ "Lead" — เมื่อกรอกอย่างใดอย่างหนึ่งจะขึ้นเป็น "Prospect" อัตโนมัติ</div>
          <div class="grid-2">
            <div class="input-group"><label class="input-label">ชื่อเล่น</label><input class="input" id="fnick" value="${escHtml(pre?.nickname || '')}" placeholder="ค้นด้วยชื่อเล่นได้"></div>
            <div class="input-group"><label class="input-label">อีเมล</label><input class="input" id="fe" type="email" value="${escHtml(pre?.email || '')}" placeholder="email@example.com"></div>
          </div>
          <div class="grid-2">
            <div class="input-group"><label class="input-label">รถที่สนใจ</label><input class="input" id="fm" list="fm-models" autocomplete="off" value="${escHtml(pre?.interestedModel || '')}" placeholder="เช่น DEEPAL S07"><datalist id="fm-models">${modelSuggestions().map(m => `<option value="${escHtml(m)}">`).join('')}</datalist></div>
            <div class="input-group"><label class="input-label">สีที่อยากได้</label><input class="input" id="fcol" value="${escHtml(pre?.interestedColor || '')}" placeholder="เช่น ขาว / เทา"></div>
          </div>
          <div class="grid-2">
            <div class="input-group"><label class="input-label">งบประมาณ (บาท)</label><input class="input" type="number" id="fb" value="${__escA(pre?.budget || '')}" placeholder="1000000"></div>
            <div class="input-group"><label class="input-label">อาชีพ</label><select class="input" id="fo"><option value="">-</option>${keepOpt(pre?.occupation, OCCUPATIONS)}${OCCUPATIONS.map(o => `<option value="${__escA(o)}" ${pre?.occupation === o ? 'selected' : ''}>${o}</option>`).join('')}</select></div>
          </div>
          <div class="grid-2">
            <div class="input-group"><label class="input-label">รายได้ต่อเดือน (บาท)</label><input class="input" type="number" id="fic" value="${__escA(pre?.monthlyIncome || '')}" placeholder="30000"></div>
            <div class="input-group"><label class="input-label">ผ่อนอยู่เดิมต่อเดือน (บาท)</label><input class="input" type="number" id="fdebt" value="${__escA(pre?.monthlyDebt || '')}" placeholder="บ้าน รถ บัตร รวมกัน"></div>
          </div>
          <div class="grid-2">
            <div class="input-group"><label class="input-label">ที่มา</label><select class="input" id="fso">${keepOpt(pre?.source, Object.keys(SOURCE), pre || {})}${Object.entries(SOURCE).map(([k, v]) => `<option value="${__escA(k)}" ${pre?.source === k ? 'selected' : ''}>${v}</option>`).join('')}</select></div>
            <div class="input-group"><label class="input-label">อุณหภูมิ</label><select class="input" id="ft"><option value="">-</option>${keepOpt(pre?.temperature, Object.keys(TEMP))}${Object.entries(TEMP).map(([k, v]) => `<option value="${__escA(k)}" ${pre?.temperature === k ? 'selected' : ''}>${v.label}</option>`).join('')}</select></div>
          </div>
          <div class="input-group"><label class="input-label">ผู้ดูแล</label><select class="input" id="fa">${salesOptionsHtml(getSalesStaff(), existing ? { current: existing.assignedTo || '', blank: true } : { me: myDisplayName, isSales: getState('user')?.role === 'sales', blank: true })}</select></div>
          <div>
            <label style="display:flex;align-items:center;gap:8px;font-size:0.85rem;cursor:pointer"><input type="checkbox" id="fvip" ${pre?.vip ? 'checked' : ''}> ⭐ ลูกค้า VIP</label>
          </div>
          <div class="input-group"><label class="input-label">หมายเหตุ</label><textarea class="input" id="fn" rows="2" placeholder="บันทึกข้อมูลเพิ่มเติม...">${escHtml(pre?.notes || '')}</textarea></div>
        </div>
      `,
      footer: `<button class="btn btn-secondary" id="fc">ยกเลิก</button><button class="btn btn-primary" id="fok">💾 ${isEdit ? 'บันทึก' : 'เพิ่ม'}</button>`,
    })
    el.querySelector('#fc').addEventListener('click', close)
    // อ่านทุกช่องตอนเปิดและตอนบันทึก เพื่อรู้ว่าผู้ใช้แตะช่องไหนจริง (v1.0.2766)
    const collect = () => {
      return {
        firstName: el.querySelector('#ff').value.trim(), lastName: el.querySelector('#fl').value.trim(),
        nickname: el.querySelector('#fnick').value.trim(),
        phone: el.querySelector('#fp').value.trim(),
        lineId: el.querySelector('#fl2').value.trim(),
        email: el.querySelector('#fe').value.trim(),
        interestedModel: el.querySelector('#fm').value.trim(),
        interestedColor: el.querySelector('#fcol').value.trim().replace(/^สี\s*/, ''),
        budget: Number(el.querySelector('#fb').value) || 0,
        occupation: el.querySelector('#fo').value || '',
        monthlyIncome: Number(el.querySelector('#fic').value) || 0,
        monthlyDebt: Number(el.querySelector('#fdebt').value) || 0,
        source: el.querySelector('#fso').value,
        temperature: el.querySelector('#ft').value || null,
        assignedTo: el.querySelector('#fa').value || '',
        vip: el.querySelector('#fvip').checked,
        notes: el.querySelector('#fn').value.trim(),
      }
    }
    const snap = { ...existing }, opened = isEdit ? collect() : null
    el.querySelector('#fok').addEventListener('click', async () => {
      const first = document.getElementById('ff').value.trim()
      const last = document.getElementById('fl').value.trim()
      let ok = true
      if (!first) { document.getElementById('ff-e').textContent = 'กรุณาระบุชื่อ'; ok = false }
      if (!ok) return
      const btn = el.querySelector('#fok'); const btnHtml = btn.innerHTML; btn.disabled = true; btn.innerHTML = '<span class="spinner spinner-sm"></span>'
      let fields = collect()
      try {
        if (isEdit) {
          const live = await readFresh(() => readDoc('customers', existing.id))
          const m = mergeFresh({ snap, opened, data: fields, live })
          if (live) Object.assign(existing, live)
          fields = m.data
          const promote = shouldAutoPromoteToPP(existing, fields)
          const patch = { ...fields }
          if (promote) { patch.stage = 'pp'; patch.stageChangedAt = new Date().toISOString() }
          const prevOwner = existing.assignedTo || '', before = { ...existing }
          await updateDocData('customers', existing.id, patch)
          Object.assign(existing, patch)
          close()
          const synced = await syncCustomerContact(existing.id, before, existing) // (v1.0.2813)
          if (fields.assignedTo && normName(fields.assignedTo) !== normName(prevOwner)) {
            const moved = await moveFollowupsOnReassign(existing.id, prevOwner, fields.assignedTo)
            if (moved) showToast(`ย้ายนัดติดตาม ${moved} นัดไปให้ ${fields.assignedTo} แล้ว`, 'info')
          }
          if (promote) showToast('🎉 อัปเกรดเป็น Prospect อัตโนมัติ (ได้เบอร์ติดต่อ/LINE แล้ว)', 'success')
          else showToast(`แก้ไข ${first} ${last} แล้ว${contactNote(synced)}`, 'success')
          await loadData()
          onSaved?.(existing)
        } else {
          // เตือนก่อนถ้าเบอร์/LINE ซ้ำกับลูกค้าที่มีอยู่แล้ว (เหมือนฟอร์ม + Lead) — กันลูกค้าคนเดียวมีสองแฟ้ม/สองผู้ดูแล
          const dup = findDuplicate({ phone: fields.phone, lineId: fields.lineId }, customers)
          if (dup && !(await confirmDialog({ title: '⚠️ ลูกค้าซ้ำ', message: `เบอร์/LINE นี้มีอยู่แล้ว: <b>${fullName(dup)}</b>${dup.assignedTo ? ` (ผู้ดูแล ${dup.assignedTo})` : ''}<br>ยังต้องการเพิ่มเป็นลูกค้าใหม่อีกคนหรือไม่?`, confirmText: 'เพิ่มซ้ำ', cancelText: 'ไม่เพิ่ม', danger: true }))) {
            btn.disabled = false; btn.innerHTML = btnHtml; return
          }
          const stage = deriveInitialStage(fields)
          // Phase 2 หลายบริษัท — ติด companyId ของบริษัทหลักที่พนักงานคนสร้างสังกัดอยู่ (ถ้ามี) เพื่อให้กรอง
          // ตามบริษัทได้ในอนาคต ลูกค้าเดิมที่ไม่มี companyId ยังเห็นได้ทุกคนเหมือนเดิม (ไม่ถูกกรองออก)
          const payload = { ...fields, stage, stageChangedAt: new Date().toISOString(), isLost: false, lostReason: '', lostAt: null, bookingId: null, tags: [], companyId: myEffectiveCompanyId() }
          const id = await createDoc('customers', payload)
          const created = { ...payload, id }
          customers.unshift(created)
          close()
          const fu = await scheduleLeadFollowups(payload, id)
          showToast(`เพิ่ม ${first} ${last} แล้ว (${STAGE[stage]?.short})${fu ? ` · นัดติดตาม ${fu} ครั้ง` : ''}`, 'success')
          applyFilter()
          onSaved?.(created)
        }
      } catch { btn.disabled = false; btn.textContent = 'บันทึก'; showToast('บันทึกไม่สำเร็จ', 'error') }
    })
  }

  // (v1.0.747) ซิงก์ลูกค้า/ใบจองให้ตรงกับไฟล์ DATA Booking — ลบได้ จึงเปิดเฉพาะเจ้าของ/แอดมิน (v1.0.748 ย้ายมาไว้นอกเมนู ⋯ ให้เห็นทันที)
  const canReconcileSheet = isProgramOwner() || ['owner', 'admin'].includes(getState('role') || getState('user')?.role)

  // ── Page HTML ─────────────────────────────────────
  container.innerHTML = `
    <div class="page-content animate-slide fx-page">
      <section class="fx-hero fx-compact">
      <div class="page-header">
        <div><div class="page-title">👥 ลูกค้า</div><div class="page-subtitle" id="cust-count">กำลังโหลด...</div></div>
        <div class="page-actions">
          <button class="btn btn-ghost btn-sm pa-more" id="pipeline-link-btn">📋 ดูแบบไปป์ไลน์</button>
          <button class="btn btn-ghost btn-sm pa-more" id="import-cust-btn">📤 นำเข้า</button>
          <button class="btn btn-secondary btn-sm pa-more" id="export-cust-btn">📥 ส่งออก</button>
          <button class="btn btn-ghost btn-sm pa-more" id="cust-trash-btn" title="ดูลูกค้าที่ลบไป และกดกู้คืน">♻️ รายการที่ลบ</button>
          <button class="btn btn-ghost btn-sm pa-more-btn" type="button" title="เมนูเพิ่มเติม">⋯ อื่นๆ</button>
          ${canReconcileSheet ? `<button class="btn btn-secondary btn-sm" id="sheet-reconcile-btn" title="ทำให้ลูกค้า/ใบจองตรงกับไฟล์ DATA Booking (Google Sheet) ในคลิกเดียว">🔄 ซิงก์ Sheet</button>` : ''}
          <button class="btn btn-primary" id="add-cust-btn" title="ฟอร์มสั้น กรอกแค่ชื่อกับเบอร์ก็บันทึกได้ · ต้องการกรอกครบทุกช่องกด 📝 กรอกแบบละเอียด ในฟอร์ม">+ เพิ่มลูกค้า</button>
        </div>
      </div>
 <!-- การ์ดตัวเลข = ตัวกรองสถานะ (เดิมมีปุ่มกรองชุดเดียวกันซ้ำอีกแถวในกล่องค้นหา) กดใบเดิมซ้ำ = ทั้งหมด -->
      <div class="cust-stats" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(84px,1fr));gap:8px;margin-bottom:16px">
        <div class="card stat-pill sf-card sf-on" data-s="all" role="button" tabindex="0" style="padding:10px 12px;text-align:center;cursor:pointer">
          <div style="font-size:0.7rem;color:var(--text-muted);margin-bottom:4px">📋 ทั้งหมด</div>
          <div id="stat-all" style="font-size:1.5rem;font-weight:800;color:var(--text)">0</div>
        </div>
        ${STAGE_ORDER.map(k => `
          <div class="card stat-pill sf-card" data-s="${k}" role="button" tabindex="0" style="padding:10px 12px;text-align:center;cursor:pointer">
            <div style="font-size:0.7rem;color:var(--text-muted);margin-bottom:4px">${STAGE[k].label}</div>
            <div id="stat-${k}" style="font-size:1.5rem;font-weight:800;color:var(--${STAGE[k].badge})">0</div>
          </div>
        `).join('')}
        <div class="card stat-pill sf-card" data-s="__lost" role="button" tabindex="0" style="padding:10px 12px;text-align:center;cursor:pointer">
          <div style="font-size:0.7rem;color:var(--text-muted);margin-bottom:4px">⬛ เสียดีล</div>
          <div id="stat-lost" style="font-size:1.5rem;font-weight:800;color:var(--text-muted)">0</div>
        </div>
      </div>
      </section>

      <button type="button" class="btn btn-secondary" id="cust-callq" style="display:none;width:100%;margin-bottom:10px"></button>
      ${ownScopeActive ? `
      <div id="cust-scope-banner" style="padding:8px 14px;background:var(--primary)11;border:1px solid var(--primary)33;border-radius:var(--radius-sm);margin-bottom:12px;font-size:0.76rem;display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
        <span>🔒 ${myTeamNames.size > 1 ? `กำลังแสดงเฉพาะลูกค้าของคุณและทีมที่ดูแล (${myTeamNames.size} คน)` : `กำลังแสดงเฉพาะลูกค้าที่คุณดูแล (ผู้ดูแล = "${escHtml(myDisplayName)}")`}</span>
      </div>
      ` : ''}

      <div class="card mb-4" style="padding:14px 20px">
        <div class="cust-filters" style="display:flex;align-items:center;gap:12px;flex-wrap:wrap">
          <div style="position:relative;flex:1;min-width:200px">
            <span style="position:absolute;left:10px;top:50%;transform:translateY(-50%);color:var(--text-muted)">🔍</span>
            <input class="input" id="cust-search" placeholder="ชื่อ เบอร์ รุ่น เช่น ร้อน s07" title="พิมพ์ภาษาพูดได้: ร้อน/อุ่น/เย็น, lead, จอง, เงียบ, ไม่มีเบอร์, ไม่มีผู้ดูแล + ชื่อหรือรุ่นรถ" style="padding-left:32px${hasSpeechInput() ? ';padding-right:44px' : ''}">
            ${hasSpeechInput() ? '<button type="button" class="btn btn-ghost btn-sm" id="cust-search-mic" title="พูดชื่อ/เบอร์ที่ต้องการหา" style="position:absolute;right:4px;top:50%;transform:translateY(-50%)">🎤</button>' : ''}
          </div>
          <div id="cust-smart" style="display:none;order:99;flex-basis:100%;font-size:0.76rem;color:var(--text-3);line-height:1.9"></div>
          ${evFilter ? `<div id="cust-evf" style="order:98;flex-basis:100%;display:flex;gap:8px;align-items:center;flex-wrap:wrap;font-size:0.82rem"><span class="badge badge-primary">🎪 ลูกค้าจากงาน ${escHtml(evName || 'ที่เลือก')}${fuFilter === 'quiet' ? ` · เงียบ ${QUIET_DAYS} วัน+ ต้องตามต่อ` : ''}</span><button type="button" class="btn btn-ghost btn-xs" id="cust-evf-x">✕ ดูทั้งหมด</button></div>` : ''}
          ${accFilter ? `<div id="cust-accf" style="order:98;flex-basis:100%;display:flex;gap:8px;align-items:center;flex-wrap:wrap;font-size:0.82rem"><span class="badge badge-primary">📱 ลูกค้าจากบัญชี ${escHtml(accName || 'ที่เลือก')}</span><button type="button" class="btn btn-ghost btn-xs" id="cust-accf-x">✕ ดูทั้งหมด</button></div>` : ''}
          <button type="button" class="btn btn-ghost btn-sm cust-ftoggle" id="cust-ftoggle" title="ผู้ดูแล · ที่มา · เรียงลำดับ · นัด">⚙️ ตัวกรอง<span id="cust-fcount"></span></button>
          <select class="input" id="cust-sales-filter" style="width:auto;min-width:140px" title="กรองตามผู้ดูแล">
            <option value="">👤 ผู้ดูแล</option>
            <option value="__none">⚠️ ยังไม่มีผู้ดูแล</option>
            ${getSalesStaff().map(s => `<option value="${escHtml(s)}">${escHtml(s)}</option>`).join('')}
          </select>
          <select class="input" id="cust-source-filter" style="width:auto;min-width:120px" title="กรองตามที่มา">
            <option value="">📌 ที่มา</option>
            ${Object.entries(SOURCE).map(([k, v]) => `<option value="${__escA(k)}">${v}</option>`).join('')}
            <option value="back">📣 ลูกค้าเดิมทักกลับมา (7 วัน)</option>
            <optgroup label="🔳 ลิงก์/QR ของเรา"><option value="qr:*">🔳 ทุกลิงก์/QR ของเรา</option>${Object.entries(ENTRY_INFO).map(([k, [i, l]]) => `<option value="qr:${__escA(k)}">${i} ${l}</option>`).join('')}</optgroup>
          </select>
          <select class="input" id="cust-sort" style="width:auto;min-width:120px" title="เรียงลำดับ">
            <option value="urgent">↕️ ด่วนก่อน</option>
            <option value="quiet">💤 เงียบนานสุดก่อน</option>
            <option value="new">🆕 เพิ่มล่าสุดก่อน</option>
            <option value="score">🎯 โอกาสปิดสูงสุดก่อน</option>
          </select>
          <select class="input" id="cust-fu-filter" style="width:auto;min-width:130px" title="กรองตามนัดติดตาม">
            <option value="">📅 นัด</option>
            <option value="none">⚠️ Lead/Prospect ที่ไม่มีนัดเลย</option>
            <option value="late">🔴 มีนัดเลยกำหนด</option>
            <option value="quiet" ${fuFilter === 'quiet' ? 'selected' : ''}>💤 Lead/Prospect เงียบ ${QUIET_DAYS} วัน+</option>
            <option value="hot" ${fuFilter === 'hot' ? 'selected' : ''}>🔥 Lead/Prospect ที่เป็น Hot</option>
          </select>
        </div>
      </div>

      <div id="cust-views" style="display:none"></div>
      <div class="cust-viewbar" style="display:flex;align-items:center;gap:8px;margin:-4px 0 10px;overflow-x:auto">
        <div class="cust-view-toggle" role="group" aria-label="มุมมอง" style="display:inline-flex;border:1px solid var(--border);border-radius:8px;overflow:hidden;flex-shrink:0">
          <button type="button" class="btn btn-xs" data-view="sheet" style="border-radius:0" title="ตารางเหมือน Google Sheet แตะช่องเพื่อแก้ได้เลย">📊 แบบ Sheet</button>
          <button type="button" class="btn btn-xs" data-view="list" style="border-radius:0" title="รายการ/การ์ด เรียงตามความด่วน">📋 รายการ</button>
        </div>
      </div>

      <div class="table-wrap cust-table-wrap">
        <table class="cust-table">
          <thead><tr>
            <th>ลูกค้า</th><th>ติดต่อ</th><th>สถานะ</th><th>อุณหภูมิ</th><th>รถที่สนใจ</th><th>ที่มา</th><th>ความเร่งด่วน</th><th>เพิ่มเมื่อ</th><th></th>
          </tr></thead>
          <tbody id="cust-tbody">
            ${[...Array(5)].map(() => `<tr>${[...Array(9)].map(() => `<td><div class="skeleton" style="height:16px;border-radius:4px"></div></td>`).join('')}</tr>`).join('')}
          </tbody>
        </table>
      </div>
      <div id="sheet-view-wrap" style="display:none"></div>
    </div>
  `

  if (!document.getElementById('cust-style')) {
    const s = document.createElement('style')
    s.id = 'cust-style'
    s.textContent = `.cust-row{cursor:pointer}.cust-row:hover td{background:var(--surface-2)}.cust-row.is-lost{opacity:0.55}.ss-active{background:var(--primary-dim)!important}`
    document.head.appendChild(s)
  }

  // ปุ่มเดียว: เปิดฟอร์มสั้น (Lead ด่วน) ก่อน — เดิมมี 2 ปุ่ม "Lead ด่วน" กับ "เพิ่มลูกค้า" ทำงานซ้ำกัน ต้องเลือกเอง
  // อยากกรอกครบกด "📝 กรอกแบบละเอียด" ในฟอร์ม ค่าที่พิมพ์ไว้ตามไปด้วย
  document.getElementById('cust-callq')?.addEventListener('click', () => {
    openCallQueue(buildCallQueue(filtered.slice(0, 200).map(c => ({ cid: c.id, why: [c.temperature === 'hot' ? TEMP.hot?.label : '', STAGE[c.stage]?.label].filter(Boolean).join(' · ') })), filtered), {
      onOpen: c => openDetail(c),
      onNext: c => { openDetail(c); clickNextStep() },
      ctx: salesCtx,
    })
  })
  document.getElementById('add-cust-btn').addEventListener('click', () => {
    openQuickLead({ onFull: prefill => openForm(null, { prefill }) })
  })
  container.querySelectorAll('.cust-view-toggle [data-view]').forEach(b => b.addEventListener('click', () => setView(b.dataset.view)))
  // มือถือ: ปุ่มรอง (Pipeline/Sheet/Import/Export) ซ่อนไว้ใต้ ⋯ อื่นๆ หัวหน้าไม่รก
  container.querySelector('.pa-more-btn')?.addEventListener('click', e => e.currentTarget.closest('.page-actions').classList.toggle('pa-open'))
  document.getElementById('pipeline-link-btn').addEventListener('click', () => navigate('/crm/pipeline'))
  document.getElementById('cust-trash-btn').addEventListener('click', () => openTrash('customers', { canSee: c => !ownScopeActive || scopeIncludesRecord(visScope, c.assignedTo, c), onDone: () => loadData() }))

  document.getElementById('sheet-reconcile-btn')?.addEventListener('click', () => openSheetReconcile({ onDone: () => loadData() }))
  document.getElementById('export-cust-btn').addEventListener('click', () => {
    // Export เฉพาะรายการที่เห็นบนหน้าจอ (ตามตัวกรอง + สิทธิ์การมองเห็น) — เซลส์ไม่ควรดึงลูกค้าของทีมอื่นออกไปได้
    if (!filtered.length) { showToast('ยังไม่มีข้อมูลให้ส่งออก', 'warning'); return }
    const rows = filtered.map(c => ({
      'ชื่อ': c.firstName || '', 'นามสกุล': c.lastName || '',
      'โทรศัพท์': c.phone || '', 'LINE ID': c.lineId || '', 'Email': c.email || '',
      'รถที่สนใจ': c.interestedModel || '', 'งบประมาณ': c.budget || '',
      'สถานะ': STAGE[c.stage]?.short || c.stage || '', 'อุณหภูมิ': c.temperature || '',
      'VIP': c.vip ? 'ใช่' : '', 'เสียดีล': c.isLost ? 'ใช่' : '',
      'ที่มา': c.source || '', 'แท็ก': (c.tags || []).join(', '),
      'ผู้ดูแล': c.assignedTo || '',
      'วันที่เพิ่ม': formatDate(c.createdAt),
      'ติดต่อล่าสุด': c.lastContactAt ? formatDate(c.lastContactAt) : '',
    }))
    exportToExcel(rows, `customers-${todayBangkok()}.xlsx`, 'ลูกค้า')
  })

  const IMPORT_COLS = ['ชื่อ', 'นามสกุล', 'โทรศัพท์', 'LINE ID', 'Email', 'รถที่สนใจ', 'ที่มา', 'ผู้ดูแล', 'หมายเหตุ']
  document.getElementById('import-cust-btn').addEventListener('click', () => {
    openImportModal({
      title: 'นำเข้า Lead / ลูกค้า',
      columns: IMPORT_COLS,
      onImport: async (rows) => {
        // เช็คซ้ำกับลูกค้าทั้งหมดในระบบ (ไม่ใช่แค่ 400 รายล่าสุดที่หน้านี้โหลดไว้) — ถ้าโหลดไม่ได้ใช้เท่าที่มี
        let all = customers
        try { all = (await listAllDocs('customers', companyScopeFilters(), 'createdAt', 'desc', 500)).filter(c => !c.deleted) } catch {}
        const plan = planLeadImport(rows, all, { assignedTo: myDisplayName })
        let added = 0, failed = 0
        for (const doc of plan.creates) {
          try {
            await createDoc('customers', { ...doc, stageChangedAt: new Date().toISOString(), companyId: myEffectiveCompanyId() })
            added++
          } catch { failed++ }
        }
        showToast(`นำเข้า ${added} ราย${plan.duplicates.length ? ` · ข้ามซ้ำ ${plan.duplicates.length}` : ''}${failed ? ` · พลาด ${failed}` : ''}`, failed ? 'warning' : 'success', 8000)
        if (plan.duplicates.length) {
          openModal({
            title: `⚠️ ข้ามรายชื่อซ้ำ ${plan.duplicates.length} ราย`, size: 'md',
            body: `<div style="font-size:0.78rem;color:var(--text-muted);margin-bottom:8px">รายชื่อเหล่านี้มีอยู่แล้ว ระบบจึงไม่เพิ่มซ้ำ (แถวตามไฟล์ Excel)</div>
              <div class="table-wrap" style="max-height:320px;overflow:auto"><table><thead><tr><th>แถว</th><th>ชื่อ</th><th>เหตุผล</th></tr></thead><tbody>
              ${plan.duplicates.map(d => `<tr><td>${d.row}</td><td>${escHtml(d.name)}</td><td style="font-size:0.75rem">${escHtml(d.reason)}</td></tr>`).join('')}
              </tbody></table></div>`,
          })
        }
        await loadData()
      },
    })
  })
  // (v1.0.2250) มือถือ: ช่องค้นหาแคบ คำแนะนำยาวถูกตัดเหลือ "ชื่อ เบอร์ รุ่น เช่" → ใช้คำสั้นที่อ่านจบ (พิมพ์ชื่อ/เบอร์/รุ่น/คำพูดได้เหมือนเดิม · ตัวอย่างยังอยู่ใน title)
  if (isPhoneView()) document.getElementById('cust-search').placeholder = 'ค้นหาลูกค้า'
  document.getElementById('cust-search').addEventListener('input', e => { search = e.target.value.trim().toLowerCase(); applyFilter() })
  // พูดแทนพิมพ์ในช่องค้นหา (มือถือ) — แทนที่คำค้นเดิม แล้วกรองทันที
  bindMic(document.getElementById('cust-search-mic'), document.getElementById('cust-search'), { replace: true })
  // มือถือ: ตัวกรอง 4 ช่องซ่อนไว้หลังปุ่ม ⚙️ (ช่องค้นหาและรายชื่อขึ้นมาอยู่ในจอแรก) — ตัวเลขบนปุ่มบอกว่าเปิดตัวกรองไว้กี่อัน
  const fCount = () => {
    const n = ['cust-sales-filter', 'cust-source-filter', 'cust-fu-filter'].filter(id => document.getElementById(id)?.value).length + (document.getElementById('cust-sort')?.value !== 'urgent' ? 1 : 0)
    const el = document.getElementById('cust-fcount'); if (el) el.textContent = n ? ` (${n})` : ''
  }
  document.getElementById('cust-ftoggle')?.addEventListener('click', () => document.querySelector('.cust-filters')?.classList.toggle('cf-open'))
  ;['cust-sales-filter', 'cust-source-filter', 'cust-sort', 'cust-fu-filter'].forEach(id => document.getElementById(id)?.addEventListener('change', fCount))
  document.getElementById('cust-sales-filter').addEventListener('change', e => { salesFilter = e.target.value; applyFilter() })
  document.getElementById('cust-source-filter').addEventListener('change', e => { sourceFilter = e.target.value; applyFilter() })
  document.getElementById('cust-evf-x')?.addEventListener('click', () => { evFilter = ''; if (fuFilter === 'quiet') { fuFilter = ''; const fs = document.getElementById('cust-fu-filter'); if (fs) fs.value = '' } document.getElementById('cust-evf')?.remove(); history.replaceState(history.state, '', location.pathname); applyFilter() })
  document.getElementById('cust-accf-x')?.addEventListener('click', () => { accFilter = ''; document.getElementById('cust-accf')?.remove(); history.replaceState(history.state, '', location.pathname); applyFilter() })
  document.getElementById('cust-sort').addEventListener('change', e => { sortMode = e.target.value; applyFilter() })
  document.getElementById('cust-fu-filter').addEventListener('change', async e => {
    fuFilter = e.target.value
    if ((fuFilter === 'none' || fuFilter === 'late') && !fuStatus) {
      const today = todayBangkok()
      try {
        fuStatus = followupStatusByCustomer(await listDocs('followups', [...companyScopeFilters(), ...followupWindowFilters(today)], 'dueDate', 'asc', 3000), today)
      } catch { showToast('โหลดนัดติดตามไม่สำเร็จ', 'error'); fuStatus = new Map() }
    }
    applyFilter()
  })
  const pickStat = key => {
    // กดใบที่เลือกอยู่ซ้ำ = กลับไปดูทั้งหมด
    const cur = lostOnly ? '__lost' : stageFilter
    if (key === cur && key !== 'all') key = 'all'
    lostOnly = key === '__lost'
    stageFilter = lostOnly ? 'all' : key
    document.querySelectorAll('.stat-pill').forEach(c => c.classList.toggle('sf-on', c.dataset.s === key))
    applyFilter()
  }
  document.querySelectorAll('.stat-pill').forEach(card => {
    card.addEventListener('click', () => pickStat(card.dataset.s))
    card.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pickStat(card.dataset.s) } })
  })

  if (container.__routerGen !== myGen) { unsubCustomers(); return }
  // (v1.0.3335) ⭐ จำตัวกรองที่ใช้บ่อย
  const FILTER_ID = { sales: 'cust-sales-filter', source: 'cust-source-filter', fu: 'cust-fu-filter', sort: 'cust-sort' }, pick = id => { const s = document.getElementById(id); return s?.selectedOptions?.[0]?.textContent.trim() || '' }
  drawViews = mountViews(document.getElementById('cust-views'), 'customers', {
    read: () => ({ stage: lostOnly ? '__lost' : stageFilter === 'all' ? '' : stageFilter, sales: salesFilter, source: sourceFilter, fu: fuFilter, sort: sortMode === 'urgent' ? '' : sortMode, search }),
    label: f => [f.stage && (f.stage === '__lost' ? 'ไม่สำเร็จ' : document.getElementById('stat-' + f.stage)?.closest('.stat-pill')?.textContent.replace(/[\d,]+/g, '').replace(/\s+/g, ' ').trim()), ...['sales', 'source', 'fu', 'sort'].map(k => f[k] && pick(FILTER_ID[k])), f.search && `"${f.search}"`].filter(Boolean).join(' · '),
    apply: f => {
      const box = document.getElementById('cust-search'); if (box) box.value = search = f.search || ''
      lostOnly = f.stage === '__lost'; stageFilter = !f.stage || lostOnly ? 'all' : f.stage
      document.querySelectorAll('.stat-pill').forEach(c => c.classList.toggle('sf-on', c.dataset.s === (f.stage || 'all')))
      for (const [k, id] of Object.entries(FILTER_ID)) { const el = document.getElementById(id); if (el) { el.value = f[k] || (k === 'sort' ? 'urgent' : ''); el.dispatchEvent(new Event('change')) } }
    },
  })
  await loadData()

  // Deep-link จากหน้าอื่น (เช่น QuotationBuilder "ดูข้อมูลลูกค้า") — /crm/customers?id=xxx เปิดรายละเอียดลูกค้าคนนั้นทันที
  const deepLinkId = new URLSearchParams(window.location.search).get('id')
  if (deepLinkId) {
    const c0 = customers.find(x => x.id === deepLinkId)
    // (v1.0.2824) เปิดผ่านลิงก์: ลูกค้าของเซลส์คนอื่นไม่เปิดแฟ้มให้ บอกว่าใครดูแล (ไม่มีผู้ดูแล = เปิดได้)
    const others = !!c0 && ownScopeActive && !!String(c0.assignedTo || '').trim() && !scopeIncludesRecord(visScope, c0.assignedTo, c0)
    const c = others ? null : c0
    autoAiOnce = !!c && new URLSearchParams(window.location.search).get('ai') === '1' && isAiEnabled()
    if (c) {
      openDetail(c)
      // (v1.0.2205) ?next=1 (จากคิวโทร "➡️ ขั้นต่อไป") = กดปุ่มขั้นต่อไปในหน้าต่างลูกค้าให้เลย
      if (new URLSearchParams(window.location.search).get('next') === '1') {
        window.history.replaceState({}, '', window.location.pathname + '?id=' + encodeURIComponent(c.id))
        clickNextStep()
      }
      // (v1.0.1034) ?book=1 (คำสั่ง LAMI "สมชาย จองแล้ว") = เปิดฟอร์มสร้างใบจองต่อทันที
      if (new URLSearchParams(window.location.search).get('book') === '1' && !c.isLost) {
        const car = new URLSearchParams(window.location.search).get('car') || '' // รุ่นที่พิมพ์กับ LAMI
        const color = new URLSearchParams(window.location.search).get('color') || ''
        window.history.replaceState({}, '', window.location.pathname + '?id=' + encodeURIComponent(c.id)) // รีเฟรชแล้วไม่เปิดฟอร์มจองซ้ำ
        if (c.bookingId) showToast('ลูกค้ารายนี้มีใบจองแล้ว — ดูได้ในหน้านี้', 'info')
        else setTimeout(() => openCreateBookingModal(c, updated => { document.querySelectorAll('.modal-overlay').forEach(m => m.remove()); loadData().then(() => openDetail(updated)) }, { car, color }), 350)
      }
    }
    else if (others) showToast(`🔒 ลูกค้ารายนี้ ${c0.assignedTo} เป็นผู้ดูแล — สอบถามที่เซลส์คนนั้นหรือผู้จัดการ`, 'info')
    else {
      // (v1.0.2811) ลิงก์เก่าของลูกค้าที่ถูกรวมแล้ว → เปิดเรคคอร์ดที่รวมเข้าไป
      const into = (await readDoc('customers', deepLinkId).catch(() => null))?.mergedInto
      const kept = into && customers.find(x => x.id === into)
      if (container.__routerGen !== myGen) { unsubCustomers(); return }
      if (kept) { showToast('ลูกค้ารายนี้ถูกรวมกับเรคคอร์ดนี้แล้ว', 'info'); openDetail(kept) }
      else showToast('ไม่พบลูกค้ารายนี้ (อาจถูกลบไปแล้ว)', 'warning')
    }
  }

  return function cleanupCustomers() { unsubCustomers(); offCompanyFilter() }
}

// (v1.0.2812) ลบลูกค้าที่ยังมีใบจองเปิดอยู่ = ใบจองไม่มีเจ้าของ → เตือน และชี้ไปหน้ารวมลูกค้าซ้ำ
async function askDeleteCustomer(c) {
  const open = await openBookingsOf(c)
  const warn = open.length ? `<br><br>⚠️ ลูกค้าคนนี้มีใบจองที่ยังไม่ถอน: <b>${open.slice(0, 3).map(b => escHtml(b.bookingNo || b.model || '-')).join(', ')}</b><br>ถ้าเป็นลูกค้าซ้ำ ให้ใช้เมนู "ลูกค้าซ้ำ" รวมกันแทน ประวัติจะไม่หาย` : ''
  return confirmDialog({ title: 'ลบลูกค้า', message: `ต้องการลบ "${escHtml(fullName(c))}"? (กู้คืนได้ที่ปุ่ม ⋯ → ♻️ รายการที่ลบ)${warn}`, confirmText: 'ลบ', danger: true })
}

function avatarColor(c) {
  if (c.isLost) return '#6B7280'
  if (c.vip) return '#8B5CF6'
  return { hot: '#EF4444', warm: '#F59E0B', cold: '#06B6D4' }[c.temperature] || { lead: '#06B6D4', pp: '#5B9BFF', booking: '#F59E0B', delivered: '#10B981' }[c.stage] || '#6B7280'
}
function detail(label, value) {
  return `<div class="c360-row" style="display:flex;gap:8px;font-size:0.875rem"><span class="c360-k" style="color:var(--text-muted);min-width:100px">${label}</span><span class="c360-v" style="color:var(--text-2)">${value}</span></div>`
}
