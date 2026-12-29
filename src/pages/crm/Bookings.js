import { BANKS, payBad, payLine } from '../../utils/refundPay.js'
import { mountViews } from '../../utils/savedViews.js'
import { seesCost, costRows } from '../../utils/costView.js'
import { moveMoney, movedInto } from '../../utils/moveMoney.js'
import { openBookingsOf } from '../../utils/bookingMatch.js'
import { customerIndex } from '../../utils/custIndex.js'
import { isCashBooking } from '../../utils/finance.js'
import { attachWaitingDocs } from '../../utils/waitingDocs.js'
import { UNKNOWN_STATUS } from '../../utils/unknownStatus.js'
import { wizardSale } from '../../utils/quoteToBooking.js'
import { CASH_BOOKING } from '../../utils/installment.js'
import { DELIVERY_PREFILL_KEY, deliveryExtra, deliveryDocConfirm } from '../../utils/deliveryDoc.js'
import { WITHDRAW_PREFILL_KEY } from '../../utils/withdrawDoc.js'
import { PAPER_BOOKING_KEY, paperStartStep, mergeQuoteIntoPaper } from '../../utils/paperBooking.js'
import { isPhoneLayout } from '../../utils/phoneLayout.js'
import { newShareToken } from '../../utils/quoteShare.js'
import { openTrash } from '../../utils/trash.js'
import { afterBookingDeleted } from '../../utils/afterDelete.js'
import { collectText } from '../../utils/saleDoc.js'
import { twinBooking } from '../../utils/dupBooking.js'
import { isCancelled } from '../../utils/bookingStatus.js'
import { bookingTrackUrl, bookingShareMessage, deliveryConfirmText } from '../../utils/bookingShare.js'
import { moreLabel } from '../../utils/showMore.js'
import { callLink } from '../../utils/callLink.js'
import { refundStatusOf, refundDocsSent } from '../../utils/financeQueue.js'
import { scanIdCard, idCardSummary } from '../../utils/idCardScan.js'
import { carOf, carLabel } from '../../utils/carLabel.js'
import { listDocs, listAllDocs, watchDocs, createDoc, updateDocData, softDelete, seedDemoData, setDocData, readDoc } from '../../core/db.js'
import { mergeFresh, readFresh, mergeText } from '../../utils/freshEdit.js'
import { linkFinToBooking } from '../../utils/finBookingSync.js'
import { customerStatusMessage } from '../../utils/bookingNotify.js'
import { needsBooking, etaForBookings, etaLabel, orderNeeds, altColorText } from '../../utils/orderNeeds.js'
import { openLineLinkQr, lineLinkState, needsLineLink, pickLineInviteTargets, prepareLineLink, lineInviteSmsText, LINE_INVITE_COOLDOWN_DAYS } from '../../utils/lineLink.js'
import { openReplan, bookingTotal } from '../../utils/replanModal.js'
import { pickShopRate, flatPay, rateVal, rateNoteText, NO_RATE } from '../../utils/shopRate.js'
import { loadShopRates } from '../../utils/shopRateLoad.js'
import { reasonChipsHtml, bindReasonChips, classifyLostReason } from '../../utils/lostReason.js'
import { showToast, getState, setState, on } from '../../core/store.js'
import { companyScopeFilters, myEffectiveCompanyId } from '../../core/companyScope.js'
import { getVisibilityScope, isProgramOwner, scopeIncludesRecord, normName } from '../../core/hierarchy.js'
import { attachCustomerPicker } from '../../utils/customerPickUi.js'
import { formatDate, formatCurrency, formatPhone, todayBangkok } from '../../utils/format.js'
import { newBookingNo } from '../../utils/bookingNo.js'
import { openModal, confirmDialog, plusTitle } from '../../utils/modal.js'
import { bookingDataIssues, issueCount, rowLabel, knownPeopleNames } from '../../utils/bookingDataCheck.js'
import { exportToExcel } from '../../utils/importExport.js'
import { navigate } from '../../core/router.js'
import { pickVehicle } from '../../utils/vehiclePicker.js'
import { getSalesStaff, getColors, getFinanceCompanies, getFinanceStatus, getCampaigns, getBookingStatus, getLeadSources } from '../../data/masterData.js'
import { printBooking } from '../../utils/bookingDocs.js'
import { openBookingDocs, printBookingForm, printWithdrawForm } from '../../utils/bookingDocsMenu.js'
import { splitUpdatesByRecency } from '../../utils/sheetReconcile.js'
import { afterSheetStatus, sheetStatusExtra, sheetStatusNote } from '../../utils/sheetStatusSync.js'
import { scheduleAfterSales, undoDelivery, undoDeliveryPatch, isUndoDelivery } from '../../utils/afterSales.js'
import { closeAutoLeadFollowups, closeQuoteFollowupsFor, settleAfterBooking } from '../../utils/leadFollowups.js'
import { afterWithdraw, withdrawPatch, WITHDRAW_CATEGORIES, withdrawCategoryLabel } from '../../utils/bookingWithdraw.js'
import { paidSlipsText, paidTotal, rejectText, confirmedSlips, waitingSlips, slipSum, reopenPatch } from '../../utils/paySlips.js'
import { maybeMarkCustomerDelivered, syncStockForBookings, stockStatusForBooking, customerStageAfterSave, vinOwner, releaseSwappedVin, onePerVin, markCustomerBooked, openBookingOf, openBookingAsk } from '../../utils/bookingSync.js'
import { askDeliveryIncome, needsIncome, statusDatePatch, DELIVERED_STATUSES } from '../../utils/deliveryIncome.js'
import { openSheetReconcile } from '../../utils/sheetReconcileModal.js'
import { readBookingSheet, planBookingImport, newBookingDoc, newCustomerDoc, companyForBrand, brandCompanyMap } from '../../utils/bookingImport.js'
import { keepOpt } from '../../utils/keepOpt.js'
import { withFinRecheck } from '../../utils/bookingMoney.js'
import { bookingNextStep, bookingNextAction } from '../../utils/bookingNext.js'
import { bookingOutlook, deliveryForecast } from '../../utils/deliveryForecast.js'
import { TIER_META } from '../../utils/deliveryForecastView.js'
import { cancelRisk } from '../../utils/cancelRisk.js'
import { escHtml as __escA } from '../../utils/escape.js'
import { myName } from '../../utils/myName.js'
import { renderKeepFocus } from '../../utils/keepFocus.js'
import { copyText } from '../../utils/copyText.js'
import { canPushLine, pushLineToCustomer, lineSendBtnHtml } from '../../utils/customerLinePush.js'
import { escHtml } from '../../utils/escape.js'
import { salesOptionsHtml } from '../../utils/defaultSalesperson.js'
import { SHEET_COLUMNS, patchForCell, sheetExportRows, sheetFieldList, sheetYesChips } from '../../utils/sheetColumns.js'
import { renderSheetGrid, deferWhileEditing } from './bookingSheetGrid.js'
import { notifyTeam } from '../../utils/teamNotify.js'
import { dmy as fmtDMY, hm as fmtHM } from '../../utils/format.js'
import { portalFormText, portalStatusLabel } from '../../utils/deepalPortal.js'
import { stagesInContext, DEPTS, lastHandoffFor, handoffHistory, ACK_QUICK_NOTES } from '../../utils/commandCenter.js'
import { openHandoffModal, handoffStatusText, ackHandoff, openBookingMessage } from '../../utils/handoffModal.js'

// ── แบรนด์หลักที่ตัวแทนขาย (ตาม LAMOM V8 — S.K. Bangbuathong) ──────────────
const BRANDS = ['DEEPAL', 'AION', 'OMODA & JAECOO', 'SUZUKI', 'NISSAN']
const BRAND_COLORS = { DEEPAL: '#5b9bff', AION: '#10b981', 'OMODA & JAECOO': '#f59e0b', SUZUKI: '#ef4444', NISSAN: '#8b5cf6' }
const BRAND_ICONS = { DEEPAL: '🔵', AION: '🟢', 'OMODA & JAECOO': '🟡', SUZUKI: '🔴', NISSAN: '🟣' }

function detectBrand(brand, model) {
  const b = (brand || '').toLowerCase()
  if (b.includes('deepal')) return 'DEEPAL'
  if (b.includes('aion')) return 'AION'
  if (b.includes('omoda') || b.includes('jaecoo')) return 'OMODA & JAECOO'
  if (b.includes('suzuki')) return 'SUZUKI'
  if (b.includes('nissan')) return 'NISSAN'
  const m = (model || '').toUpperCase()
  if (/LUMIN|S05|S07|E07|L07|HUNTER|Q05|DEEPAL/.test(m)) return 'DEEPAL'
  if (/AION|HYPTEC|HYPERTEC/.test(m)) return 'AION'
  if (/OMODA|JAECOO/.test(m)) return 'OMODA & JAECOO'
  if (/SWIFT|CIAZ|ERTIGA|XL7|FRONX|CARRY/.test(m)) return 'SUZUKI'
  if (/ALMERA|KICKS|X-TRAIL|XTRAIL|TERRA|NAVARA/.test(m)) return 'NISSAN'
  return brand || ''
}
// ตัวหนังสือสีแบรนด์/สถานะ: ผสมกับสีตัวอักษรหลักของธีม 30% — โหมดสว่างเข้มขึ้น โหมดมืดสว่างขึ้น อ่านชัดทั้งสองแบบ
// (สีสด #10b981 ตรงๆ บนพื้นขาวได้ contrast แค่ ~2.5:1)
const ink = c => `color-mix(in srgb, ${c} 55%, var(--text))`
function brandBadge(brand) {
  if (!brand) return ''
  const c = BRAND_COLORS[brand] || 'var(--text-muted)'
  const ic = BRAND_ICONS[brand] || '🏷️'
  return `<span style="display:inline-flex;align-items:center;gap:3px;background:${c}22;color:${ink(c)};border:1px solid ${c}44;border-radius:10px;padding:1px 7px;font-size:0.62rem;font-weight:700;white-space:nowrap">${ic} ${escHtml(brand)}</span>`
}

// ── สถานะใบจอง (pipeline แบบ LAMOM V8) ─────────────────────────────────────
const STATUS_COLORS = {
  'ส่งมอบแล้ว': '#10b981', 'ถอนจอง': '#ef4444', 'ยกเลิก': '#ef4444', 'รอส่งมอบ': '#f59e0b',
  'ตัดตัวเลขรอส่งมอบ': '#06b6d4', 'รอผลไฟแนนซ์': '#3b82f6', 'รอรถ': '#8b5cf6', 'ได้รถแล้วรอสั่งแต่ง': '#ec4899',
  'ยอดจองคงค้าง': '#6b7280', 'จัดไฟแนนซ์ก่อนจอง': '#f97316',
  'ผ่านไฟแนนซ์รอจอง': '#14b8a6', 'ผ่านไฟแนนซ์รอเบิก': '#6366f1', 'ซื้อสดรอเบิกรถ': '#a855f7',
}
function statusBadge(status) {
  const c = STATUS_COLORS[status] || '#6b7280'
  return `<span style="font-size:0.68rem;font-weight:700;padding:2px 9px;border-radius:10px;background:${c}22;color:${ink(c)};border:1px solid ${c}55;white-space:nowrap">${escHtml(status || '—')}</span>`
}
const TERMINAL_STATUSES = ['ส่งมอบแล้ว', 'ตัดตัวเลขรอส่งมอบ', 'ถอนจอง', 'ยกเลิก']
const ACTIVE_PIPELINE = ['ยอดจองคงค้าง', 'จัดไฟแนนซ์ก่อนจอง', 'ผ่านไฟแนนซ์รอจอง', 'รอผลไฟแนนซ์', 'ผ่านไฟแนนซ์รอเบิก', 'ซื้อสดรอเบิกรถ', 'รอรถ', 'ได้รถแล้วรอสั่งแต่ง', 'รอส่งมอบ']

function calcMonthly(financeAmount, installments, ratePerYear) {
  if (!financeAmount || !installments) return 0
  const years = installments / 12
  const total = financeAmount * (1 + (ratePerYear / 100) * years)
  return Math.round(total / installments)
}

// (v1.0.518) เงินจอง (bookingDeposit) แยกจากเงินดาวน์ (down) — ใบจองเก่าก่อนหน้านี้มีแค่ down ตัวเดียว
// (ตีความรวมเป็นทั้งเงินจอง/เงินดาวน์) ใช้ฟังก์ชันนี้ทุกจุดที่หมายถึง "เงินที่ลูกค้าชำระไว้ตอนจอง" (badge,
// ถอนจอง/คืนเงิน, แจ้งการเงินตรวจยอด) — ไม่ใช่ทุกจุดที่หมายถึง "เงินดาวน์สำหรับคำนวณไฟแนนซ์" (ยังคงอ่าน
// b.down ตรงๆ เหมือนเดิม เพราะคนละความหมายกัน)
// (v1.0.962) ไม่เอาเงินดาวน์มาแทนเงินจองอีกแล้ว — หลังซิงก์ Sheet ช่อง down คือเงินดาวน์จริง (คนละช่องกับเงินจอง)
function depositAmt(b) { return Number(b?.bookingDeposit) || 0 }

// (v1.0.524) สินค้า F&I มาตรฐาน 4 ประเภทที่ตัวแทนจำหน่ายรถ EV ในไทยขายจริง — รายการคงที่ (ไม่ใช่ dynamic list)
// insurance/creditLife รวมเป็น insuranceAmount, warranty/accessory รวมเป็น accessoryAmount (backward-compat
// กับ Commission.js/getSalesData() ที่อ่าน 2 field เดิมอยู่แล้ว)
const FI_TYPES = [
  { key: 'insurance', label: '🚗 ประกันภัยรถยนต์' },
  { key: 'creditLife', label: '❤️ ประกันชีวิตคุ้มครองสินเชื่อ' },
  { key: 'warranty', label: '🛡 รับประกันเพิ่ม/ขยายเวลา' },
  { key: 'accessory', label: '🎁 อุปกรณ์ตกแต่ง' },
]

// ── ตัวเลือกลูกค้าเดิมจาก collection `customers` — เชื่อมใบจองกับลูกค้าจริง (ไม่บังคับ) ──
function openCustomerPicker(onPick) {
  let q = ''
  let customers = []
  const { el, close } = openModal({
    title: '🔍 ค้นหาลูกค้าเดิม', size: 'sm',
    body: `
      <input class="input" id="cp-q" placeholder="ค้นหาชื่อ / เบอร์โทร..." style="margin-bottom:10px">
      <div id="cp-list" style="display:flex;flex-direction:column;gap:6px;max-height:320px;overflow-y:auto">
        <div class="skeleton" style="height:44px;border-radius:8px"></div>
      </div>
    `,
    footer: `<button class="btn btn-secondary" id="cp-cancel">ยกเลิก</button>`,
  })
  el.querySelector('#cp-cancel').addEventListener('click', close)
  function renderList() {
    const list = el.querySelector('#cp-list')
    if (!list) return
    const filtered = customers.filter(c => {
      if (!q) return true
      const hay = `${c.firstName || ''} ${c.lastName || ''} ${c.phone || ''}`.toLowerCase()
      return hay.includes(q)
    }).slice(0, 30)
    if (!filtered.length) { list.innerHTML = `<div style="padding:16px;text-align:center;color:var(--text-muted);font-size:0.8rem">ไม่พบลูกค้า</div>`; return }
    list.innerHTML = filtered.map(c => `
      <div class="cp-item" data-id="${c.id}" style="padding:8px 10px;border-radius:8px;cursor:pointer;border:1px solid var(--border);display:flex;justify-content:space-between;align-items:center">
        <div>
          <div style="font-size:0.82rem;font-weight:600">${escHtml(`${c.firstName || ''} ${c.lastName || ''}`.trim() || '(ไม่มีชื่อ)')}</div>
          <div style="font-size:0.7rem;color:var(--text-muted)">${escHtml(c.phone || '-')}</div>
        </div>
      </div>
    `).join('')
    list.querySelectorAll('.cp-item').forEach(item => item.addEventListener('click', () => {
      const c = customers.find(x => x.id === item.dataset.id)
      close()
      if (c) onPick(c)
    }))
  }
  el.querySelector('#cp-q').addEventListener('input', e => { q = e.target.value.trim().toLowerCase(); renderList() })
  listDocs('customers', companyScopeFilters(), 'createdAt', 'desc', 500).then(rows => { customers = rows.filter(c => !c.deleted); renderList() }).catch(() => { customers = []; renderList() })
}

// ย้ายไป utils/bookingSync.js (v1.0.594) เพื่อให้ปฏิทินส่งมอบใช้ร่วมกันได้
export { stockStatusForBooking } from '../../utils/bookingSync.js'

export default async function BookingsPage(container) {
  const myGen = container.__routerGen
  seedDemoData()

  // เลขบัตรประชาชนลูกค้าย้ายไปเก็บที่ booking_national_ids แยกต่างหากแล้ว (v1.0.304) — ไม่ใช่ทุกแผนกที่
  // ควรเห็น (เฉพาะฝ่ายขาย/การเงิน/ผู้จัดการที่ทำเอกสารไฟแนนซ์จริง) ดึงมาผสานทับ b.nid เฉพาะตอนมีสิทธิ์เท่านั้น
  const myRole = getState('role') || getState('user')?.role || 'staff'
  const canViewNid = ['owner', 'admin', 'manager', 'sales', 'finance'].includes(myRole)
  let nidMap = {}

  // (v1.0.485) เครื่องมือครั้งเดียว — เติมเงินจอง 4,000 บาทให้ทุกใบจอง DEEPAL ที่ยังไม่มีเงินจอง (down ว่าง/0)
  // ตามที่เจ้าของขอตรงๆ ไม่ทับใบที่มีเงินจองจริงอยู่แล้ว รวมใบที่ถอนจอง/ยกเลิกไปแล้วด้วย (ตามที่ยืนยัน) ใช้
  // detectBrand() ตัวเดียวกับที่หน้านี้ใช้แสดง badge แบรนด์อยู่แล้ว (กันเคส brand เก็บไม่ตรงเคส/ไม่มีค่า แต่เดา
  // จากรุ่นได้) ไม่ใช่ where('brand','==','DEEPAL') ตรงๆ ซึ่งจะพลาดข้อมูลเก่าที่เก็บไม่ตรงเป๊ะ
  const canFillDeposit = isProgramOwner()
  async function fillDeepalDeposit() {
    let all = []
    try { all = await listAllDocs('bookings', companyScopeFilters(), 'createdAt', 'desc', 500) } catch { showToast('โหลดข้อมูลไม่สำเร็จ', 'error'); return }
    const targets = all.filter(b => !b.deleted && detectBrand(b.brand, b.model) === 'DEEPAL' && !Number(b.bookingDeposit))
    if (!targets.length) { showToast('ไม่พบใบจอง DEEPAL ที่ยังไม่มีเงินจอง', 'warning'); return }
    const ok = await confirmDialog({
      title: '🔧 เติมเงินจอง DEEPAL',
      message: `พบใบจอง DEEPAL ที่ยังไม่มีเงินจอง (ว่าง/0) ทั้งหมด ${targets.length} รายการ — จะใส่เงินจอง 4,000 บาทให้ทุกรายการ (ไม่ทับรายการที่มีเงินจองอยู่แล้ว) ยืนยันดำเนินการหรือไม่?`,
      confirmText: `✅ เติมเงินจอง ${targets.length} รายการ`,
    })
    if (!ok) return
    let done = 0, errors = 0
    for (const b of targets) {
      // (v1.0.962) เดิมเขียนลงช่อง down (เงินดาวน์) ผิดช่อง → เขียนลงช่องเงินจอง bookingDeposit
      try { await updateDocData('bookings', b.id, { bookingDeposit: 4000 }); done++ } catch { errors++ }
    }
    showToast(`✅ เติมเงินจองแล้ว ${done} รายการ${errors ? ` (พลาด ${errors} รายการ)` : ''}`, errors ? 'warning' : 'success')
  }

  // (v1.0.540) นำเข้า/อัปเดตใบจองจากไฟล์ Excel "DATA Booking" — ดู utils/bookingImport.js สำหรับกติกาการจับคู่/อัปเดต
  // อ่านไฟล์ในเบราว์เซอร์ของคนที่ login อยู่เท่านั้น แสดงสรุปก่อน แล้วค่อยเขียนเมื่อกดยืนยัน
  const canImportExcel = ['owner', 'admin', 'manager'].includes(myRole) || isProgramOwner()
  // (v1.0.747) ซิงก์กับ Sheet (ลบส่วนเกินได้) → เฉพาะเจ้าของ/แอดมิน (ดู utils/sheetReconcileModal.js)
  const canReconcileSheet = ['owner', 'admin'].includes(myRole) || isProgramOwner()
  function openExcelImport() {
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = '.xlsx'
    input.addEventListener('change', async () => {
      const file = input.files?.[0]
      if (!file) return
      showToast('⏳ กำลังอ่านไฟล์และเทียบกับใบจองในระบบ...', 'info')
      let sheet, plan, customers = [], companies = [], learned = {}, everyBooking = [], stockVehicles = []
      try {
        const mod = await import('exceljs')
        const ExcelJS = mod.default || mod
        const wb = new ExcelJS.Workbook()
        await wb.xlsx.load(await file.arrayBuffer())
        sheet = readBookingSheet(wb)
        const [allBookings, allCustomers, orgCompanies, allVehicles] = await Promise.all([
          listAllDocs('bookings', companyScopeFilters(), 'createdAt', 'desc', 500),
          listAllDocs('customers', companyScopeFilters(), 'createdAt', 'desc', 500).catch(() => []),
          listDocs('org_companies', [], 'name', 'asc', 50).catch(() => []),
          listAllDocs('vehicles', companyScopeFilters(), 'arrivedAt', 'desc', 500).catch(() => []),
        ])
        stockVehicles = allVehicles.filter(v => !v.deleted)
        customers = allCustomers.filter(c => !c.deleted)
        companies = orgCompanies.filter(c => !c.deleted)
        everyBooking = allBookings.filter(b => !b.deleted)
        learned = brandCompanyMap(allBookings)
        plan = planBookingImport(sheet.rows, allBookings, { companyFor: brand => companyForBrand(brand, companies, null, learned) })
      } catch (e) {
        showToast('❌ ' + (e?.message || 'อ่านไฟล์ไม่สำเร็จ'), 'error', 6000)
        return
      }
      const { creates, unchanged, skippedNoNumber, duplicates } = plan
      // (v1.0.2778) ใบที่แก้/ปิดในแอปหลังไฟล์นี้ → เก็บค่าในแอป ไม่ให้ไฟล์เก่าเขียนทับ
      const { sheetWins: updates, appNewer } = splitUpdatesByRecency(plan.updates, file.lastModified || null)
      const nidOnly = canViewNid ? unchanged.filter(x => x.nid && nidMap[x.id] !== x.nid) : []
      const nidCount = canViewNid ? creates.filter(x => x.nid).length + updates.filter(x => x.nid && nidMap[x.id] !== x.nid).length + nidOnly.length : 0
      const changeCount = {}
      updates.forEach(u => u.changes.forEach(f => { changeCount[f] = (changeCount[f] || 0) + 1 }))
      const FIELD_TH = { status: 'สถานะ', finStatus: 'สถานะเช่าซื้อ', actualDeliveryDate: 'วันที่รับจริง', deliveryDate: 'กำหนดส่งมอบ', vin: 'VIN',
        approveDate: 'วันที่ผ่าน', cutDate: 'วันที่ตัดตัวเลข', margin: 'มาจิ้น', budgetUsed: 'งบที่ใช้', phone: 'เบอร์โทร', address: 'ที่อยู่', price: 'ราคารถ',
        salesName: 'ชื่อเซลส์', companyId: 'บริษัท (ซ่อมให้ตรงแบรนด์)', financeCo: 'ไฟแนนซ์', down: 'ดาวน์', model: 'รุ่นรถ', custName: 'ชื่อลูกค้า', ...Object.fromEntries(SHEET_COLUMNS.map(c => [c.f, c.h])) }
      const topChanges = Object.entries(changeCount).sort((a, b) => b[1] - a[1]).slice(0, 8)
        .map(([f, n]) => `${escHtml(FIELD_TH[f] || f)} ${n} ใบ`).join(' · ')
      // รถในสต็อกที่สถานะยังไม่ตรงกับใบจอง (นับไว้แสดง + ให้กดยืนยันได้แม้ข้อมูลใบจองจะตรงหมดแล้ว)
      const vinStatus = new Map(stockVehicles.filter(v => v.vin).map(v => [String(v.vin).trim().toUpperCase(), v.status]))
      const patchedAll = new Map(updates.map(u => [u.id, { ...u.existing, ...u.patch }]))
      const stockTodo = onePerVin([...creates, ...everyBooking.map(b => patchedAll.get(b.id) || b)]).filter(b => b.vin && vinStatus.has(String(b.vin).trim().toUpperCase()) && stockStatusForBooking(b.status, vinStatus.get(String(b.vin).trim().toUpperCase()))).length
      const total = creates.length + updates.length + nidOnly.length + stockTodo
      const box = (n, label, color) => `<div style="background:var(--surface-2);border-radius:8px;padding:10px"><div style="font-size:1.4rem;font-weight:800;color:${color}">${n}</div>${label}</div>`
      openModal({
        title: '📥 นำเข้าใบจองจาก Excel',
        size: 'md',
        body: `
          <div style="font-size:0.85rem;line-height:1.7">
            <div>ไฟล์: <b>${escHtml(file.name)}</b> (แท็บ ${escHtml(sheet.sheetName)}, ${sheet.rows.length} แถว)</div>
            <div style="margin-top:10px;display:grid;grid-template-columns:1fr 1fr;gap:8px">
              ${box(creates.length, 'ใบจองใหม่ (จะสร้าง)', 'var(--success)')}
              ${box(updates.length, 'ใบจองเดิมที่ข้อมูลเปลี่ยน (จะอัปเดต)', 'var(--warning)')}
              ${box(unchanged.length, 'ตรงกับในระบบแล้ว', 'var(--text-primary)')}
              ${box(skippedNoNumber.length, 'ไม่มีเลขใบจอง (ข้าม)', 'var(--text-muted)')}
            </div>
            ${topChanges ? `<div style="margin-top:10px;font-size:0.78rem;color:var(--text-muted)">ช่องที่เปลี่ยน: ${topChanges}</div>` : ''}
            ${duplicates.length ? `<div style="margin-top:6px;font-size:0.78rem;color:var(--warning)">⚠️ เลขใบจองซ้ำในไฟล์ ${duplicates.length} แถว (ใช้แถวแรก): ${duplicates.slice(0, 10).map(escHtml).join(', ')}</div>` : ''}
            ${skippedNoNumber.length ? `<div style="margin-top:6px;font-size:0.78rem;color:var(--text-muted)">แถวที่ข้ามในไฟล์ (ยังไม่มีเลขใบจอง): แถวที่ ${skippedNoNumber.slice(0, 15).map(s => s.row).join(', ')}${skippedNoNumber.length > 15 ? ' …' : ''}</div>` : ''}
            ${appNewer.length ? `<div style="margin-top:6px;font-size:0.78rem;color:var(--warning)">📱 แก้ในแอปหลังไฟล์นี้ ${appNewer.length} ใบ เก็บค่าในแอปไว้: ${appNewer.slice(0, 10).map(u => escHtml(u.bookingNo)).join(', ')}${appNewer.length > 10 ? ' …' : ''}</div>` : ''}
            ${stockTodo ? `<div style="margin-top:6px;font-size:0.78rem;color:var(--text-muted)">🚗 รถในสต็อก ${stockTodo} คัน จะอัปเดตสถานะให้ตรงกับใบจอง (ส่งมอบแล้ว → ขายแล้ว)</div>` : ''}
            ${nidCount ? `<div style="margin-top:6px;font-size:0.78rem;color:var(--text-muted)">🔒 เลขบัตรประชาชน ${nidCount} รายการ เก็บแยกในที่ปลอดภัยเหมือนการกรอกในฟอร์มปกติ</div>` : ''}
            <div style="margin-top:10px;font-size:0.78rem;color:var(--text-muted)">ช่องที่ว่างในไฟล์จะไม่ลบข้อมูลที่มีในโปรแกรม และไม่แตะเงินจอง / F&amp;I / หมายเหตุที่แก้ในโปรแกรมแล้ว</div>
          </div>`,
        confirmText: `✅ ยืนยันนำเข้า ${total} รายการ`,
        footer: total ? '' : '<span style="font-size:0.8rem;color:var(--text-muted)">ข้อมูลในไฟล์ตรงกับในระบบหมดแล้ว ไม่มีอะไรต้องนำเข้า</span>',
        onConfirm: total ? async () => {
          const custIdx = customerIndex(customers)
          let created = 0, updated = 0, newCustomers = 0, errors = 0
          const after = { followups: 0, winBack: 0 }
          for (const m of creates) {
            try {
              const companyId = companyForBrand(m.brand, companies, myEffectiveCompanyId(), learned)
              let customerId = null
              if (m.phone) {
                const ex = custIdx.find(m)
                if (ex) { customerId = ex.c.id; if (ex.fill) { await updateDocData('customers', customerId, ex.fill).catch(() => {}); Object.assign(ex.c, ex.fill); custIdx.add(ex.c) } }
                else {
                  customerId = await createDoc('customers', newCustomerDoc(m, { companyId }))
                  custIdx.add({ id: customerId, phone: m.phone })
                  newCustomers++
                }
              }
              const id = await createDoc('bookings', { ...newBookingDoc(m, { companyId, customerId }), __fromSheet: true })
              if (customerId) await updateDocData('customers', customerId, { bookingId: id }).catch(() => {})
              await settleAfterBooking({ ...m, customerId, id })
              if (m.status === 'ส่งมอบแล้ว') after.followups += await scheduleAfterSales({ ...newBookingDoc(m, { companyId, customerId }), id })
              if (canViewNid && m.nid) await setDocData('booking_national_ids', id, { nid: m.nid, companyId }).catch(() => {})
              created++
            } catch { errors++ }
          }
          for (const u of updates) {
            try {
              await updateDocData('bookings', u.id, { ...u.patch, ...sheetStatusExtra(u.existing, u.patch), updatedAt: new Date().toISOString(), __fromSheet: true })
              const st = await afterSheetStatus(u.existing, u.patch)
              after.followups += st.followups; after.winBack += st.winBack
              // ลูกค้าที่ถูกสร้างจากการนำเข้าครั้งก่อนพร้อมใบจองใบนี้ ต้องย้ายไปบริษัทเดียวกันด้วย ไม่งั้นคนในบริษัทนั้นมองไม่เห็นลูกค้า
              if (u.patch.companyId && u.existing.customerId) {
                const cust = customers.find(c => c.id === u.existing.customerId)
                if (cust?.importedFromExcel && cust.companyId !== u.patch.companyId) await updateDocData('customers', cust.id, { companyId: u.patch.companyId }).catch(() => {})
              }
              if (canViewNid && u.nid && nidMap[u.id] !== u.nid) {
                await setDocData('booking_national_ids', u.id, { nid: u.nid, companyId: u.existing.companyId || myEffectiveCompanyId() }).catch(() => {})
              }
              updated++
            } catch { errors++ }
          }
          for (const x of nidOnly) {
            const ex = bookings.find(b => b.id === x.id)
            await setDocData('booking_national_ids', x.id, { nid: x.nid, companyId: ex?.companyId || myEffectiveCompanyId() }).catch(() => { errors++ })
          }
          // ซิงก์สต็อกจากใบจองทุกใบ (รวมใบที่ไม่เปลี่ยน) — ใบจองที่ส่งมอบไปก่อนมีการเชื่อมสต็อก จะได้ถูกแก้ไปในคราวเดียว
          const patched = new Map(updates.map(u => [u.id, { ...u.existing, ...u.patch }]))
          const stockSynced = await syncStockForBookings([...creates, ...everyBooking.map(b => patched.get(b.id) || b)], stockVehicles)
          showToast(`✅ นำเข้าเสร็จ: ใบจองใหม่ ${created} · อัปเดต ${updated} · ลูกค้าใหม่ ${newCustomers}${stockSynced ? ` · อัปเดตสต็อก ${stockSynced} คัน` : ''}${sheetStatusNote(after)}${errors ? ` · พลาด ${errors}` : ''}`, errors ? 'warning' : 'success', 8000)
          await loadData()
          return true
        } : undefined,
      })
    })
    input.click()
  }

  // (v1.0.436) ต่อจากหน้าลูกค้า (v1.0.432) — เซลส์/ช่าง/พนักงานทั่วไปเห็นเฉพาะใบจองของตัวเองเป็นค่าเริ่มต้น
  // เหมือนกัน ผูกกับ salesName (ชื่อพิมพ์เอง เทียบแบบ normalize) เพราะ Bookings ไม่มี uid ผูกตรงๆเหมือนกัน
  // (v1.0.467) เปลี่ยนจาก getMyTeamNames() (fallback ผ่อนปรน) มาใช้ getVisibilityScope() ตามนโยบายเข้มงวด
  // แพทเทิร์นเดียวกับ Customers.js เป๊ะ (ดูคอมเมนต์ที่นั่น) — ไม่มี fallback เห็นกว้างขึ้นอีกต่อไป
  const myDisplayName = getState('user')?.displayName || ''
  const visScope = await getVisibilityScope()
  const ownScopeActive = !visScope.unrestricted && !visScope.companyOnly
  const myTeamNames = visScope.names || new Set([normName(myDisplayName)])

  function applyNidMap(rows) {
    if (!canViewNid) return
    rows.forEach(b => { if (nidMap[b.id] != null) b.nid = nidMap[b.id] })
  }

  let bookings = []
  let statusFilter = ''
  let chanceMap = new Map()
  let riskOnly = false, riskMap = new Map(), riskInfo = null // (v1.0.1459) ชิป "⚠️ เสี่ยงถอน" จาก cancelRisk (ประวัติถอนจริงของร้าน)
  let chanceOnly = false // (v1.0.1405) ชิป "🔮 ลุ้นเดือนนี้" = ใบที่โอกาสส่งมอบเดือนนี้ 15–74% (เร่งแล้วเปลี่ยนยอดเดือนนี้ได้) เรียงโอกาสมาก→น้อย
  let actionOnly = false // ชิป "🧭 ต้องจัดการ" = เฉพาะใบจองที่ขั้นต่อไปเป็นเรื่องเร่ง (เลยกำหนด/ค้างนาน/ขาดข้อมูล)
  let brandFilter = ''
  let sellerFilter = ''
  let search = ''
  let searchTimer = null
  let dateFrom = ''
  let dateTo = ''
  let noIncomeOnly = false
  let inviteBusy = false // (v1.0.1262) กำลังส่ง SMS ชวนผูก LINE
  let noLineOnly = false // (v1.0.1236) ใบจองที่ยังไม่ส่งมอบและลูกค้ายังไม่ผูก LINE
  const selectedIds = new Set()
  // (v1.0.954) มุมมอง "แบบ Sheet" (ครบทุกคอลัมน์ แก้ในช่องได้เลย) — จอกว้างเปิดแบบนี้เป็นค่าเริ่มต้น จำค่าที่เลือกไว้
  // (v1.0.2146) มือถือจำมุมมองแยกจากคอม (ค่าเริ่มต้นมือถือ = การ์ด)
  const VIEW_KEY = globalThis.document?.documentElement?.dataset?.device === 'mobile' ? 'bk-view-m' : 'bk-view'
  let viewMode = (() => { try { return localStorage.getItem(VIEW_KEY) || '' } catch { return '' } })() || (isPhoneLayout() || window.innerWidth < 768 ? 'cards' : 'sheet')
  let sheetSort = { f: '', dir: 1 }
  let sheetHideEmpty = false
  let sheetDraft = null
  const gridInstance = Math.random().toString(36).slice(2) // ตารางที่เก็บไว้ใช้ได้เฉพาะหน้านี้รอบนี้
  function setView(v) { viewMode = v; try { localStorage.setItem(VIEW_KEY, v) } catch {} ; render() }

  let peopleNames = null
  // (v1.0.1166) รายชื่อพนักงาน/บัญชี ไว้ตรวจว่าชื่อเซลส์ใน Sheet ตรงกับคนในระบบไหม (เฉพาะคนที่เห็นปุ่ม 🧹)
  async function loadPeopleNames() {
    if (!canReconcileSheet || peopleNames) return
    try {
      const [staffRows, userRows] = await Promise.all([
        listDocs('staff', companyScopeFilters(), 'firstName', 'asc', 1000).catch(() => []),
        listDocs('users', [], 'createdAt', 'desc', 1000).catch(() => []),
      ])
      if (staffRows.length || userRows.length) peopleNames = knownPeopleNames(staffRows, userRows)
    } catch { /* ข้าม ไม่ตรวจชื่อ */ }
  }
  async function loadData() {
    // softDelete() ไม่ได้ลบเอกสารจริง แค่ตั้ง deleted:true — ถ้าไม่กรองออก ใบจองที่ "ลบ" ไปแล้วจะยังโผล่กลับมา
    // ทุกครั้งที่โหลดหน้านี้ใหม่ (ขัดกับข้อความยืนยันลบที่บอกผู้ใช้ว่า "จะไม่ปรากฏในระบบอีกต่อไป")
    // (v1.0.540) เดิม listDocs(..., 500) ตัดใบจองที่เกิน 500 ใบทิ้งเงียบๆ — ใช้ listAllDocs (ทยอยโหลดทีละ 500) แทน
    // (v1.0.2330) เลขบัตร (ถ้ามีสิทธิ์) เริ่มโหลดพร้อมใบจอง ไม่ต้องรอกัน — ใบจองหลายร้อยใบ ทยอยโหลดหลายรอบ
    const nidP = canViewNid ? listAllDocs('booking_national_ids', companyScopeFilters(), 'updatedAt', 'desc', 500) : null
    nidP?.catch(() => {})
    try { bookings = (await listAllDocs('bookings', companyScopeFilters(), 'createdAt', 'desc', 500)).filter(b => !b.deleted) } catch (e) {}
    if (canViewNid) {
      try {
        const nidDocs = await nidP
        nidMap = Object.fromEntries(nidDocs.map(d => [d.id, d.nid]))
      } catch {}
    }
    applyNidMap(bookings)
    if (container.__routerGen === myGen) render()
  }

  // Real-time: อัปเดตสดเมื่อมีคนอื่นจอง/แก้ไข/ถอนจองจากเครื่องอื่น — แต่ไม่ขัดจังหวะถ้าผู้ใช้กำลังพิมพ์/เลือกอยู่ในฟอร์ม
  function safeRender() {
    const active = document.activeElement
    if (active && container.contains(active) && ['INPUT', 'TEXTAREA', 'SELECT'].includes(active.tagName)) return
    render()
  }
  let firstSnapshot = true
  let unsubBookings = () => {}
  // (v1.0.453) การกรองตามบริษัทย้ายเข้า query จริงแล้ว (companyScopeFilters()) — ตอนก่อนเปลี่ยน
  // activeCompanyFilter (ตัวกรอง Topbar) แค่ re-render ฝั่ง client เพราะ filter เดิมเป็นแค่ JS filter
  // เฉยๆ ตอนนี้ต้องยกเลิก subscription เก่าแล้วยิงใหม่ทุกครั้งที่ filter เปลี่ยน ไม่งั้นตัวกรองจะหยุดทำงาน
  function startWatchBookings() {
    unsubBookings()
    loadPeopleNames().then(() => { if (peopleNames && container.__routerGen === myGen && !firstSnapshot) safeRender() })
    unsubBookings = watchDocs('bookings', companyScopeFilters(), 'createdAt', 'desc', 500, rows => {
      if (container.__routerGen !== myGen) { unsubBookings(); return }
      bookings = rows.filter(b => !b.deleted)
      applyNidMap(bookings)
      if (firstSnapshot) {
        firstSnapshot = false; render()
        // เปิดใบจองที่ระบุมาทันที (?id= จากช่องค้นหารวม / งานของฉันวันนี้) แล้วลบ ?id ออกกันเปิดซ้ำตอนรีเฟรช
        const deepId = new URLSearchParams(window.location.search).get('id')
        const target = deepId && bookings.find(b => b.id === deepId)
        // (v1.0.2824) เปิดผ่านลิงก์: ใบจองของเซลส์คนอื่นไม่เปิดให้ บอกว่าใครดูแล
        if (target && ownScopeActive && String(target.salesName || '').trim() && !scopeIncludesRecord(visScope, target.salesName, target)) {
          window.history.replaceState({}, '', window.location.pathname)
          showToast(`🔒 ใบจองนี้ ${target.salesName} เป็นผู้ดูแล — สอบถามที่เซลส์คนนั้นหรือผู้จัดการ`, 'info')
        }
        else if (target) {
          // ?status= (คำสั่ง LAMI "สมชาย ตัดตัวเลขแล้ว") = เปลี่ยนสถานะด้วยขั้นตอนปกติ (ลงวันที่/สต็อก/ถามรายได้/ถอนจองถามเหตุผล)
          const want = new URLSearchParams(window.location.search).get('status')
          window.history.replaceState({}, '', window.location.pathname)
          let dp = null
          try { dp = JSON.parse(sessionStorage.getItem(DELIVERY_PREFILL_KEY) || 'null'); sessionStorage.removeItem(DELIVERY_PREFILL_KEY) } catch { /* ไม่มีข้อมูลจากเอกสาร */ }
          if (want === 'ส่งมอบแล้ว' && dp?.id === target.id && want !== target.status) {
            // (v1.0.2780) มาจากใบส่งมอบที่ลูกค้าเซ็น → ยืนยันครั้งเดียว ลงวันรับรถจริง + เลขตัวถังที่ยังว่าง
            const owner = dp.vin ? vinOwner(dp.vin, bookings, target.id) : null
            const extra = deliveryExtra(dp, target, owner, bookings.map(b => b.vin))
            confirmDialog({ title: '📦 ปิดส่งมอบใบจองนี้?', message: deliveryDocConfirm(target, extra, dp, owner).map(escHtml).join('<br>'), confirmText: '✅ ส่งมอบแล้ว' })
              .then(ok => ok ? applyStatusChange(target, want, { extra }) : openDetail(target))
          }
          else if (want && getBookingStatus().includes(want) && want !== target.status) {
            // ย้อนขั้น (เช่น ตัดตัวเลขแล้ว → รอส่งมอบ) มักพิมพ์ผิดคน/ผิดคำ → ถามก่อน 1 ครั้ง
            const order = getBookingStatus(), back = want !== 'ถอนจอง' && order.indexOf(want) < order.indexOf(target.status)
            Promise.resolve(!back || confirmDialog({ title: '↩️ ย้อนขั้นใบจอง?', message: `${escHtml(target.custName || '')} ตอนนี้ "${escHtml(target.status)}" — จะย้อนกลับเป็น "${escHtml(want)}" ใช่ไหม`, confirmText: 'ใช่ ย้อนขั้น' }))
              .then(ok => ok ? applyStatusChange(target, want) : openDetail(target))
          }
          else { if (want === target.status) showToast(`ใบจองนี้เป็น "${want}" อยู่แล้ว`, 'info'); openDetail(target) }
        }
        else if (deepId) { window.history.replaceState({}, '', window.location.pathname); showToast('ไม่พบใบจองนี้ในรายการ (อาจถูกลบหรือเป็นของบริษัทอื่น)', 'warning') }
        // ?new=1 (คำสั่ง "จองใหม่" จากช่องค้นหารวม) = เปิดฟอร์มจองทีละขั้นทันที
        else if (new URLSearchParams(window.location.search).get('new') === '1') { window.history.replaceState({}, '', window.location.pathname); openWizard() }
        // (v1.0.2774) ?fromDoc=1 (ปุ่ม "📝 สร้างใบจอง" ในหน้าโยนเอกสาร) = ฟอร์มจองที่เติมจากใบจองกระดาษ
        else if (new URLSearchParams(window.location.search).get('fromDoc') === '1') {
          window.history.replaceState({}, '', window.location.pathname)
          let pre = null
          try { pre = JSON.parse(sessionStorage.getItem(PAPER_BOOKING_KEY) || 'null'); sessionStorage.removeItem(PAPER_BOOKING_KEY) } catch {}
          if (!pre) { showToast('ไม่พบข้อมูลใบจองกระดาษ — โยนเอกสารใหม่อีกครั้ง', 'warning'); openWizard(); return }
          // รอใบเสนอราคาที่ค้างอยู่ของลูกค้า (ของแถม/ดอกเบี้ย) ไม่เกิน 4 วิ แล้วเปิดฟอร์ม
          Promise.race([
            Promise.all([listDocs('quotations', companyScopeFilters(), 'createdAt', 'desc', 500), import('../../utils/quoteToBooking.js'), import('../../data/vehicleDatabase.js')])
              .then(([rows, m, vdb]) => mergeQuoteIntoPaper(pre, m.quoteToWizard(m.openQuoteFor(rows, pre, todayBangkok()), vdb.getVehicles()))),
            new Promise(res => setTimeout(() => res(null), 4000)),
          ]).catch(() => null).then(q => openWizard({ ...pre, ...(q || {}) }))
        }
        // ?fromQuote=<id> (ปุ่ม "📝 จองเลย" ในใบเสนอราคา) = เปิดฟอร์มจองพร้อมข้อมูลจากใบเสนอราคา
        else if (new URLSearchParams(window.location.search).get('fromQuote')) {
          const qid = new URLSearchParams(window.location.search).get('fromQuote')
          window.history.replaceState({}, '', window.location.pathname)
          Promise.all([readDoc('quotations', qid), import('../../utils/quoteToBooking.js'), import('../../data/vehicleDatabase.js')])
            .then(([q, m, vdb]) => {
              if (!q) { showToast('ไม่พบใบเสนอราคา', 'error'); return }
              const dup = q.bookingId && bookings.find(b => b.id === q.bookingId)
              if (dup) { showToast('ใบเสนอราคานี้จองไปแล้ว — เปิดใบจองเดิมให้', 'info'); openDetail(dup); return }
              openWizard(m.quoteToWizard({ ...q, id: qid }, vdb.getVehicles()))
            }).catch(() => showToast('เปิดใบเสนอราคาไม่สำเร็จ', 'error'))
        }
      }
      else safeRender()
    })
  }
  startWatchBookings()
  // (v1.0.959) เลขบัตรประชาชนเก็บแยก collection — เดิมโหลดเฉพาะตอนกดรีเฟรช/ลบ/นำเข้า เปิดหน้าปกติจึงไม่เห็นเลขบัตรเลย
  async function loadNidMap() {
    if (!canViewNid) return
    try {
      const nidDocs = await listAllDocs('booking_national_ids', companyScopeFilters(), 'updatedAt', 'desc', 500)
      nidMap = Object.fromEntries(nidDocs.map(d => [d.id, d.nid]))
    } catch { return }
    if (container.__routerGen !== myGen) return
    applyNidMap(bookings)
    if (!firstSnapshot) safeRender()
  }
  loadNidMap()
  const offCompanyFilter = on('activeCompanyFilter', startWatchBookings)

  function matchesFilters(b, { ignoreStatus = false } = {}) {
    if (dateFrom && (b.bookingDate || '') < dateFrom) return false
    if (dateTo && (b.bookingDate || '') > dateTo) return false
    if (sellerFilter && b.salesName !== sellerFilter) return false
    if (ownScopeActive && !scopeIncludesRecord(visScope, b.salesName, b)) return false
    if (brandFilter && detectBrand(b.brand, b.model) !== brandFilter) return false
    if (!ignoreStatus && statusFilter && b.status !== statusFilter) return false
    if (!ignoreStatus && actionOnly && !needsAction(b)) return false
    if (!ignoreStatus && chanceOnly && !isSwing(b)) return false
    if (!ignoreStatus && riskOnly && !riskMap.has(b.id)) return false
    if (noIncomeOnly && !needsIncome(b)) return false
    if (noLineOnly && !needsLineLink(b)) return false
    if (search) {
      // พิมพ์หลายคำได้ (ต้องเจอทุกคำ เช่น "s07 สมชาย" หรือ "รอรถ ttb") · เบอร์พิมพ์มีขีด/ไม่มีขีดก็เจอ
      const hay = [b.bookingNo, b.custName, b.brand, b.model, b.salesName, b.phone, b.nid, b.status, b.financeCo].filter(Boolean).join(' ').toLowerCase()
      const digits = s => String(s || '').replace(/\D/g, '')
      const phone = digits(b.phone || b.custPhone)
      const ok = search.split(/\s+/).filter(Boolean).every(t => hay.includes(t) || (/^[\d\-+() ]+$/.test(t) && digits(t).length >= 3 && phone.includes(digits(t))))
      if (!ok) return false
    }
    // (v1.0.453) การกรองตามบริษัทย้ายเข้า query จริงแล้ว (companyScopeFilters() ใน loadData()/
    // startWatchBookings()) — ไม่ต้องกรองซ้ำที่นี่อีก ผลลัพธ์ที่ได้มาถูกกรองมาถูกต้องตั้งแต่ query แล้ว
    return true
  }
  function getFiltered() {
    const rows = bookings.filter(b => matchesFilters(b)).sort((a, b) => (b.bookingDate || '').localeCompare(a.bookingDate || ''))
    if (riskOnly) return rows.sort((a, b) => (riskMap.get(b.id) || 0) - (riskMap.get(a.id) || 0))
    return chanceOnly ? rows.sort((a, b) => (chanceMap.get(b.id)?.p || 0) - (chanceMap.get(a.id)?.p || 0)) : rows
  }
  function isSwing(b) { const c = chanceMap.get(b.id); return !!c && c.p >= 0.15 && c.p < 0.75 }
  function refreshChance() { try { chanceMap = new Map(deliveryForecast({ bookings, today: todayBangkok() }).items.map(i => [i.id, i])) } catch { chanceMap = new Map() }
    try { riskInfo = cancelRisk(bookings, todayBangkok()); riskMap = new Map((riskInfo?.threshold ? riskInfo.risky : []).map(x => [x.b.id, x.age])) } catch { riskInfo = null; riskMap = new Map() } }
  function needsAction(b) { const n = bookingNextStep(b, todayBangkok()); return !!n && n.tone !== 'info' }
  function getStatusCounts() {
    const counts = {}
    bookings.filter(b => matchesFilters(b, { ignoreStatus: true })).forEach(b => { const k = b.status || ''; counts[k] = (counts[k] || 0) + 1 })
    return counts
  }

  // นับวันตามปฏิทินไทยเสมอ (เดิมใช้เวลาของเครื่อง — เครื่องที่ตั้งโซนเวลาอื่นนับคลาดไป 1 วัน)
  function dayDiff(dateStr) {
    const ds = String(dateStr || '').slice(0, 10)
    if (!/^\d{4}-\d{2}-\d{2}$/.test(ds)) {
      const today = new Date(); today.setHours(0, 0, 0, 0)
      const d = new Date(dateStr); d.setHours(0, 0, 0, 0)
      return Math.round((d - today) / 86400000)
    }
    const n = x => Date.UTC(+x.slice(0, 4), +x.slice(5, 7) - 1, +x.slice(8, 10)) / 86400000
    return n(ds) - n(todayBangkok())
  }
  function isUrgent(b) {
    if (TERMINAL_STATUSES.includes(b.status) || !b.deliveryDate) return false
    return dayDiff(b.deliveryDate) <= 3
  }
  function rowStyle(b) {
    if (TERMINAL_STATUSES.includes(b.status) || !b.deliveryDate) return ''
    const diff = dayDiff(b.deliveryDate)
    if (diff < 0) return 'background:rgba(239,68,68,.07);--tone:rgba(239,68,68,.65);'
    if (diff <= 3) return 'background:rgba(245,158,11,.07);--tone:rgba(245,158,11,.65);'
    return ''
  }
  // inline = การ์ดมือถือ: ป้ายนับวันต่อท้ายวันที่ในบรรทัดเดียว (ในตารางให้อยู่ใต้วันที่ คอลัมน์ไม่กว้าง)
  function deliveryCell(b, inline = false) {
    if (!b.deliveryDate) return '<span style="color:var(--text-muted);opacity:.5">—</span>'
    if (b.status === 'ส่งมอบแล้ว') return `<span style="color:var(--success)">${formatDate(b.deliveryDate)}</span>`
    // ใบจองที่ถอน/ยกเลิกแล้ว ไม่ต้องนับถอยหลังวันส่งมอบ (เดิมขึ้น "อีก 6 วัน" ทั้งที่ลูกค้าถอนไปแล้ว)
    if (['ถอนจอง', 'ยกเลิก'].includes(b.status)) return `<span style="color:var(--text-muted);text-decoration:line-through">${formatDate(b.deliveryDate)}</span>`
    const diff = dayDiff(b.deliveryDate)
    const clr = diff < 0 ? 'var(--danger)' : diff <= 3 ? 'var(--warning)' : 'var(--success)'
    const lbl = diff < 0 ? `เลย ${Math.abs(diff)} วัน` : diff === 0 ? 'วันนี้!' : `อีก ${diff} วัน`
    const tag = `font-size:0.62rem;font-weight:700;color:${clr}`
    return inline ? `${formatDate(b.deliveryDate)} <span style="${tag};margin-left:4px">📅 ${lbl}</span>` : `${formatDate(b.deliveryDate)}<div style="${tag}">📅 ${lbl}</div>`
  }

  // ── Render ────────────────────────────────────────────────────────────────
  function render() {
    // (v1.0.964) กำลังแก้ช่องในตารางแบบ Sheet อยู่ → วาดหน้าใหม่หลังแก้เสร็จ (ไม่ให้ช่องที่พิมพ์หายกลางคำ)
    if (deferWhileEditing(render)) return
    refreshChance()
    const filtered = getFiltered()
    const statusCounts = getStatusCounts()
    const statusTotal = Object.values(statusCounts).reduce((s, n) => s + n, 0)
    // (v1.0.1164) 🧹 ใบจองที่ข้อมูลขาด/ผิดรูปจนรายงานนับพลาด — เจ้าของ/แอดมิน (คนที่แก้ Sheet)
    const dataIssues = canReconcileSheet ? bookingDataIssues(bookings, { today: todayBangkok(), knownNames: peopleNames }) : []
    const dataIssueN = issueCount(dataIssues)
    // (v1.0.1007) ตัวเลขสรุป/การ์ดยี่ห้อนับจากใบจองที่ผู้ใช้เห็นจริง (เดิมนับทั้งโชว์รูม เซลส์เห็น "แสดง 0 / 28" กับมูลค่า 8 ล้านที่ตัวเองไม่มีสักใบ)
    const visible = ownScopeActive ? bookings.filter(b => scopeIncludesRecord(visScope, b.salesName, b)) : bookings
    const actionCount = bookings.filter(b => matchesFilters(b, { ignoreStatus: true }) && needsAction(b)).length
    const swingCount = bookings.filter(b => matchesFilters(b, { ignoreStatus: true }) && isSwing(b)).length
    const riskCount = bookings.filter(b => matchesFilters(b, { ignoreStatus: true }) && riskMap.has(b.id)).length
    const activeAll = visible.filter(b => ACTIVE_PIPELINE.includes(b.status))
    const pipelineVal = activeAll.reduce((s, b) => s + (b.price || 0), 0)
    // เดิม new Date().toISOString().slice(0,7) คืนเดือนตาม UTC เสมอ — แก้ให้ยึดเดือนไทยจริงจาก todayBangkok()
    const curMonth = todayBangkok().slice(0, 7)
    const delMonth = visible.filter(b => TERMINAL_STATUSES.slice(0, 2).includes(b.status) && (b.cutDate || b.actualDeliveryDate || '').startsWith(curMonth)).length /* (v1.0.1035) เดิมใช้วันนัดส่งมอบ — ให้ตรงกับหน้าแรก/รายงาน */
    const urgentCount = visible.filter(isUrgent).length
    const noIncomeCount = visible.filter(b => needsIncome(b)).length
    const noLineCount = visible.filter(needsLineLink).length
    const inviteTargets = noLineOnly ? pickLineInviteTargets(visible) : []
    const deliveredAll = visible.filter(b => b.status === 'ส่งมอบแล้ว')
    const activeNonTerminal = visible.filter(b => !['ถอนจอง', 'ยกเลิก', 'ส่งมอบแล้ว'].includes(b.status))

    // สถานะที่ไม่มีใบจองเลยไม่ต้องโชว์ (เดิม 11 ปุ่ม ล้นลงมาหลายบรรทัด ส่วนใหญ่เป็น (0)) — ยกเว้นตัวที่เลือกอยู่
    const knownSt = getBookingStatus()
    const statusActs = ['ทั้งหมด'].concat(knownSt.concat(Object.keys(statusCounts).filter(s => s && !knownSt.includes(s))).filter(s => (statusCounts[s] || 0) > 0 || statusFilter === s))
    const stChips = `<div class="chip-scroll" style="display:flex;gap:5px;flex-wrap:wrap;margin-bottom:10px;align-items:center;overflow-x:auto">
      <span style="font-size:0.68rem;font-weight:600;color:var(--text-muted);white-space:nowrap;margin-right:2px">📊 สถานะ:</span>
      ${actionCount || actionOnly ? `<span class="bk-action-chip" style="display:inline-flex;align-items:center;gap:4px;padding:3px 10px;border-radius:99px;cursor:pointer;font-size:0.68rem;font-weight:${actionOnly ? 700 : 600};border:1.5px solid var(--warning);background:${actionOnly ? 'color-mix(in srgb, var(--warning) 18%, transparent)' : 'transparent'};color:var(--warning);white-space:nowrap" title="ใบจองที่เลยกำหนด/ค้างนาน/ขาดข้อมูล ตามคำแนะนำ 🧭 ขั้นต่อไป">🧭 ต้องจัดการ<span style="opacity:.8">(${actionCount})</span>${actionOnly ? '<span style="opacity:.55">×</span>' : ''}</span>` : ''}
      ${swingCount || chanceOnly ? `<span class="bk-chance-chip" style="display:inline-flex;align-items:center;gap:4px;padding:3px 10px;border-radius:99px;cursor:pointer;font-size:0.68rem;font-weight:${chanceOnly ? 700 : 600};border:1.5px solid var(--info);background:${chanceOnly ? 'color-mix(in srgb, var(--info) 18%, transparent)' : 'transparent'};color:var(--info);white-space:nowrap" title="ใบจองที่โอกาสส่งมอบเดือนนี้ 15–74% — เร่งแล้วเพิ่มยอดเดือนนี้ได้ เรียงจากโอกาสมากไปน้อย">🔮 ลุ้นเดือนนี้<span style="opacity:.8">(${swingCount})</span>${chanceOnly ? '<span style="opacity:.55">×</span>' : ''}</span>` : ''}
      ${riskCount || riskOnly ? `<span class="bk-risk-chip" style="display:inline-flex;align-items:center;gap:4px;padding:3px 10px;border-radius:99px;cursor:pointer;font-size:0.68rem;font-weight:${riskOnly ? 700 : 600};border:1.5px solid var(--danger);background:${riskOnly ? 'color-mix(in srgb, var(--danger) 18%, transparent)' : 'transparent'};color:var(--danger);white-space:nowrap" title="${riskInfo?.threshold ? `ใบที่ค้างเกิน ${riskInfo.threshold.age} วัน ในอดีตถอน ${Math.round(riskInfo.threshold.rate * 100)}% (ร้านเฉลี่ย ${Math.round(riskInfo.overall * 100)}%) — โทรเช็กความตั้งใจ เรียงค้างนานสุดก่อน` : 'ใบจองเสี่ยงถอน'}">⚠️ เสี่ยงถอน<span style="opacity:.8">(${riskCount})</span>${riskOnly ? '<span style="opacity:.55">×</span>' : ''}</span>` : ''}
      ${statusActs.map(s => {
        const isAll = s === 'ทั้งหมด'
        const isActive = isAll ? (statusFilter === '' && !actionOnly && !chanceOnly && !riskOnly) : statusFilter === s
        const c = isAll ? 'var(--primary)' : (STATUS_COLORS[s] || '#6b7280')
        const cnt = isAll ? statusTotal : (statusCounts[s] || 0)
        return `<span class="bk-status-chip" data-s="${escHtml(isAll ? '' : s)}" style="display:inline-flex;align-items:center;gap:4px;padding:3px 10px;border-radius:99px;cursor:pointer;font-size:0.68rem;font-weight:${isActive ? 700 : 500};border:1.5px solid ${isActive ? c : c + '55'};background:${isActive ? c + '18' : 'transparent'};color:${isActive ? c : 'var(--text-2)'};white-space:nowrap">
          ${isAll ? '' : `<span style="width:6px;height:6px;border-radius:50%;background:${c};display:inline-block;flex-shrink:0"></span>`}${escHtml(s)}<span style="opacity:.7">(${cnt})</span>${isActive && !isAll ? '<span style="opacity:.55">×</span>' : ''}
        </span>`
      }).join('')}
    </div>`

    // "ทั้งหมด N" มีอยู่แล้วบนชิปสถานะ "ทั้งหมด (N)" — แถบนี้จึงเหลือแค่ตัวเลขที่ชิปไม่ได้บอก
    const statsBar = `<div class="chip-scroll" style="display:flex;gap:16px;flex-wrap:wrap;overflow-x:auto;white-space:nowrap;padding:6px 12px;background:var(--surface-2);border-radius:8px;margin-bottom:10px;font-size:0.68rem;color:var(--text-2)">
      <span>🔄 กำลังดำเนินการ <b style="color:var(--warning)">${activeAll.length}</b></span>
      ${pipelineVal > 0 ? `<span>💰 มูลค่ารอส่งมอบ <b style="color:var(--success)">฿${(pipelineVal / 1000000).toLocaleString('en-US', { maximumFractionDigits: 2 })} ล้าน</b></span>` : ''}
      <span>🚗 ส่งมอบเดือนนี้ <b style="color:var(--success)">${delMonth}</b></span>
      ${urgentCount > 0 ? `<span>🔥 ด่วน <b style="color:var(--danger)">${urgentCount}</b></span>` : ''}
      ${noLineCount > 0 || noLineOnly ? `<span id="bk-noline-chip" style="cursor:pointer;${noLineOnly ? 'font-weight:700;text-decoration:underline' : ''}" title="ลูกค้าที่จองแล้วยังไม่ส่งมอบ แต่ยังไม่ผูก LINE — เปิดใบจองแล้วกด 🔗 ผูก LINE (ส่งลิงก์ทาง SMS ได้)">🔗 ยังไม่ผูก LINE <b style="color:var(--warning)">${noLineCount}</b>${noLineOnly ? ' ×' : ''}</span>` : ''}
      ${noLineOnly && inviteTargets.length ? `<button type="button" class="btn btn-xs btn-primary" id="bk-noline-sms" ${inviteBusy ? 'disabled' : ''} title="ส่ง SMS จริงถึงลูกค้า พร้อมลิงก์ผูก LINE ของแต่ละคน (คนที่ส่งไปแล้วภายใน ${LINE_INVITE_COOLDOWN_DAYS} วันจะข้าม)">📱 ส่ง SMS ชวนผูก LINE (${inviteTargets.length})</button>` : ''}
      ${noIncomeCount > 0 || noIncomeOnly ? `<span id="bk-noincome-chip" style="cursor:pointer;${noIncomeOnly ? 'font-weight:700;text-decoration:underline' : ''}" title="ส่งมอบแล้วแต่ยังไม่กรอกมาร์จิ้น/ค่าคอม — กดเพื่อดูเฉพาะรายการนี้">💰 ยังไม่กรอกรายได้ <b style="color:var(--danger)">${noIncomeCount}</b>${noIncomeOnly ? ' ×' : ''}</span>` : ''}
    </div>`

    // ทุกยี่ห้อที่มีการคีย์จองเข้ามาต้องขึ้นการ์ด — ยี่ห้อหลักเรียงก่อน ยี่ห้ออื่น (เช่น Toyota) ต่อท้าย
    const detectedBrands = [...new Set(visible.map(b => detectBrand(b.brand, b.model)).filter(Boolean))]
    const brandsWithBookings = [...BRANDS.filter(br => detectedBrands.includes(br)), ...detectedBrands.filter(br => !BRANDS.includes(br))]
    const brandKpi = brandsWithBookings.map(br => {
      const c = BRAND_COLORS[br] || '#94a3b8'
      const ic = BRAND_ICONS[br] || '🏷️'
      const del = deliveredAll.filter(b => detectBrand(b.brand, b.model) === br).length
      const act = activeNonTerminal.filter(b => detectBrand(b.brand, b.model) === br).length
      const isActive = brandFilter === br
      return `<div class="bk-brand-card" data-br="${escHtml(isActive ? '' : br)}" style="display:flex;flex-direction:column;align-items:center;flex:1 1 90px;max-width:180px;min-width:90px;padding:8px 12px;border-radius:10px;cursor:pointer;background:${isActive ? c + '22' : 'var(--surface-2)'};border:1.5px solid ${isActive ? c : 'var(--border)'};transition:all .2s">
        <div style="font-size:0.62rem;font-weight:800;color:${ink(c)};margin-bottom:2px">${ic} ${escHtml(br)}</div>
        <div style="font-size:1rem;font-weight:900;color:${ink(c)}">${del}</div>
        <div style="font-size:0.58rem;color:var(--text-muted)">ส่งแล้ว · ค้าง <span style="color:var(--warning)">${act}</span></div>
      </div>`
    }).join('')

    const bulkBar = selectedIds.size ? `<div class="card" style="padding:8px 14px;margin-bottom:10px;display:flex;align-items:center;gap:10px;background:var(--primary-dim)">
      <span style="font-size:0.78rem;font-weight:700;color:var(--primary)">✅ เลือก ${selectedIds.size} รายการ</span>
      <button class="btn btn-secondary btn-xs" id="bk-bulk-export">📥 ส่งออกที่เลือก</button>
      <button class="btn btn-ghost btn-xs" id="bk-bulk-clear">✕ ยกเลิกการเลือก</button>
    </div>` : ''

    const sellerOpts = `<option value="">ทุกเซลส์</option>` + getSalesStaff().map(s => `<option value="${escHtml(s)}" ${s === sellerFilter ? 'selected' : ''}>${escHtml(s)}</option>`).join('')
    const brandOpts = `<option value="">🏷️ ทุกแบรนด์</option>` + [...new Set([...BRANDS, ...detectedBrands])].map(br => `<option value="${escHtml(br)}" ${br === brandFilter ? 'selected' : ''}>${BRAND_ICONS[br] || '🏷️'} ${escHtml(br)}</option>`).join('')

    renderKeepFocus(container, `
      <div class="page-content animate-slide fx-page">
        <section class="fx-hero fx-compact">
        <div class="page-header">
          <div>
            <div class="page-title">📝 ยอดจอง / ยอดขาย${urgentCount > 0 && window._bkUrgentOnly ? ' <span style="font-size:0.7rem;background:rgba(239,68,68,.15);color:var(--danger);border:1px solid rgba(239,68,68,.4);border-radius:6px;padding:1px 7px;vertical-align:middle;font-weight:700">🔥 เฉพาะด่วน</span>' : ''}</div>
            <div class="page-subtitle">แสดง ${filtered.length} / ${visible.length} รายการ</div>
          </div>
          <div class="page-actions">
            <button class="btn btn-ghost btn-sm pa-more" id="bk-refresh">🔄 รีเฟรช</button>
            <button class="btn btn-ghost btn-sm pa-more" id="bk-eod">📊 สรุปวัน</button>
            <button class="btn btn-ghost btn-sm pa-more" id="bk-export">📥 ส่งออก</button>
            <button class="btn btn-ghost btn-sm pa-more" id="bk-deepal-portal-btn" title="ซิงก์ใบจองกับเว็บดีลเลอร์ DEEPAL (dealer.infinite-automobile.com)">🔵 เว็บ DEEPAL</button>
            ${canImportExcel ? `<button class="btn btn-ghost btn-sm pa-more" id="bk-import-excel-btn" title="นำเข้าใบจองจากไฟล์ Excel อื่น (ไฟล์ DATA Booking ใช้ปุ่มซิงก์ Sheet ได้เลย)">📤 นำเข้า Excel</button>` : ''}
            ${canFillDeposit ? `<button class="btn btn-ghost btn-sm pa-more" id="bk-fill-deepal-deposit-btn" title="เครื่องมือครั้งเดียว: เติมเงินจอง 4,000 ให้ใบจอง DEEPAL ที่ยังว่าง">🔧 เติมเงินจอง</button>` : ''}
            <button class="btn btn-ghost btn-sm pa-more" id="bk-trash-btn" title="ดูใบจองที่ลบไป และกดกู้คืน">♻️ รายการที่ลบ</button>
            <button class="btn btn-ghost btn-sm pa-more-btn" type="button" title="เมนูเพิ่มเติม">⋯ อื่นๆ</button>
            ${dataIssueN ? `<button class="btn btn-warning btn-sm" id="bk-datacheck-btn" title="ใบจองที่ข้อมูลไม่ครบ ทำให้รายงาน/ค่าคอมนับพลาด — ดูว่าต้องแก้คอลัมน์ไหนใน Sheet">🧹 ต้องแก้ใน Sheet ${dataIssueN}</button>` : ''}
            ${canReconcileSheet ? `<button class="btn btn-secondary btn-sm" id="bk-sheet-reconcile-btn" title="นำเข้า + ลบส่วนเกิน + แก้ข้อมูล ให้ตรงกับไฟล์ DATA Booking ในคลิกเดียว">🔄 ซิงก์ Sheet</button>` : ''}
            <button class="btn btn-primary" id="bk-wizard-btn" title="จองทีละขั้น 4 ขั้น · อยากกรอกหน้าเดียวกด 📝 ฟอร์มเต็ม">+ จองใหม่</button>
          </div>
        </div>
        </section>

        ${ownScopeActive ? `
        <div id="bk-scope-banner" style="padding:8px 14px;background:var(--primary)11;border:1px solid var(--primary)33;border-radius:var(--radius-sm);margin-bottom:12px;font-size:0.76rem;display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
          <span>🔒 ${myTeamNames.size > 1 ? `กำลังแสดงเฉพาะใบจองของคุณและทีมที่ดูแล (${myTeamNames.size} คน)` : `กำลังแสดงเฉพาะใบจองที่คุณเป็นเซลส์ (เซลส์ = "${escHtml(myDisplayName)}")`}</span>
        </div>
        ` : ''}

        <div class="card mb-4" style="padding:10px 14px">
          <div class="bk-filters${dateFrom || dateTo ? '' : ' bk-nodate'}" style="display:flex;gap:6px;align-items:center;flex-wrap:wrap">
            <div class="bk-view-toggle" role="group" aria-label="มุมมอง" style="flex:0 0 auto;width:auto;display:inline-flex;border:1px solid var(--border);border-radius:8px;overflow:hidden;flex-shrink:0">
              <button type="button" class="btn btn-xs ${viewMode === 'sheet' ? 'btn-primary' : 'btn-ghost'}" data-view="sheet" style="border-radius:0" title="ตารางครบทุกคอลัมน์เหมือน Google Sheet แตะช่องเพื่อแก้">📊<span class="bkv-t"> แบบ Sheet</span></button>
              <button type="button" class="btn btn-xs ${viewMode !== 'sheet' ? 'btn-primary' : 'btn-ghost'}" data-view="cards" style="border-radius:0" title="การ์ด/ตารางย่อ">🗂<span class="bkv-t"> การ์ด</span></button>
            </div>
            <select class="input" id="bk-f-seller" style="width:auto;font-size:0.76rem">${sellerOpts}</select>
            <select class="input" id="bk-f-brand" style="width:auto;font-size:0.76rem">${brandOpts}</select>
            <button type="button" class="btn btn-ghost bk-date-toggle" id="bk-date-toggle" title="กรองตามช่วงวันที่จอง">📅</button>
            <div style="position:relative;flex:1;min-width:150px">
              <span style="position:absolute;left:10px;top:50%;transform:translateY(-50%);color:var(--text-muted);font-size:0.78rem">🔍</span>
              <input class="input" id="bk-search" placeholder="ชื่อ รุ่น เบอร์ สถานะ เช่น s07 รอรถ" value="${escHtml(search)}" style="padding-left:30px;font-size:0.78rem">
            </div>
            <span class="bk-dates" style="display:flex;gap:6px;align-items:center">
              <input type="date" class="input" id="bk-date-from" value="${__escA(dateFrom)}" style="width:auto;font-size:0.76rem">
              <span style="font-size:0.7rem;color:var(--text-muted)">ถึง</span>
              <input type="date" class="input" id="bk-date-to" value="${__escA(dateTo)}" style="width:auto;font-size:0.76rem">
            </span>
          </div>
        </div>

        <div id="bk-views" style="display:none"></div>
        ${stChips}
        ${statsBar}
        ${viewMode === 'sheet' ? '' : `<div class="bk-brand-row" style="display:flex;gap:8px;flex-wrap:wrap;overflow-x:auto;margin-bottom:12px;padding:0 2px">${brandKpi}</div>`}
        ${bulkBar}
        <div id="bk-content"></div>
      </div>`)

    renderTable(filtered)

    mountViews(document.getElementById('bk-views'), 'bookings', {
      read: () => ({ status: statusFilter, seller: sellerFilter, brand: brandFilter, search, from: dateFrom, to: dateTo, only: actionOnly ? 'action' : chanceOnly ? 'chance' : riskOnly ? 'risk' : '' }),
      label: f => [f.only && { action: 'ต้องจัดการ', chance: 'ลุ้นเดือนนี้', risk: 'เสี่ยงถอน' }[f.only], f.status, f.seller, f.brand, f.search && `"${f.search}"`, (f.from || f.to) && `${f.from ? formatDate(f.from) : ''} ถึง ${f.to ? formatDate(f.to) : 'วันนี้'}`].filter(Boolean).join(' · '),
      apply: f => { statusFilter = f.status || ''; sellerFilter = f.seller || ''; brandFilter = f.brand || ''; search = f.search || ''; dateFrom = f.from || ''; dateTo = f.to || ''; actionOnly = f.only === 'action'; chanceOnly = f.only === 'chance'; riskOnly = f.only === 'risk'; render() },
    })
    container.querySelectorAll('.bk-view-toggle [data-view]').forEach(b => b.addEventListener('click', () => setView(b.dataset.view)))
    document.getElementById('bk-wizard-btn').addEventListener('click', () => openWizard())
    document.getElementById('bk-fill-deepal-deposit-btn')?.addEventListener('click', () => fillDeepalDeposit())
    document.getElementById('bk-import-excel-btn')?.addEventListener('click', () => openExcelImport())
    document.getElementById('bk-deepal-portal-btn')?.addEventListener('click', () => navigate('/crm/deepal-portal'))
    document.getElementById('bk-sheet-reconcile-btn')?.addEventListener('click', () => openSheetReconcile({ onDone: () => loadData() }))
    document.getElementById('bk-datacheck-btn')?.addEventListener('click', () => openDataCheck(dataIssues))
    container.querySelector('.pa-more-btn')?.addEventListener('click', e => e.currentTarget.closest('.page-actions').classList.toggle('pa-open'))
    // พิมพ์ต่อเนื่องได้ลื่น: รอให้หยุดพิมพ์ 0.2 วิ ค่อยกรอง (ตาราง 300 แถว × 65 ช่องวาดใหม่ทุกตัวอักษรจะหน่วง)
    document.getElementById('bk-search').addEventListener('input', ev => {
      const v = ev.target.value.trim().toLowerCase()
      clearTimeout(searchTimer)
      searchTimer = setTimeout(() => { if (v !== search) { search = v; render() } }, 200)
    })
    document.getElementById('bk-f-seller').addEventListener('change', ev => { sellerFilter = ev.target.value; render() })
    document.getElementById('bk-f-brand').addEventListener('change', ev => { brandFilter = ev.target.value; render() })
    // มือถือ: ช่องวันที่ซ่อนไว้จนกว่าจะกด 📅 (ประหยัดหนึ่งแถวเต็ม) — ถ้าเลือกวันไว้แล้วจะโชว์ตลอด
    document.getElementById('bk-date-toggle')?.addEventListener('click', () => {
      document.querySelector('.bk-filters')?.classList.remove('bk-nodate')
      document.getElementById('bk-date-from')?.focus()
    })
    document.getElementById('bk-date-from').addEventListener('change', ev => { dateFrom = ev.target.value; render() })
    document.getElementById('bk-date-to').addEventListener('change', ev => { dateTo = ev.target.value; render() })
    document.getElementById('bk-refresh').addEventListener('click', () => loadData())
    document.getElementById('bk-trash-btn').addEventListener('click', () => openTrash('bookings', { canSee: b => !ownScopeActive || scopeIncludesRecord(visScope, b.salesName, b), live: bookings, onDone: () => loadData() }))
    document.getElementById('bk-eod').addEventListener('click', () => openEodSummary())
    document.getElementById('bk-export').addEventListener('click', () => viewMode === 'sheet' ? exportSheet(filtered) : exportRows(filtered, 'bookings'))
    document.getElementById('bk-bulk-export')?.addEventListener('click', () => exportRows(bookings.filter(b => selectedIds.has(b.id)), 'bookings-selected'))
    document.getElementById('bk-bulk-clear')?.addEventListener('click', () => { selectedIds.clear(); render() })
    container.querySelectorAll('.bk-status-chip').forEach(chip => chip.addEventListener('click', () => { statusFilter = chip.dataset.s; actionOnly = false; chanceOnly = false; riskOnly = false; render() }))
    container.querySelector('.bk-action-chip')?.addEventListener('click', () => { actionOnly = !actionOnly; chanceOnly = false; riskOnly = false; statusFilter = ''; render() })
    container.querySelector('.bk-chance-chip')?.addEventListener('click', () => { chanceOnly = !chanceOnly; actionOnly = false; riskOnly = false; statusFilter = ''; render() })
    container.querySelector('.bk-risk-chip')?.addEventListener('click', () => { riskOnly = !riskOnly; chanceOnly = false; actionOnly = false; statusFilter = ''; render() })
    document.getElementById('bk-noincome-chip')?.addEventListener('click', () => { noIncomeOnly = !noIncomeOnly; render() })
    document.getElementById('bk-noline-chip')?.addEventListener('click', () => { noLineOnly = !noLineOnly; render() })
    document.getElementById('bk-noline-sms')?.addEventListener('click', async () => {
      if (inviteBusy) return
      const targets = inviteTargets
      if (!targets.length) return
      if (!await confirmDialog({ title: '📱 ส่ง SMS ชวนผูก LINE', message: `ส่ง SMS จริงถึงลูกค้า ${targets.length} คน (ใช้เครดิต SMS คนละ 1–2 ข้อความ) แต่ละคนได้ลิงก์ผูก LINE ของตัวเอง แตะแล้วกด "ส่ง" ก็ผูกเสร็จ · คนที่ส่งไปแล้วจะไม่ส่งซ้ำภายใน ${LINE_INVITE_COOLDOWN_DAYS} วัน`, confirmText: 'ส่งเลย' })) return
      inviteBusy = true; render()
      const { sendSms } = await import('../../utils/comms.js')
      let sent = 0, failed = 0, err = ''
      for (const { b, phone } of targets) {
        try {
          const ready = await prepareLineLink([{ col: 'bookings', id: b.id }, ...(b.customerId ? [{ col: 'customers', id: b.customerId }] : [])])
          if (!ready?.url) { failed++; if (!ready) break; continue }
          await sendSms([phone], lineInviteSmsText(b.custName, ready.url))
          await updateDocData('bookings', b.id, { lineInviteSmsAt: new Date().toISOString() }).catch(() => {})
          sent++
        } catch (e) { failed++; err = err || String(e?.message || e) }
      }
      inviteBusy = false; render()
      showToast(`📱 ส่ง SMS ชวนผูก LINE แล้ว ${sent} คน${failed ? ` · ไม่สำเร็จ ${failed}${err ? ' (' + err + ')' : ''}` : ''}`, sent ? 'success' : 'error', 7000)
    })
    container.querySelectorAll('.bk-brand-card').forEach(card => card.addEventListener('click', () => { brandFilter = card.dataset.br; render() }))
  }

  // (v1.0.955) มุมมองแบบ Sheet: ส่งออกครบทุกคอลัมน์ หัวคอลัมน์/ลำดับเหมือนไฟล์ DATA Booking
  function exportSheet(rows) {
    const cols = SHEET_COLUMNS.filter(c => !c.app && (c.t !== 'nid' || canViewNid))
    exportToExcel(sheetExportRows(rows, cols), 'DATA-Booking-' + todayBangkok() + '.xlsx', 'Booking')
  }

  function exportRows(rows, fileTag) {
    exportToExcel(costRows(rows.map(b => ({
      เลขที่จอง: b.bookingNo, สถานะ: b.status, เซลส์: b.salesName, วันจอง: formatDate(b.bookingDate),
      กำหนดส่งมอบ: formatDate(b.deliveryDate), วันตัดตัวเลข: formatDate(b.cutDate), ส่งมอบจริง: formatDate(b.actualDeliveryDate),
      ลูกค้า: b.custName, เบอร์: b.phone, แบรนด์: detectBrand(b.brand, b.model), รุ่น: (b.model || '') + ' ' + (b.variant || ''),
      สีนอก: b.colorOut, สีใน: b.colorIn, แหล่งที่มา: b.source, ราคา: b.price, ไฟแนนซ์: b.financeCo, ยอดจัด: b.financeAmount,
      ค่างวด: b.monthly, ต้นทุน: b.cost, กำไรขั้นต้น: b.margin, รายได้รวม: b.totalIncome,
      เลขเครื่องยนต์: b.engineNo, ป้ายแดง: b.redPlate, ป้ายขาว: b.whitePlate, หมายเหตุ: b.notes,
    }))), fileTag + '-' + todayBangkok() + '.xlsx', 'ใบจอง')
  }

  // ── Table ─────────────────────────────────────────────────────────────────
  const moreMemo = {}
  function renderTable(filtered) {
    const wrap = document.getElementById('bk-content')
    if (!wrap) return
    if (viewMode === 'sheet') { renderSheet(wrap, filtered); return }
    if (!filtered.length) { wrap.innerHTML = '<div class="empty-state" style="padding:48px"><div class="empty-icon">📋</div><div class="empty-title">ไม่มีรายการจอง</div><div class="empty-desc">กด "➕ จองใหม่" เพื่อเพิ่มรายการใหม่</div></div>'; return }
    const allSelected = filtered.length > 0 && filtered.every(b => selectedIds.has(b.id))
    // (v1.0.1404) 🔮 โอกาสส่งมอบเดือนนี้ของแต่ละใบที่ยังค้าง — คิดครั้งเดียวต่อการวาด (สูตรเดียวกับหน้าคาดการณ์ส่งมอบ ไม่รวมข้อมูลรถ)
    if (!chanceMap.size) refreshChance()
    // (v1.0.2397) มือถือ: สร้างการ์ดเฉพาะที่แสดง (20 แรก + ที่กดดูเพิ่ม) — เดิมสร้างครบทุกใบแล้วค่อยซ่อน ใบจองเยอะแล้วหน้าค้าง
    const phoneDev = globalThis.document?.documentElement?.dataset?.device === 'mobile'
    const cardLimit = phoneDev ? Math.max(20, moreMemo.shown || 0) : Infinity
    const cardRows = filtered.length > cardLimit ? filtered.slice(0, cardLimit) : filtered
    const moreLeft = filtered.length - cardRows.length
    wrap.innerHTML = `<div class="bk-cards">${cardRows.map(b => cardRow(b)).join('')}${moreLeft > 0 ? `<button type="button" class="btn btn-secondary sm-more" id="bk-more" style="display:block;width:calc(100% - 24px);margin:10px 12px;grid-column:1/-1">⬇️ ${moreLabel(moreLeft, 20)}</button>` : ''}</div>
    <div class="card bk-table-card" style="padding:0;overflow:hidden">
      <div class="table-wrap"><table class="bk-table">
        <thead><tr>
          <th style="width:28px"><input type="checkbox" id="bk-select-all" ${allSelected ? 'checked' : ''}></th>
          <th>เลขจอง</th><th>ชื่อลูกค้า</th><th>รุ่นรถ</th><th>สถานะ</th><th>เซลส์</th><th>วันที่จอง</th><th>กำหนดส่งมอบ</th>
          <th>วันที่ตัดตัวเลข</th><th>ส่งมอบจริง</th>
          <th>สีภายนอก</th><th>สีภายใน</th><th>แหล่งที่มา</th><th></th>
        </tr></thead>
        <tbody>${filtered.map(b => tableRow(b)).join('')}</tbody>
      </table></div>
    </div>`

    document.getElementById('bk-select-all')?.addEventListener('change', ev => {
      filtered.forEach(b => { if (ev.target.checked) selectedIds.add(b.id); else selectedIds.delete(b.id) })
      render()
    })
    wrap.querySelectorAll('.bk-row-check').forEach(cb => cb.addEventListener('click', e => e.stopPropagation()))
    wrap.querySelectorAll('.bk-row-check').forEach(cb => cb.addEventListener('change', ev => {
      if (ev.target.checked) selectedIds.add(ev.target.dataset.id); else selectedIds.delete(ev.target.dataset.id)
      render()
    }))
    wrap.querySelectorAll('.bk-row').forEach(row => row.addEventListener('click', e => {
      if (e.target.closest('.bk-call') || e.target.closest('.bk-status-cell') || e.target.closest('input') || e.target.closest('.edit-bk') || e.target.closest('.print-bk') || e.target.closest('.copy-bk') || e.target.closest('.del-bk') || e.target.closest('.income-bk')) return
      openDetail(bookings.find(b => b.id === row.dataset.id))
    }))
    wrap.querySelectorAll('.bk-status-cell').forEach(cell => cell.addEventListener('click', e => openQuickStatus(cell.dataset.id, e)))
    wrap.querySelectorAll('.edit-bk').forEach(btn => btn.addEventListener('click', e => { e.stopPropagation(); openForm(bookings.find(b => b.id === btn.dataset.id)) }))
    wrap.querySelectorAll('.income-bk').forEach(btn => btn.addEventListener('click', async e => {
      e.stopPropagation()
      const b = bookings.find(x => x.id === btn.dataset.id)
      if (b && await askDeliveryIncome(b)) { showToast('💰 บันทึกรายได้แล้ว', 'success'); render() }
    }))
    wrap.querySelectorAll('.print-bk').forEach(btn => btn.addEventListener('click', e => { e.stopPropagation(); printBooking(bookings.find(b => b.id === btn.dataset.id)) }))
    wrap.querySelectorAll('.copy-bk').forEach(btn => btn.addEventListener('click', e => { e.stopPropagation(); copySummary(bookings.find(b => b.id === btn.dataset.id)) }))
    wrap.querySelectorAll('.del-bk').forEach(btn => btn.addEventListener('click', async e => {
      e.stopPropagation()
      const b = bookings.find(x => x.id === btn.dataset.id)
      if (!b) return
      await deleteBooking(b)
    }))
    // (v1.0.2174) มือถือ: การ์ด 20 ใบแรก + ปุ่มดูเพิ่ม (ค้นหา/ตัวกรองยังหาได้ทุกใบ)
    document.getElementById('bk-more')?.addEventListener('click', () => { moreMemo.shown = cardLimit + 20; renderTable(filtered) })
  }

  async function deleteBooking(b) {
    const twin = twinBooking(b, bookings), money = isCancelled(b) ? 0 : slipSum([...confirmedSlips(b), ...waitingSlips(b)]) // (v1.0.2850)
    const note = twin ? ` เงิน สลิป และผลไฟแนนซ์จะย้ายไปใบ "${escHtml(twin.bookingNo || '')}" ให้เอง` : money ? ` ⚠️ ใบนี้มีเงินที่ลูกค้าโอนแล้ว ${formatCurrency(money)} ถ้าลูกค้ายกเลิก ให้กด ❌ ถอนจอง แทน เรื่องคืนเงินจะได้ไม่หาย` : ''
    const ok = await confirmDialog({ title: '🗑️ ลบใบจอง', message: `ยืนยันลบใบจอง "${escHtml(b.bookingNo)}" — ${escHtml(b.custName || '')}? ใบนี้จะหายจากหน้า Dashboard และรายงานทั้งหมด (กู้คืนได้ที่ปุ่ม ⋯ → ♻️ รายการที่ลบ)${note}`, confirmText: 'ลบ', danger: true })
    if (!ok) return
    await softDelete('bookings', b.id)
    const after = await afterBookingDeleted(b, bookings) // (v1.0.2812)
    showToast(`🗑️ ลบใบจองแล้ว${after.car ? ' · รถกลับเป็นพร้อมขาย' : ''}${after.quote ? ' · ใบเสนอราคากลับไปรอตาม' : ''}${after.moved ? ` · ย้าย${after.moved}ไปใบที่เหลือแล้ว` : ''}`, 'success')
    document.querySelectorAll('.modal-overlay').forEach(m => m.remove())
    await loadData()
  }

  // มือถือ: ตารางกว้าง 14 คอลัมน์ต้องเลื่อนข้างจนไม่เห็นชื่อลูกค้า → แสดงเป็นการ์ดแทน (ใช้ class เดียวกับตาราง
  // .bk-row/.bk-status-cell/.income-bk จึงได้ปุ่มกดเหมือนกันทุกอย่าง — แตะการ์ดเปิดรายละเอียด แตะสถานะเพื่อเปลี่ยน)
  function chanceChip(b) {
    const c = chanceMap.get(b.id); if (!c) return riskTag(b)
    const t = TIER_META[c.tier] || TIER_META.maybe
    return `<span title="โอกาสส่งมอบเดือนนี้ · ${escHtml(t.label)}${(c.why || []).length ? ' · ' + escHtml([].concat(c.why).join(' · ')) : ''}" style="display:inline-block;font-size:0.64rem;font-weight:700;padding:1px 6px;border-radius:999px;background:color-mix(in srgb,var(--${t.color}) 14%,transparent);color:var(--${t.color});white-space:nowrap">🔮 ${Math.round(c.p * 100)}%</span>` + riskTag(b)
  }
  function riskTag(b) {
    const age = riskMap.get(b.id); if (age == null) return ''
    return ` <span title="จองมา ${age} วัน · ช่วงอายุนี้ในอดีตถอนสูงกว่าปกติ" style="display:inline-block;font-size:0.64rem;font-weight:700;padding:1px 6px;border-radius:999px;background:color-mix(in srgb,var(--danger) 14%,transparent);color:var(--danger);white-space:nowrap">⚠️ เสี่ยงถอน</span>`
  }
  // (v1.0.2344) การ์ดใบจองอ่านง่ายบนมือถือ: หัว = ชื่อ + สถานะ · รุ่นรถ · ตาราง 2 ช่อง (จอง/ส่งมอบ/เซลล์/เลขจอง)
  // · แถวล่าง = ปุ่มโทร + ราคา + ไฟแนนซ์ + โอกาสส่งมอบ — ใช้ class แทน inline flex (กฎ flex-wrap ทั่วไปของจอแคบทำให้เดิมเรียงเบี้ยว)
  function cardRow(b) {
    const br = detectBrand(b.brand, b.model)
    const ns = bookingNextStep(b, todayBangkok())
    const chance = chanceChip(b)
    const cell = (k, v) => `<div class="bkc-cell"><span class="bkc-k">${k}</span><span class="bkc-v">${v}</span></div>`
    return `<div class="bk-row bk-card" data-id="${b.id}" style="${rowStyle(b)}">
      <div class="bkc-head">
        <div class="bkc-name">${escHtml(b.custName || '—')}${b.rightsOnly ? ' <span class="bkc-rights">🎫 จองสิทธิ์</span>' : ''}</div>
        <div class="bk-status-cell" data-id="${b.id}" style="cursor:pointer;flex-shrink:0;text-align:right">${statusBadge(b.status)}<span style="font-size:0.6rem;opacity:.4;margin-left:2px">▼</span></div>
      </div>
      <div class="bkc-model">🚗 ${br ? escHtml(br) + ' ' : ''}${escHtml(b.model || '—')}${b.colorOut ? ` · ${escHtml(b.colorOut)}` : ''}</div>
      <div class="bkc-grid">
        ${cell('จอง', formatDate(b.bookingDate))}
        ${cell('ส่งมอบ', b.deliveryDate ? deliveryCell(b, true) : '<span style="opacity:.5">—</span>')}
        ${cell('เซลส์', escHtml(b.salesName || '—'))}
        ${cell('เลขจอง', b.bookingNo ? `<span style="color:var(--primary)">${b.ccUrgent ? '🔥' : ''}${escHtml(b.bookingNo)}${b.lastHandoff?.at && !b.lastHandoff.ackAt ? ' ⏳' : ''}</span>` : '—')}
      </div>
      ${cardMoreLine(b, chance)}
      ${ns && ns.tone === 'warning' ? `<div class="bkc-next">🧭 ${escHtml(ns.text)}</div>` : ''}
      ${needsIncome(b) ? `<button class="btn btn-warning btn-xs income-bk" data-id="${b.id}" style="margin-top:8px">💰 กรอกรายได้</button>` : ''}
    </div>`
  }

  // (v1.0.960) การ์ดเห็นข้อมูลสำคัญจาก Sheet เพิ่ม: โทร ราคา ไฟแนนซ์/สถานะ + ป้ายช่องที่ติ๊ก Y แล้ว (จองDMS/Allocate/ชุดขาย ฯลฯ)
  // ที่เหลือครบทุกช่อง กดการ์ดดูในหน้ารายละเอียด (หัวข้อ "ครบทุกช่องเหมือน Sheet")
  function cardMoreLine(b, chance = '') {
    const bits = [
      // (v1.0.1065) เบอร์บนการ์ดกดโทรได้เลย ไม่ต้องเปิดรายละเอียดก่อน
      b.phone ? (String(b.phone).replace(/[^\d+]/g, '').length >= 9 ? `<a class="bk-call" href="tel:${String(b.phone).replace(/[^\d+]/g, '')}"${b.customerId ? ` data-cid="${escHtml(b.customerId)}" data-cname="${escHtml(b.custName || '')}"` : ''} aria-label="โทร ${escHtml(formatPhone(String(b.phone)))} (${escHtml(b.custName || 'ลูกค้า')})">📞 ${escHtml(formatPhone(String(b.phone)))}</a>` : `📞 ${escHtml(b.phone)}`) : '',
      Number(b.price) ? `💰 ${escHtml(formatCurrency(b.price))}` : '',
      b.financeCo || b.finStatus ? `🏦 ${escHtml([b.financeCo, b.finStatus].filter(Boolean).join(' · '))}` : '',
      chance || '',
    ].filter(Boolean)
    const chips = sheetYesChips(b)
    if (!bits.length && !chips.length) return ''
    return (bits.length ? `<div class="bkc-foot">${bits.map(x => `<span>${x}</span>`).join('')}</div>` : '') +
      (chips.length ? `<div style="margin-top:5px;display:flex;flex-wrap:wrap;gap:4px">${chips.map(h => `<span style="font-size:0.62rem;padding:1px 6px;border-radius:999px;background:color-mix(in srgb, var(--success) 14%, transparent);color:var(--success);white-space:nowrap">✓ ${escHtml(h)}</span>`).join('')}</div>` : '')
  }

  function tableRow(b) {
    const br = detectBrand(b.brand, b.model)
    return `<tr class="bk-row" data-id="${b.id}" style="${rowStyle(b)}cursor:pointer">
      <td><input type="checkbox" class="bk-row-check" data-id="${b.id}" ${selectedIds.has(b.id) ? 'checked' : ''}></td>
      <td style="white-space:nowrap">${b.ccUrgent ? '<span title="งานด่วน">🔥</span>' : ''}<span style="font-weight:700;color:var(--primary);font-size:0.76rem">${escHtml(b.bookingNo)}</span>${b.lastHandoff?.at && !b.lastHandoff.ackAt ? '<span title="แจ้งฝ่ายแล้ว ยังไม่มีคนรับเรื่อง" style="font-size:0.7rem"> ⏳</span>' : ''}</td>
      <td style="font-weight:600;font-size:0.8rem;min-width:150px">${escHtml(b.custName || '—')}${b.rightsOnly ? '<div style="font-size:0.6rem;color:var(--accent);font-weight:700">🎫 จองสิทธิ์</div>' : ''}</td>
      <td style="font-size:0.78rem">${br ? brandBadge(br) + '<br>' : ''}${escHtml(b.model || '—')}</td>
      <td class="bk-status-cell" data-id="${b.id}" style="cursor:pointer">${statusBadge(b.status)}<span style="font-size:0.6rem;opacity:.4;margin-left:2px">▼</span>${(n => n && n.tone === 'warning' ? `<div style="font-size:0.62rem;color:var(--warning);margin-top:3px;max-width:190px;line-height:1.35;white-space:normal" title="${escHtml(n.text)}">🧭 ${escHtml(n.text.split(' — ')[0])}</div>` : '')(bookingNextStep(b, todayBangkok()))}${b.status === 'ถอนจอง' ? (rs => `<div style="font-size:0.6rem;font-weight:700;margin-top:2px;color:${rs === 'คืนเงินแล้ว' ? 'var(--success)' : rs === 'รอคืนเงิน' ? 'var(--warning)' : 'var(--text-muted)'}">💸 ${escHtml(rs)}</div>`)(refundStatusOf(b)) : ''}</td>
      <td><span class="badge badge-primary" style="font-size:0.66rem">${escHtml(b.salesName || '')}</span></td>
      <td style="font-size:0.72rem;white-space:nowrap">${formatDate(b.bookingDate)}</td>
      <td style="font-size:0.72rem;white-space:nowrap">${deliveryCell(b)}${chanceChip(b) ? `<div style="margin-top:2px">${chanceChip(b)}</div>` : ''}</td>
      <td style="font-size:0.72rem;white-space:nowrap">${b.cutDate ? `<span style="color:var(--warning);font-weight:600">${formatDate(b.cutDate)}</span>` : '<span style="color:var(--text-muted)">—</span>'}</td>
      <td style="font-size:0.72rem;white-space:nowrap">${b.actualDeliveryDate ? `<span style="color:var(--success);font-weight:600">${formatDate(b.actualDeliveryDate)}</span>` : '<span style="color:var(--text-muted)">—</span>'}</td>
      <td style="font-size:0.76rem">${b.colorOut ? escHtml(b.colorOut) : '<span style="color:var(--text-muted)">—</span>'}</td>
      <td style="font-size:0.76rem">${b.colorIn ? escHtml(b.colorIn) : '<span style="color:var(--text-muted)">—</span>'}</td>
      <td style="font-size:0.76rem">${b.source ? escHtml(b.source) : '<span style="color:var(--text-muted)">—</span>'}</td>
      <td style="white-space:nowrap">
        ${needsIncome(b) ? `<button class="btn btn-warning btn-xs income-bk" data-id="${b.id}" title="ส่งมอบแล้วแต่ยังไม่กรอกรายได้">💰 กรอกรายได้</button>` : ''}
        <button class="btn btn-ghost btn-xs edit-bk" data-id="${b.id}" title="แก้ไข">✏️</button>
        <button class="btn btn-ghost btn-xs print-bk" data-id="${b.id}" title="พิมพ์ใบจอง">🖨</button>
        <button class="btn btn-ghost btn-xs copy-bk" data-id="${b.id}" title="คัดลอกสรุป">📋</button>
        <button class="btn btn-ghost btn-xs del-bk" data-id="${b.id}" title="ลบ">🗑️</button>
      </td>
    </tr>`
  }

  // เปลี่ยนสถานะแล้ว → เสนอข้อความแจ้งลูกค้าทาง LINE (แก้ได้ คัดลอกไปส่งเอง ไม่ส่งอัตโนมัติ)
  function offerCustomerNotice(b, status) {
    // (v1.0.2551) แนบลิงก์ติดตามรถไปด้วย — ลูกค้าเปิดดูขั้นต่อไปเองได้ (บันทึกรหัสเมื่อกดคัดลอก/ส่ง)
    const tok = status !== 'ส่งมอบแล้ว' ? (b.shareToken || newShareToken()) : ''
    const base = customerStatusMessage(b, status)
    if (!base) return
    const msg = tok ? `${base}\n📦 ติดตามความคืบหน้ารถได้ตลอด: ${bookingTrackUrl(tok)}` : base
    const keepTok = () => { if (tok && !b.shareToken) { b.shareToken = tok; updateDocData('bookings', b.id, { shareToken: tok, shareAt: new Date().toISOString() }).catch(() => {}) } }
    const { el, close } = openModal({
      title: '💬 แจ้งลูกค้าทาง LINE ไหม?', size: 'sm',
      body: `<div style="font-size:0.76rem;color:var(--text-muted);margin-bottom:6px">ลูกค้าจะได้ไม่ต้องโทรถามว่ารถถึงไหนแล้ว · แก้ข้อความได้ก่อนคัดลอก</div>
        ${b.lineUserId ? `<div style="font-size:0.74rem;margin-bottom:6px">${escHtml(lineLinkState(b).label)} — ถ้าเปิด "แจ้งสถานะรถทาง LINE อัตโนมัติ" ไว้ ระบบส่งให้เองภายใน 10 นาที</div>` : ''}
        <textarea class="input" id="bk-notice" data-no-mic rows="5" style="width:100%;font-size:16px">${escHtml(msg)}</textarea>`,
      footer: `<button class="btn btn-secondary" id="bk-notice-skip">ไม่ต้อง</button><button class="btn btn-${canPushLine(b) ? 'secondary' : 'primary'}" id="bk-notice-copy">📋 คัดลอกไปส่ง</button>${lineSendBtnHtml(b, 'bk-notice-line').replace('btn-xs', '')}`,
    })
    el.querySelector('#bk-notice-skip').addEventListener('click', close)
    el.querySelector('#bk-notice-copy').addEventListener('click', async () => {
      if (await copyText(el.querySelector('#bk-notice').value, '📋 คัดลอกแล้ว วางในแชท LINE ของลูกค้าได้เลย', 'คัดลอกไม่สำเร็จ — กดค้างที่ข้อความแล้วคัดลอกเอง')) { keepTok(); close() }
    })
    // (v1.0.1365) ใบจองผูก LINE แล้ว = ส่งเข้า LINE ให้เลย + จดว่าแจ้งสถานะนี้แล้ว (ระบบแจ้งอัตโนมัติจะไม่ส่งซ้ำ)
    el.querySelector('#bk-notice-line')?.addEventListener('click', async e => {
      const btn = e.currentTarget
      btn.disabled = true
      try { await pushLineToCustomer(b, el.querySelector('#bk-notice').value) } catch (err) { btn.disabled = false; showToast('❌ ส่ง LINE ไม่สำเร็จ: ' + (err?.message || err), 'error'); return }
      keepTok()
      close()
      showToast(`💚 ส่งเข้า LINE ของ ${b.custName || 'ลูกค้า'} แล้ว`, 'success')
      updateDocData('bookings', b.id, { statusLineSent: status, statusLineSentAt: new Date().toISOString() }).catch(() => {})
    })
  }

  // ── Quick status-change popover ──────────────────────────────────────────
  function openQuickStatus(bookingId, evt) {
    evt.stopPropagation()
    document.getElementById('bk-qk-pop')?.remove()
    const b = bookings.find(x => x.id === bookingId)
    if (!b) return
    const rect = evt.currentTarget.getBoundingClientRect()
    const pop = document.createElement('div')
    pop.id = 'bk-qk-pop'
    pop.style.cssText = 'position:fixed;z-index:9999;background:var(--surface);border:1px solid var(--border);border-radius:12px;box-shadow:0 8px 32px rgba(0,0,0,.4);padding:6px;min-width:190px'
    let top = rect.bottom + 6
    if (top + 340 > window.innerHeight) top = Math.max(8, rect.top - 340)
    pop.style.top = top + 'px'
    pop.style.left = Math.min(rect.left, window.innerWidth - 200) + 'px'
    pop.innerHTML = '<div style="font-size:0.62rem;font-weight:700;color:var(--text-muted);padding:4px 8px 6px;letter-spacing:.5px;text-transform:uppercase">เปลี่ยนสถานะ</div>' +
      getBookingStatus().map(s => {
        const isCur = s === b.status
        const c = STATUS_COLORS[s] || '#6b7280'
        return `<div class="bk-qk-opt" data-s="${escHtml(s)}" style="padding:8px 10px;border-radius:8px;cursor:pointer;font-size:0.8rem;display:flex;align-items:center;gap:8px;${isCur ? 'background:var(--surface-2);font-weight:700' : ''}">
          <span style="width:8px;height:8px;border-radius:50%;background:${c};flex-shrink:0"></span>${escHtml(s)}${isCur ? '<span style="margin-left:auto;opacity:.6;font-size:0.7rem">✓</span>' : ''}
        </div>`
      }).join('')
    document.body.appendChild(pop)
    // เดิมกดตัวเลือกในป็อปอัพจะ pop.remove() ตรงๆ โดยไม่เคย removeEventListener('click', onDocClick) เลย
    // ทำให้ listener บน document ค้างอยู่ (จะหลุดออกเองก็ต่อเมื่อมีคนคลิกที่อื่นอีกครั้ง) แก้ให้มีจุดปิดเดียว
    // ที่เคลียร์ทั้งป็อปอัพและ listener พร้อมกันเสมอไม่ว่าจะปิดจากทางไหน
    function closePop() { pop.remove(); document.removeEventListener('click', onDocClick) }
    function onDocClick(e) { if (!pop.contains(e.target)) closePop() }
    pop.querySelectorAll('.bk-qk-opt').forEach(opt => opt.addEventListener('click', async () => {
      closePop()
      await applyStatusChange(b, opt.dataset.s)
    }))
    setTimeout(() => { document.addEventListener('click', onDocClick) }, 30)
  }

  // เปลี่ยนสถานะ 1 ใบ (ใช้ทั้งป็อปอัพสถานะและตารางแบบ Sheet) — เติมวันที่ อัปเดตลูกค้า/สต็อก/นัดหลังการขายให้ครบ
  // เลขบัตรเก็บแยกที่ booking_national_ids — ไม่ throw (ใบจองบันทึกไปแล้ว) แต่บอกเมื่อไม่เข้า
  async function saveNid(bookingId, nid, companyId) {
    try { await setDocData('booking_national_ids', bookingId, { nid, companyId: companyId || myEffectiveCompanyId() }); return true }
    catch { showToast('⚠️ ใบจองบันทึกแล้ว แต่เลขบัตรประชาชนยังไม่เข้า — เปิดใบจองแล้วกรอกเลขบัตรอีกครั้ง', 'warning'); return false }
  }

  async function applyStatusChange(b, newStatus, { quiet = false, extra = {} } = {}) {
    if (!b || newStatus === b.status) return
    if (newStatus === 'ถอนจอง') { if (!quiet) openWithdrawModal(b); return }
    if (quiet) {
      // ใช้ตอนวางหลายช่อง: บันทึกครบเหมือนเดิม แต่ไม่เด้งถามรายได้/แจ้งลูกค้าทีละใบ (error ส่งต่อให้คนเรียกนับ)
      const undo = isUndoDelivery(b.status, newStatus)
      const datePatch = { ...statusDatePatch(b, newStatus, todayBangkok()), ...reopenPatch(b, newStatus), ...(undo ? undoDeliveryPatch(b) : {}) }
      await updateDocData('bookings', b.id, { status: newStatus, ...datePatch, updatedAt: new Date().toISOString() })
      b.status = newStatus
      Object.assign(b, datePatch)
      if (newStatus === 'ส่งมอบแล้ว') { await maybeMarkCustomerDelivered(b); await scheduleAfterSales(b) }
      if (undo) await undoDelivery(b, newStatus)
      await syncStockForBookings([b], undefined, bookings)
      return
    }
    try {
      const undo = isUndoDelivery(b.status, newStatus)
      const datePatch = { ...statusDatePatch(b, newStatus, todayBangkok()), ...reopenPatch(b, newStatus), ...(undo ? undoDeliveryPatch(b) : {}), ...extra }
      await updateDocData('bookings', b.id, { status: newStatus, ...datePatch, updatedAt: new Date().toISOString() })
      b.status = newStatus
      Object.assign(b, datePatch)
      if (newStatus === 'ส่งมอบแล้ว') { await maybeMarkCustomerDelivered(b); await scheduleAfterSales(b) }
      const undone = undo ? await undoDelivery(b, newStatus) : 0
      await syncStockForBookings([b], undefined, bookings)
      showToast(`✅ อัปเดตเป็น "${newStatus}" แล้ว${undone ? ` · เอานัดหลังการขาย ${undone} นัดออกให้` : ''}`, 'success')
      render()
      // ส่งมอบ/ตัดตัวเลขแล้วแต่ยังไม่มีรายได้ → ถามมาร์จิ้น/ค่าคอมเลยตอนนี้ (ข้ามได้)
      if (needsIncome(b) && await askDeliveryIncome(b, { title: '🎉 ส่งมอบแล้ว — กรอกรายได้คันนี้' })) render()
      offerCustomerNotice(b, newStatus)
    } catch { showToast('อัปเดตไม่สำเร็จ', 'error'); render() }
  }

  // ── ตารางแบบ Sheet ───────────────────────────────────────────────────────
  function renderSheet(wrap, filtered) {
    renderSheetGrid(wrap, {
      instance: gridInstance,
      rows: filtered,
      draft: sheetDraft,
      get focusDraft() { return sheetDraft?.__focus },
      set focusDraft(v) { if (sheetDraft) sheetDraft.__focus = v },
      canViewNid,
      statusColors: STATUS_COLORS,
      options: {
        status: getBookingStatus(), colors: getColors(), sources: getLeadSources(), sales: getSalesStaff(),
        finance: getFinanceCompanies(), campaigns: getCampaigns(), finStatus: getFinanceStatus(),
      },
      sort: sheetSort,
      hideEmpty: sheetHideEmpty,
      onSort: f => {
        sheetSort = sheetSort.f !== f ? { f, dir: 1 } : sheetSort.dir > 0 ? { f, dir: -1 } : { f: '', dir: 1 }
        render()
      },
      onToggleEmpty: () => { sheetHideEmpty = !sheetHideEmpty; render() },
      onAddRow: () => {
        if (!sheetDraft) sheetDraft = { __draft: true, bookingNo: newBookingNo(undefined, undefined, bookings.map(b => b.bookingNo)), status: 'ยอดจองคงค้าง', bookingDate: todayBangkok(), salesName: myDisplayName || '' }
        sheetDraft.__focus = true
        render()
      },
      onOpen: b => openDetail(b),
      onCancelDraft: () => { sheetDraft = null; render() },
      onStatus: (b, s) => applyStatusChange(b, s),
      onSave: saveSheetCell,
      onPasteMany: pasteSheetCells,
      onCreate: createFromSheet,
    })
  }

  async function saveSheetCell(b, col, value) {
    if (col.f === 'nid') {
      await setDocData('booking_national_ids', b.id, { nid: value, companyId: b.companyId || myEffectiveCompanyId() })
      b.nid = value; nidMap[b.id] = value
      return {}
    }
    const patch = patchForCell(b, col, value), oldVin = b.vin || ''
    await updateDocData('bookings', b.id, { ...patch, updatedAt: new Date().toISOString() })
    Object.assign(b, patch)
    if (['vin', 'model', 'colorOut'].includes(col.f)) syncStockForBookings([b], undefined, bookings).catch(() => {})
    if (col.f === 'vin') {
      const clash = vinOwner(b.vin, bookings, b.id)
      if (clash) showToast(`⚠️ เลขถังนี้อยู่ในใบจอง ${clash.bookingNo || '-'} ของ ${clash.custName || '-'} ด้วย — ตรวจอีกครั้ง`, 'warning')
      releaseSwappedVin(oldVin, b.vin, bookings, b.id)
    }
    return patch
  }

  // วางหลายช่องจาก Sheet: ถามยืนยันครั้งเดียว แล้วบันทึกทีละช่อง (สถานะใช้ขั้นตอนเดียวกับการเปลี่ยนสถานะปกติ)
  async function pasteSheetCells(changes, badCount, lineCount) {
    if (!changes.length) { showToast(badCount ? `ข้อมูลที่วาง ${badCount} ช่องไม่ใช่ตัวเลข/วันที่ — ไม่ได้บันทึก` : 'ข้อมูลที่วางตรงกับของเดิมอยู่แล้ว', 'info'); return }
    const rowsTouched = new Set(changes.map(c => c.b.id)).size
    const withdraw = changes.filter(c => c.col.f === 'status' && c.value === 'ถอนจอง')
    const ok = await confirmDialog({
      title: '📋 วางข้อมูลจาก Sheet',
      message: `จะแก้ ${changes.length} ช่อง ใน ${rowsTouched} แถว (วางมา ${lineCount} บรรทัด)` +
        (badCount ? `<br>ข้าม ${badCount} ช่องที่ไม่ใช่ตัวเลข/วันที่` : '') +
        (withdraw.length ? `<br>สถานะ "ถอนจอง" ${withdraw.length} แถว ต้องทำทีละใบผ่านป็อปอัพถอนจอง — จะข้ามไว้ก่อน` : ''),
      confirmText: 'วางเลย',
    })
    if (!ok) return
    let saved = 0, failed = 0
    for (const ch of changes) {
      if (ch.col.f === 'status' && ch.value === 'ถอนจอง') continue
      try {
        if (ch.col.f === 'status') await applyStatusChange(ch.b, ch.value, { quiet: true })
        else await saveSheetCell(ch.b, ch.col, ch.value)
        saved++
      } catch { failed++ }
    }
    showToast(`✅ วางแล้ว ${saved} ช่อง${failed ? ` · ไม่สำเร็จ ${failed}` : ''}`, failed ? 'warning' : 'success')
    render()
  }

  async function createFromSheet(draft) {
    const { __draft, __focus, nid, ...fields } = draft
    const data = {
      companyId: myEffectiveCompanyId(), customerId: null, rightsOnly: true, brand: '', variant: '', province: '',
      price: 0, cost: 0, bookingDeposit: 0, down: 0, financeAmount: 0, installments: 0, interestRate: 0, monthly: 0,
      margin: 0, budgetUsed: 0, com70: 0, comFinance: 0, marginLeft: 0, totalIncome: 0, notes: '',
      ...fields,
      createdAt: new Date().toISOString(),
    }
    try {
      const id = await createDoc('bookings', data)
      if (canViewNid && nid) await saveNid(id, nid, data.companyId)
      if (!bookings.some(x => x.id === id)) bookings.unshift({ ...data, id, nid: nid || '' })
      sheetDraft = null
      showToast(`✅ เพิ่มใบจอง ${data.bookingNo} แล้ว — กรอกช่องอื่นต่อในแถวเดียวกันได้เลย`, 'success')
      render()
    } catch (err) {
      showToast('เพิ่มแถวไม่สำเร็จ — ' + (err?.message || 'ลองใหม่อีกครั้ง'), 'error')
      throw err
    }
  }

  function copySummary(b) {
    if (!b) return
    const lines = [
      `📋 สรุปการจอง #${b.bookingNo}`,
      `👤 ลูกค้า: ${b.custName || '—'}`,
      `🚗 รุ่น: ${carLabel(detectBrand(b.brand, b.model), b.model) || '—'}`,
      `💼 เซลส์: ${b.salesName || '—'}`,
      `📅 วันที่จอง: ${formatDate(b.bookingDate) || '—'}`,
      `📦 กำหนดส่ง: ${formatDate(b.deliveryDate) || '—'}`,
      `💰 ราคา: ${b.price ? formatCurrency(b.price) : '—'}`,
      `📊 สถานะ: ${b.status || '—'}`,
      b.notes ? `📝 หมายเหตุ: ${b.notes}` : '',
    ].filter(Boolean).join('\n')
    navigator.clipboard?.writeText(lines).then(() => showToast('📋 คัดลอกสรุปการจองแล้ว!', 'success')).catch(() => showToast('คัดลอกไม่สำเร็จ', 'error'))
  }

  // ── แจ้งเตือนข้ามฝ่าย (การเงิน/เซลส์) ────────────────────────────────────
  async function notifyDept(title, body, link) {
    try {
      // (v1.0.1006) ถึงฝ่ายการเงินทุกคนจริงๆ (เดิมเห็นแค่เจ้าของ/แอดมิน)
      await notifyTeam({ type: 'finance', title, body, link, roles: ['finance'] })
    } catch { /* แจ้งเตือนพลาดได้ ไม่กระทบข้อมูลหลักที่บันทึกไปแล้ว */ }
  }

  // ── ถอนจอง: บันทึกวันที่ เหตุผล และเปิดเรื่องคืนเงินจองให้การเงิน ─────────
  function openWithdrawModal(b) {
    if (!b) return
    const downAmt = paidTotal(b)
    const hasMoney = downAmt > 0 && !b.rightsOnly
    // เดิม new Date().toISOString().slice(0,10) คืนวันที่ตาม UTC เสมอ — แก้ให้ยึดวันที่ไทยจริงจาก todayBangkok()
    const today = todayBangkok()
    // (v1.0.1502) หมวดเหตุผล 1 หมวด + ยี่ห้อคู่แข่ง / เลขใบจองใหม่ + ยอดหักค่าดำเนินการ → ยอดคืนสุทธิ + ผู้ถอนจอง
    // (v1.0.2777) มาจากใบถอนจองที่ AI อ่าน → เติมวันที่ เหตุผล คู่แข่ง ยอดหัก
    let wp = null
    try { const x = JSON.parse(sessionStorage.getItem(WITHDRAW_PREFILL_KEY) || 'null'); sessionStorage.removeItem(WITHDRAW_PREFILL_KEY); if (x?.id === b.id) wp = x } catch {}
    const catNow = b.cancelCategory || wp?.category || (b.cancelReason ? classifyLostReason(b.cancelReason) : '')
    const { el, close } = openModal({
      title: '❌ ถอนจอง ' + escHtml(b.bookingNo),
      size: 'sm',
      body: `
        <div class="input-group"><label class="input-label">วันที่ถอนจอง *</label>
          <input class="input" type="date" id="wd-date" value="${escHtml(b.cancelDate || wp?.date || today)}">
        </div>
        <div class="input-group"><label class="input-label">หมวดเหตุผล *</label>
          <select class="input" id="wd-cat"><option value="">— เลือก —</option>${WITHDRAW_CATEGORIES.map(([v, l]) => `<option value="${v}"${v === catNow ? ' selected' : ''}>${l}</option>`).join('')}</select>
        </div>
        <div class="input-group" id="wd-comp-g" style="display:none"><label class="input-label">ไปซื้อยี่ห้อ/รุ่นอะไร</label>
          <input class="input" id="wd-comp" value="${escHtml(b.cancelCompetitor || wp?.competitor || '')}" placeholder="เช่น BYD ATTO 3">
        </div>
        <div class="input-group" id="wd-new-g" style="display:none"><label class="input-label">เลขใบจองใหม่</label>
          <input class="input" id="wd-new" value="${escHtml(b.newBookingNo || openBookingOf(b, bookings, b.id)?.bookingNo || '')}" placeholder="เลขใบจองที่ย้ายไป (ยังไม่มีเว้นไว้ได้)">
          ${hasMoney ? `<label style="display:flex;align-items:center;gap:8px;font-size:0.82rem;margin-top:8px;cursor:pointer"><input type="checkbox" id="wd-carry" checked> 💰 ย้ายเงินที่จ่ายไว้ไปใบใหม่ (ไม่คืนเงิน)</label>` : ''}
        </div>
        <div class="input-group"><label class="input-label">รายละเอียดเหตุผล *</label>
          ${reasonChipsHtml('wd-chip')}
          <textarea class="input" id="wd-reason" rows="3" placeholder="เลือกเหตุผลด้านบน แล้วพิมพ์รายละเอียดต่อได้">${escHtml(b.cancelReason || wp?.reason || '')}</textarea>
        </div>
        ${hasMoney ? `
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:8px;margin-bottom:8px" id="wd-money">
            <div class="input-group" style="margin:0"><label class="input-label">${downAmt > depositAmt(b) ? 'เงินที่ชำระไว้ทั้งหมด' : 'เงินจองที่ชำระไว้'}</label>
              <input class="input" type="number" id="wd-dep" value="${__escA(downAmt)}" min="0">
            </div>
            <div class="input-group" style="margin:0"><label class="input-label">หักค่าดำเนินการ</label>
              <input class="input" type="number" id="wd-deduct" value="${__escA(Number(b.refundDeduct) || wp?.deduct || 0)}" min="0">
            </div>
          </div>
          ${paidSlipsText(b) ? `<div style="font-size:0.72rem;color:var(--text-muted);margin:0 0 6px">การเงินยืนยัน: ${paidSlipsText(b)}</div>` : ''}
          <div id="wd-net" style="font-size:0.8rem;font-weight:700;margin:-4px 0 8px"></div>
          <div id="wd-pay" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:8px;margin-bottom:8px">
            <div class="input-group" style="margin:0"><label class="input-label">ธนาคารที่จะรับเงินคืน</label><input class="input" id="wd-bank" list="wd-banks" autocomplete="off" value="${escHtml(b.refundBank || '')}" placeholder="ใส่ทีหลังได้"><datalist id="wd-banks">${BANKS.map(x => `<option value="${escHtml(x)}">`).join('')}</datalist></div>
            <div class="input-group" style="margin:0"><label class="input-label">เลขบัญชีหรือพร้อมเพย์</label><input class="input" id="wd-acc" inputmode="numeric" value="${escHtml(b.refundAccNo || '')}"></div>
            <div class="input-group" style="margin:0"><label class="input-label">ชื่อบัญชี</label><input class="input" id="wd-accname" value="${escHtml(b.refundAccName || b.custName || '')}"></div>
          </div>
          <div id="wd-refund-note" style="font-size:0.74rem;color:var(--warning);background:var(--surface-2);padding:8px 10px;border-radius:8px">
            💸 ระบบจะเปิดเรื่อง "รอคืนเงิน" และแจ้งฝ่ายการเงินอัตโนมัติ — ติดตามสถานะได้จนการเงินโอนคืนลูกค้าแล้ว
          </div>` : `
          <div style="font-size:0.74rem;color:var(--text-muted);background:var(--surface-2);padding:8px 10px;border-radius:8px">
            ${b.rightsOnly ? '🎫 ใบจองนี้เป็นการจองสิทธิ์ (ไม่มีเงินจอง)' : 'ไม่มีเงินจองที่ชำระไว้'} — ไม่ต้องคืนเงิน
          </div>`}
        <label style="display:flex;align-items:center;gap:8px;font-size:0.85rem;margin-top:10px;cursor:pointer"><input type="checkbox" id="wd-print" ${wp ? '' : 'checked'}> 🖨 พิมพ์ใบคำขอยกเลิกการสั่งจองให้ลูกค้าเซ็นทันที</label>
      `,
      footer: '<button class="btn btn-secondary" id="wd-c">ยกเลิก</button><button class="btn btn-danger" id="wd-s">❌ ยืนยันถอนจอง</button>',
    })
    el.querySelector('#wd-c').addEventListener('click', close)
    const catEl = el.querySelector('#wd-cat'), reasonEl = el.querySelector('#wd-reason')
    const showExtra = () => {
      el.querySelector('#wd-comp-g').style.display = catEl.value === 'competitor' ? '' : 'none'
      el.querySelector('#wd-new-g').style.display = catEl.value === 'moved' ? '' : 'none'
      const c = carry()
      for (const id of ['#wd-net', '#wd-refund-note', '#wd-money', '#wd-pay']) { const x = el.querySelector(id); if (x) x.style.display = c ? 'none' : ['#wd-money', '#wd-pay'].includes(id) ? 'grid' : '' }
    }
    // (v1.0.2848) ย้ายไปใบใหม่ เงินตามไปด้วย — เดิมเปิดเรื่องคืนเงินทั้งที่ลูกค้าไม่ได้ขอคืน
    const carry = () => hasMoney && catEl.value === 'moved' && !!el.querySelector('#wd-carry')?.checked
    el.querySelector('#wd-carry')?.addEventListener('change', () => showExtra())
    catEl.addEventListener('change', showExtra); showExtra()
    bindReasonChips(el, 'wd-chip', reasonEl)
    // กดปุ่มเหตุผล/พิมพ์เหตุผล → เดาหมวดให้ถ้ายังไม่ได้เลือก (เปลี่ยนเองได้)
    const guess = () => { if (!catEl.value && reasonEl.value.trim()) { const k = classifyLostReason(reasonEl.value); catEl.value = WITHDRAW_CATEGORIES.some(([v]) => v === k) ? k : 'other'; showExtra() } }
    el.querySelectorAll('.wd-chip').forEach(c => c.addEventListener('click', guess))
    reasonEl.addEventListener('blur', guess)
    const net = () => {
      const o = el.querySelector('#wd-net'); if (!o) return
      const d = Number(el.querySelector('#wd-dep').value) || 0, x = Number(el.querySelector('#wd-deduct').value) || 0
      o.textContent = '💵 ยอดคืนสุทธิ ' + formatCurrency(Math.max(0, d - Math.min(d, x)))
    }
    el.querySelectorAll('#wd-dep,#wd-deduct').forEach(i => i.addEventListener('input', net)); net()
    el.querySelector('#wd-s').addEventListener('click', async () => {
      const reason = reasonEl.value.trim().replace(/\s*[-–—:]$/, '').trim()
      if (!catEl.value) { showToast('⚠️ กรุณาเลือกหมวดเหตุผล', 'warning'); return }
      if (!reason) { showToast('⚠️ กรุณาระบุรายละเอียดเหตุผลที่ถอนจอง', 'warning'); return }
      const wv = id => el.querySelector(id)?.value.trim() || '', pay = { refundBank: wv('#wd-bank'), refundAccNo: wv('#wd-acc'), refundAccName: wv('#wd-accname') }
      const bad = hasMoney && !carry() ? payBad(pay) : ''
      if (bad) { showToast('⚠️ ' + bad, 'warning'); return }
      const patch = withdrawPatch({
        cancelDate: el.querySelector('#wd-date').value || today, reason, category: catEl.value,
        competitor: el.querySelector('#wd-comp').value, newBookingNo: el.querySelector('#wd-new').value,
        deposit: hasMoney ? el.querySelector('#wd-dep').value : 0, deduct: hasMoney ? el.querySelector('#wd-deduct').value : 0,
        hasMoney: hasMoney && !carry(), by: myName(),
      })
      if (carry()) patch.moveMoney = true
      if (patch.refundAmount > 0 && pay.refundAccNo) Object.assign(patch, pay)
      const refundAmount = patch.refundAmount
      const btn = el.querySelector('#wd-s'); btn.disabled = true
      const undo = isUndoDelivery(b.status, 'ถอนจอง')
      if (undo) Object.assign(patch, undoDeliveryPatch(b))
      try {
        await updateDocData('bookings', b.id, patch)
        if (undo) await undoDelivery(b, 'ถอนจอง')
        Object.assign(b, patch)
        await syncStockForBookings([b], undefined, bookings)
        const wb = await afterWithdraw(b, reason)
        let movedTo = null
        if (patch.moveMoney) {
          const nb = openBookingsOf(b, bookings, b.id).find(x => movedInto([b], x).length)
          if (nb) { try { await moveMoney(b, nb); movedTo = nb } catch { showToast('ย้ายเงินไปใบใหม่ไม่สำเร็จ ลองใหม่อีกครั้ง', 'error') } }
          await notifyDept('💰 ย้ายเงินจองไปใบใหม่ (ไม่ต้องคืนลูกค้า)', `${b.custName || ''} จากใบ ${b.bookingNo} ${movedTo ? `ไปใบ ${movedTo.bookingNo}` : '— ใบใหม่ยังไม่เข้าแอป พอเข้ามาจะย้ายให้เอง'}`, '/crm/bookings')
        }
        if (refundAmount > 0) {
          await notifyDept('💸 ถอนจอง — รอคืนเงินจองลูกค้า',
            `${b.custName || b.bookingNo} ถอนจอง ${b.bookingNo} · ยอดคืน ${formatCurrency(refundAmount)}${patch.refundDeduct ? ` (หัก ${formatCurrency(patch.refundDeduct)})` : ''} · เหตุผล: ${reason}`,
            '/finance/refund')
        }
        const wantPrint = el.querySelector('#wd-print')?.checked
        close()
        if (wantPrint) printWithdrawForm(b, { reason, date: patch.cancelDate })
        showToast(`${refundAmount > 0 ? '❌ ถอนจองแล้ว — เปิดเรื่องคืนเงินให้ฝ่ายการเงินแล้ว' : movedTo ? `❌ ถอนจองแล้ว · 💰 ย้ายเงินไปใบ ${movedTo.bookingNo} แล้ว` : '❌ ถอนจองแล้ว'}${wb.followup ? ' · นัดเซลส์โทรกลับใน 3 วัน' : ''}`, 'success')
        render()
      } catch { btn.disabled = false; showToast('บันทึกไม่สำเร็จ', 'error') }
    })
  }

  // ── modal กรอกเหตุผล + ยอดหักก่อนพิมพ์ใบถอนจอง ────────────────────────────
  function openCancelPrintModal(b) {
    if (!b) return
    const downAmt = (Number(b.refundAmount) || 0) + (Number(b.refundDeduct) || 0) || paidTotal(b)
    const { el, close } = openModal({
      title: '🖨 พิมพ์ใบถอนจอง ' + escHtml(b.bookingNo),
      size: 'sm',
      body: `
        <div class="input-group"><label class="input-label">เหตุผลในการถอนจอง</label>
          <textarea class="input" id="cp-reason" rows="3" placeholder="ระบุเหตุผลที่ลูกค้าขอถอนจอง...">${escHtml(b.cancelReason || b.notes || '')}</textarea>
        </div>
        <div class="input-group"><label class="input-label">หักค่าดำเนินการ (บาท)</label>
          <input class="input" type="number" id="cp-deduct" value="${__escA(Number(b.refundDeduct) || 0)}" min="0">
        </div>
        <div style="font-size:0.76rem;color:var(--text-muted);background:var(--surface-2);padding:8px 10px;border-radius:8px">
          เงินจอง/ดาวน์ที่ชำระไว้ <b>${formatCurrency(downAmt)}</b> บาท — ยอดคืนสุทธิจะคำนวณจากค่าที่หักด้านบน
        </div>
      `,
      footer: '<button class="btn btn-secondary" id="cp-c">ยกเลิก</button><button class="btn btn-primary" id="cp-p">🖨 พิมพ์เอกสาร</button>',
    })
    el.querySelector('#cp-c').addEventListener('click', close)
    el.querySelector('#cp-p').addEventListener('click', async () => {
      const reason = el.querySelector('#cp-reason').value.trim()
      const deduct = Number(el.querySelector('#cp-deduct').value) || 0
      // (v1.0.1502) เก็บยอดหักไว้ด้วย ยอดรอคืนบนหน้าการเงินจะตรงกับใบที่พิมพ์
      const fix = {}
      if (reason && reason !== b.cancelReason) fix.cancelReason = reason
      if (deduct !== (Number(b.refundDeduct) || 0) && b.status === 'ถอนจอง' && b.refundStatus !== 'คืนเงินแล้ว') {
        fix.refundDeduct = Math.min(downAmt, deduct); fix.refundAmount = Math.max(0, downAmt - fix.refundDeduct)
      }
      if (Object.keys(fix).length) { try { await updateDocData('bookings', b.id, fix); Object.assign(b, fix) } catch {} }
      close()
      printWithdrawForm(b, { reason })
    })
  }

  // ── EOD summary (สรุปยอดประจำวัน) ────────────────────────────────────────
  function openEodSummary() {
    // เดิม new Date().toISOString().slice(0,10) คืนวันที่ตาม UTC เสมอ — แก้ให้ยึดวันที่ไทยจริงจาก todayBangkok()
    const todayStr = todayBangkok()
    const dateStr = fmtDMY(todayStr)
    const newToday = bookings.filter(b => (b.bookingDate || '') === todayStr)
    // นิยามเดียวกับรายงาน 18:00 / หน้ารายได้: สถานะส่งมอบแล้วหรือตัดตัวเลขแล้ว นับตามวันตัดตัวเลข (หรือวันส่งมอบจริง)
    const dlvDate = b => DELIVERED_STATUSES.includes(b.status) ? (b.cutDate || b.actualDeliveryDate || '').slice(0, 10) : ''
    const delToday = bookings.filter(b => dlvDate(b) === todayStr)
    const active = bookings.filter(b => !TERMINAL_STATUSES.includes(b.status))
    const bySt = {}
    active.forEach(b => { bySt[b.status] = (bySt[b.status] || 0) + 1 })
    const curMonth = todayStr.slice(0, 7)
    const monthBks = bookings.filter(b => (b.bookingDate || '').slice(0, 7) === curMonth)
    const monthDel = bookings.filter(b => dlvDate(b).slice(0, 7) === curMonth)
    const urgent = bookings.filter(isUrgent)
    const lines = []
    lines.push('📊 สรุปยอดประจำวัน')
    lines.push('📅 ' + dateStr)
    lines.push('───────────────────')
    if (delToday.length) {
      lines.push(`✅ ส่งมอบวันนี้: ${delToday.length} คัน`)
      delToday.forEach(b => lines.push(`   • ${b.custName || b.bookingNo} — ${b.model || '—'} (${b.salesName || '—'})`))
      lines.push('')
    }
    if (newToday.length) {
      lines.push(`📝 จองใหม่วันนี้: ${newToday.length} คัน`)
      newToday.forEach(b => lines.push(`   • ${b.custName || b.bookingNo} — ${b.model || '—'} (${b.salesName || '—'})`))
      lines.push('')
    }
    lines.push(`📌 รายการ Active: ${active.length} คัน`)
    ACTIVE_PIPELINE.concat(['ตัดตัวเลขรอส่งมอบ']).forEach(s => { if (bySt[s]) lines.push(`   • ${s}: ${bySt[s]} คัน`) })
    lines.push('')
    if (urgent.length) {
      lines.push(`🔥 ด่วน ≤3 วัน: ${urgent.length} คัน`)
      urgent.forEach(b => {
        const diff = dayDiff(b.deliveryDate)
        const lbl = diff < 0 ? `เลย ${Math.abs(diff)}วัน` : diff === 0 ? 'วันนี้!' : `อีก ${diff} วัน`
        lines.push(`   🚨 ${b.custName || b.bookingNo} — ${b.model || ''} (${lbl})`)
      })
      lines.push('')
    }
    lines.push(`📦 เดือนนี้: จอง ${monthBks.length} · ส่งมอบ ${monthDel.length} คัน`)
    lines.push('───────────────────')
    lines.push('💙 LAMOM ONE')
    const msg = lines.join('\n')

    const { el } = openModal({
      title: '📊 สรุปยอดประจำวัน', size: 'sm',
      body: `<pre style="white-space:pre-wrap;font-family:inherit;font-size:0.78rem;background:var(--surface-2);padding:12px;border-radius:8px;line-height:1.6;margin:0">${escHtml(msg)}</pre>`,
      footer: '<button class="btn btn-secondary" id="eod-close">ปิด</button><button class="btn btn-primary" id="eod-copy">📋 คัดลอก</button>',
    })
    el.querySelector('#eod-close').addEventListener('click', () => el.remove())
    el.querySelector('#eod-copy').addEventListener('click', () => {
      navigator.clipboard?.writeText(msg).then(() => showToast('📋 คัดลอกสรุปแล้ว!', 'success')).catch(() => showToast('คัดลอกไม่สำเร็จ', 'error'))
    })
  }

  // ── Booking Wizard (4 ขั้นตอน) ────────────────────────────────────────────
  // pre = ค่าที่เติมไว้ให้ (เช่นจากใบเสนอราคา utils/quoteToBooking.js) — sale/quotationId/colorOut บันทึกตามไปด้วย
  function openWizard(pre = null) {
    let step = 1
    const w = { custName: '', phone: '', salesName: '', brand: '', model: '', variant: '', price: 0, discount: 0, accessories: 0, bookingDeposit: 0, down: 0, installments: 60, interestRate: '', customerId: null, ...(pre || {}) }
    if (w.fromPaper) { step = paperStartStep(w); w.salesAsk = !w.salesName }
    else if (w.quotationId && w.salesName) step = paperStartStep(w) // (v1.0.2775) จองจากใบเสนอที่ข้อมูลครบ → ไปขั้นที่ยังขาดเลย (ปกติคือเงินจอง)
    // เลขที่จากใบจองกระดาษ (ถ้ายังไม่มีใครใช้) — ตรงกับ Google Sheet ตอนซิงก์
    const bkNo = (w.bookingNo && !bookings.some(b => !b.deleted && String(b.bookingNo || '').trim() === w.bookingNo) && w.bookingNo) || newBookingNo(undefined, undefined, bookings.map(b => b.bookingNo))
    const stepLabels = ['ข้อมูลลูกค้า', 'ราคา & รุ่น', 'ไฟแนนซ์', 'ยืนยัน']
    // (v1.0.915) พิมพ์เบอร์ที่ตรงกับลูกค้าในระบบ → เชื่อมลูกค้าเดิมให้เอง (ไม่ต้องกด 🔍 ค้นหา และสถานะลูกค้าเปลี่ยนเป็น "จองแล้ว" อัตโนมัติ)
    let wzCustomers = null
    const wzCustReady = listDocs('customers', companyScopeFilters(), 'createdAt', 'desc', 1000).then(rows => (wzCustomers = rows.filter(c => !c.deleted))).catch(() => (wzCustomers = []))
    // (v1.0.2759) ลูกค้าคนนี้มีใบเสนอราคาค้างอยู่ → เติมรุ่น/ราคา/ส่วนลด/ของแถม/ไฟแนนซ์จากใบล่าสุดให้เอง (เอาออกได้ปุ่มเดียว)
    let wzQuotes = [], quoteTools = null, quoteSkip = false, quoteTag = null
    if (!w.quotationId) Promise.all([listDocs('quotations', companyScopeFilters(), 'createdAt', 'desc', 500), import('../../utils/quoteToBooking.js'), import('../../data/vehicleDatabase.js'), import('../../utils/quoteQuestions.js')])
      .then(([rows, m1, vdb, m2]) => { wzQuotes = rows; quoteTools = { ...m1, quoteValidThru: m2.quoteValidThru, vehicles: vdb.getVehicles() } }).catch(() => {})
    function fillFromQuote() {
      if (quoteSkip || !quoteTools || w.quotationId || w.model) return false
      const q = quoteTools.openQuoteFor(wzQuotes, w, todayBangkok())
      const f = q && quoteTools.quoteToWizard(q, quoteTools.vehicles)
      if (!f?.model) return false
      const { custName: _n, phone: _p, customerId: cid, salesName: _s, ...rest } = f
      Object.assign(w, rest, { customerId: w.customerId || cid || null })
      if (rateVal(rest.interestRate) !== null) rateAuto = false
      const till = quoteTools.quoteValidThru(q).date
      quoteTag = { text: q.createdDate ? 'วันที่ ' + formatDate(q.createdDate) : '', old: till && till < todayBangkok() ? formatDate(till) : '' }
      return true
    }
    function dropQuote() {
      quoteSkip = true; rateAuto = true
      Object.assign(w, { brand: '', model: '', variant: '', colorOut: '', price: 0, discount: 0, accessories: 0, down: 0, installments: 60, interestRate: '', cash: false, tradeIn: 0, quotationId: null, sale: null })
    }
    const phoneKey = p => String(p || '').replace(/\D/g, '')
    function autoLinkByPhone() {
      if (w.customerId || !wzCustomers) return null
      const k = phoneKey(w.phone)
      if (k.length < 9) return null
      const hits = wzCustomers.filter(c => phoneKey(c.phone) === k)
      if (hits.length !== 1) return null
      w.customerId = hits[0].id
      if (!w.custName) w.custName = `${hits[0].firstName || ''} ${hits[0].lastName || ''}`.trim()
      return hits[0]
    }

    function total() { return (Number(w.price) || 0) - (Number(w.discount) || 0) + (Number(w.accessories) || 0) - (Number(w.tradeIn) || 0) } // รถเทิร์นหักเหมือนในใบเสนอราคา ค่างวดจึงตรงกัน
    function monthly() {
      const t = total()
      if (w.cash || t <= w.down) return 0
      return flatPay(t - w.down, w.interestRate, w.installments)
    }
    // (v1.0.3274) ดอกเบี้ย: เรทจริงของร้าน/แคมเปญของรุ่นนี้เติมให้ · ไม่มี = เว้นว่าง · พิมพ์เอง/มาจากใบเสนอ = ไม่แตะ
    let shopRates = null, rateHint = ''
    const rateReady = loadShopRates().then(r => { shopRates = r }).catch(() => {})
    let rateAuto = rateVal(w.interestRate) === null
    function fitRate() {
      if (!shopRates || !rateAuto) return
      const t = total(), r = pickShopRate(shopRates, { car: carLabel(w.brand, w.model, w.variant), months: w.installments, downPct: t > 0 ? w.down / t * 100 : 0 })
      w.interestRate = r ? r.rate : ''; rateHint = r ? rateNoteText(r) : NO_RATE
    }

    function stepsHtml() {
      return `<div style="display:flex;margin-bottom:14px;border-radius:8px;overflow:hidden">${stepLabels.map((l, i) => {
        const done = i + 1 < step, active = i + 1 === step
        const bg = done ? 'var(--success)' : active ? 'var(--primary)' : 'var(--surface-2)'
        const tc = done || active ? '#fff' : 'var(--text-muted)'
        return `<div style="flex:1;text-align:center;padding:7px 4px;background:${bg};color:${tc};font-size:0.64rem;font-weight:700">${i + 1}. ${l}</div>`
      }).join('')}</div>`
    }

    function bodyHtml() {
      if (step === 1) {
        return `<div style="margin-bottom:8px"><button type="button" class="btn btn-secondary btn-sm" id="wz-idcard" title="ถ่ายรูปบัตรประชาชน AI กรอกชื่อ ที่อยู่ และเลขบัตรให้">📷 ถ่ายบัตรประชาชน ให้ AI กรอก</button>${idCardSummary(w.idc, canViewNid)}</div>
          <div class="input-group"><label class="input-label">ชื่อลูกค้า *</label><input class="input" id="wz-cust" value="${escHtml(w.custName)}" placeholder="ชื่อ-นามสกุล"></div>
          <div class="input-group"><label class="input-label">เบอร์โทร</label><input class="input" id="wz-phone" value="${escHtml(w.phone)}" placeholder="0XX-XXX-XXXX"></div>
          <div id="wz-sug" class="cp-box"></div>
          <div class="input-group"><label class="input-label">พนักงานขาย</label><select class="input" id="wz-sales">${salesOptionsHtml(getSalesStaff(), { current: w.salesName, me: myDisplayName, isSales: getState('user')?.role === 'sales' })}</select></div>
          <div class="input-group"><label class="input-label">ลูกค้าเดิม (ถ้ามี — ไม่บังคับ)</label>
            <div style="display:flex;gap:6px;align-items:center">
              <div style="flex:1;font-size:0.78rem;color:${w.customerId ? 'var(--success)' : 'var(--text-muted)'}">${w.customerId ? '🔗 เชื่อมกับลูกค้าในระบบแล้ว' : 'walk-in / ยังไม่เชื่อม'}</div>
              <button type="button" class="btn btn-secondary btn-xs" id="wz-pick-cust">🔍 ค้นหา</button>
              ${w.customerId ? `<button type="button" class="btn btn-ghost btn-xs" id="wz-unpick-cust">✕</button>` : ''}
            </div>
          </div>`
      }
      if (step === 2) {
        return `${quoteTag && w.quotationId ? `<div id="wz-fromquote" style="display:flex;flex-wrap:wrap;gap:6px;align-items:center;justify-content:space-between;background:var(--surface-2);border-radius:8px;padding:8px 10px;margin-bottom:10px;font-size:0.78rem"><span>📄 เติมจากใบเสนอราคา${quoteTag.text ? ' ' + escHtml(quoteTag.text) : ''} ให้แล้ว${quoteTag.old ? `<br><b style="color:var(--warning)">⚠️ ราคาในใบหมดอายุ ${escHtml(quoteTag.old)} ตรวจราคาก่อน</b>` : ''}</span><button type="button" class="btn btn-ghost btn-xs" id="wz-noquote">✕ ไม่ใช้</button></div>` : ''}<button type="button" class="btn btn-secondary btn-sm" id="wz-pick" style="margin-bottom:10px">🚘 เลือกรถจาก Catalog</button>
          <div style="font-size:0.8rem;margin-bottom:8px">${w.model ? `<b>${escHtml(carLabel(w.brand, w.model))}</b> ${escHtml(w.variant || '')}` : '<span style="color:var(--text-muted)">ยังไม่ได้เลือกรถ</span>'}</div>
          <div class="grid-2">
            <div class="input-group"><label class="input-label">ราคาขาย (บาท)</label><input class="input" type="number" id="wz-price" value="${__escA(w.price)}"></div>
            <div class="input-group"><label class="input-label">ส่วนลด (บาท)</label><input class="input" type="number" id="wz-disc" value="${__escA(w.discount)}"></div>
          </div>
          <div class="input-group"><label class="input-label">อุปกรณ์เสริม (บาท)</label><input class="input" type="number" id="wz-acc" value="${__escA(w.accessories)}"></div>
          <div style="background:var(--surface-2);border-radius:8px;padding:10px;margin-top:6px;font-size:0.8rem">ยอดสุทธิ: <b style="color:var(--accent)">${formatCurrency(total())}</b><div style="font-size:0.72rem;color:var(--text-muted);margin-top:4px">ค่าคอมเซลส์กรอกยอดจริงตอนส่งมอบ</div></div>`
      }
      if (step === 3) {
        const fin = w.cash ? ' style="display:none"' : ''
        return `<div class="grid-2">
            <div class="input-group"><label class="input-label">เงินจอง (บาท) *</label><input class="input" type="number" id="wz-deposit" value="${__escA(w.bookingDeposit || '')}"></div>
            <div class="input-group"${fin}><label class="input-label">เงินดาวน์ (บาท)</label><input class="input" type="number" id="wz-down" value="${__escA(w.down || '')}"></div>
          </div>
          <label style="display:flex;align-items:center;gap:8px;font-size:0.8rem;cursor:pointer;min-height:36px"><input type="checkbox" id="wz-cash" ${w.cash ? 'checked' : ''} style="accent-color:var(--accent);width:15px;height:15px"> 💵 ลูกค้าซื้อเงินสด (ไม่จัดไฟแนนซ์)</label>
          <div class="input-group"${fin}><label class="input-label">ระยะผ่อน</label><select class="input" id="wz-install">${[...new Set([12, 24, 36, 48, 60, 72, 84, Number(w.installments) || 60])].sort((a, b) => a - b).map(m => `<option value="${__escA(m)}" ${m === w.installments ? 'selected' : ''}>${m} เดือน</option>`).join('')}</select></div>
          <label style="display:flex;align-items:center;gap:8px;font-size:0.8rem;cursor:pointer;padding:2px 0"><input type="checkbox" id="wz-rights" ${w.rightsOnly ? 'checked' : ''} style="accent-color:var(--accent);width:15px;height:15px"> 🎫 จองสิทธิ์ — ยังไม่จ่ายเงินจอง (ไม่บังคับกรอกเงินจอง)</label>
          <span class="input-error" id="wz-deposit-e"></span>
          <div class="input-group"${fin}><label class="input-label">ดอกเบี้ย (%/ปี)</label><input class="input" type="number" step="0.01" id="wz-rate" placeholder="ตามที่ไฟแนนซ์แจ้ง" value="${__escA(w.interestRate)}"><small id="wz-rate-note" style="color:var(--text-muted);font-size:0.7rem">${escHtml(rateAuto ? rateHint : '')}</small></div>
          <div id="wz-pay" style="background:var(--surface-2);border-radius:8px;padding:12px;margin-top:8px">
            <div style="font-size:0.7rem;color:var(--text-muted)">${w.cash ? 'ชำระเงินสด' : `ยอดจัดไฟแนนซ์: ${formatCurrency(Math.max(total() - w.down, 0))}`}</div>
            <div style="font-size:1.1rem;font-weight:800;color:var(--accent);margin-top:4px">${w.cash ? `ยอดสุทธิ ${formatCurrency(total())}` : rateVal(w.interestRate) === null ? 'ใส่ดอกเบี้ยเพื่อดูค่างวด' : `ผ่อนเดือนละ ${formatCurrency(monthly())}`}</div>
          </div>`
      }
      const rows = [...(w.fromPaper ? [['เลขที่ใบจอง', bkNo], ['วันที่จอง', formatDate(w.bookingDate || todayBangkok())]] : []), ['ลูกค้า', w.custName], ['เบอร์', w.phone], ...(w.salesAsk ? [] : [['พนักงานขาย', w.salesName]]), ['รุ่นรถ', carOf(w, true)], ...(w.colorOut ? [['สี', w.colorOut]] : []),
        ['ราคาขาย', formatCurrency(w.price)], ['ส่วนลด', formatCurrency(w.discount)], ['อุปกรณ์เสริม', formatCurrency(w.accessories)], ...(w.tradeIn ? [['หักรถเทิร์น', formatCurrency(w.tradeIn)]] : []),
        ['ยอดสุทธิ', formatCurrency(total())], ['เงินจอง', formatCurrency(w.bookingDeposit)], ...(w.cash ? [['การชำระ', '💵 เงินสด']] : [['เงินดาวน์', formatCurrency(w.down)], ['ผ่อน', w.installments + ' เดือน'], ['ค่างวด/เดือน', rateVal(w.interestRate) === null ? 'ยังไม่ระบุดอกเบี้ย' : formatCurrency(monthly())]]), ...(w.financeCo && !w.cash ? [['ไฟแนนซ์', w.financeCo]] : [])]
      return `${w.fromPaper ? `<div id="wz-paper" style="background:var(--surface-2);border-radius:8px;padding:8px 10px;margin-bottom:8px;font-size:0.78rem;overflow-wrap:anywhere">📝 AI เติมจาก${escHtml(w.paperFrom || 'ใบจองกระดาษ')}${w.quotationId ? (w.paperFrom ? ' + ใบเสนอราคาเดิม' : ' + ของแถมจากใบเสนอราคาเดิม') : ''} — ตรวจให้ตรงกับเอกสารก่อนบันทึก ผิดตรงไหนกด ← ย้อนกลับ</div>${w.salesAsk ? `<div class="input-group"><label class="input-label">พนักงานขาย (ในเอกสารไม่มี — เลือกให้หน่อย)</label><select class="input" id="wz-sales">${salesOptionsHtml(getSalesStaff(), { current: w.salesName, me: myDisplayName, isSales: getState('user')?.role === 'sales', blank: true })}</select></div>` : ''}` : ''}<div style="background:var(--surface-2);border-radius:10px;padding:12px">${rows.map(r => `<div style="display:flex;justify-content:space-between;padding:5px 0;border-bottom:1px solid var(--border-subtle);font-size:0.78rem"><span style="color:var(--text-muted)">${r[0]}</span><b>${escHtml(String(r[1] || '-'))}</b></div>`).join('')}</div>`
    }

    function footerHtml() {
      // ขั้นแรกมีทางไปฟอร์มเต็ม (เดิมเป็นปุ่ม "+ บันทึกจอง" แยกอีกปุ่มในหน้า ทำงานซ้ำกับปุ่มจองใหม่)
      return (step > 1 ? '<button class="btn btn-secondary" id="wz-back">← ย้อนกลับ</button>' : '<button class="btn btn-ghost" id="wz-full" title="กรอกทุกช่องในหน้าเดียว (เลขตัวถัง ไฟแนนซ์ ของแถม ฯลฯ)">📝 ฟอร์มเต็ม</button>') +
        (step < 4 ? '<button class="btn btn-primary" id="wz-next">ถัดไป →</button>' : '<button class="btn btn-primary" id="wz-save">✅ บันทึกการจอง</button>')
    }

    const m = openModal({ title: `➕ จองใหม่ — ขั้นที่ ${step}/4`, size: 'md', body: stepsHtml() + bodyHtml(), footer: footerHtml() })

    // เปลี่ยนดาวน์/งวด/ดอกเบี้ยในขั้นที่ 3 → ค่างวดตามทันที ไม่วาดช่องที่กำลังพิมพ์ใหม่
    function refreshPay() {
      const box = m.el.querySelector('#wz-pay'), rate = m.el.querySelector('#wz-rate')
      if (step !== 3 || !box) return
      readStep(); fitRate()
      const t = document.createElement('div'); t.innerHTML = bodyHtml()
      box.innerHTML = t.querySelector('#wz-pay').innerHTML
      if (rate !== document.activeElement) rate.value = w.interestRate
      m.el.querySelector('#wz-rate-note').textContent = rateAuto ? rateHint : ''
    }
    function rerender() {
      if (step === 3) fitRate()
      m.el.querySelector('.modal-title').innerHTML = plusTitle(`➕ จองใหม่ — ขั้นที่ ${step}/4`)
      m.el.querySelector('.modal-body').innerHTML = stepsHtml() + bodyHtml()
      m.el.querySelector('.modal-footer').innerHTML = footerHtml()
      bind()
    }
    function readStep() {
      const g = id => m.el.querySelector('#' + id)
      if (step === 1) { w.custName = g('wz-cust')?.value.trim() || ''; w.phone = g('wz-phone')?.value.trim() || ''; w.salesName = g('wz-sales')?.value || w.salesName }
      else if (step === 2) { w.price = Number(g('wz-price')?.value) || 0; w.discount = Number(g('wz-disc')?.value) || 0; w.accessories = Number(g('wz-acc')?.value) || 0 }
      else if (step === 3) { w.cash = !!g('wz-cash')?.checked; w.bookingDeposit = Number(g('wz-deposit')?.value) || 0; w.down = Number(g('wz-down')?.value) || 0; w.rightsOnly = g('wz-rights')?.checked || false; w.installments = Number(g('wz-install')?.value) || 60; w.interestRate = rateVal(g('wz-rate')?.value) ?? '' }
    }
    function bind() {
      m.el.querySelector('#wz-pick')?.addEventListener('click', () => pickVehicle(v => {
        w.brand = v.brand; w.model = v.model; w.variant = v.variant
        if (!w.price) w.price = v.price || 0
        rerender()
      }))
      m.el.querySelector('#wz-pick-cust')?.addEventListener('click', () => openCustomerPicker(c => {
        w.customerId = c.id
        if (!w.custName) w.custName = `${c.firstName || ''} ${c.lastName || ''}`.trim()
        if (!w.phone) w.phone = c.phone || ''
        rerender()
      }))
      // (v1.0.2760) พิมพ์ชื่อ/เบอร์ → แนะนำลูกค้าเดิม แตะแล้วผูกให้เลย (เหมือนฟอร์มนัด/ใบเสนอราคา)
      if (step === 1 && !w.customerId) {
        attachCustomerPicker({ nameEl: m.el.querySelector('#wz-cust'), phoneEl: m.el.querySelector('#wz-phone'), box: m.el.querySelector('#wz-sug'), load: () => wzCustReady,
          onPick: c => { readStep(); w.customerId = c.id; rerender() } })
      }
      m.el.querySelector('#wz-unpick-cust')?.addEventListener('click', () => { w.customerId = null; rerender() })
      m.el.querySelector('#wz-idcard')?.addEventListener('click', async e => {
        readStep()
        const r = await scanIdCard(e.currentTarget, showToast)
        if (!r) return
        if (r.name) w.custName = r.name
        if (r.address) w.address = r.address
        if (r.province) w.province = r.province
        if (canViewNid && r.nid) w.nid = r.nid
        w.idc = r
        rerender()
      })
      m.el.querySelector('#wz-full')?.addEventListener('click', () => { m.close(); openForm() })
      m.el.querySelector('#wz-next')?.addEventListener('click', () => {
        readStep()
        if (step === 1) { const linked = autoLinkByPhone(); if (linked) showToast(`🔗 เชื่อมกับลูกค้าเดิม ${linked.firstName || ''} ${linked.lastName || ''}`.trim(), 'success') }
        if (step === 1 && !w.custName) { showToast('กรุณาใส่ชื่อลูกค้า', 'error'); return }
        if (step === 1) fillFromQuote()
        if (step === 2 && !w.model) { showToast('กรุณาเลือกรุ่นรถ', 'error'); return }
        if (step === 3 && !w.bookingDeposit && !w.rightsOnly) { const e = m.el.querySelector('#wz-deposit-e'); if (e) e.textContent = '⚠️ กรุณาระบุจำนวนเงินจอง (หรือติ๊ก "จองสิทธิ์" หากยังไม่จ่าย)'; return }
        step++; rerender()
      })
      m.el.querySelector('#wz-rate')?.addEventListener('input', () => { rateAuto = false; refreshPay() })
      ;['#wz-down', '#wz-install'].forEach(id => m.el.querySelector(id)?.addEventListener('input', refreshPay))
      m.el.querySelector('#wz-cash')?.addEventListener('change', () => { readStep(); rerender() })
      m.el.querySelector('#wz-noquote')?.addEventListener('click', () => { dropQuote(); rerender() })
      m.el.querySelector('#wz-back')?.addEventListener('click', () => { readStep(); step--; rerender() })
      m.el.querySelector('#wz-save')?.addEventListener('click', async () => {
        if (w.salesAsk) w.salesName = m.el.querySelector('#wz-sales')?.value || w.salesName
        if (!w.bookingDeposit && !w.rightsOnly) { showToast('กรุณาระบุจำนวนเงินจอง (หรือติ๊ก "จองสิทธิ์")', 'error'); return }
        const had = openBookingOf(w, bookings)
        if (had && !(await confirmDialog(openBookingAsk(had, escHtml)))) return
        const t = total()
        const data = {
          bookingNo: bkNo, custName: w.custName, phone: w.phone, salesName: w.salesName, customerId: w.customerId || null,
          brand: w.brand, model: w.model, variant: w.variant, rightsOnly: w.rightsOnly || false,
          price: w.price, bookingDeposit: w.bookingDeposit, down: w.down, financeAmount: Math.max(t - w.down, 0), installments: w.installments, interestRate: rateVal(w.interestRate) ?? 0, monthly: monthly(),
          margin: 0, budgetUsed: 0, com70: 0, comFinance: 0, marginLeft: 0, totalIncome: 0, // (v1.0.3283) เจ้าของเลือก 29/12/2569: เริ่มที่ 0 แล้วกรอกจริงตอนส่งมอบ (เดิมใส่ 3% ของราคาให้เอง)
          bookingDate: w.bookingDate || todayBangkok(), status: 'ยอดจองคงค้าง', notes: '',
          createdAt: new Date().toISOString(),
          // Phase 2 หลายบริษัท — ติด companyId ของบริษัทหลักที่พนักงานคนสร้างสังกัดอยู่ (ถ้ามี)
          companyId: myEffectiveCompanyId(),
          ...(w.address ? { address: w.address } : {}),
          ...(w.province ? { province: w.province } : {}),
          ...(w.colorOut ? { colorOut: w.colorOut } : {}),
          ...(w.quotationId ? { quotationId: w.quotationId } : {}),
          ...(wizardSale(w) ? { sale: wizardSale(w) } : {}),
          ...(w.financeCo ? { financeCo: w.financeCo } : {}),
          ...(w.cash ? CASH_BOOKING : {}),
          ...(w.fromPaper ? { via: 'ai-doc', ...(w.extra || {}) } : {}),
        }
        const btn = m.el.querySelector('#wz-save')
        btn.disabled = true; btn.innerHTML = '<span class="spinner spinner-sm"></span>'
        try {
          const id = await createDoc('bookings', data)
          // เลขบัตรจากการถ่ายบัตร เก็บแยกที่ booking_national_ids เหมือนฟอร์มเต็ม
          const nidSaved = canViewNid && w.nid ? await saveNid(id, w.nid, data.companyId) : false
          bookings.unshift({ ...data, id, ...(nidSaved ? { nid: w.nid } : {}) })
          if (data.customerId) {
            await markCustomerBooked(data.customerId, id)
            closeAutoLeadFollowups(data.customerId, 'ปิดอัตโนมัติ: ลูกค้าจองแล้ว')
          }
          if (data.quotationId) {
            await updateDocData('quotations', data.quotationId, { status: 'accepted', bookingId: id }).catch(() => {})
            closeQuoteFollowupsFor(data.quotationId, 'ลูกค้าจองแล้ว (' + bkNo + ')')
          } else settleAfterBooking({ ...data, id })
          if (data.quotationId) linkFinToBooking({ ...data, id }).then(async p => { await attachWaitingDocs({ ...data, id }); return p }).then(p => { const row = p && bookings.find(x => x.id === id); if (row) { Object.assign(row, p); render() } }) // (v1.0.2794)
          // (v1.0.2775) จากใบยื่นไฟแนนซ์ → ผูกใบยื่นกับใบจองนี้ · จากสลิป → แจ้งการเงินตรวจยอด
          if (w.finAppId) await updateDocData('finance_applications', w.finAppId, { bookingId: id }).catch(() => {})
          if (data.paymentSlip) notifyTeam({ type: 'finance', title: '💸 เซลส์แจ้งตรวจสอบยอดโอน (เงินจอง)', body: `${data.custName} ใบจอง ${bkNo} · ${formatCurrency(data.paymentSlip.amount)} — กรุณาตรวจสอบว่ามีเงินเข้าบัญชีจริงแล้วยืนยันให้เซลส์`, link: '/finance/refund', roles: ['finance'] }).catch(() => {})
          m.close()
          showToast(`✅ สร้างใบจอง ${bkNo} สำเร็จ!${data.paymentSlip ? ' แจ้งการเงินตรวจยอดแล้ว' : ''}`, 'success')
          render()
        } catch { btn.disabled = false; btn.textContent = '✅ บันทึกการจอง'; showToast('บันทึกไม่สำเร็จ', 'error') }
      })
    }
    bind()
    rateReady.then(refreshPay)
  }

  // ── รายละเอียดใบจอง (แบบเต็ม) ─────────────────────────────────────────────
  // (v1.0.960) ครบทุกช่องเรียงเหมือน Sheet (65 ช่อง) — เดิมหน้ารายละเอียดไม่มีช่องใหม่ 30 ช่อง (จองDMS, Allocate, ชุดขาย ...)
  // เปิด/ปิดหัวข้อนี้ จำไว้ในเครื่อง · ช่องว่างแสดงจางๆ ให้รู้ว่าใน Sheet ยังไม่ได้กรอก
  if (!window.__bkSheetToggle) {
    window.__bkSheetToggle = true
    document.addEventListener('toggle', e => {
      if (e.target?.classList?.contains('bk-sheet-all')) { try { localStorage.setItem(document.documentElement.dataset.device === 'mobile' ? 'bk-detail-sheet-m' : 'bk-detail-sheet', e.target.open ? '1' : '0') } catch {} }
    }, true)
  }
  function sheetAllFields(b) {
    // (v1.0.2180) มือถือ: ปิดไว้ก่อน (ยาวเกือบ 2 จอ) จำแยกจากคอม
    const phone = globalThis.document?.documentElement?.dataset?.device === 'mobile'
    let open = !phone
    try { const v = localStorage.getItem(phone ? 'bk-detail-sheet-m' : 'bk-detail-sheet'); open = phone ? v === '1' : v !== '0' } catch {}
    const list = sheetFieldList(b, { canViewNid })
    const filled = list.filter(x => x.v).length
    return `<details class="bk-sheet-all" ${open ? 'open' : ''} style="margin:8px 0 4px;border:1px solid var(--border);border-radius:10px;padding:6px 10px">
      <summary style="cursor:pointer;font-weight:700;font-size:0.78rem;color:var(--primary)">📊 ครบทุกช่องเหมือน Sheet <span style="font-weight:400;color:var(--text-muted)">(มีข้อมูล ${filled}/${list.length} ช่อง)</span></summary>
      <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,230px),1fr));gap:0 14px;margin-top:6px">${list.map(x => dRow(escHtml(x.h), x.v || '-')).join('')}</div>
    </details>`
  }

  // (v1.0.1164) รายการใบจองที่ต้องแก้ใน Sheet แยกตามเรื่อง — กดแถวเพื่อเปิดใบจองดูรายละเอียด
  function openDataCheck(issues) {
    const lvl = { high: 'var(--danger)', medium: 'var(--warning)', low: 'var(--text-muted)' }
    const { el, close } = openModal({
      title: '🧹 ใบจองที่ต้องแก้ใน Sheet', size: 'lg',
      body: `<div style="font-size:0.8rem;color:var(--text-muted);margin-bottom:10px">แก้ใน Google Sheet แล้วกด 🔄 ซิงก์ Sheet ตามปกติ รายการนี้จะหายไปเอง</div>
        ${issues.map(g => `<div class="card" style="padding:10px 12px;margin-bottom:8px;--tone:${lvl[g.level]}">
          <div style="font-weight:700;font-size:0.88rem">${escHtml(g.title)} · ${g.rows.length} ใบ</div>
          <div style="font-size:0.76rem;color:var(--text-muted);margin:2px 0 6px">ผลกระทบ: ${escHtml(g.why)}${g.col ? ` · แก้คอลัมน์ <b>${escHtml(g.col)}</b>` : ''}</div>
          <div style="display:flex;flex-wrap:wrap;gap:6px">${g.rows.slice(0, 30).map(b => `<button class="btn btn-ghost btn-xs dq-row" data-id="${escHtml(b.id)}" style="max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${escHtml(rowLabel(b))}</button>`).join('')}${g.rows.length > 30 ? `<span style="font-size:0.74rem;color:var(--text-muted);align-self:center">…และอีก ${g.rows.length - 30} ใบ</span>` : ''}</div>
        </div>`).join('')}`,
      footer: '<button class="btn btn-primary" id="dq-ok">ปิด</button>',
    })
    el.querySelector('#dq-ok')?.addEventListener('click', close)
    el.querySelectorAll('.dq-row').forEach(btn => btn.addEventListener('click', () => {
      const b = bookings.find(x => x.id === btn.dataset.id)
      if (b) { close(); openDetail(b) }
    }))
  }

  // (v1.0.1389) 🔮 โอกาสส่งมอบใบนี้ภายในเดือนนี้ — โมเดลเดียวกับหน้า คาดการณ์ส่งมอบ (มีข้อมูลรถ → refreshEta คำนวณซ้ำ)
  function chanceBoxHtml(b, eta = null) {
    const o = bookingOutlook(b, bookings, { today: todayBangkok(), eta, useSupply: !!eta, fmt: formatDate })
    if (!o) return ''
    const t = TIER_META[o.tier] || TIER_META.maybe
    const pct = v => Math.round(v * 100) + '%'
    return '<div id="bk-chance" style="margin:6px 0 4px;padding:8px 10px;border-radius:10px;font-size:0.78rem;line-height:1.5;background:var(--surface-2);--tone:var(--' + t.color + ')">' +
      '<div style="display:flex;flex-wrap:wrap;align-items:baseline;gap:4px 8px">' +
        '<span>🔮 โอกาสส่งมอบเดือนนี้</span><b style="font-size:1rem;color:var(--' + t.color + ');font-variant-numeric:tabular-nums">' + pct(o.p) + '</b>' +
        '<span class="badge badge-' + t.color + '" style="font-size:0.66rem">' + t.dot + ' ' + escHtml(t.label) + '</span>' +
        (o.pBy2 - o.p >= 0.05 ? '<span style="color:var(--text-muted);font-size:0.72rem">ภายในสิ้นเดือนหน้า ' + pct(o.pBy2) + '</span>' : '') +
        '<a href="#" id="bk-chance-more" style="margin-left:auto;font-size:0.72rem;white-space:nowrap">ดูทั้งเดือน →</a>' +
      '</div>' +
      (o.why.length ? '<div style="color:var(--text-2);font-size:0.72rem;overflow-wrap:anywhere">' + o.why.map(escHtml).join(' · ') + '</div>' : '') +
      (o.risk ? '<div style="color:var(--warning);font-size:0.72rem;font-weight:600">⚠️ ' + escHtml(o.risk) + '</div>' : '') +
    '</div>'
  }

  // (v1.0.1712) แถบขั้นงาน 7 ขั้น (เหมือนศูนย์บัญชาการ) + ค้างที่ฝ่ายไหน + ปุ่มแจ้งฝ่าย
  function stageStripHtml(b) {
    let st = []
    try { st = stagesInContext(b, bookings, todayBangkok()) } catch { return '' }
    if (!st.length || b.status === 'ถอนจอง' || b.status === 'ยกเลิก') return ''
    const cur = st.find(s => !s.done)
    const chip = s => '<span title="' + escHtml((DEPTS[s.dept] || UNKNOWN_STATUS).label + (s.note ? ' — ' + s.note : '')) + '" style="font-size:0.7rem;padding:2px 8px;border-radius:10px;white-space:nowrap;' +
      (s.done ? 'background:color-mix(in srgb, var(--success) 18%, transparent);color:var(--success)' : s.late ? 'background:color-mix(in srgb, var(--danger) 15%, transparent);color:var(--danger);font-weight:700' : s === cur ? 'border:1px solid var(--primary);color:var(--primary);font-weight:700' : 'color:var(--text-muted);border:1px dashed var(--border)') +
      '">' + (s.done ? '✓ ' : s.late ? '! ' : '') + escHtml(s.label) + '</span>'
    const h = cur ? lastHandoffFor({ b, dept: cur.dept }) : null
    return '<div style="margin:6px 0;padding:8px 10px;border-radius:10px;background:var(--surface-2)">' +
      '<div style="display:flex;flex-wrap:wrap;gap:4px;align-items:center">' + st.map(chip).join('<span style="color:var(--text-muted)">›</span>') + '</div>' +
      (cur ? '<div style="margin-top:6px;font-size:0.78rem;display:flex;gap:8px;align-items:center;flex-wrap:wrap">🛰️ ค้างที่ฝ่าย<b>' + escHtml((DEPTS[cur.dept] || UNKNOWN_STATUS).label) + '</b>: ' + escHtml(cur.label) + (cur.note ? ' — ' + escHtml(cur.note) : '') +
        (h ? '<span style="color:var(--text-muted)">· ' + escHtml(handoffStatusText(h)) + '</span>' + (h.ackAt ? '' : '<button class="btn btn-ghost btn-sm" id="bk-ack" style="padding:2px 8px;font-size:0.74rem">✋ รับเรื่องแล้ว</button><button class="btn btn-ghost btn-sm" id="bk-ack-note" style="padding:2px 8px;font-size:0.74rem" title="รับเรื่อง พร้อมตอบกลับคนที่แจ้ง">💬 รับ + ตอบกลับ</button>') : '') +
        '<button class="btn btn-ghost btn-sm" id="bk-handoff" style="padding:2px 8px;font-size:0.74rem">📣 แจ้งฝ่าย</button>' +
        '<button class="btn btn-ghost btn-sm" id="bk-msg-btn" style="padding:2px 8px;font-size:0.74rem" title="ส่งข้อความถึงฝ่ายที่เกี่ยวข้องและเซลส์ เก็บในประวัติใบจองนี้">💬 ข้อความ</button>' +
        '<button class="btn btn-ghost btn-sm" id="bk-urgent" style="padding:2px 8px;font-size:0.74rem' + (b.ccUrgent ? ';color:var(--danger);font-weight:700' : '') + '" title="ใบนี้ขึ้นบนสุดในคิวทุกฝ่าย และข้อความแจ้งฝ่ายมีคำว่า ด่วน">' + (b.ccUrgent ? '🔥 ด่วนอยู่ (กดเพื่อยกเลิก)' : '🔥 ตั้งเป็นงานด่วน') + '</button></div>' : '<div style="margin-top:6px;font-size:0.78rem;color:var(--success)">✅ ครบทุกขั้นแล้ว</div>') +
      // (v1.0.1722) 📜 ประวัติประสานงาน — แจ้งฝ่าย/รับเรื่อง ทุกครั้ง (กดเปิดดู)
      ((hist) => hist.length ? '<details style="margin-top:6px;font-size:0.76rem"><summary style="cursor:pointer;color:var(--text-muted)">📜 ประวัติประสานงาน (' + hist.length + ')</summary>' +
        hist.map(x => '<div style="padding:3px 0;border-top:1px dashed var(--border);overflow-wrap:anywhere"><span style="color:var(--text-muted);white-space:nowrap">' + escHtml(x.when) + '</span> ' + escHtml(x.text) + '</div>').join('') + '</details>' : '')(handoffHistory(b)) +
      '</div>'
  }

  function openDetail(b) {
    if (!b) return
    const isCash = isCashBooking(b)
    // (v1.0.2310) หัวข้อส่วน: ไอคอนในชิปเรืองแสง (อีโมจิตัวแรก) + ตัวหนา
    const sec = (t) => { const m = String(t).match(/^(\S+)\s(.*)$/); return '<div class="bk-sec" style="font-weight:700;font-size:0.74rem;color:var(--primary);margin:10px 0 4px">' + (m ? '<span class="fx-chip fx-chip-sm">' + m[1] + '</span>' + m[2] : t) + '</div>' }
    openModal({
      title: '📝 ใบจอง ' + escHtml(b.bookingNo), size: 'lg',
      body: '<div class="bk-doc" style="font-size:0.82rem">' +
        '<div class="bk-doc-hero" style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px">' +
          '<div style="min-width:0"><div class="bk-doc-name">' + escHtml(b.custName || '-') + '</div><div class="bk-doc-car">' + escHtml(carLabel(detectBrand(b.brand, b.model) || b.brand, b.model, b.variant) || '-') + (b.colorOut ? ' · ' + escHtml(b.colorOut) : '') + '</div><div style="margin-top:6px">' + statusBadge(b.status) + '</div></div>' +
          '<div class="bk-doc-price"><span>ราคารถ</span><b>' + formatCurrency(b.price) + '</b></div>' +
        '</div>' +
        stageStripHtml(b) +
        ((n) => n ? '<div style="margin:6px 0 4px;padding:8px 10px;border-radius:10px;font-size:0.8rem;line-height:1.5;background:color-mix(in srgb, var(--' + (n.tone === 'info' ? 'primary' : n.tone) + ') 12%, transparent);--tone:var(--' + (n.tone === 'info' ? 'primary' : n.tone) + ')">🧭 <b>ขั้นต่อไป:</b> ' + escHtml(n.text) + ((a) => a && (a.key !== 'finance' || !isCash) ? '<div style="margin-top:6px"><button class="btn btn-primary btn-sm" id="bk-next-act" data-act="' + a.key + '">' + escHtml(a.label) + '</button></div>' : '')(bookingNextAction(b, todayBangkok())) + '</div>' : '')(bookingNextStep(b, todayBangkok())) +
        chanceBoxHtml(b) +
        sheetAllFields(b) +
        sec('👤 ลูกค้า') +
        dRow('ชื่อ', b.custName || '-') + (canViewNid ? dRow('เลขบัตร ปชช.', b.nid || '-') : '') + (b.phone ? dRowHtml('โทร', callLink(b.phone, b.custName || '')) : dRow('โทร', '-')) + dRow('ที่อยู่', (b.address || '-') + ' ' + (b.province || '')) + dRow('แหล่งที่มา', b.source || '-') +
        sec('🚗 รถ') +
        dRow('รุ่น', carLabel(detectBrand(b.brand, b.model) || b.brand, b.model, b.variant) || '-') + dRow('สีนอก / ใน', (b.colorOut || '-') + ' / ' + (b.colorIn || '-')) + dRow('เลขตัวถัง (VIN)', b.vin || '-') + dRow('เลขมอเตอร์', b.motorNo || '-') + dRow('เลขแบต', b.batNo || '-') + dRow('เลขเครื่องยนต์', b.engineNo || '-') + dRow('ป้ายแดง / ป้ายขาว', (b.redPlate || '-') + ' / ' + (b.whitePlate || '-')) +
        (needsBooking(b) ? '<div id="bk-eta" style="margin:4px 0 2px;padding:6px 10px;border-radius:8px;background:var(--surface-2);font-size:0.78rem;overflow-wrap:anywhere">⏳ กำลังดูว่ารถจะมาเมื่อไหร่…</div>' : '') +
        (detectBrand(b.brand, b.model) === 'DEEPAL' ? dRow('🔵 เว็บดีลเลอร์', b.dealerPortalNo ? b.dealerPortalNo + ' · ' + portalStatusLabel(b.dealerPortalStatus) : (b.dmsBooked === 'Y' ? 'คีย์แล้ว (ยังไม่ซิงก์)' : 'ยังไม่ได้คีย์ — กด 🔵 คัดลอกไปคีย์เว็บ DEEPAL')) : '') +
        sec('💰 การเงิน / ไฟแนนซ์') +
        dRow('ราคารถ', formatCurrency(b.price)) + dRow('เงินจอง', formatCurrency(b.bookingDeposit || 0)) + dRow('เงินดาวน์', formatCurrency(b.down)) +
        (collectText(b) ? dRow('เก็บเงินวันรับรถ', collectText(b)) : '') + // (v1.0.2854)
        (isCash ? dRow('การชำระ', 'ซื้อเงินสด') :
          dRow('ไฟแนนซ์', (b.financeCo || '-') + (b.finStatus ? ' · ' + b.finStatus : '')) + dRow('ยอดจัด', formatCurrency(b.financeAmount)) + (Number(b.finPaidAmount) > 0 ? dRow('ไฟแนนซ์โอนค่ารถ', '✅ ' + formatCurrency(b.finPaidAmount) + (b.finPaidDate ? ' · ' + formatDate(b.finPaidDate) : '')) : '') + dRow('งวด / ดอกเบี้ย', b.installments || b.interestRate ? (b.installments || 0) + ' งวด · ' + (b.interestRate || 0) + '%' : '-') + dRow('ค่างวด/เดือน', formatCurrency(b.monthly))) +
        dRow('แคมเปญ', b.campaign || '-') +
        (!isCash ? sec('🏦 สถานะยื่นไฟแนนซ์ (Finance Application)') + '<div id="bk-finapp-panel"><div class="skeleton" style="height:34px;border-radius:10px"></div></div>' : '') +
        sec('💵 กำไร / คอมมิชชั่น') +
        (seesCost() ? dRow('ต้นทุนรถ', formatCurrency(b.cost)) : '') + dRow('กำไรขั้นต้น (Margin)', formatCurrency(b.margin)) + dRow('งบการตลาดที่ใช้', formatCurrency(b.budgetUsed)) +
        '<div style="display:flex;gap:6px;padding:2px 0"><span style="color:var(--text-muted);min-width:110px;flex-shrink:0;font-size:0.82rem">กำไรคงเหลือ</span><span style="font-weight:700;color:var(--success);font-size:0.82rem">' + formatCurrency(b.marginLeft != null ? b.marginLeft : (b.margin || 0) - (b.budgetUsed || 0)) + '</span></div>' +
        dRow('คอมเซลส์', formatCurrency(b.com70)) + dRow('คอมไฟแนนซ์', formatCurrency(b.comFinance)) +
        dRow('ยอดขายประกัน', formatCurrency(b.insuranceAmount)) + dRow('ยอดขายอุปกรณ์', formatCurrency(b.accessoryAmount)) +
        '<div style="display:flex;gap:6px;padding:2px 0"><span style="color:var(--text-muted);min-width:110px;flex-shrink:0;font-size:0.82rem">💰 รายได้รวม</span><span style="font-weight:800;color:var(--accent);font-size:0.92rem">' + formatCurrency(b.totalIncome != null ? b.totalIncome : ((b.margin || 0) - (b.budgetUsed || 0)) + (b.com70 || 0) + (b.comFinance || 0)) + '</span></div>' +
        // (v1.0.524) โชว์รายการ F&I แยกชิ้นที่ขายจริง (ถ้ามี) — ใบจองเก่าที่ไม่มี fiItems จะไม่แสดงส่วนนี้เลย
        ((b.fiItems || []).some(x => x.sold) ? sec('🛡 รายการ F&I ที่ขาย') +
          (b.fiItems || []).filter(x => x.sold).map(x => {
            const ft = FI_TYPES.find(f => f.key === x.type)
            return dRow(ft?.label || x.type, escHtml(x.provider || '-') + ' · ' + formatCurrency(x.price) + (x.commission ? ' · คอม ' + formatCurrency(x.commission) : ''))
          }).join('') : '') +
        sec('📅 ไทม์ไลน์') +
        dRow('วันจอง', formatDate(b.bookingDate)) + dRow('ยื่นไฟแนนซ์', formatDate(b.submitDate)) + dRow('อนุมัติ', formatDate(b.approveDate)) + dRow('เซ็นสัญญา', formatDate(b.signDate)) + dRow('วันตัดรถ', formatDate(b.cutDate)) + dRow('นัดส่งมอบ', formatDate(b.deliveryDate)) + dRow('ส่งมอบจริง', formatDate(b.actualDeliveryDate)) +
        dRow('เซลส์', b.salesName || '-') +
        (b.rightsOnly ? '<div style="background:var(--accent)11;border:1px solid var(--accent)44;padding:8px 10px;border-radius:8px;font-size:0.78rem;margin-top:6px;color:var(--accent);font-weight:700">🎫 จองสิทธิ์ — ยังไม่ชำระเงินจอง</div>' : '') +
        (b.status === 'ถอนจอง' ? (function () {
          const rs = refundStatusOf(b)
          const rc = rs === 'คืนเงินแล้ว' ? 'var(--success)' : rs === 'รอคืนเงิน' ? 'var(--warning)' : 'var(--text-muted)'
          return sec('❌ ข้อมูลถอนจอง / การคืนเงินจอง') +
            dRow('วันที่ถอนจอง', formatDate(b.cancelDate) || '-') +
            (b.cancelCategory ? dRow('หมวดเหตุผล', withdrawCategoryLabel(b.cancelCategory) || b.cancelCategory) : '') +
            dRow('เหตุผลที่ถอนจอง', b.cancelReason || b.refundReason || '-') +
            (b.cancelCompetitor ? dRow('ไปซื้อ', b.cancelCompetitor) : '') +
            (b.newBookingNo ? dRow('ย้ายไปใบจอง', b.newBookingNo) : '') +
            (b.refundDeduct ? dRow('หักค่าดำเนินการ', formatCurrency(b.refundDeduct)) : '') +
            dRow(b.refundDeduct ? 'ยอดคืนสุทธิ' : 'ยอดคืนเงินจอง', formatCurrency(b.refundAmount || (b.refundDeduct ? 0 : depositAmt(b)) || 0)) +
            (b.cancelledBy ? dRow('ผู้บันทึกถอนจอง', b.cancelledBy) : '') +
            (payLine(b) ? dRow('บัญชีรับเงินคืน', payLine(b)) : '') +
            (b.refundedBy ? dRow('ผู้โอนคืน', b.refundedBy) : '') +
            (/^https:\/\//.test(b.refundSlipUrl || '') ? '<div class="d-row" style="font-size:0.82rem;display:flex;gap:6px;padding:2px 0"><span style="color:var(--text-muted);min-width:110px;flex-shrink:0">สลิปโอนคืน</span><a href="' + escHtml(b.refundSlipUrl) + '" target="_blank" rel="noopener">📎 เปิดดู</a></div>' : '') +
            dRow('ส่งเอกสารคืนจอง', refundDocsSent(b) ? '✅ ส่งแล้ว' + (b.refundDocsDate ? ' ' + formatDate(b.refundDocsDate) : '') : '⏳ ยังไม่ส่ง') +
            '<div style="display:flex;gap:6px;padding:4px 0;align-items:center"><span style="color:var(--text-muted);min-width:110px;flex-shrink:0;font-size:0.82rem">สถานะคืนเงิน</span>' +
            '<span style="font-size:0.74rem;font-weight:700;padding:2px 10px;border-radius:10px;background:' + rc + '22;color:' + rc + ';border:1px solid ' + rc + '55">💸 ' + escHtml(rs) + '</span></div>' +
            (b.refundedAt ? dRow('การเงินโอนคืนเมื่อ', formatDate(b.refundedAt)) : (rs === 'รอคืนเงิน' ? '<div style="font-size:0.72rem;color:var(--text-muted);padding:2px 0">⏳ รอฝ่ายการเงินโอนคืน — ติดตามที่หน้า การเงิน → คืนเงิน</div>' : ''))
        })() : '') +
        (depositAmt(b) > 0 && !b.rightsOnly && b.status !== 'ถอนจอง' ? (function () {
          const ps = b.paymentVerifyStatus
          return sec('💸 การตรวจสอบยอดโอน (เงินจอง/ดาวน์)') +
            (b.payReject && ps !== 'รอการเงินยืนยัน' ? '<div style="font-size:0.78rem;color:var(--danger);font-weight:700;margin-bottom:4px">❌ ' + escHtml(rejectText(b)) + (b.payReject.at ? ' · ' + formatDate(b.payReject.at) : '') + ' — ตรวจกับลูกค้าแล้วส่งสลิปใหม่</div>' : '') + (
            ps === 'ยืนยันแล้ว' ? '<div style="font-size:0.78rem;color:var(--success);font-weight:700">✅ การเงินยืนยันแล้วว่ามีเงินโอนเข้ามาจริง' + (b.paymentVerifiedAt ? ' (' + formatDate(b.paymentVerifiedAt) + ')' : '') + (paidSlipsText(b) ? ' · ' + paidSlipsText(b) : '') + '</div>' :
            ps === 'รอการเงินยืนยัน' ? '<div style="font-size:0.78rem;color:var(--warning);font-weight:700">⏳ แจ้งการเงินแล้ว — รอตรวจสอบยอดโอน' + (b.paymentVerifyRequestedAt ? ' (แจ้งเมื่อ ' + formatDate(b.paymentVerifyRequestedAt) + ')' : '') + '</div>' :
            '<div style="font-size:0.78rem;color:var(--text-muted)">ยังไม่ได้แจ้งการเงินตรวจสอบยอดโอน — กดปุ่ม "💸 แจ้งการเงินตรวจยอด" ด้านล่าง</div>'
          )
        })() : '') +
        // (v1.0.2588) คะแนนที่ลูกค้าให้หลังรับรถ (หน้าติดตามรถ)
        (Number(b.rated?.score) >= 1 ? '<div class="bk-rated" style="font-size:0.82rem;margin-top:8px;overflow-wrap:anywhere">⭐ ลูกค้าให้คะแนนหลังรับรถ <b>' + Math.min(5, Number(b.rated.score)) + '/5</b>' + (b.rated.comment ? ' · "' + escHtml(String(b.rated.comment).slice(0, 200)) + '"' : '') + '</div>' : '') +
        // (v1.0.2605) คำถามล่าสุดที่ลูกค้าพิมพ์ในหน้าติดตามรถ
        (b.trackAsk?.text ? '<div class="bk-ask" style="font-size:0.82rem;margin-top:8px;overflow-wrap:anywhere">❓ ลูกค้าถาม (หน้าติดตามรถ ' + escHtml(formatDate(b.trackAsk.at)) + '): "' + escHtml(String(b.trackAsk.text).slice(0, 200)) + '"</div>' : '') +
        // (v1.0.2569) ลูกค้าเลือกวันรับรถจากลิงก์ติดตามรถ (ยังไม่ได้ใส่วันส่งมอบ)
        (b.deliveryWish?.date && !b.deliveryDate ? '<div class="bk-wish" style="background:var(--primary-dim);padding:10px;border-radius:8px;font-size:0.82rem;margin-top:8px;overflow-wrap:anywhere">📅 ลูกค้าเลือกรับรถ <b>' + escHtml(formatDate(b.deliveryWish.date)) + (b.deliveryWish.time ? ' ' + escHtml(b.deliveryWish.time) + ' น.' : '') + '</b> (จากลิงก์ติดตามรถ) — โทรยืนยันแล้วกด ✓<div style="margin-top:6px"><button class="btn btn-primary btn-sm" id="bk-wish-ok" type="button">✓ ตกลงวันนี้ ใส่เป็นวันส่งมอบ</button></div></div>' : '') +
        (b.notes ? '<div style="background:var(--surface-2);padding:10px;border-radius:8px;font-size:0.82rem;margin-top:8px">📝 ' + escHtml(b.notes) + '</div>' : '') +
      '</div>',
      footer: '<button class="btn btn-secondary" onclick="this.closest(\'.modal-overlay\').remove()">ปิด</button>' +
              '<button class="btn btn-secondary" id="bk-edit2">✏️ แก้ไข</button>' +
              '<button class="btn btn-secondary" id="bk-note2">📝 โน๊ต</button>' +
              // (v1.0.2649) สลิปเงินจอง/ดาวน์ ผลไฟแนนซ์ เอกสารลูกค้า → ให้ AI อ่านเข้าแฟ้มลูกค้าคนนี้
              (b.customerId || String(b.phone || '').replace(/\D/g, '').length >= 9 ? '<button class="btn btn-secondary" id="bk-docai" title="โยนสลิปโอน ผลไฟแนนซ์ หรือเอกสารของลูกค้าคนนี้ให้ AI อ่านและบันทึกให้">📎 ให้ AI อ่านเอกสาร</button>' : '') +
              (customerStatusMessage(b, b.status) ? '<button class="btn btn-secondary" id="bk-tell">💬 แจ้งลูกค้า</button>' : '') +
              (b.status !== 'ถอนจอง' && b.status !== 'ยกเลิก' ? '<button class="btn btn-secondary" id="bk-track" title="ลิงก์ให้ลูกค้าเปิดดูว่ารถถึงขั้นไหนแล้ว (อัปเดตเอง) ลดสายโทรถาม">🔗 ลิงก์ติดตามรถ</button>' : '') +
              // (v1.0.2596) มีวันนัดส่งมอบ → คัดลอกข้อความยืนยันนัด + สิ่งที่ต้องเตรียม + ลิงก์ติดตามรถ
              (b.status !== 'ส่งมอบแล้ว' && !['ถอนจอง', 'ยกเลิก'].includes(b.status) && /^\d{4}-\d{2}-\d{2}/.test(String(b.deliveryDate || '')) ? '<button class="btn btn-secondary" id="bk-dmsg" title="คัดลอกข้อความยืนยันนัดรับรถ + สิ่งที่ต้องเตรียม ส่งลูกค้าทาง LINE">💬 ข้อความนัดรับรถ</button>' : '') +
              (b.lineUserId ? '' : '<button class="btn btn-secondary" id="bk-line-link" title="ลูกค้าสแกนครั้งเดียว แล้วรับแจ้งสถานะรถทาง LINE ได้">🔗 ผูก LINE</button>') +
              (depositAmt(b) > 0 && !b.rightsOnly && b.status !== 'ถอนจอง' && b.paymentVerifyStatus !== 'ยืนยันแล้ว' && b.paymentVerifyStatus !== 'รอการเงินยืนยัน'
                ? '<button class="btn btn-secondary" id="bk-verify-pay" style="color:var(--warning)">💸 แจ้งการเงินตรวจยอด</button>' : '') +
              (detectBrand(b.brand, b.model) === 'DEEPAL' ? '<button class="btn btn-secondary" id="bk-copy-portal" title="คัดลอกข้อมูลเรียงตามช่องในฟอร์มใบจองของเว็บดีลเลอร์ DEEPAL">🔵 คัดลอกไปคีย์เว็บ DEEPAL</button>' : '') +
              '<button class="btn btn-secondary" id="bk-print">📄 เอกสาร / พิมพ์' + ((b.files || []).length ? ' · 📎' + b.files.length : '') + '</button>' +
              (!isCash ? '<button class="btn btn-secondary" id="bk-finance-btn">🏦 ยื่นไฟแนนซ์</button>' : '') +
              (b.finStatus === 'ไม่ผ่าน' && bookingTotal(b) > 0 ? '<button class="btn btn-secondary" id="bk-replan">💡 แผนผ่อนใหม่</button>' : '') +
              (b.status === 'ถอนจอง' ? '<button class="btn btn-danger" id="bk-print-cancel">🖨 พิมพ์ใบถอนจอง</button>' : '') +
              '<button class="btn btn-danger" id="bk-delete2">🗑️ ลบใบจอง</button>'
    })
    if (!isCash) refreshFinAppPanel(b)
    if (needsBooking(b)) refreshEta(b)
    collapseEmptyRows([...document.querySelectorAll('.modal-overlay')].pop())
    document.getElementById('bk-replan')?.addEventListener('click', () => openReplan(b))
    document.getElementById('bk-tell')?.addEventListener('click', () => offerCustomerNotice(b, b.status))
    // (v1.0.2571) วันที่ลูกค้าเลือกจากลิงก์ → แตะเดียวใส่เป็นวันส่งมอบ (หลังโทรยืนยันแล้ว)
    document.getElementById('bk-wish-ok')?.addEventListener('click', async e => {
      const w = b.deliveryWish || {}
      if (!w.date) return
      e.currentTarget.disabled = true
      try {
        await updateDocData('bookings', b.id, { deliveryDate: w.date, ...(w.time ? { deliveryTime: w.time } : {}), updatedAt: new Date().toISOString() })
        showToast(`📅 ใส่วันส่งมอบ ${formatDate(w.date)}${w.time ? ' ' + w.time : ''} แล้ว`, 'success')
        document.querySelectorAll('.modal-overlay').forEach(m => m.remove())
        await loadData()
      } catch { e.currentTarget.disabled = false; showToast('บันทึกไม่สำเร็จ ลองใหม่อีกครั้ง', 'error') }
    })
    // (v1.0.2551) 🔗 ลิงก์ติดตามรถ — คัดลอกก่อน (มือถือยังนับเป็นการกด) แล้วค่อยบันทึกรหัสลงใบจอง
    document.getElementById('bk-docai')?.addEventListener('click', () => {
      document.querySelectorAll('.modal-overlay').forEach(m => m.remove())
      navigate(`/ai/doc-reader?${b.customerId ? 'customer=' + encodeURIComponent(b.customerId) : 'phone=' + encodeURIComponent(String(b.phone || '').replace(/\D/g, ''))}`)
    })
    document.getElementById('bk-track')?.addEventListener('click', async () => {
      const tok = b.shareToken || newShareToken()
      const copied = await copyText(bookingShareMessage(b, bookingTrackUrl(tok)), '', '')
      if (!b.shareToken) {
        try { await updateDocData('bookings', b.id, { shareToken: tok, shareAt: new Date().toISOString() }); b.shareToken = tok }
        catch { showToast('สร้างลิงก์ไม่สำเร็จ ลองใหม่อีกครั้ง', 'error'); return }
      }
      showToast(copied ? '🔗 คัดลอกข้อความพร้อมลิงก์ติดตามรถแล้ว วางใน LINE ส่งลูกค้าได้เลย' : '🔗 ลิงก์: ' + bookingTrackUrl(tok), copied ? 'success' : 'warning')
    })
    document.getElementById('bk-dmsg')?.addEventListener('click', async () => {
      let tok = b.shareToken
      if (!tok) { tok = newShareToken(); try { await updateDocData('bookings', b.id, { shareToken: tok, shareAt: new Date().toISOString() }); b.shareToken = tok } catch { tok = '' } }
      copyText(deliveryConfirmText({ ...b, shareToken: tok }), '📋 คัดลอกข้อความนัดรับรถแล้ว — วางใน LINE ส่งลูกค้าได้เลย')
    })
    document.getElementById('bk-line-link')?.addEventListener('click', () => openLineLinkQr({ targets: [{ col: 'bookings', id: b.id }, ...(b.customerId ? [{ col: 'customers', id: b.customerId }] : [])], name: b.custName || '', phone: b.phone || b.custPhone || '' }))
    document.getElementById('bk-finance-btn')?.addEventListener('click', () => {
      sessionStorage.setItem('lamom_finance_prefill', JSON.stringify({
        bookingId: b.id, customerId: b.customerId || null, custName: b.custName || '', phone: b.phone || '',
        vehicle: carLabel(detectBrand(b.brand, b.model) || b.brand, b.model, b.variant),
        vehiclePrice: b.price || 0, downPayment: b.down || 0,
      }))
      document.querySelectorAll('.modal-overlay').forEach(m => m.remove())
      navigate('/finance/application')
    })
    document.getElementById('bk-edit2')?.addEventListener('click', () => { document.querySelectorAll('.modal-overlay').forEach(m => m.remove()); openForm(b) })
    document.getElementById('bk-note2')?.addEventListener('click', () => { document.querySelectorAll('.modal-overlay').forEach(m => m.remove()); openNoteModal(b) })
    document.getElementById('bk-verify-pay')?.addEventListener('click', async () => {
      const patch = { paymentVerifyStatus: 'รอการเงินยืนยัน', paymentVerifyRequestedAt: todayBangkok(), ...(b.payReject ? { payReject: null } : {}) }
      try {
        await updateDocData('bookings', b.id, patch)
        Object.assign(b, patch)
        await notifyDept('💸 เซลส์แจ้งตรวจสอบยอดโอน (เงินจอง/ดาวน์)',
          `${b.custName || b.bookingNo} ใบจอง ${b.bookingNo} · ยอด ${formatCurrency(depositAmt(b))} — กรุณาตรวจสอบว่ามีเงินโอนเข้าบัญชีจริงแล้วยืนยันให้เซลส์`,
          '/finance/refund')
        document.querySelectorAll('.modal-overlay').forEach(m => m.remove())
        showToast('💸 แจ้งฝ่ายการเงินตรวจสอบยอดโอนแล้ว', 'success')
        render()
      } catch { showToast('บันทึกไม่สำเร็จ', 'error') }
    })
    document.getElementById('bk-print')?.addEventListener('click', () => openBookingDocs(b))
    document.getElementById('bk-ack')?.addEventListener('click', async () => {
      try { if (await ackHandoff(b)) { document.querySelectorAll('.modal-overlay').forEach(m => m.remove()); openDetail(b) } } catch { showToast('บันทึกไม่สำเร็จ', 'error') }
    })
    // (v1.0.1734) 💬 รับเรื่อง + ตอบกลับคนที่แจ้ง (เช่น ขอเอกสารเพิ่ม)
    document.getElementById('bk-ack-note')?.addEventListener('click', () => {
      const { el } = openModal({
        title: '💬 รับเรื่อง + ตอบกลับ', size: 'sm',
        body: '<div style="font-size:0.8rem;color:var(--text-muted);margin-bottom:6px">ข้อความถึงคนที่แจ้ง' + (b.lastHandoff?.by ? ' (' + escHtml(b.lastHandoff.by) + ')' : '') + ' และเซลส์เจ้าของใบ — ในแอป + LINE</div><textarea class="input" id="ack-note" rows="3" maxlength="300" placeholder="เช่น ขอสลิปเงินเดือน 3 เดือนเพิ่ม / รถเข้าวันศุกร์"></textarea>' + '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px">' + ACK_QUICK_NOTES.map(n => '<button type="button" class="btn btn-ghost btn-xs ack-quick" style="padding:2px 8px;font-size:0.74rem;border:1px solid var(--border);border-radius:999px">' + escHtml(n) + '</button>').join('') + '</div>',
        confirmText: '✋ รับเรื่อง + ส่ง',
        onConfirm: async () => {
          const note = el.querySelector('#ack-note').value.trim()
          if (!note) { showToast('พิมพ์ข้อความก่อน หรือกด ✋ รับเรื่องแล้ว', 'warning'); return false }
          try { if (await ackHandoff(b, note)) { document.querySelectorAll('.modal-overlay').forEach(m => m.remove()); openDetail(b) } } catch { showToast('บันทึกไม่สำเร็จ', 'error') }
          return true
        },
      })
      setTimeout(() => el.querySelector('#ack-note')?.focus(), 50)
      el.querySelectorAll('.ack-quick').forEach(q => q.addEventListener('click', () => { const ta = el.querySelector('#ack-note'); const v = ta.value.trim(), n = q.textContent.trim(); if (!v.includes(n)) ta.value = v ? v + ' · ' + n : n; ta.focus() }))
    })
    // (v1.0.1739) 🔥 งานด่วน — ขึ้นบนสุดในศูนย์บัญชาการ/คิวฝ่าย
    document.getElementById('bk-urgent')?.addEventListener('click', async () => {
      const v = !b.ccUrgent
      try {
        await updateDocData('bookings', b.id, { ccUrgent: v })
        b.ccUrgent = v
        showToast(v ? '🔥 ตั้งเป็นงานด่วนแล้ว — ขึ้นบนสุดในคิวทุกฝ่าย' : 'ยกเลิกงานด่วนแล้ว', 'success')
        document.querySelectorAll('.modal-overlay').forEach(m => m.remove()); openDetail(b)
      } catch { showToast('บันทึกไม่สำเร็จ', 'error') }
    })
    document.getElementById('bk-msg-btn')?.addEventListener('click', () => {
      const st = stagesInContext(b, bookings, todayBangkok()); const cur = st.find(s => !s.done)
      openBookingMessage(b, { dept: cur?.dept && cur.dept !== 'sales' ? cur.dept : '', onDone: () => { document.querySelectorAll('.modal-overlay').forEach(m => m.remove()); openDetail(b) } })
    })
    document.getElementById('bk-handoff')?.addEventListener('click', () => {
      const st = stagesInContext(b, bookings, todayBangkok()); const cur = st.find(s => !s.done)
      if (cur) openHandoffModal({ b, dept: cur.dept, current: cur }, { onDone: () => { document.querySelectorAll('.modal-overlay').forEach(m => m.remove()); openDetail(b) } })
    })
    document.getElementById('bk-copy-portal')?.addEventListener('click', () => copyText(portalFormText(b), '📋 คัดลอกแล้ว — เปิดเว็บดีลเลอร์ กด New Booking แล้วกรอกตามข้อความนี้', 'คัดลอกไม่สำเร็จ'))
    document.getElementById('bk-next-act')?.addEventListener('click', e => {
      const k = e.currentTarget.dataset.act
      if (k.startsWith('print:')) return printBookingForm(b, k.slice(6))
      if (k === 'finok') return updateDocData('bookings', b.id, { finRecheck: '' }).then(() => { b.finRecheck = ''; document.querySelectorAll('.modal-overlay').forEach(m => m.remove()); render(); openDetail(b); showToast('✅ บันทึกว่าไฟแนนซ์ยืนยันแล้ว', 'success') }).catch(() => showToast('บันทึกไม่สำเร็จ', 'error'))
      if (k === 'finance') return document.getElementById('bk-finance-btn')?.click()
      document.getElementById('bk-edit2')?.click()
    })
    // (v1.0.2075) พิมพ์แบบฟอร์มจริงของโชว์รูมทันที — มีเหตุผลแล้วไม่ต้องถามซ้ำ (ยังไม่มีเหตุผลค่อยเปิดช่องกรอก)
    document.getElementById('bk-print-cancel')?.addEventListener('click', () => (b.cancelReason ? printWithdrawForm(b) : openCancelPrintModal(b)))
    document.getElementById('bk-to-doc')?.addEventListener('click', () => { document.querySelector('.modal-overlay')?.remove(); navigate('/documents') })
    document.getElementById('bk-delete2')?.addEventListener('click', () => deleteBooking(b))
    document.getElementById('bk-chance-more')?.addEventListener('click', e => { e.preventDefault(); document.querySelectorAll('.modal-overlay').forEach(m => m.remove()); navigate('/analytics/delivery-forecast') })
  }

  // (v1.0.461) เดิมสถานะไฟแนนซ์บนใบจอง (finStatus ที่กรอกเอง) กับใบสมัครไฟแนนซ์จริงที่ฝ่ายการเงินยื่นกับ
  // ธนาคาร (collection finance_applications) เป็นคนละระบบแยกกันสนิท ไม่มีรหัสเชื่อมกันเลย ("เบ็ดเสร็จจุดเดียว")
  // — ต่อไปนี้ใบสมัครที่ยื่นผ่านปุ่มนี้จะผูก bookingId ไว้จริง ทำให้ดูสถานะจริงจากธนาคารได้ตรงนี้เลย
  // (v1.0.1241) 🚚 รถจะมาเมื่อไหร่ — ไล่แจกรถว่าง/กำลังขนส่ง/ใบสั่งรถ ให้ลูกค้าที่จองรอแบบจองก่อนได้ก่อน (utils/orderNeeds.js)
  async function refreshEta(b) {
    const [vs, ords] = await Promise.all([
      listDocs('vehicles', companyScopeFilters(), 'arrivedAt', 'desc', 1000).catch(() => null),
      listDocs('vehicle_orders', companyScopeFilters(), 'createdAt', 'desc', 500).catch(() => []),
    ])
    const el = document.getElementById('bk-eta')
    if (!el) return
    // ยังไม่ได้บันทึกสต็อก/ใบสั่งรถในแอปเลย → ไม่บอก (ไม่งั้นทุกใบขึ้น "ยังไม่มีรถ ต้องสั่งเพิ่ม" ทั้งที่แค่ไม่ได้คีย์)
    if (!vs || (!vs.some(v => !v.deleted && (v.status === 'available' || v.status === 'transit')) && !ords.some(o => !o.deleted))) { el.remove(); return }
    const e = etaForBookings({ bookings, vehicles: vs, orders: ords, today: todayBangkok() }).get(b.id)
    if (!e) { el.remove(); return }
    // รู้ว่ารถจะมาเมื่อไหร่แล้ว → คำนวณโอกาสเดือนนี้ใหม่ให้รวมเรื่องรถ (ปุ่ม "ดูทั้งเดือน" ผูกใหม่)
    const box = document.getElementById('bk-chance')
    if (box) {
      const html = chanceBoxHtml(b, e)
      if (html) {
        box.outerHTML = html
        document.getElementById('bk-chance-more')?.addEventListener('click', ev => { ev.preventDefault(); document.querySelectorAll('.modal-overlay').forEach(m => m.remove()); navigate('/analytics/delivery-forecast') })
      }
    }
    el.textContent = '🚚 ' + etaLabel(e, formatDate)
    if (e.kind === 'none') {
      el.style.color = 'var(--warning)'
      // (v1.0.1250) ยังไม่มีรถรองรับ → บอกสีอื่นของรุ่นเดียวกันที่ว่าง/กำลังมา เผื่อลูกค้ายอมเปลี่ยนสี
      const alt = altColorText(orderNeeds({ bookings, vehicles: vs, orders: ords }), b)
      if (alt) { const d = document.createElement('div'); d.style.cssText = 'margin-top:3px;color:var(--text-2)'; d.textContent = alt; el.appendChild(d) }
    }
  }

  async function refreshFinAppPanel(b) {
    const el = document.getElementById('bk-finapp-panel')
    if (!el) return
    let apps = []
    try { apps = await listDocs('finance_applications', companyScopeFilters(), 'submittedDate', 'desc', 2000) } catch { apps = [] }
    if (!document.getElementById('bk-finapp-panel')) return
    const a = apps.find(x => x.bookingId === b.id)
    if (!a) { el.innerHTML = `<div style="font-size:0.8rem;color:var(--text-muted)">ยังไม่ได้ยื่นไฟแนนซ์จริงกับธนาคาร — กด "🏦 ยื่นไฟแนนซ์" ด้านล่าง</div>`; return }
    const st = { draft:'Draft', submitted:'ส่งแล้ว', pending:'รออนุมัติ', approved:'✅ อนุมัติ', rejected:'❌ ไม่อนุมัติ', cancelled:'ยกเลิก' }[a.status] || a.status
    el.innerHTML = `<div class="card" style="padding:8px 12px;font-size:0.8rem">🏦 ${escHtml(a.bank || '-')} — ${escHtml(st)} · วงเงิน ${formatCurrency(a.loanAmount || 0)}</div>`
  }

  // ── โน๊ตด่วน — เพิ่ม/แก้ไขหมายเหตุโดยไม่ต้องเปิดฟอร์มเต็ม ─────────────────
  function openNoteModal(b) {
    const before = b.notes || ''
    const { el, close } = openModal({
      title: '📝 โน๊ตใบจอง ' + escHtml(b.bookingNo), size: 'sm',
      body: '<div class="input-group"><label class="input-label">ข้อมูลเพิ่มเติมของการจองนี้</label>' +
        '<textarea class="input" id="qn-notes" rows="5" placeholder="บันทึกข้อมูลเพิ่มเติม เช่น ความต้องการพิเศษของลูกค้า, นัดหมาย, สิ่งที่ต้องติดตาม...">' + escHtml(b.notes || '') + '</textarea></div>',
      footer: '<button class="btn btn-secondary" id="qn-c">ยกเลิก</button><button class="btn btn-primary" id="qn-s">💾 บันทึกโน๊ต</button>',
    })
    el.querySelector('#qn-c').addEventListener('click', close)
    el.querySelector('#qn-s').addEventListener('click', async () => {
      try {
        const live = await readFresh(() => readDoc('bookings', b.id))
        const notes = mergeText(before, el.querySelector('#qn-notes').value, live ? live.notes : before)
        await updateDocData('bookings', b.id, { notes, updatedAt: new Date().toISOString() })
        b.notes = notes
        close(); showToast('📝 บันทึกโน๊ตแล้ว', 'success'); render()
      } catch { showToast('บันทึกไม่สำเร็จ', 'error') }
    })
  }

  function openForm(existing = null) {
    const isEdit = !!existing
    const e = existing || {}
    let linkedCustomerId = e.customerId || null
    const bkNo = e.bookingNo || newBookingNo(undefined, undefined, bookings.map(b => b.bookingNo))
    const inp = (id, label, val, type) => '<div class="input-group"><label class="input-label">' + label + '</label><input class="input" id="' + id + '" ' + (type ? 'type="' + type + '"' : '') + ' value="' + (val == null ? '' : String(val).replace(/"/g, '&quot;')) + '"></div>'
    const selOf = (id, label, list, val) => '<div class="input-group"><label class="input-label">' + label + '</label><select class="input" id="' + id + '">' + keepOpt(val, list, isEdit ? e : null) + list.map(o => '<option ' + (o === val ? 'selected' : '') + '>' + escHtml(o) + '</option>').join('') + '</select></div>'
    const datalist = (id, label, list, val) => '<div class="input-group"><label class="input-label">' + label + '</label><input class="input" id="' + id + '" list="' + id + '-l" value="' + (val || '') + '"><datalist id="' + id + '-l">' + list.map(o => '<option value="' + o + '">').join('') + '</datalist></div>'
    const sec = (t) => '<div style="font-weight:700;font-size:0.78rem;color:var(--primary);margin:6px 0 2px;border-bottom:1px solid var(--border-subtle);padding-bottom:3px">' + t + '</div>'

    const { el, close } = openModal({
      title: isEdit ? '✏️ แก้ไขใบจอง ' + escHtml(bkNo) : '➕ ใบจองใหม่', size: 'lg',
      body: '<div style="display:flex;flex-direction:column;gap:8px;max-height:66vh;overflow:auto;padding-right:4px">' +
        inp('bf-bkno', '📋 เลขที่ใบจอง (แก้ไขได้)', bkNo) +
        sec('👤 ข้อมูลลูกค้า') +
        '<div><button type="button" class="btn btn-secondary btn-sm" id="bf-idcard" title="ถ่ายรูปบัตรประชาชน AI กรอกชื่อ ที่อยู่ และเลขบัตรให้">📷 ถ่ายบัตรประชาชน ให้ AI กรอก</button><div id="bf-idc-sum"></div></div>' +
        '<div class="grid-2">' + inp('bf-cust', 'ชื่อลูกค้า *', e.custName) + (canViewNid ? inp('bf-nid', 'เลขบัตรประชาชน', e.nid) : '') + '</div>' +
        '<div class="grid-2">' + inp('bf-phone', 'โทรศัพท์', e.phone) + datalist('bf-source', 'แหล่งที่มา', getLeadSources(), e.source) + '</div>' +
        '<div class="grid-2">' + inp('bf-address', 'ที่อยู่', e.address) + inp('bf-province', 'จังหวัด', e.province) + '</div>' +
        '<div class="input-group"><label class="input-label">ลูกค้าเดิม (ถ้ามี — ไม่บังคับ)</label>' +
          '<div style="display:flex;gap:6px;align-items:center">' +
            '<div id="bf-cust-linked" style="flex:1;font-size:0.78rem;color:' + (linkedCustomerId ? 'var(--success)' : 'var(--text-muted)') + '">' + (linkedCustomerId ? '🔗 เชื่อมกับลูกค้าในระบบแล้ว' : 'walk-in / ยังไม่เชื่อม') + '</div>' +
            '<button type="button" class="btn btn-secondary btn-xs" id="bf-pick-cust">🔍 ค้นหา</button>' +
            '<button type="button" class="btn btn-ghost btn-xs" id="bf-unpick-cust" style="display:' + (linkedCustomerId ? '' : 'none') + '">✕</button>' +
          '</div>' +
        '</div>' +
        sec('🚗 ข้อมูลรถ') +
        '<button type="button" class="btn btn-secondary btn-sm" id="bf-pick" style="align-self:flex-start">🚘 เลือกรถจาก Catalog</button>' +
        '<div class="grid-2">' + inp('bf-brand', 'ยี่ห้อ', e.brand) + inp('bf-model', 'รุ่น', e.model) + '</div>' +
        '<div class="grid-2">' + inp('bf-variant', 'รุ่นย่อย', e.variant) + inp('bf-price', 'ราคารถ (บาท)', e.price, 'number') + '</div>' +
        '<div class="grid-2">' + datalist('bf-colorout', 'สีภายนอก', getColors(), e.colorOut) + datalist('bf-colorin', 'สีภายใน', getColors(), e.colorIn) + '</div>' +
        '<div class="grid-2">' + inp('bf-vin', 'เลขตัวถัง (VIN)', e.vin) + inp('bf-motor', 'เลขมอเตอร์', e.motorNo) + '</div>' +
        '<div class="grid-2">' + inp('bf-bat', 'เลขแบตเตอรี่', e.batNo) + inp('bf-engineno', 'เลขเครื่องยนต์ (รถสันดาป)', e.engineNo) + '</div>' +
        '<div class="grid-2">' + inp('bf-redplate', 'เลขป้ายแดง (ชั่วคราว)', e.redPlate) + inp('bf-whiteplate', 'เลขป้ายขาว (ทะเบียนถาวร)', e.whitePlate) + '</div>' +
        sec('💰 การเงิน / ไฟแนนซ์') +
        '<div class="grid-2">' + selOf('bf-finco', 'บริษัทไฟแนนซ์', getFinanceCompanies(), e.financeCo) + selOf('bf-finstatus', 'สถานะไฟแนนซ์', getFinanceStatus(), e.finStatus) + '</div>' +
        '<div class="grid-2">' + inp('bf-deposit', 'เงินจอง (บาท) *', e.bookingDeposit, 'number') + inp('bf-down', 'เงินดาวน์ (บาท)', e.down, 'number') + '</div>' +
        inp('bf-finamount', 'ยอดจัดไฟแนนซ์', e.financeAmount, 'number') +
        '<label style="display:flex;align-items:center;gap:8px;font-size:0.8rem;cursor:pointer;padding:2px 0"><input type="checkbox" id="bf-rights" ' + (e.rightsOnly ? 'checked' : '') + ' style="accent-color:var(--accent);width:15px;height:15px"> 🎫 จองสิทธิ์ — ยังไม่จ่ายเงินจอง (ไม่บังคับกรอกเงินจอง)</label>' +
        '<span class="input-error" id="bf-deposit-e"></span>' +
        '<div class="grid-2">' + inp('bf-install', 'จำนวนงวด', e.installments, 'number') + inp('bf-rate', 'ดอกเบี้ย (%/ปี)', e.interestRate, 'number') + '</div>' +
        '<div class="grid-2">' + selOf('bf-campaign', 'แคมเปญ', getCampaigns(), e.campaign) + '<div class="cost-only">' + inp('bf-cost', 'ต้นทุนรถ (บาท)', e.cost, 'number') + '</div>' + '</div>' +
        '<div style="font-size:0.72rem;color:var(--text-muted)">💡 ค่างวด/เดือน คำนวณอัตโนมัติจาก ยอดจัด × งวด × ดอกเบี้ย</div>' +
        sec('💵 กำไร / คอมมิชชั่น (แบบ V8)') +
        '<div class="grid-2">' + inp('bf-margin', 'กำไรขั้นต้น Margin (บาท)', e.margin, 'number') + inp('bf-budget', 'งบการตลาดที่ใช้ (บาท)', e.budgetUsed, 'number') + '</div>' +
        '<div class="grid-2">' + inp('bf-com70', 'คอมเซลส์ (บาท)', e.com70, 'number') + inp('bf-comfin', 'คอมไฟแนนซ์ (บาท)', e.comFinance, 'number') + '</div>' +
        // (v1.0.524) เดิม "ยอดขายประกัน/อุปกรณ์" เป็นแค่ 2 ช่องยอดเงินก้อนเดียว ไม่มีรายการแยกต่อชิ้น (ไม่รู้ว่า
        // ขายประกันภัยรถ/ประกันชีวิตคุ้มครองสินเชื่อ/รับประกันเพิ่ม/อุปกรณ์ ยี่ห้อไหน ราคาเท่าไหร่ คอมเท่าไหร่
        // แยกกัน) ทำให้ดู F&I attach rate หรือค่าคอมแยกตามสินค้าไม่ได้เลย ตามมาตรฐาน DMS ทั่วไปที่ต้องแยกรายชิ้น
        // — เปลี่ยนเป็นตารางรายการคงที่ 4 ชิ้น (ติ๊กขาย/ไม่ขาย + ผู้ให้บริการ + ราคา + คอม) แทน ไม่ใช้ dynamic
        // add/remove row (ไม่มี pattern ที่พิสูจน์แล้วในระบบให้อ้างอิง เสี่ยงเกินไปสำหรับฟอร์มนี้ที่ใหญ่/ใช้จริงอยู่
        // แล้ว) — insuranceAmount/accessoryAmount ยังคงคำนวณอัตโนมัติจากรายการเพื่อไม่กระทบ Commission.js/
        // getSalesData() ที่อ่าน field 2 ตัวนี้อยู่แล้ว (backward-compat)
        sec('🛡 สินค้า F&I (ประกัน/รับประกันเพิ่ม/อุปกรณ์)') +
        '<div style="display:flex;flex-direction:column;gap:6px">' + FI_TYPES.map((ft, i) => {
          const item = (e.fiItems || []).find(x => x.type === ft.key) || {}
          return '<div class="grid-fi" style="display:grid;grid-template-columns:auto 1fr 90px 80px;gap:6px;align-items:center;font-size:0.78rem">' +
            '<label style="display:flex;align-items:center;gap:5px;white-space:nowrap"><input type="checkbox" class="fi-sold" data-i="' + i + '" ' + (item.sold ? 'checked' : '') + '> ' + ft.label + '</label>' +
            '<input class="input fi-provider" data-i="' + i + '" placeholder="ผู้ให้บริการ/ยี่ห้อ" value="' + escHtml(item.provider || '') + '" style="font-size:0.78rem">' +
            '<input class="input fi-price" data-i="' + i + '" type="number" placeholder="ราคา" value="' + (item.price || '') + '" style="font-size:0.78rem">' +
            '<input class="input fi-comm" data-i="' + i + '" type="number" placeholder="คอม" value="' + (item.commission || '') + '" style="font-size:0.78rem">' +
          '</div>'
        }).join('') + '</div>' +
        '<div style="font-size:0.72rem;color:var(--text-muted)">💡 กำไรคงเหลือ = Margin − งบการตลาด · รายได้รวม = กำไรคงเหลือ + คอมเซลส์ + คอมไฟแนนซ์ (คำนวณอัตโนมัติ)</div>' +
        sec('📅 ไทม์ไลน์') +
        '<div class="grid-2">' + inp('bf-bdate', 'วันจอง', e.bookingDate || todayBangkok(), 'date') + inp('bf-submit', 'วันยื่นไฟแนนซ์', e.submitDate, 'date') + '</div>' +
        '<div class="grid-2">' + inp('bf-approve', 'วันอนุมัติ', e.approveDate, 'date') + inp('bf-sign', 'วันเซ็นสัญญา', e.signDate, 'date') + '</div>' +
        '<div class="grid-2">' + inp('bf-cut', 'วันตัดรถ', e.cutDate, 'date') + inp('bf-delivery', 'วันนัดส่งมอบ', e.deliveryDate, 'date') + '</div>' +
        inp('bf-actual', 'วันส่งมอบจริง', e.actualDeliveryDate, 'date') +
        sec('📌 สรุป') +
        '<div class="grid-2">' + selOf('bf-sales', 'เซลส์', getSalesStaff(), e.salesName || (isEdit ? '' : myDisplayName)) + selOf('bf-status', 'สถานะใบจอง', getBookingStatus(), e.status || 'ยอดจองคงค้าง') + '</div>' +
        '<div class="input-group"><label class="input-label">📝 โน๊ต / หมายเหตุเพิ่มเติม</label><textarea class="input" id="bf-notes" rows="3" placeholder="บันทึกข้อมูลเพิ่มเติมของการจองนี้ เช่น ความต้องการพิเศษ, ของแถม, นัดหมาย...">' + escHtml(e.notes || '') + '</textarea></div>' +
        '<span class="input-error" id="bf-cust-e"></span>' +
      '</div>',
      footer: '<button class="btn btn-secondary" id="bfc">ยกเลิก</button><button class="btn btn-primary" id="bfs">💾 บันทึก</button>'
    })

    el.querySelector('#bf-pick')?.addEventListener('click', () => pickVehicle(v => {
      el.querySelector('#bf-brand').value = v.brand
      el.querySelector('#bf-model').value = v.model
      el.querySelector('#bf-variant').value = v.variant
      if (!el.querySelector('#bf-price').value) el.querySelector('#bf-price').value = v.price || ''
    }))
    el.querySelector('#bf-idcard')?.addEventListener('click', async e => {
      const r = await scanIdCard(e.currentTarget, showToast)
      if (!r) return
      const set = (id, v) => { const x = el.querySelector('#' + id); if (x && v) { x.value = v; x.dispatchEvent(new Event('input', { bubbles: true })) } }
      set('bf-cust', r.name); set('bf-address', r.address); set('bf-province', r.province)
      if (canViewNid) set('bf-nid', r.nid)
      el.querySelector('#bf-idc-sum').innerHTML = idCardSummary(r, canViewNid)
    })
    el.querySelector('#bf-pick-cust')?.addEventListener('click', () => openCustomerPicker(c => {
      linkedCustomerId = c.id
      const linkedEl = el.querySelector('#bf-cust-linked')
      if (linkedEl) { linkedEl.textContent = '🔗 เชื่อมกับลูกค้าในระบบแล้ว'; linkedEl.style.color = 'var(--success)' }
      const unpickBtn = el.querySelector('#bf-unpick-cust')
      if (unpickBtn) unpickBtn.style.display = ''
      if (!el.querySelector('#bf-cust').value.trim()) el.querySelector('#bf-cust').value = `${c.firstName || ''} ${c.lastName || ''}`.trim()
      if (!el.querySelector('#bf-phone').value.trim()) el.querySelector('#bf-phone').value = c.phone || ''
    }))
    el.querySelector('#bf-unpick-cust')?.addEventListener('click', () => {
      linkedCustomerId = null
      const linkedEl = el.querySelector('#bf-cust-linked')
      if (linkedEl) { linkedEl.textContent = 'walk-in / ยังไม่เชื่อม'; linkedEl.style.color = 'var(--text-muted)' }
      el.querySelector('#bf-unpick-cust').style.display = 'none'
    })
    el.querySelector('#bfc').addEventListener('click', close)
    // ค่าทุกช่องในฟอร์ม — อ่านตอนเปิดและตอนกดบันทึก เพื่อรู้ว่าผู้ใช้แตะช่องไหนจริง (v1.0.2766)
    const g = id => el.querySelector('#' + id)
    const num = id => Number(g(id).value) || 0
    const collect = () => {
      const financeAmount = num('bf-finamount'), installments = num('bf-install'), rate = num('bf-rate')
      // (v1.0.524) รวมรายการ F&I ที่ติ๊ก/กรอกไว้จริงเท่านั้น (เก็บ type ไว้ทุกแถวเพื่อรู้ว่าแถวไหนคือชนิดไหน
      // แม้ยังไม่ติ๊กขาย — ใช้ตอนแก้ไขครั้งถัดไปให้ค่าที่เคยกรอกไม่หาย) ถ้าไม่มีรายการไหนติ๊ก/กรอกเลย (ฟอร์ม
      // เดิมก่อน v1.0.524 หรือใบจองที่ยังไม่เคยแตะส่วนนี้) ให้คงค่า insuranceAmount/accessoryAmount เดิมไว้
      // ไม่ทับเป็น 0 (backward-compat กับใบจองเก่าที่กรอกยอดรวมแบบ manual ไว้ก่อนหน้านี้)
      const fiItems = FI_TYPES.map((ft, i) => ({
        type: ft.key,
        sold: [...el.querySelectorAll('.fi-sold')][i]?.checked || false,
        provider: [...el.querySelectorAll('.fi-provider')][i]?.value.trim() || '',
        price: Number([...el.querySelectorAll('.fi-price')][i]?.value) || 0,
        commission: Number([...el.querySelectorAll('.fi-comm')][i]?.value) || 0,
      })).filter(x => x.sold || x.provider || x.price || x.commission)
      const fiInsurance = fiItems.filter(x => x.type === 'insurance' || x.type === 'creditLife').reduce((s, x) => s + x.price, 0)
      const fiAccessory = fiItems.filter(x => x.type === 'warranty' || x.type === 'accessory').reduce((s, x) => s + x.price, 0)
      // (v1.0.472) จองใหม่ผ่านฟอร์มนี้ (ต่างจากตัว Wizard ที่มี companyId อยู่แล้ว) ไม่เคยติด companyId เลย
      // มาตั้งแต่แรก — พนักงานที่ถูกจำกัดสิทธิ์ตามบริษัท (companyScopeFilters()) จะมองไม่เห็นใบจองที่ตัวเอง
      // เพิ่งสร้างเองทันที เพราะ query กรอง companyId ออกไป (isEdit ไม่ต้องเติม เพราะ updateDocData merge
      // ไม่ทับ companyId เดิมอยู่แล้วถ้าไม่ส่งไป)
      return {
        ...(isEdit ? {} : { companyId: myEffectiveCompanyId() }),
        bookingNo: g('bf-bkno').value.trim() || bkNo,
        rightsOnly: g('bf-rights').checked, customerId: linkedCustomerId || null,
        custName: g('bf-cust').value.trim(), phone: g('bf-phone').value.trim(), address: g('bf-address').value.trim(), province: g('bf-province').value.trim(), source: g('bf-source').value.trim(),
        brand: g('bf-brand').value.trim(), model: g('bf-model').value.trim(), variant: g('bf-variant').value.trim(),
        colorOut: g('bf-colorout').value.trim(), colorIn: g('bf-colorin').value.trim(), vin: g('bf-vin').value.trim(), motorNo: g('bf-motor').value.trim(), batNo: g('bf-bat').value.trim(),
        engineNo: g('bf-engineno').value.trim(), redPlate: g('bf-redplate').value.trim(), whitePlate: g('bf-whiteplate').value.trim(),
        price: num('bf-price'), cost: num('bf-cost'), bookingDeposit: num('bf-deposit'), down: num('bf-down'), financeCo: g('bf-finco').value, financeAmount, finStatus: g('bf-finstatus').value,
        installments, interestRate: rate, monthly: calcMonthly(financeAmount, installments, rate), campaign: g('bf-campaign').value,
        margin: num('bf-margin'), budgetUsed: num('bf-budget'), com70: num('bf-com70'), comFinance: num('bf-comfin'),
        fiItems,
        insuranceAmount: fiItems.length ? fiInsurance : (e.insuranceAmount || 0),
        accessoryAmount: fiItems.length ? fiAccessory : (e.accessoryAmount || 0),
        marginLeft: num('bf-margin') - num('bf-budget'),
        totalIncome: (num('bf-margin') - num('bf-budget')) + num('bf-com70') + num('bf-comfin'),
        bookingDate: g('bf-bdate').value, submitDate: g('bf-submit').value, approveDate: g('bf-approve').value, signDate: g('bf-sign').value, cutDate: g('bf-cut').value, deliveryDate: g('bf-delivery').value, actualDeliveryDate: g('bf-actual').value,
        salesName: g('bf-sales').value, status: g('bf-status').value, notes: g('bf-notes').value.trim(),
        createdAt: existing?.createdAt || new Date().toISOString(),
      }
    }
    const snap = { ...existing }, opened = isEdit ? collect() : null
    // (v1.0.2832) แก้ราคา/ดาวน์ → ยอดจัดตามเอง (เฉพาะใบที่ยอดจัด = ราคา − ดาวน์ ± ส่วนต่างตอนจอง · พิมพ์ยอดจัดเองแล้วไม่ทับ)
    const gap0 = num('bf-finamount') - (num('bf-price') - num('bf-down')), shift0 = Number(e.sale?.loanShift) || 0
    let autoLoan = g('bf-finco').value !== 'ซื้อสด' && (Math.abs(gap0) < 1 || (shift0 && Math.abs(gap0 - shift0) < 1))
    g('bf-finamount').addEventListener('input', () => { autoLoan = false })
    ;['bf-price', 'bf-down'].forEach(id => g(id).addEventListener('input', () => { if (autoLoan && g('bf-finco').value !== 'ซื้อสด') g('bf-finamount').value = Math.max(num('bf-price') - num('bf-down') + gap0, 0) }))
    const openedNid = isEdit && canViewNid ? g('bf-nid').value.trim() : ''
    // (v1.0.472) เดิมโค้ดสร้างเก็บ data object (บรรทัด g('...').value หลายสิบช่อง) อยู่นอก try/catch — ถ้ามี
    // ช่องไหนอ่านค่าไม่ได้ (เช่น element หาย/undefined จากเหตุผลใดก็ตาม) จะโยน exception ที่ไม่มีใครจับเลย ปุ่ม
    // "บันทึก" จะดูเหมือนกดไม่ติด (ไม่ disable, ไม่ toast, ไม่มีอะไรเกิดขึ้นให้เห็นเลย) — ย้าย try ให้ครอบตั้งแต่
    // ต้นฟังก์ชัน กันไม่ให้ error หลุดแบบไม่มีร่องรอยอีก พร้อม log ไว้ให้ debug ได้ถ้าเกิดซ้ำ
    el.querySelector('#bfs').addEventListener('click', async () => {
      const btn = el.querySelector('#bfs')
      try {
        // ช่องที่ต้องกรอกอยู่บนสุดของฟอร์ม แต่ปุ่มบันทึกอยู่ล่างสุด — เดิมข้อความเตือนขึ้นข้างบนที่มองไม่เห็น
        // ผู้ใช้เลยเห็นว่า "กดบันทึกไม่ได้" · ตอนนี้เด้งขึ้นไปที่ช่องนั้น + toast บอกชัดๆ
        const invalid = (id, msg) => {
          el.querySelector('#' + id + '-e').textContent = msg
          const f = el.querySelector('#' + id)
          f?.scrollIntoView({ behavior: 'smooth', block: 'center' }); f?.focus({ preventScroll: true })
          showToast(msg, 'warning')
        }
        const cust = el.querySelector('#bf-cust').value.trim()
        if (!cust) return invalid('bf-cust', '⚠️ กรุณาระบุชื่อลูกค้า')
        const rightsOnly = g('bf-rights').checked
        // ใบจองเดิม (เช่นที่ซิงก์มาจาก Google Sheet) มักไม่มียอดเงินจอง — ไม่บังคับตอนแก้ไข บังคับเฉพาะตอนจองใหม่
        if (!isEdit && !rightsOnly && !num('bf-deposit')) return invalid('bf-deposit', '⚠️ กรุณาระบุจำนวนเงินจอง (หรือติ๊ก "จองสิทธิ์" หากยังไม่จ่าย)')
        // เลขบัตรประชาชนเก็บแยกที่ booking_national_ids เสมอ (v1.0.304) ไม่เขียนลง bookings doc อีกต่อไปเลย
        // (Firestore Rules บล็อกไว้แล้วด้วย) — ช่อง #bf-nid ไม่ถูกสร้างใน DOM เลยถ้าไม่มีสิทธิ์เห็น
        const newNid = canViewNid ? g('bf-nid').value.trim() : null
        let data = collect()
        if (isEdit) {
          btn.disabled = true; btn.innerHTML = '<span class="spinner spinner-sm"></span>'
          const live = await readFresh(() => readDoc('bookings', existing.id))
          const m = mergeFresh({ snap, opened, data, live })
          if (live) Object.assign(existing, live) // สถานะล่าสุดจริง — ไม่ให้งานหลังส่งมอบถูกสร้างซ้ำ
          if (m.kept.length) {
            data = m.data
            data.monthly = calcMonthly(data.financeAmount, data.installments, data.interestRate)
            data.marginLeft = (data.margin || 0) - (data.budgetUsed || 0)
            data.totalIncome = data.marginLeft + (data.com70 || 0) + (data.comFinance || 0)
          }
        }
        const had = isEdit ? null : openBookingOf(data, bookings)
        if (had && !(await confirmDialog(openBookingAsk(had, escHtml)))) return
        if (isEdit) withFinRecheck(existing, data) // (v1.0.2832) เปลี่ยนรุ่น/ยอดจัดหลังไฟแนนซ์ผ่าน
        const recheck = isEdit && data.finRecheck
        const oldVin = existing?.vin || ''
        const clash = String(data.vin || '').toUpperCase() !== String(oldVin).trim().toUpperCase() ? vinOwner(data.vin, bookings, existing?.id) : null
        if (clash && !(await confirmDialog({ title: '⚠️ รถคันนี้มีคนจองแล้ว', message: `เลขถัง <b>${escHtml(data.vin)}</b> อยู่ในใบจอง <b>${escHtml(clash.bookingNo || '-')}</b> ของ ${escHtml(clash.custName || '-')} (${escHtml(clash.status || '-')})<br>ใช้เลขถังนี้กับใบนี้ด้วยหรือไม่?`, confirmText: 'ใช้เลขนี้', danger: true }))) {
          btn.disabled = false; btn.textContent = '💾 บันทึก'; g('bf-vin').focus(); return
        }
        // เพิ่งเปลี่ยนเป็นส่งมอบแล้ว/ตัดตัวเลข แต่เว้นวันที่ไว้ → เติมวันนี้ (ไม่งั้นไม่ถูกนับยอดของเดือนไหนเลย)
        if (data.status !== existing?.status) Object.assign(data, statusDatePatch(data, data.status, todayBangkok()))
        if (isEdit) Object.assign(data, reopenPatch(existing, data.status))
        const undo = isEdit && isUndoDelivery(existing.status, data.status)
        if (undo) Object.assign(data, undoDeliveryPatch({ ...existing, actualDeliveryDate: data.actualDeliveryDate ?? existing.actualDeliveryDate }))
        btn.disabled = true; btn.innerHTML = '<span class="spinner spinner-sm"></span>'
        let bookingId = existing?.id
        const wasDelivered = existing?.status === 'ส่งมอบแล้ว'
        const wasStatus = existing?.status
        if (isEdit) { await updateDocData('bookings', existing.id, data); Object.assign(existing, data) }
        else { bookingId = await createDoc('bookings', data); bookings.unshift({ ...data, id: bookingId }) }
        // (v1.0.2804) เขียนเลขบัตรเฉพาะเมื่อแก้ช่องนี้จริง (เดิมเขียนทุกครั้ง — เลขที่ยังโหลดไม่มาถูกทับเป็นว่าง)
        // และถ้าเลขบัตรไม่เข้า ใบจองบันทึกไปแล้ว → บอกเฉพาะเลขบัตร ไม่ใช่ "บันทึกไม่สำเร็จ" (เดิมกดซ้ำได้ใบจองซ้ำ)
        if (newNid != null && newNid !== openedNid) {
          const saved = await saveNid(bookingId, newNid, data.companyId || existing?.companyId)
          if (saved) {
            const rec = bookings.find(x => x.id === bookingId); if (rec) rec.nid = newNid
            if (existing) existing.nid = newNid
          }
        }
        if (data.customerId) {
          const nextStage = customerStageAfterSave(data.status, isEdit ? wasStatus : undefined, !isEdit)
          if (nextStage === 'delivered') await maybeMarkCustomerDelivered(data)
          else if (nextStage === 'booking') await markCustomerBooked(data.customerId, bookingId)
          if (nextStage) closeAutoLeadFollowups(data.customerId, 'ปิดอัตโนมัติ: ลูกค้าจองแล้ว')
        }
        if (!isEdit) settleAfterBooking({ ...data, id: bookingId })
        await syncStockForBookings([{ ...existing, ...data, id: bookingId }], undefined, bookings)
        if (isEdit && await releaseSwappedVin(oldVin, data.vin, bookings, existing.id)) showToast(`🚗 คันเดิม ${oldVin} กลับเป็นพร้อมขายแล้ว`, 'info')
        if (undo) await undoDelivery(existing, data.status)
        if (data.status === 'ส่งมอบแล้ว' && !wasDelivered) await scheduleAfterSales(existing || bookings.find(x => x.id === bookingId) || { ...data, id: bookingId })
        showToast(isEdit ? '✏️ แก้ไขใบจองแล้ว' : '✅ สร้างใบจองแล้ว', 'success')
        if (recheck) showToast(`🏦 ${recheck} — ไฟแนนซ์ผ่านแล้ว แจ้งไฟแนนซ์ยืนยันอีกครั้ง`, 'warning')
        close(); render()
      } catch (err) {
        console.error('Bookings openForm save failed:', err)
        if (btn) { btn.disabled = false; btn.textContent = '💾 บันทึก' }
        showToast('บันทึกไม่สำเร็จ — ' + (err?.message || 'เกิดข้อผิดพลาด'), 'error')
      }
    })
  }

  container.innerHTML = '<div class="page-content animate-slide">' + [...Array(3)].map(() => '<div class="skeleton" style="height:44px;border-radius:6px;margin-bottom:8px"></div>').join('') + '</div>'

  return function cleanupBookings() { unsubBookings(); offCompanyFilter() }
}

// ช่องว่างหลายช่องติดกัน (เลขบัตร ที่อยู่ VIN เลขแบต ...) เดิมเป็นแถว "-" เรียงยาวจนต้องเลื่อนหาข้อมูลจริง
// รวมเป็นบรรทัดเดียว "ยังไม่กรอก: ..." ต่อหมวด (แบบเดียวกับหน้ารายละเอียดลูกค้า)
function collapseEmptyRows(root) {
  if (!root) return
  const runs = []
  let run = []
  root.querySelectorAll('.d-row').forEach(r => {
    const prev = run[run.length - 1]
    if (r.classList.contains('d-empty') && (!prev || prev.nextElementSibling === r)) run.push(r)
    else { if (run.length) runs.push(run); run = r.classList.contains('d-empty') ? [r] : [] }
  })
  if (run.length) runs.push(run)
  runs.filter(x => x.length >= 2).forEach(x => {
    const line = document.createElement('div')
    line.className = 'd-missing'
    line.style.cssText = 'font-size:0.72rem;color:var(--text-muted);padding:3px 0;line-height:1.5'
    line.textContent = 'ยังไม่กรอก: ' + x.map(r => r.firstElementChild?.textContent.trim()).filter(Boolean).join(' · ')
    x[0].before(line)
    x.forEach(r => r.remove())
  })
}

// (v1.0.2374) แถวที่ค่าเป็น HTML ที่ escape แล้ว (เช่น ลิงก์โทร 📞 0xx-xxx-xxxx แตะโทรได้)
function dRowHtml(label, html) {
  return '<div class="d-row" style="font-size:0.82rem;display:flex;gap:6px;padding:2px 0;align-items:center"><span style="color:var(--text-muted);min-width:110px;flex-shrink:0">' + label + '</span><span style="color:var(--text-2)">' + html + '</span></div>'
}
function dRow(label, value) {
  // ช่องที่ยังไม่มีข้อมูล ("-", "- / -") แสดงจางลง ให้ข้อมูลจริงเด่นอ่านง่าย
  const empty = /^[\s\-/]*$/.test(String(value ?? ''))
  return '<div class="' + (empty ? 'd-row d-empty' : 'd-row') + '" style="font-size:0.82rem;display:flex;gap:6px;padding:2px 0"><span style="color:var(--text-muted);min-width:110px;flex-shrink:0">' + label + '</span><span style="color:var(--text-2)">' + escHtml(String(value ?? '')) + '</span></div>'
}
