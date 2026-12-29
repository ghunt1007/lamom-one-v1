/**
 * Quotation Builder — สร้างใบเสนอราคา
 * Route: /crm/quotation
 *
 * เชื่อมกับข้อมูลลูกค้า:
 *   หน้าลูกค้า (Customers/Leads/Bookings) เขียน sessionStorage key 'lamom_quote_prefill' เป็น JSON
 *   รูปแบบ {customerId, customerName, phone, email, lineId, interestedModel} แล้ว navigate('/crm/quotation')
 *   มา — หน้านี้จะอ่านค่า, ลบ key ทิ้งทันที (กันไม่ให้เผลอเด้งฟอร์มซ้ำตอนเข้าหน้านี้ครั้งต่อไป),
 *   แล้วเปิดฟอร์ม "สร้างใบเสนอราคา" อัตโนมัติพร้อมข้อมูลลูกค้า/รุ่นรถที่สนใจ (ถ้าตรงกับ catalog)
 */
import { promoNote } from '../../utils/agePlan.js'
import { pickShopRate, flatPay, rateVal, rateNoteText, NO_RATE } from '../../utils/shopRate.js'
import { loadShopRates } from '../../utils/shopRateLoad.js'
import { QUOTE_REG_FEE } from '../../utils/regFee.js'
import { loadRegFee, askRegFee } from '../../utils/regFeeSet.js'
import { closeQuoteFollowupsFor, QUOTE_DELETED_RESULT } from '../../utils/leadFollowups.js'
import { reviveIfLost } from '../../utils/bookingSync.js'
import { REVIVED_LINE } from '../../utils/reviveCustomer.js'
import { UNKNOWN_STATUS } from '../../utils/unknownStatus.js'
import { tapToOpen } from '../../utils/tapCard.js'
import { formatCurrency, formatDate, todayBangkok } from '../../utils/format.js'
import { openModal, confirmDialog } from '../../utils/modal.js'
import { showToast, getState } from '../../core/store.js'
import { getVisibilityScope, scopeIncludesRecord } from '../../core/hierarchy.js'
import { openTrash } from '../../utils/trash.js'
import './quoteCampaigns.css'
import { exportToExcel } from '../../utils/importExport.js'
import { navigate } from '../../core/router.js'
import { quoteFinHint, quoteFinPrefill, quoteNeedsFinApp, pickFinApp, finAppLine } from '../../utils/finDocList.js'
import { tradeInForCustomer } from '../../utils/tradeInQuote.js'
import { rivalForCustomer, rivalLine, rivalGapText, rivalGapAmount, giftValue, giftValueLine } from '../../utils/docReader.js'
import { getVehicles, getVehicleById } from '../../data/vehicleDatabase.js'
import { needsVariantCheck } from '../../utils/variantCheck.js'
import { getAccessories, getSalesStaff } from '../../data/masterData.js'
import { isCashQuote } from '../../utils/installment.js'
import { mineRows } from '../../utils/sellerView.js'
import { pickVehicle, quoteEditable, quotePrefill, splitAccessories, earlierQuote, reuseQuote } from '../../utils/quoteCopy.js'
import { listDocs, listLive, createDoc, updateDocData, softDelete, seedDemoData, readDoc } from '../../core/db.js'
import { companyScopeFilters, myEffectiveCompanyId } from '../../core/companyScope.js'
import { scheduleQuoteFollowup } from '../../utils/quoteFollowup.js'
import { buildRejectRecall, REJECT_RECALL_DAYS, buildQuoteFollowup } from '../../utils/quoteFollowupPlan.js'
import { quotesReplacedBy, QUOTE_LOST_REASONS, quoteRejectPatch, withoutBooked, quoteFollowItems, promoUntilOf } from '../../utils/quoteQuestions.js'
import { escHtml as __escA } from '../../utils/escape.js'
import { escHtml } from '../../utils/escape.js'
import { salesOptionsHtml } from '../../utils/defaultSalesperson.js'
import { kpi } from '../../utils/kpiCard.js'
import { quoteText } from '../../utils/quoteText.js'
import { newShareToken, quoteShareUrl, quoteShareMessage, quoteViewBadge, viewedFollowText, quoteLinkWeekLine, quoteLinkLift } from '../../utils/quoteShare.js'
import { printVehicleQuote } from '../../utils/vehicleQuoteDoc.js'
import { loadContactPrefs } from '../../utils/marketingOptOut.js'
import { sendToCustomer, lineUidFor } from '../../utils/customerSend.js'
import { copyText } from '../../utils/copyText.js'
import { callLink } from '../../utils/callLink.js'
import { buildCallQueue, openCallQueue } from '../../utils/callQueue.js'
import { addDaysBangkok as addDays } from '../../utils/format.js'
import { priceNext, quoteUntil } from '../../utils/priceNext.js'
import { approvedDiscountFor } from '../../utils/quoteLineCmd.js'
import { matchCustomers, uniqueByPhone, customerFullName } from '../../utils/customerPick.js'
import { orderNeeds, stockForModel, modelKey } from '../../utils/orderNeeds.js'
import { programsForCar, carSummary, bestRates, CUSTOMER_TYPES, PROGRAM_TYPES, rangeLabel, normalizeProgram } from '../../utils/salesPrograms.js'

// (v1.0.976) อ่านค่าตัวเลขจากช่อง — ช่องว่างใช้ค่าเริ่มต้น แต่ 0 คือ 0 จริง (เดิม 0% กลายเป็น 2.99%)
const numIn = (id, dflt = 0) => { const v = document.getElementById(id)?.value; if (v == null || String(v).trim() === '') return dflt; const n = Number(v); return Number.isFinite(n) ? n : dflt }

const QT_STATUS = {
  draft:    { label: 'ร่าง', color: 'secondary' },
  sent:     { label: 'ส่งแล้ว', color: 'primary' },
  accepted: { label: 'ลูกค้ายอมรับ', color: 'success' },
  rejected: { label: 'ลูกค้าปฏิเสธ', color: 'danger' },
  expired:  { label: 'หมดอายุ', color: 'secondary' },
}

const PREFILL_KEY = 'lamom_quote_prefill'

// ราคาอุปกรณ์เสริมของรถรุ่นที่เลือก — ใช้ priceByVehicle[vehicleId] ถ้ามี ไม่งั้น fallback เป็นราคาเริ่มต้น
function getAccessoryPrice(acc, vehicleId) {
  const override = acc?.priceByVehicle && vehicleId != null ? acc.priceByVehicle[vehicleId] : undefined
  return (override != null && !isNaN(override)) ? override : (acc?.price || 0)
}

// รองรับข้อมูลเก่า (accessories: ['A001','A002']) ให้แสดงผลได้เหมือนข้อมูลใหม่ (array of line items)
function normalizeAccessories(accessories) {
  if (!Array.isArray(accessories)) return []
  const catalog = getAccessories()
  return accessories.map(item => {
    if (typeof item === 'string') {
      const a = catalog.find(x => x.id === item)
      return a ? { id: a.id, name: a.name, price: a.price, free: false, source: 'catalog' } : null
    }
    return item
  }).filter(Boolean)
}

// พยายามจับคู่ "รุ่นที่สนใจ" (ข้อความอิสระจากหน้าลูกค้า) กับรถใน catalog
const matchVehicle = label => pickVehicle(getVehicles(), label)

export default async function QuotationBuilderPage(container) {
  const myGen = container.__routerGen
  seedDemoData()

  // ── อ่านและ consume sessionStorage prefill (ครั้งเดียวต่อการเข้าหน้า) ──────────
  let prefillData = null
  try {
    const raw = sessionStorage.getItem(PREFILL_KEY)
    if (raw) {
      sessionStorage.removeItem(PREFILL_KEY)
      prefillData = JSON.parse(raw)
    }
  } catch (e) { prefillData = null }

  let quotes = []
  let statusFilter = 'all'
  // (v1.0.1073) ?status=sent → เปิดหน้ามาพร้อมตัวกรองสถานะ (ลิงก์จาก LAMI)
  try { const st = new URLSearchParams(location.search).get('status'); if (st && (QT_STATUS[st] || st === 'chase' || st === 'vcheck')) statusFilter = st } catch (e) { /* ใช้ค่าเริ่มต้น */ }
  let loading = true
  let shopFee = null // ค่าจดทะเบียนที่ร้านตั้ง (v1.0.3275) · null = ยังไม่ตั้ง
  const feeP = loadRegFee()
  // เซลส์เห็นเฉพาะใบเสนอราคาของตัวเอง/ลูกทีม (หรือที่ตัวเองสร้าง) — ผู้บริหาร/เจ้าของเห็นทั้งหมด
  const visScope = await getVisibilityScope()
  shopFee = await feeP
  const myDisplayName = getState('user')?.displayName || ''

  let sheetBooked = new Set()
  let chase = new Map()
  let nextCall = new Map()
  // ปิดนัด "ติดตามใบเสนอราคา" ที่ค้างของใบนี้ (ลูกค้าตอบแล้ว ไม่ต้องโทรถามผลอีก) — ปิดไม่ได้ก็ไม่เป็นไร
  const closeQuoteFollowups = (qid, result) => closeQuoteFollowupsFor(qid, result)
  async function loadData() {
    loading = true
    // (v1.0.2327) ยิงพร้อมกัน 3 อย่าง (เดิมรอทีละอัน) — แต่ละอันพลาดแยกกันได้เหมือนเดิม
    const bksP = listDocs('bookings', companyScopeFilters(), 'createdAt', 'desc', 2000)
    const fusP = listDocs('followups', [...companyScopeFilters(), ['status', '==', 'pending']], 'dueDate', 'asc', 2000).catch(() => null)
    bksP.catch(() => {}) // กัน unhandled rejection ถ้ารายการใบเสนอพลาดก่อนถึงบรรทัดที่รอ
    try { quotes = (await listDocs('quotations', companyScopeFilters(), 'createdDate', 'desc', 2000)).filter(q => !q.deleted && scopeIncludesRecord(visScope, q.salesperson, q)) } catch (e) { quotes = [] }
    // (v1.0.1913) ลูกค้าจองแล้วใน Sheet (ใบจองไม่ได้ผูกใบเสนอ) → ป้าย "ลูกค้าจองแล้ว" ไม่ต้องตามต่อ
    try {
      const bks = await bksP
      const open = quotes.filter(q => ['draft', 'sent', 'accepted'].includes(q.status) && !q.bookingId)
      const left = new Set(withoutBooked(open, { bookings: bks }))
      sheetBooked = new Set(open.filter(q => !left.has(q)).map(q => q.id))
    } catch (e) { sheetBooked = new Set() }
    // (v1.0.1958) ใบที่ต้องตามวันนี้ (สูตรเดียวกับ 09:00/งานของฉัน) → ชิป "🔔 ต้องตาม"
    try {
      const fus = await fusP
      nextCall = new Map()
      for (const f of fus || []) if (f && !f.deleted && f.status === 'pending' && f.sourceQuotationId) { const d = String(f.dueDate || '').slice(0, 10); if (/^\d{4}-\d{2}-\d{2}$/.test(d) && (!nextCall.has(f.sourceQuotationId) || d < nextCall.get(f.sourceQuotationId))) nextCall.set(f.sourceQuotationId, d) }
      chase = new Map(quoteFollowItems(quotes.filter(q => !sheetBooked.has(q.id)), todayBangkok(), { followups: fus }).map(q => [q.id, q._why]))
    } catch { chase = new Map() }
    loading = false
    if (container.__routerGen === myGen) renderPage()
  }

  // คิวโทรจากใบที่ต้องตาม: ผูกลูกค้าแล้ว + มีเบอร์ · คนละใบ
  const QUOTE_WHY = { book: '✅ ตกลงแล้ว ยังไม่จอง', expiring: '⏳ ใบใกล้หมดอายุ', quiet: '🤫 ส่งไปนานยังเงียบ', expired: '⌛ เพิ่งหมดอายุ', promo: '🎯 แคมเปญใกล้หมด' }
  const vCheck = q => !sheetBooked.has(q.id) && needsVariantCheck(q, getVehicles()) // (v1.0.2901)
  function chaseQueue(list) {
    const seen = new Set()
    return (list || []).filter(q => q.customerId && String(q.phone || '').replace(/\D/g, '').length >= 9 && !seen.has(q.customerId) && seen.add(q.customerId))
  }

  function filtered() {
    // (v1.0.2550) 👀 = ลูกค้าเปิดลิงก์/กดปุ่มตอบ ยังไม่จอง (ล่าสุดก่อน)
    if (statusFilter === 'viewed') return quotes.filter(q => !q.bookingId && q.status !== 'rejected' && (Number(q.shareViews) > 0 || q.shareReply?.act)).sort((a, b) => String(b.shareReply?.at || b.shareLastViewAt || '').localeCompare(String(a.shareReply?.at || a.shareLastViewAt || '')))
    if (statusFilter === 'vcheck') return quotes.filter(vCheck)
    return quotes.filter(q => statusFilter === 'all' || (statusFilter === 'chase' ? chase.has(q.id) : q.status === statusFilter))
      .sort((a, b) => String(b.createdDate || '').localeCompare(String(a.createdDate || '')))
  }

  // (v1.0.1073) บรรทัดเตือนใต้วันหมดอายุ: หมดแล้ว / เหลือกี่วัน / ส่งไปกี่วัน / ยอมรับแล้วรอทำใบจอง
  function quoteHint(q, isExpired) {
    const today = addDays(0)
    const days = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000)
    let t = ''
    if (q.status === 'accepted' && !q.bookingId) t = '<span style="color:var(--success)">✅ รอทำใบจอง</span>'
    else if (!['draft', 'sent'].includes(q.status)) return ''
    else if (isExpired) t = '<span style="color:var(--danger)">⌛ หมดอายุแล้ว</span>'
    else {
      const left = /^\d{4}-\d{2}-\d{2}/.test(q.validUntil || '') ? days(today, String(q.validUntil).slice(0, 10)) : null
      if (left != null && left <= 7) t = `<span style="color:var(--warning)">⏳ ${left === 0 ? 'หมดวันนี้' : 'เหลือ ' + left + ' วัน'}</span>`
      else if (q.status === 'sent' && /^\d{4}-\d{2}-\d{2}/.test(q.sentDate || '')) { const d = days(String(q.sentDate).slice(0, 10), today); if (d > 0) t = `<span style="color:var(--text-muted)">📞 ส่งไป ${d} วัน</span>` }
    }
    // (v1.0.1960) นัดโทรถามผลครั้งถัดไปของใบนี้ (ใบที่ส่งแล้ว)
    // (v1.0.2468) แคมเปญที่ใช้ในใบนี้หมดวันไหน (ยังไม่หมดอายุ/ยังไม่รู้ผล)
    if (!isExpired && ['draft', 'sent'].includes(q.status) && /^\d{4}-\d{2}-\d{2}/.test(q.promoUntil || '') && String(q.promoUntil).slice(0, 10) >= today) { const pl = days(today, String(q.promoUntil).slice(0, 10)); t += `${t ? '<br>' : ''}<span style="color:${pl <= 3 ? 'var(--danger)' : 'var(--text-muted)'}">🎯 แคมเปญหมด ${formatDate(q.promoUntil)}${pl <= 3 ? (pl === 0 ? ' (วันนี้)' : ` (อีก ${pl} วัน)`) : ''}</span>` }
    const nc = q.status === 'sent' ? nextCall.get(q.id) : ''
    if (nc) t += `${t ? '<br>' : ''}<span style="color:${nc < today ? 'var(--danger)' : 'var(--text-muted)'}">📅 นัดโทร ${formatDate(nc)}${nc < today ? ' (เลยแล้ว)' : ''}</span>`
    return t ? `<div style="font-size:0.7rem;margin-top:2px">${t}</div>` : ''
  }

  function renderPage() {
    if (loading) {
      container.innerHTML = `<div class="page-content"><div class="empty-state"><div class="empty-icon">⏳</div><div class="empty-title">กำลังโหลด...</div></div></div>`
      return
    }
    const list = filtered()
    // (v1.0.1943) อัตราปิดได้ = ตกลง ÷ ใบที่รู้ผลแล้ว (ตกลง+ไม่เอา) — ตรงกับ Quote Win Rate ในหน้าวิเคราะห์ ไม่นับใบที่ยังรอผล
    // (v1.0.3255) "ยอมรับ" กับมูลค่าใช้ชุดเดียวกับอัตราปิดได้ — ใบที่กลายเป็นใบจองแล้วนับด้วย
    const won = quotes.filter(q => q.status === 'accepted' || q.bookingId || sheetBooked.has(q.id))
    const nWon = won.length
    const totalValue = won.reduce((a, q) => a + (Number(q.finalPrice) || 0), 0)
    const nLost = quotes.filter(q => q.status === 'rejected' && !q.bookingId && !sheetBooked.has(q.id)).length
    const convRate = nWon + nLost ? Math.round(nWon / (nWon + nLost) * 100) : 0
    const qtActions = q => `<div style="display:flex;gap:4px;flex-wrap:wrap">
                      <button class="btn btn-xs btn-secondary open-qt-btn" data-id="${q.id}">📄 ดูใบ</button>
                      ${q.status === 'draft' ? `<button class="btn btn-xs btn-primary send-qt-btn" data-id="${q.id}" title="คัดลอกข้อความใบเสนอราคาไปวางใน LINE แล้วบันทึกว่าส่งแล้ว">📤 ส่ง LINE</button>` : ''}
                      ${q.status === 'sent' ? `<button class="btn btn-xs btn-success accept-qt-btn" data-id="${q.id}">✓ ยอมรับ</button>` : ''}
                      ${q.bookingId ? `<button class="btn btn-xs btn-secondary book-qt-btn" data-id="${q.id}" title="เปิดใบจองของใบเสนอราคานี้">📝 ใบจอง</button>` : q.status !== 'rejected' ? `<button class="btn btn-xs btn-success book-qt-btn" data-id="${q.id}" title="จองจากใบเสนอราคานี้ ไม่ต้องกรอกซ้ำ">📝 จองเลย</button>` : ''}
                      <button class="btn btn-xs btn-danger del-qt-btn" data-id="${q.id}" title="ลบใบเสนอราคา">🗑</button>
                    </div>`
    const isExp = q => q.validUntil < addDays(0) && !['accepted','rejected'].includes(q.status)

    container.innerHTML = `
      <div class="page-content animate-slide fx-page">
        <section class="fx-hero fx-compact">
        <div class="page-header">
          <div>
            <div class="page-title">📄 ใบเสนอราคา</div>
            <div class="page-subtitle">สร้าง ส่ง และติดตามใบเสนอราคาให้ลูกค้า</div>
          </div>
          <div class="page-actions">
            <button class="btn btn-ghost btn-sm" id="qt-trash-btn" title="ดูรายการที่ลบไป และกดกู้คืน">♻️ รายการที่ลบ</button>
            ${visScope.unrestricted || visScope.companyOnly ? '<button class="btn btn-ghost btn-sm" id="qt-regfee-btn">⚙ ค่าจดทะเบียน</button>' : ''}
            ${quotes.length ? '<button class="btn btn-secondary" id="export-btn">📥 ส่งออก</button>' : ''}
            <button class="btn btn-primary" id="add-qt-btn">+ สร้างใบเสนอราคา</button>
          </div>
        </div>
        </section>

        ${!quotes.length ? `<div class="card empty-state" style="padding:40px 20px;text-align:center">
          <div class="empty-icon">📄</div>
          <div class="empty-title">ยังไม่มีใบเสนอราคา</div>
          <div class="empty-desc" style="margin-bottom:14px">สร้างใบแรกได้เลย ระบบคำนวณดาวน์/ผ่อนให้ และนัดโทรถามผลให้อัตโนมัติหลังกดส่ง</div>
          <button class="btn btn-primary" id="add-qt-empty">+ สร้างใบเสนอราคา</button>
        </div>` : ''}
        <!-- ยังไม่มีใบเสนอราคาเลย: ซ่อนตัวเลข 0 / ปุ่มกรอง / ตารางว่าง ให้เหลือการ์ดชวนสร้างใบแรกอย่างเดียว -->
        <div ${quotes.length ? '' : 'hidden'}>
        <div class="kpi-grid" style="grid-template-columns:repeat(auto-fit,minmax(min(150px,100%),1fr));margin-bottom:16px">
          ${kpi('📄 ทั้งหมด', quotes.length, 'primary')}
          ${kpi('✅ ยอมรับ', nWon, 'success')}
          ${kpi('💰 มูลค่ายอมรับ', formatCurrency(totalValue), 'success')}
          ${kpi(nWon + nLost ? `📈 อัตราปิดได้ (${nWon} จาก ${nWon + nLost} ใบที่รู้ผล)` : '📈 อัตราปิดได้', (nWon + nLost ? convRate + '%' : '—'), convRate >= 50 ? 'success' : 'warning')}
        </div>

        <div class="chip-scroll" style="overflow-x:auto;display:flex;gap:4px;margin-bottom:12px;flex-wrap:wrap">
          <button class="btn btn-sm ${statusFilter==='all'?'btn-primary':'btn-secondary'} sf-btn" data-s="all">ทั้งหมด (${quotes.length})</button>
          ${chase.size || statusFilter === 'chase' ? `<button class="btn btn-sm ${statusFilter==='chase'?'btn-primary':'btn-secondary'} sf-btn" data-s="chase" title="ตกลงแล้วยังไม่จอง / ใกล้หมดอายุ / ส่งไปนานยังเงียบ / เพิ่งหมดอายุ">🔔 ต้องตาม (${chase.size})</button>` : ''}
          ${(n => n || statusFilter === 'viewed' ? `<button class="btn btn-sm ${statusFilter==='viewed'?'btn-primary':'btn-secondary'} sf-btn" data-s="viewed" title="ลูกค้าเปิดลิงก์ใบเสนอ หรือกดปุ่มตอบ ยังไม่จอง">👀 ลูกค้าเปิดดู (${n})</button>` : '')(quotes.filter(q => !q.bookingId && q.status !== 'rejected' && (Number(q.shareViews) > 0 || q.shareReply?.act)).length)}
          ${Object.entries(QT_STATUS).map(([k,v]) => { const n = quotes.filter(q => q.status === k).length; return n || statusFilter === k ? `<button class="btn btn-sm ${statusFilter===k?'btn-primary':'btn-secondary'} sf-btn" data-s="${k}">${v.label} (${n})</button>` : '' }).join('')}
        </div>

        ${(k => k || statusFilter === 'vcheck' ? `<div id="qt-vcheck" style="margin-bottom:10px;padding:10px 12px;border-radius:var(--radius-sm);background:var(--warning-dim);font-size:0.82rem;display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:space-between"><span style="flex:1 1 200px;min-width:0;overflow-wrap:anywhere">${k ? `⚠️ มี ${k} ใบที่ควรเช็ครุ่นย่อย — ออกทาง LINE เป็นรุ่นถูกสุด ถ้าลูกค้าขอรุ่นสูงกว่า ราคาในใบอาจผิด` : '✅ เช็ครุ่นย่อยครบทุกใบแล้ว'}</span><button type="button" class="btn btn-secondary btn-sm sf-btn" data-s="${statusFilter === 'vcheck' ? 'all' : 'vcheck'}">${statusFilter === 'vcheck' ? 'ดูทั้งหมด' : 'ดูใบเหล่านี้'}</button></div>` : '')(quotes.filter(vCheck).length)}
        ${statusFilter === 'viewed' && quoteLinkWeekLine(quotes) ? `<div class="qt-linkstat" style="margin-bottom:10px;padding:8px 10px;border-radius:var(--radius-sm);background:var(--primary-dim);font-size:0.8rem;overflow-wrap:anywhere">${escHtml(quoteLinkWeekLine(quotes))}${(l => l ? '<br>' + escHtml(l.text) : '')(quoteLinkLift(quotes.map(q => sheetBooked.has(q.id) ? { ...q, bookingId: q.bookingId || 'sheet' } : q), todayBangkok()))}</div>` : ''}
        ${statusFilter === 'chase' && chaseQueue(list).length >= 2 ? `<button type="button" class="btn btn-primary" id="qt-callq" style="width:100%;margin-bottom:10px;padding:12px">📞 โทรไล่ทีละคน · ${chaseQueue(list).length} คน</button>` : ''}
        <!-- (v1.0.1943) มือถือ: การ์ดแทนตาราง 9 คอลัมน์ ที่ต้องเลื่อนข้างถึงจะเห็นสถานะ/ปุ่ม -->
        <div class="qt-cards">
          ${list.map(q => { const st = QT_STATUS[q.status], ex = isExp(q); return `<div class="card qt-doc" data-st="${escHtml(q.status || '')}" style="padding:10px 12px;margin-bottom:8px">
            <div style="display:flex;justify-content:space-between;gap:8px;align-items:flex-start">
              <div style="min-width:0">
                <div style="font-weight:600;font-size:0.9rem;overflow-wrap:anywhere">${escHtml(q.customerName)}${q.customerId ? ' <span style="font-size:0.7rem">🔗</span>' : ''}</div>
                <div style="font-size:0.78rem;color:var(--text-muted);overflow-wrap:anywhere">${escHtml(q.vehicleLabel)}${q.color ? ' · ' + escHtml(q.color) : ''}</div>
              </div>
              <span class="badge badge-${st?.color ?? 'secondary'}" style="flex-shrink:0">${st?.label ?? '-'}</span>
            </div>
            <div style="display:flex;flex-wrap:wrap;gap:4px 12px;font-size:0.8rem;margin:6px 0">
              <span class="qt-doc-price" style="font-weight:700;color:var(--success)">${formatCurrency(q.finalPrice)}</span>
              ${q.monthlyPayment ? `<span class="qt-doc-mo">ผ่อน ${formatCurrency(q.monthlyPayment)}/ด.</span>` : isCashQuote(q) ? '<span class="qt-doc-mo">💵 เงินสด</span>' : ''}
              <span style="color:var(--text-muted)">ออก ${formatDate(q.createdDate)}</span>
              <span style="color:${ex ? 'var(--danger)' : 'var(--text-muted)'}">หมด ${formatDate(q.validUntil)}${quoteHint(q, ex)}</span>
            </div>
            ${sheetBooked.has(q.id) ? '<div style="margin-bottom:6px"><span class="badge badge-success" style="font-size:0.62rem">📝 ลูกค้าจองแล้ว</span></div>' : ''}
            ${quoteViewBadge(q) ? `<div class="qt-viewed" style="margin-bottom:6px;font-size:0.75rem;color:var(--primary);overflow-wrap:anywhere">${escHtml(quoteViewBadge(q))}</div>` : ''}
            <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap">${q.phone ? `<span style="font-size:0.78rem">${callLink(q.phone, q.customerName, { cid: q.customerId || '' })}</span>` : ''}${qtActions(q)}</div>
          </div>` }).join('')}
          ${!list.length ? '<div class="card" style="text-align:center;padding:24px;color:var(--text-muted)">ไม่พบใบเสนอราคา</div>' : ''}
        </div>
        <div class="card qt-table" style="padding:0;overflow:hidden">
          <div class="table-wrap"><table class="table">
            <thead><tr><th>วันที่</th><th>ลูกค้า</th><th>รถ</th><th class="text-right">ราคาสุทธิ</th><th class="text-right">ดาวน์</th><th class="text-right">ผ่อน/เดือน</th><th>วันหมดอายุ</th><th>สถานะ</th><th></th></tr></thead>
            <tbody>
              ${list.map(q => {
                const st = QT_STATUS[q.status]
                const isExpired = q.validUntil < addDays(0) && !['accepted','rejected'].includes(q.status)
                return `<tr>
                  <td style="font-size:0.8rem;white-space:nowrap" title="${escHtml(q.id)}">${formatDate(q.createdDate)}</td>
                  <td>
                    <div style="font-weight:600;font-size:0.85rem">${escHtml(q.customerName)}${q.customerId ? ' <span title="ลิงค์กับข้อมูลลูกค้า" style="font-size:0.7rem">🔗</span>' : ''}</div>
                    <div style="font-size:0.72rem;color:var(--text-muted)">${callLink(q.phone, q.customerName, { cid: q.customerId || '' })}</div>${sheetBooked.has(q.id) ? '<div><span class="badge badge-success" style="font-size:0.62rem;margin-top:3px" title="พบใบจองของลูกค้าคนนี้ (จากเบอร์/รหัสลูกค้า) หลังวันออกใบเสนอ — ไม่ต้องตามต่อ">📝 ลูกค้าจองแล้ว</span></div>' : ''}${quoteViewBadge(q) ? `<div class="qt-viewed" style="font-size:0.7rem;color:var(--primary);margin-top:3px">${escHtml(quoteViewBadge(q))}</div>` : ''}
                  </td>
                  <td>
                    <div style="font-size:0.85rem">${escHtml(q.vehicleLabel)}</div>
                    <div style="font-size:0.72rem;color:var(--text-muted)">${escHtml(q.color)}</div>
                  </td>
                  <td class="text-right" style="font-weight:700;color:var(--success)">${formatCurrency(q.finalPrice)}</td>
                  <td class="text-right" style="font-size:0.82rem">${isCashQuote(q) ? '💵 เงินสด' : formatCurrency(q.downPayment)}</td>
                  <td class="text-right" style="font-size:0.82rem">${isCashQuote(q) || !q.monthlyPayment ? '-' : formatCurrency(q.monthlyPayment)}</td>
                  <td style="font-size:0.82rem;color:${isExpired?'var(--danger)':'inherit'}">${formatDate(q.validUntil)}${quoteHint(q, isExpired)}</td>
                  <td><span class="badge badge-${st?.color ?? 'secondary'}">${st?.label ?? '-'}</span></td>
                  <td>
                    ${qtActions(q)}
                  </td>
                </tr>`
              }).join('')}
              ${!list.length ? `<tr><td colspan="9" style="text-align:center;padding:32px;color:var(--text-muted)">ไม่พบใบเสนอราคา</td></tr>` : ''}
            </tbody>
          </table></div>
        </div>
        </div>
      </div>
    `

    container.querySelectorAll('.sf-btn').forEach(b => b.addEventListener('click', () => { statusFilter = b.dataset.s; renderPage() }))
    // (v1.0.2220) 🔔 ต้องตาม → 📞 โทรไล่ทีละคน (ใบที่ผูกลูกค้าแล้ว) วางสายเลือกผล → คนถัดไป
    container.querySelector('#qt-callq')?.addEventListener('click', () => {
      const qs = chaseQueue(filtered())
      const pseudo = qs.map(q => ({ _pseudo: true, id: q.customerId, name: q.customerName || 'ลูกค้า', phone: q.phone, interestedModel: q.vehicleLabel || '', notes: `📄 ใบเสนอราคา ${QT_STATUS[q.status]?.label || ''}${q.finalPrice ? ' · ฿' + Number(q.finalPrice).toLocaleString('en-US') : ''}`.trim() }))
      openCallQueue(buildCallQueue(qs.map(q => ({ cid: q.customerId, why: QUOTE_WHY[chase.get(q.id)] || '🔔 ต้องตาม' })), pseudo), {
        onOpen: c => navigate('/crm/customers?id=' + encodeURIComponent(c.id)),
      })
    })
    document.getElementById('add-qt-btn')?.addEventListener('click', () => openCreateForm())
    document.getElementById('add-qt-empty')?.addEventListener('click', () => openCreateForm())
    document.getElementById('qt-regfee-btn')?.addEventListener('click', () => askRegFee(fee => { shopFee = fee }))
    document.getElementById('qt-trash-btn')?.addEventListener('click', () => openTrash('quotations', { canSee: q => scopeIncludesRecord(visScope, q.salesperson, q), onDone: () => loadData() }))
    document.getElementById('export-btn')?.addEventListener('click', () => {
      exportToExcel(quotes.map(q => ({
        เลขที่: q.id, ลูกค้า: q.customerName, customerId: q.customerId || '', รถ: q.vehicleLabel,
        ราคารถ: q.basePrice, ค่าจดทะเบียน: q.regFee || 0, ราคาสุทธิ: q.finalPrice, ดาวน์: q.downPayment, ผ่อน: q.monthlyPayment, การชำระ: isCashQuote(q) ? 'เงินสด' : 'ผ่อน',
        สถานะ: QT_STATUS[q.status]?.label,
        // (v1.0.1961) ข้อมูลที่ใช้ตามงาน/วิเคราะห์ผลต่อใน Excel
        วันที่ออก: formatDate(q.createdDate), เซลส์: q.salesperson || '', เบอร์: q.phone || '', หมดอายุ: formatDate(q.validUntil),
        เหตุผลที่ไม่เอา: q.rejectReason || '', ใบจอง: q.bookingId ? 'มีแล้ว' : sheetBooked.has(q.id) ? 'จองแล้ว (Sheet)' : '', นัดโทรถัดไป: nextCall.get(q.id) ? formatDate(nextCall.get(q.id)) : ''
      })), 'quotations')
    })
    tapToOpen(container, '.qt-doc', '.open-qt-btn') // (v1.0.2356) แตะทั้งการ์ดเพื่อเปิดใบเสนอ
    container.querySelectorAll('.open-qt-btn').forEach(b => b.addEventListener('click', () => {
      const q = quotes.find(x => x.id === b.dataset.id); if (q) openQuoteDetail(q)
    }))
    container.querySelectorAll('.send-qt-btn').forEach(b => b.addEventListener('click', async () => {
      const q = quotes.find(x => x.id === b.dataset.id)
      if (!q) return
      await markSent(q)
    }))
    container.querySelectorAll('.accept-qt-btn').forEach(b => b.addEventListener('click', async () => {
      const q = quotes.find(x => x.id === b.dataset.id)
      if (!q) return
      try { await updateDocData('quotations', q.id, { status: 'accepted', acceptedAt: new Date().toISOString() }); await closeQuoteFollowups(q.id, 'ลูกค้าตกลงตามใบเสนอราคา'); showToast(`✅ ${q.customerName} ยอมรับใบเสนอราคาแล้ว!`, 'success'); await loadData() }
      catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
    }))
    container.querySelectorAll('.book-qt-btn').forEach(b => b.addEventListener('click', () => {
      const q = quotes.find(x => x.id === b.dataset.id)
      navigate(q?.bookingId ? '/crm/bookings?id=' + encodeURIComponent(q.bookingId) : '/crm/bookings?fromQuote=' + encodeURIComponent(b.dataset.id))
    }))
    container.querySelectorAll('.del-qt-btn').forEach(b => b.addEventListener('click', async () => {
      const q = quotes.find(x => x.id === b.dataset.id)
      if (!q) return
      const ok = await confirmDialog({ title: '🗑 ลบใบเสนอราคา', message: `ลบใบเสนอราคา ${q.id} ของ "${escHtml(q.customerName)}" ออกจากระบบ? (กู้คืนได้ที่ ♻️ รายการที่ลบ)`, confirmText: 'ลบ', danger: true })
      if (!ok) return
      try {
        await softDelete('quotations', q.id)
        closeQuoteFollowups(q.id, QUOTE_DELETED_RESULT) // (v1.0.2797) ไม่ต้องเตือนให้ตามใบที่ลบ
        showToast('🗑 ลบใบเสนอราคาแล้ว', 'warning')
        if (container.__routerGen !== myGen) return
        await loadData()
      } catch (e) { showToast('ลบไม่สำเร็จ', 'error') }
    }))
  }

  // (v1.0.1072) "ส่ง" = คัดลอกข้อความใบเสนอราคา (วางใน LINE ได้ทันที) + บันทึกว่าส่งแล้ว + นัดโทรถามผล — แตะครั้งเดียว
  // คัดลอกก่อน await อื่น เพื่อให้เบราว์เซอร์มือถือยังนับว่าเป็นการกดของผู้ใช้
  async function markSent(q) {
    // (v1.0.1365) ปุ่มชื่อ "ส่ง LINE" แต่เดิมแค่คัดลอก — ตอนนี้ลูกค้าผูก LINE กับร้านแล้ว (ตามเบอร์ในใบเสนอราคา) ส่งเข้า LINE ให้เลย
    // (v1.0.2544) แนบลิงก์ใบเสนอออนไลน์ไปด้วย — ลูกค้ากดจอง/นัดได้ในหน้าเดียว และเซลส์รู้เมื่อลูกค้าเปิด
    const tok = q.shareToken || newShareToken()
    const txt = quoteText(q, normalizeAccessories(q.accessories)) + `\n📄 ดูใบเสนอออนไลน์ กดจอง/นัดดูรถได้: ${quoteShareUrl(tok)}`
    let pushed = false
    if (q.phone) {
      try {
        const prefs = await loadContactPrefs()
        if (lineUidFor(q.phone, prefs)) { if (!q.shareToken) { const s = { shareToken: tok, shareAt: new Date().toISOString() }; await updateDocData('quotations', q.id, s); Object.assign(q, s) } /* (v1.0.2803) เก็บรหัสลิงก์ก่อนส่ง */ await sendToCustomer(q.phone, txt, prefs); pushed = true }
      } catch { showToast('❌ ส่ง LINE ไม่สำเร็จ — คัดลอกข้อความให้แทน', 'error') }
    }
    const copied = pushed || await copyText(txt, '', '')
    try {
      if (q.status === 'draft') await updateDocData('quotations', q.id, { status: 'sent', sentDate: todayBangkok(), ...(pushed ? { sentVia: 'LINE' } : {}), ...(q.shareToken ? {} : { shareToken: tok, shareAt: new Date().toISOString() }) })
      else if (!q.shareToken) await updateDocData('quotations', q.id, { shareToken: tok, shareAt: new Date().toISOString() })
      const fu = q.status === 'draft' ? await scheduleQuoteFollowup(q) : null
      // (v1.0.2797) ส่งใบใหม่รุ่นเดียวกันแล้ว → นัดตามของใบเก่าปิดเลย (ไม่งั้นเตือนให้โทรคนเดียว 2 ครั้ง)
      if (fu) for (const x of quotesReplacedBy(q, quotes)) closeQuoteFollowups(x.id, 'ส่งใบเสนอราคาใบใหม่แล้ว')
      showToast(`${pushed ? `💚 ส่งใบเสนอราคาเข้า LINE ของ ${q.customerName || 'ลูกค้า'} แล้ว` : copied ? '📋 ลูกค้ายังไม่ได้ผูก LINE กับร้าน — คัดลอกใบเสนอราคาแล้ว วางใน LINE ส่งลูกค้าได้เลย' : '📤 บันทึกว่าส่งแล้ว (คัดลอกไม่สำเร็จ กดเปิดใบเสนอราคาเพื่อคัดลอกเอง)'}${fu ? ' · นัดโทรถามผลอีก 2 วัน' : ''}`, copied ? 'success' : 'warning')
      await loadData()
    } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
  }

  function openQuoteDetail(q) {
    const st = QT_STATUS[q.status]
    const accItems = normalizeAccessories(q.accessories)
    const paidItems = accItems.filter(i => !i.free)
    const freeItems = accItems.filter(i => i.free)
    const accTotal = paidItems.reduce((a, i) => a + (i.price || 0), 0)
    const regFee = q.regFee || 0
    const vat = Math.round((q.basePrice || 0) * 7 / 107)
    const related = q.customerId ? quotes.filter(x => x.id !== q.id && x.customerId === q.customerId) : []

    const { el } = openModal({
      title: '📄 ใบเสนอราคา — ' + escHtml(q.customerName || 'ลูกค้า'), // (v1.0.1072) เดิมโชว์ไอดีระบบยาวๆ อ่านไม่ออก
      size: 'lg',
      footer: `${!q.bookingId ? `<button class="btn btn-secondary" id="qt-edit" title="${quoteEditable(q) ? 'แก้ตัวเลขในใบนี้ได้เลย' : 'เปิดฟอร์มที่กรอกตามใบนี้ให้แล้ว แก้แล้วบันทึกเป็นใบใหม่ ใบเดิมยังอยู่'}">${quoteEditable(q) ? '✏️ แก้ไข' : '✏️ แก้แล้วออกใบใหม่'}</button>` : ''}<button class="btn btn-secondary" id="qt-show" title="หันจอให้ลูกค้าดูราคา/ค่างวดตัวใหญ่">📺 โชว์ลูกค้า</button><button class="btn btn-secondary" id="qt-print">🖨 พิมพ์</button><button class="btn btn-secondary" id="qt-copy">📋 คัดลอกส่งลูกค้า</button>${q.shareReply?.act === 'plan' && q.shareReply.term && !q.bookingId ? `<button class="btn btn-primary" id="qt-replan" title="เปิดฟอร์มใบใหม่ ใส่ดาวน์/งวดที่ลูกค้าเลือกในลิงก์ให้แล้ว">🔁 ทำใบใหม่ตามที่ลูกค้าขอ</button>` : ''}${q.status !== 'rejected' ? '<button class="btn btn-secondary" id="qt-link" title="ลิงก์ให้ลูกค้าเปิดดูใบเสนอในมือถือ กดจอง/นัดดูรถได้ — ลูกค้าเปิดเมื่อไหร่ LINE แจ้งเซลส์ทันที">🔗 ลิงก์ให้ลูกค้า</button>' : ''}${q.status === 'draft' ? '<button class="btn btn-primary" id="qt-send">📤 ส่ง LINE + บันทึกว่าส่งแล้ว</button>' : ''}${['draft', 'sent'].includes(q.status) ? '<button class="btn btn-success" id="qt-accept">✓ ลูกค้ายอมรับ</button>' : ''}${q.status === 'sent' ? '<button class="btn btn-secondary" id="qt-think" title="ลูกค้ายังไม่ตัดสินใจ — เลื่อนนัดโทรถามผลไปอีก 3 วัน">🤔 ยังคิดอยู่</button>' : ''}${['draft', 'sent', 'accepted'].includes(q.status) && !q.bookingId ? '<button class="btn btn-secondary" id="qt-reject">✗ ลูกค้าไม่เอา</button>' : ''}${['draft', 'sent', 'accepted'].includes(q.status) && !q.bookingId && String(q.validUntil || '') <= addDays(7) ? '<button class="btn btn-secondary" id="qt-extend">⏳ ต่ออายุ 30 วัน</button>' : ''}${q.status === 'accepted' && quoteFinHint(q) ? '<button class="btn btn-secondary" id="qt-fin" title="เปิดฟอร์มยื่นไฟแนนซ์ กรอกชื่อ รุ่น ราคา ดาวน์ งวด จากใบเสนอนี้ให้แล้ว">🏦 ยื่นไฟแนนซ์</button>' : ''}${q.status !== 'rejected' ? `<button class="btn btn-success" id="qt-book">${q.bookingId ? '📝 เปิดใบจอง' : '📝 ทำใบจอง'}</button>` : ''}`,
      body: `<div class="qt-view">
        ${vCheck(q) ? `<div id="qt-vbox" style="margin-bottom:10px;padding:10px 12px;border-radius:var(--radius-sm);background:var(--warning-dim);font-size:0.82rem;overflow-wrap:anywhere">⚠️ ใบนี้ออกทาง LINE เป็นรุ่นถูกสุด (${escHtml(q.variant)}) — ลูกค้าขอรุ่นนี้ใช่ไหม<div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:8px"><button type="button" class="btn btn-secondary btn-sm" id="qt-vok">✓ รุ่นนี้ถูกแล้ว</button><button type="button" class="btn btn-secondary btn-sm" id="qt-vfix">✏️ ไม่ใช่ เปลี่ยนรุ่น</button></div></div>` : ''}
        ${quoteViewBadge(q) ? `<div class="qt-viewed" style="margin-bottom:10px;padding:8px 10px;border-radius:var(--radius-sm);background:var(--primary-dim);font-size:0.82rem;overflow-wrap:anywhere;display:flex;flex-wrap:wrap;gap:6px;align-items:center;justify-content:space-between"><span>${escHtml(quoteViewBadge(q))}</span>${q.status !== 'rejected' && !q.bookingId ? '<button class="btn btn-secondary btn-xs" id="qt-vmsg" title="คัดลอกข้อความทักลูกค้าตามที่ลูกค้าเปิดดู/กดไว้">💬 ข้อความทักลูกค้า</button>' : ''}</div>` : ''}
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(260px,100%),1fr));gap:14px;margin-bottom:14px">
          <div>
            <div style="font-size:0.75rem;font-weight:700;color:var(--text-muted);margin-bottom:6px">ลูกค้า</div>
            ${row('ชื่อ', escHtml(q.customerName))}${row('โทร', callLink(q.phone, q.customerName, { cid: q.customerId || '' }) || '-')}${row('เซลส์', escHtml(q.salesperson))}${row('สถานะ', `<span class="badge badge-${st?.color ?? 'secondary'}">${st?.label ?? '-'}</span>`)}${q.status === 'rejected' && q.rejectReason ? row('เหตุผล', escHtml(q.rejectReason + (q.rejectNote ? ' · ' + q.rejectNote : ''))) : ''}
            ${q.customerId ? `<button class="btn btn-xs btn-secondary" id="qt-view-customer" style="margin-top:6px">👤 ดูข้อมูลลูกค้า</button>` : ''}
          </div>
          <div>
            <div style="font-size:0.75rem;font-weight:700;color:var(--text-muted);margin-bottom:6px">รถที่เสนอ</div>
            ${row('รุ่น', escHtml(q.vehicleLabel))}${row('สี', escHtml(q.color || '-'))}${row('ราคารถ (รวม VAT)', formatCurrency(q.basePrice))}
            ${row('VAT (7%, รวมในราคารถแล้ว)', `<span style="color:var(--text-muted)">${formatCurrency(vat)}</span>`)}
            ${row('ค่าจดทะเบียน', formatCurrency(regFee))}
            ${row('ส่วนลด', q.discount ? `<span style="color:var(--success)">- ${formatCurrency(q.discount)}</span>` : '-')}
            ${row('เทิร์นอิน', q.tradeIn ? `<span style="color:var(--success)">- ${formatCurrency(q.tradeIn)}</span>` : '-')}
            ${(() => { // (v1.0.2388) ราคาสุทธิไม่ตรงกับรายการ (ลดผ่าน LINE/LAMI) → แสดงส่วนต่างเหมือนใบพิมพ์
              const gap = Math.round((Number(q.basePrice) || 0) + regFee + paidItems.reduce((t, a) => t + (Number(a.price) || 0), 0) - (Number(q.discount) || 0) - (Number(q.tradeIn) || 0) - (Number(q.finalPrice) || 0))
              return Number(q.basePrice) > 0 && Number(q.finalPrice) > 0 && Math.abs(gap) >= 1 ? row(gap > 0 ? 'ส่วนลดเพิ่มเติม' : 'ค่าใช้จ่ายอื่น', gap > 0 ? `<span style="color:var(--success)">- ${formatCurrency(gap)}</span>` : formatCurrency(-gap)) : ''
            })()}
          </div>
        </div>
        <div style="font-size:0.7rem;color:var(--text-muted);margin:-8px 0 12px;font-style:italic">
          * ราคารถของไทยรวม VAT 7% ไว้ในราคาแล้วตามกฎหมาย บรรทัด VAT ด้านบนเป็นตัวเลขแสดงยอดภาษีที่แฝงอยู่ในราคาเพื่อความโปร่งใส ไม่ใช่ค่าใช้จ่ายที่บวกเพิ่ม
        </div>
        ${accItems.length ? `<div style="margin-bottom:12px">
          <div style="font-size:0.78rem;font-weight:700;margin-bottom:6px">อุปกรณ์เสริม</div>
          ${paidItems.map(a => `<div style="display:flex;justify-content:space-between;padding:4px 0;border-bottom:1px solid var(--border);font-size:0.8rem"><span>✓ ${escHtml(a.name)}${a.source === 'custom' ? ' <span style="color:var(--text-muted);font-size:0.7rem">(พิมพ์เอง)</span>' : ''}</span><span>${formatCurrency(a.price)}</span></div>`).join('')}
          ${freeItems.map(a => `<div style="display:flex;justify-content:space-between;padding:4px 0;border-bottom:1px solid var(--border);font-size:0.8rem;color:var(--text-muted)"><span>🎁 ${escHtml(a.name)}</span><span><span style="text-decoration:line-through">${formatCurrency(a.price)}</span> <span class="badge badge-success" style="font-size:0.65rem">แถมฟรี</span></span></div>`).join('')}
          <div style="display:flex;justify-content:space-between;font-size:0.8rem;font-weight:700;margin-top:4px"><span>รวมอุปกรณ์ (เฉพาะรายการซื้อเพิ่ม)</span><span>${formatCurrency(accTotal)}</span></div>
        </div>` : ''}
        <div class="qt-view-tot" style="background:var(--primary-dim);border-radius:var(--radius-sm);padding:12px;display:grid;grid-template-columns:repeat(auto-fit,minmax(min(150px,100%),1fr));gap:12px">
          ${kpi('💰 ราคาสุทธิ', formatCurrency(q.finalPrice), 'success')}
          ${isCashQuote(q) ? kpi('💵 การชำระ', 'เงินสด', 'primary') : kpi('💳 เงินดาวน์', formatCurrency(q.downPayment), 'primary') + kpi('📅 ผ่อน/เดือน', q.monthlyPayment > 0 ? formatCurrency(q.monthlyPayment) : 'ยังไม่ระบุดอกเบี้ย', 'warning')}
        </div>
        <div style="margin-top:10px;font-size:0.78rem;display:flex;justify-content:space-between">
          <span style="color:var(--text-muted)">สร้างวันที่: ${formatDate(q.createdDate)}</span>
          <span style="color:var(--text-muted)">ใช้ได้ถึง: ${formatDate(q.validUntil)}${/^\d{4}-\d{2}-\d{2}/.test(q.promoUntil || '') ? ` · 🎯 แคมเปญถึง ${formatDate(q.promoUntil)}` : ''}</span>
        </div>
        ${related.length ? `<div style="margin-top:14px;border-top:1px solid var(--border);padding-top:10px">
          <div style="font-size:0.78rem;font-weight:700;margin-bottom:6px">📄 ใบเสนอราคาอื่นของลูกค้ารายนี้ (${related.length})</div>
          ${related.map(r => `<div class="qt-related-item" data-id="${r.id}" style="display:flex;justify-content:space-between;padding:5px 8px;border:1px solid var(--border);border-radius:var(--radius-sm);margin-bottom:4px;font-size:0.78rem;cursor:pointer">
            <span>${escHtml(r.id)} — ${escHtml(r.vehicleLabel)}</span>
            <span>${formatCurrency(r.finalPrice)} <span class="badge badge-${QT_STATUS[r.status]?.color ?? 'secondary'}" style="font-size:0.65rem">${QT_STATUS[r.status]?.label ?? '-'}</span></span>
          </div>`).join('')}
        </div>` : ''}
      </div>`
    })

    el.querySelector('#qt-show')?.addEventListener('click', () => import('../../utils/showCustomer.js').then(m => m.openShowCustomer(m.quoteShowCard(q, formatDate))))
    el.querySelector('#qt-print')?.addEventListener('click', () => printVehicleQuote(q, accItems))
    // (v1.0.2578) คัดลอกส่งลูกค้า = แนบลิงก์ใบเสนอออนไลน์ท้ายข้อความด้วย (รู้ได้ว่าลูกค้าเปิดดู) — ใบที่ลูกค้าไม่เอาแล้วไม่แนบ
    el.querySelector('#qt-copy')?.addEventListener('click', async () => {
      const withLink = q.status !== 'rejected' && !q.deleted
      const tok = withLink ? (q.shareToken || newShareToken()) : ''
      await copyText(quoteText(q, accItems) + (tok ? `\n\n🔗 เปิดดูใบเสนอในมือถือ / กดจอง-นัดดูรถได้ที่: ${quoteShareUrl(tok)}` : ''), '📋 คัดลอกแล้ว (แนบลิงก์ให้แล้ว) วางใน LINE ส่งลูกค้าได้เลย')
      if (tok && !q.shareToken) { try { await updateDocData('quotations', q.id, { shareToken: tok, shareAt: new Date().toISOString() }); q.shareToken = tok } catch { /* ข้อความยังใช้ได้ แต่ลิงก์จะเปิดไม่เจอ */ showToast('บันทึกลิงก์ไม่สำเร็จ — กด 🔗 ลิงก์ให้ลูกค้า อีกครั้ง', 'warning') } }
    })
    // (v1.0.2557) ลูกค้าปรับดาวน์/งวดในลิงก์ → ทำใบใหม่ (ข้อมูลเดิม + ดาวน์/งวดที่ลูกค้าเลือก)
    el.querySelector('#qt-vmsg')?.addEventListener('click', () => copyText(viewedFollowText(q, todayBangkok()), '📋 คัดลอกแล้ว — วางใน LINE ส่งลูกค้าได้เลย'))
    el.querySelector('#qt-replan')?.addEventListener('click', () => {
      el.remove()
      openCreateForm(quotePrefill(q, { downPayment: q.shareReply.down, term: q.shareReply.term }))
    })
    el.querySelector('#qt-vok')?.addEventListener('click', async e => {
      e.target.disabled = true
      try { await updateDocData('quotations', q.id, { variantOk: true }); q.variantOk = true; el.querySelector('#qt-vbox')?.remove(); showToast('✓ บันทึกว่ารุ่นถูกแล้ว', 'success'); renderPage() } catch { e.target.disabled = false; showToast('บันทึกไม่สำเร็จ ลองใหม่อีกครั้ง', 'error') }
    })
    el.querySelector('#qt-vfix')?.addEventListener('click', () => el.querySelector('#qt-edit')?.click())
    // (v1.0.2829) แก้ร่างเดิม / ออกใบใหม่จากใบเดิม (ยกมาทุกช่อง)
    el.querySelector('#qt-edit')?.addEventListener('click', () => {
      el.remove()
      openCreateForm(quotePrefill(q, quoteEditable(q) ? { editId: q.id } : {}))
    })
    // (v1.0.2544) 🔗 ลิงก์ใบเสนอออนไลน์ — คัดลอกก่อน (มือถือยังนับเป็นการกด) แล้วค่อยบันทึกรหัสลงใบ
    el.querySelector('#qt-link')?.addEventListener('click', async () => {
      const tok = q.shareToken || newShareToken()
      const copied = await copyText(quoteShareMessage(q, quoteShareUrl(tok)), '', '')
      if (!q.shareToken) {
        try { await updateDocData('quotations', q.id, { shareToken: tok, shareAt: new Date().toISOString() }); q.shareToken = tok }
        catch { showToast('สร้างลิงก์ไม่สำเร็จ ลองใหม่อีกครั้ง', 'error'); return }
      }
      showToast(copied ? '🔗 คัดลอกข้อความพร้อมลิงก์แล้ว วางใน LINE ส่งลูกค้าได้เลย — ลูกค้าเปิดเมื่อไหร่ LINE แจ้งคุณทันที' : '🔗 สร้างลิงก์แล้ว: ' + quoteShareUrl(tok), copied ? 'success' : 'warning')
    })
    el.querySelector('#qt-send')?.addEventListener('click', async () => { el.remove(); await markSent(q) })
    // (v1.0.2103) ลูกค้าตกลงแบบผ่อน → ยื่นไฟแนนซ์ต่อ (ข้อมูลจากใบเสนอราคา ไม่ต้องกรอกซ้ำ)
    // (v1.0.2142) ยื่นไฟแนนซ์ไปแล้ว → ปุ่มเปลี่ยนเป็น "ดูใบยื่นไฟแนนซ์" + สถานะ (ไม่เปิดฟอร์มซ้ำ)
    if (el.querySelector('#qt-fin')) listDocs('finance_applications', companyScopeFilters(), 'submittedDate', 'desc', 500).then(apps => {
      const b = el.querySelector('#qt-fin')
      if (!b || quoteNeedsFinApp(q, apps || [])) return
      const name = String(q.customerName || '').replace(/^(?:คุณ|นาย|นางสาว|นาง|น\.ส\.)\s*/, '').trim().split(/\s+/)
      const fa = pickFinApp(apps || [], { id: q.customerId || '__none', phone: q.phone, firstName: name[0], lastName: name.slice(1).join(' ') }, { withRejected: true })
      b.textContent = '🏦 ดูใบยื่นไฟแนนซ์'; b.title = finAppLine(fa) || ''; b.dataset.has = '1'
    }).catch(() => {})
    el.querySelector('#qt-fin')?.addEventListener('click', (e) => {
      if (e.currentTarget.dataset.has) { el.remove(); navigate('/finance/application'); return }
      try { sessionStorage.setItem('lamom_finance_prefill', JSON.stringify(quoteFinPrefill(q))) } catch { /* เปิดฟอร์มเปล่า */ }
      el.remove(); navigate('/finance/application')
    })
    el.querySelector('#qt-accept')?.addEventListener('click', async () => {
      try { await updateDocData('quotations', q.id, { status: 'accepted', acceptedAt: new Date().toISOString() }); await closeQuoteFollowups(q.id, 'ลูกค้าตกลงตามใบเสนอราคา'); el.remove(); showToast(`✅ ${q.customerName} ยอมรับใบเสนอราคาแล้ว!`, 'success'); await loadData() }
      catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
    })
    // (v1.0.1949) ลูกค้ายังคิดอยู่ → เลื่อนนัดโทรถามผลของใบนี้ไป 3 วัน (ไม่มีนัด → สร้างให้) เหมือน LINE "ใบเสนอ <ชื่อ> ยังคิดอยู่"
    el.querySelector('#qt-think')?.addEventListener('click', async () => {
      const due = addDays(3), note = 'ลูกค้ายังคิดอยู่ — โทรถามอีกครั้ง'
      try {
        const fus = (await listDocs('followups', [...companyScopeFilters(), ['sourceQuotationId', '==', q.id]], 'dueDate', 'asc', 20).catch(() => [])).filter(f => f.status === 'pending' && !f.deleted)
        if (fus.length) await Promise.all(fus.map(f => updateDocData('followups', f.id, { dueDate: due, note })))
        else { const fu = buildQuoteFollowup({ ...q, status: 'draft' }, todayBangkok()); if (fu) await createDoc('followups', { ...fu, dueDate: due, note, companyId: q.companyId || myEffectiveCompanyId() }) }
        el.remove(); showToast(`📞 นัดโทรถามผลอีกครั้ง ${formatDate(due)}`, 'success')
      } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
    })
    // (v1.0.1901) ใกล้หมดอายุ/หมดแล้ว → ต่ออายุ 30 วันจากวันนี้ (เหมือน LINE "ใบเสนอ <ชื่อ> ต่ออายุ")
    el.querySelector('#qt-extend')?.addEventListener('click', async () => {
      try { await updateDocData('quotations', q.id, { validUntil: addDays(30), extendedAt: new Date().toISOString() }); el.remove(); showToast(`⏳ ต่ออายุถึง ${formatDate(addDays(30))}`, 'success'); await loadData() }
      catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
    })
    // (v1.0.1894) ลูกค้าไม่เอา → ปิดใบพร้อมเหตุผล (ไม่ขึ้นเตือน "ใบเสนอราคาต้องตาม" อีก) + ปิดนัดโทรตามใบนี้
    el.querySelector('#qt-reject')?.addEventListener('click', () => {
      let pick = ''
      const m = openModal({
        title: '✗ ลูกค้าไม่เอา — ' + escHtml(q.customerName || 'ลูกค้า'),
        body: `<div style="font-size:0.85rem;margin-bottom:8px">เหตุผล (ใช้ดูว่าเสียลูกค้าเพราะอะไรบ่อย)</div>
          <div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:10px">${QUOTE_LOST_REASONS.map(r => `<button type="button" class="btn btn-sm btn-secondary qt-rj" data-r="${escHtml(r)}">${escHtml(r)}</button>`).join('')}</div>
          <input class="input" id="qt-rj-note" placeholder="รายละเอียดเพิ่ม (ไม่บังคับ) เช่น ไปออก BYD ที่อื่น" style="width:100%">
          <label id="qt-rj-recall-row" style="display:none;align-items:center;gap:8px;margin-top:10px;font-size:0.82rem;cursor:pointer"><input type="checkbox" id="qt-rj-recall" checked> <span id="qt-rj-recall-txt"></span></label>`,
        confirmText: '✗ ปิดใบเสนอราคานี้',
        onConfirm: async () => {
          if (!pick) { showToast('❗ เลือกเหตุผลก่อน', 'warning'); return false }
          try {
            await updateDocData('quotations', q.id, quoteRejectPatch(pick, document.getElementById('qt-rj-note')?.value, todayBangkok()))
            await closeQuoteFollowups(q.id, 'ลูกค้าไม่เอา: ' + pick)
            // (v1.0.1935) ยังไม่พร้อม/ติดต่อไม่ได้ → นัดถามใหม่ (ติ๊กไว้ให้)
            const rc = document.getElementById('qt-rj-recall')?.checked ? buildRejectRecall(q, pick, todayBangkok()) : null
            let rcOk = false
            if (rc) { try { await createDoc('followups', { ...rc, companyId: q.companyId || myEffectiveCompanyId() }); rcOk = true } catch { rcOk = false } }
            el.remove(); showToast(rcOk ? `ปิดใบเสนอราคาแล้ว · นัดถามใหม่ ${formatDate(rc.dueDate)}` : 'ปิดใบเสนอราคาแล้ว', 'success'); await loadData()
          } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error'); return false }
        },
      })
      m.el.querySelectorAll('.qt-rj').forEach(b => b.addEventListener('click', () => {
        pick = b.dataset.r
        m.el.querySelectorAll('.qt-rj').forEach(x => { x.classList.toggle('btn-primary', x === b); x.classList.toggle('btn-secondary', x !== b) })
        const d = REJECT_RECALL_DAYS[pick], row = m.el.querySelector('#qt-rj-recall-row')
        if (row) { row.style.display = d ? 'flex' : 'none'; m.el.querySelector('#qt-rj-recall-txt').textContent = d ? `📅 นัดถามใหม่อีก ${d} วัน (${formatDate(addDays(d))})` : '' }
      }))
    })
    el.querySelector('#qt-book')?.addEventListener('click', () => { el.remove(); navigate(q.bookingId ? '/crm/bookings?id=' + encodeURIComponent(q.bookingId) : '/crm/bookings?fromQuote=' + encodeURIComponent(q.id)) })
    el.querySelector('#qt-view-customer')?.addEventListener('click', () => {
      el.remove()
      navigate('/crm/customers?id=' + encodeURIComponent(q.customerId))
    })
    el.querySelectorAll('.qt-related-item').forEach(item => item.addEventListener('click', () => {
      const r = quotes.find(x => x.id === item.dataset.id)
      el.remove()
      if (r) openQuoteDetail(r)
    }))
  }

  function openCreateForm(prefill = null) {
    let customerId = prefill?.customerId || null
    // (v1.0.1989) พิมพ์ชื่อ/เบอร์ → แนะนำลูกค้าเดิม กดเลือกแล้วผูกใบเสนอกับลูกค้า (customerId + เบอร์ + รุ่นที่สนใจ)
    let custList = null
    const loadCusts = () => custList ? Promise.resolve(custList) : listDocs('customers', companyScopeFilters(), 'createdAt', 'desc', 3000).then(r => (custList = r || [])).catch(() => (custList = []))
    const matchedVehicle = (prefill?.vehicleId && getVehicleById(prefill.vehicleId)) || matchVehicle(prefill?.interestedModel)
    if (prefill?.editLatest) { // (v1.0.2897) "แก้ใบเสนอวิภา 84 งวด" จาก LAMI → เปิดใบล่าสุดมาแก้ทันที
      const last = earlierQuote({ ...prefill, interestedModel: '' }, quotes)
      prefill = last ? reuseQuote(last, prefill) : { ...prefill, editLatest: false }
      return openCreateForm(prefill)
    }
    // (v1.0.2896) "ออกใบเสนอ วิภา S05 max ดาวน์ 20%" จาก LAMI → ดาวน์เป็นบาทจากราคารุ่นที่เลือก
    if (prefill?.downPct != null && !prefill.downPayment && matchedVehicle) prefill = { ...prefill, downPayment: Math.round((Number(matchedVehicle.price) - (Number(prefill.discount) || 0)) * prefill.downPct / 100) }
    const accOld = splitAccessories(prefill?.accessories, getAccessories())
    const noCar = !!(prefill?.interestedModel && !matchedVehicle)
    let customAccessories = accOld.custom // {name, price} — อุปกรณ์พิมพ์เองนอกแคตตาล็อก
    // (v1.0.976) แคมเปญที่ใช้ได้วันนี้ (จากหน้า "แคมเปญ & เงื่อนไขขาย") — กดใช้ได้ทันที ไม่ต้องพิมพ์ส่วนลด/ดอกเบี้ยเอง
    let programs = []
    let appliedIds = prefill?.programIds || []
    let appliedFinanceCo = prefill?.financeCo || ''
    let shopRates = null, rateAuto = rateVal(prefill?.rate) === null
    const showRateNote = t => { const e = document.getElementById('qf-rate-note'); if (e) e.textContent = t }
    function fitRate() {
      const el = document.getElementById('qf-rate'), v = getVehicles().find(m => m.id === currentVehicleId())
      if (!el || !shopRates || !rateAuto) return
      const net = (v?.price || 0) + numIn('qf-regfee') - numIn('qf-discount') - numIn('qf-tradein')
      const r = pickShopRate(shopRates, { car: v ? `${v.brand} ${v.model} ${v.variant || ''}` : '', months: numIn('qf-term', 60), downPct: net > 0 ? numIn('qf-down') / net * 100 : 0 })
      el.value = r ? r.rate : ''
      if (r?.camp) appliedFinanceCo = r.name
      showRateNote(r ? rateNoteText(r) : NO_RATE)
      updateSummary()
    }
    let appliedNew = false // กด "ใช้แคมเปญ" ใหม่ในฟอร์มนี้หรือยัง (ยัง = คงวันหมดแคมเปญของใบเดิม)
    listDocs('sales_programs', [], 'dateFrom', 'desc', 1000).then(rows => { programs = rows.filter(r => !r.deleted).map(r => ({ ...normalizeProgram(r), id: r.id })); renderPrograms() }).catch(() => {})
    function programState() {
      const v = getVehicles().find(m => m.id === currentVehicleId())
      if (!v) return null
      const list = programsForCar(programs, { brand: v.brand, model: v.model, date: todayBangkok(), isManager: false }).filter(p => CUSTOMER_TYPES.includes(p.type))
      const s = carSummary(list)
      const gross = (v.price || 0) + numIn('qf-regfee') - s.customerCash - numIn('qf-tradein')
      const downPct = gross > 0 ? Math.round(numIn('qf-down') / gross * 100) : 0
      const best = bestRates(list, { down: numIn('qf-down') ? downPct : null, months: numIn('qf-term', 60) })[0] || null
      return { list, s, best, downPct }
    }
    function renderPrograms() {
      const box = document.getElementById('qf-programs')
      if (!box) return
      const st = programState()
      if (!st || !st.list.length) { box.innerHTML = programs.length ? '<div class="qf-pg-empty">ยังไม่มีแคมเปญที่ใช้ได้วันนี้สำหรับรุ่นนี้</div>' : ''; return }
      const { list, s, best } = st
      const html = `<div class="qf-pg-h">🎯 แคมเปญที่ใช้ได้วันนี้ <small>${list.length} รายการ</small></div>
        ${list.map(p => `<div class="qf-pg-i"><span>${(PROGRAM_TYPES[p.type] || UNKNOWN_STATUS).icon}</span><div><b>${escHtml(p.title)}</b><small>${[p.amount && p.type !== 'finance' ? 'ลด ' + formatCurrency(p.amount) : '', p.gift ? 'แถม ' + escHtml(p.gift) : '', p.type === 'finance' && p.rates?.length ? escHtml(p.financeCo) + ' ' + p.rates.map(r => `${r.rate}% (ดาวน์ ${r.down}% ${r.months} งวด)`).slice(0, 3).join(', ') : '', escHtml(rangeLabel(p))].filter(Boolean).join(' · ')}</small></div></div>`).join('')}
        <div class="qf-pg-sum">${s.customerCash ? `ส่วนลดรวม <b>${formatCurrency(s.customerCash)}</b>` : ''}${best ? ` · ดอกเบี้ยดีสุด <b>${best.rate}%</b> ${escHtml(best.financeCo || '')}` : ''}${s.gifts.length ? ` · แถม ${escHtml(s.gifts.join(', '))}` : ''}</div>
`
      // ปุ่มสร้างครั้งเดียว วาดใหม่แค่ส่วนรายละเอียด — ไม่งั้นกดปุ่มหลังพิมพ์ช่องดาวน์ ปุ่มถูกแทนที่ตอน blur แล้วกดไม่ติด
      if (!box.querySelector('.qf-pg')) {
        box.innerHTML = '<div class="qf-pg"><div class="qf-pg-body"></div><button type="button" class="btn btn-sm btn-primary" id="qf-pg-apply">✨ ใช้แคมเปญทั้งหมด</button></div>'
        box.querySelector('#qf-pg-apply').addEventListener('click', applyPrograms)
      }
      const body = box.querySelector('.qf-pg-body')
      if (body.__html !== html) { body.innerHTML = html; body.__html = html }
    }
    function applyPrograms() {
      {
        const cur = programState(); if (!cur) return
        if (cur.s.customerCash) document.getElementById('qf-discount').value = cur.s.customerCash
        if (cur.best) { document.getElementById('qf-rate').value = cur.best.rate; rateAuto = false; showRateNote(''); appliedFinanceCo = cur.best.financeCo || '' }
        const notes = document.getElementById('qf-notes')
        const giftTxt = cur.s.gifts.length ? 'แถม ' + cur.s.gifts.join(', ') : ''
        if (giftTxt && notes && !notes.value.includes(giftTxt)) notes.value = [notes.value.trim(), giftTxt].filter(Boolean).join(' · ')
        appliedIds = cur.list.map(p => p.id).filter(Boolean)
        appliedNew = true
        updateSummary()
        document.getElementById('qf-discount')?.dispatchEvent(new Event('input')) // (v1.0.2523) กล่องเทียบคู่แข่งคิดใหม่
        showToast('✅ ใส่ส่วนลด/ดอกเบี้ย/ของแถมจากแคมเปญแล้ว', 'success')
      }
    }

    function currentVehicleId() { return document.getElementById('qf-vehicle')?.value }

    function refreshAccRow(rowEl, vehicleId) {
      const id = rowEl.dataset.id
      const acc = getAccessories().find(x => x.id === id)
      if (!acc) return
      const price = getAccessoryPrice(acc, vehicleId)
      const mode = rowEl.querySelector('.acc-mode')?.value
      const priceEl = rowEl.querySelector('.acc-price')
      if (!priceEl) return
      priceEl.innerHTML = mode === 'free'
        ? `<span style="text-decoration:line-through">${formatCurrency(price)}</span> <b style="color:var(--success)">฿0</b>`
        : formatCurrency(price)
    }

    function refreshAllAccRows() {
      const vehicleId = currentVehicleId()
      document.querySelectorAll('.modal .acc-row').forEach(row => refreshAccRow(row, vehicleId))
    }

    function renderCustomList() {
      const listEl = document.getElementById('qf-custom-list')
      if (!listEl) return
      listEl.innerHTML = customAccessories.map((c, i) => `
        <div style="display:flex;justify-content:space-between;align-items:center;font-size:0.8rem;padding:4px 8px;background:var(--bg-2);border-radius:var(--radius-sm)">
          <span>${escHtml(c.name)}</span>
          <span style="display:flex;align-items:center;gap:8px">${c.free ? '🎁 แถม' : formatCurrency(c.price)} <button type="button" class="btn btn-xs btn-secondary custom-rm-btn" data-i="${i}">✕</button></span>
        </div>`).join('')
      listEl.querySelectorAll('.custom-rm-btn').forEach(b => b.addEventListener('click', () => {
        customAccessories.splice(+b.dataset.i, 1)
        renderCustomList()
        updateSummary()
      }))
    }

    function collectCatalogAcc(vehicleId) {
      const paid = [], free = []
      document.querySelectorAll('.modal .acc-row').forEach(row => {
        const mode = row.querySelector('.acc-mode')?.value
        if (!mode) return
        const acc = getAccessories().find(x => x.id === row.dataset.id)
        if (!acc) return
        const price = getAccessoryPrice(acc, vehicleId)
        const item = { id: acc.id, name: acc.name, price, free: mode === 'free', source: 'catalog' }
        if (mode === 'free') free.push(item); else paid.push(item)
      })
      return { paid, free }
    }

    const isCash = () => !!document.getElementById('qf-cash')?.checked
    function updateSummary() {
      const summaryEl = document.getElementById('qf-summary')
      if (!summaryEl) return
      const vehicleId = currentVehicleId()
      const vehicle = getVehicles().find(m => m.id === vehicleId)
      const basePrice = vehicle?.price || 0
      const regFee = +document.getElementById('qf-regfee')?.value || 0
      const discount = +document.getElementById('qf-discount')?.value || 0
      const tradeIn = +document.getElementById('qf-tradein')?.value || 0
      const { paid, free } = collectCatalogAcc(vehicleId)
      const customTotal = customAccessories.reduce((a, c) => a + (c.free ? 0 : c.price || 0), 0)
      const accTotal = paid.reduce((a, i) => a + i.price, 0) + customTotal
      const finalPrice = basePrice + regFee + accTotal - discount - tradeIn
      const vat = Math.round(basePrice * 7 / 107)
      const cash = isCash()
      document.querySelectorAll('.modal [data-fin]').forEach(x => { x.style.display = cash ? 'none' : '' })
      const mo = cash ? null : (() => { const down = numIn('qf-down'), term = numIn('qf-term', 60), rate = rateVal(document.getElementById('qf-rate')?.value), loan = finalPrice - down; return loan > 0 && down > 0 ? { down, term, rate, loan, amt: flatPay(loan, rate, term) } : null })()
      const moHtml = mo ? `<div class="qf-mo" style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:2px 8px;padding-top:4px;font-size:0.82rem"><span>ยอดจัด ${formatCurrency(mo.loan)} · ${mo.term} งวด${mo.rate == null ? '' : ` · ${mo.rate}%`}</span><b>${mo.rate == null ? 'ใส่ดอกเบี้ยเพื่อดูค่างวด' : `งวดละ ~${formatCurrency(mo.amt)}`}</b></div>` : ''
      summaryEl.innerHTML = `
        ${row('ราคารถ (รวม VAT แล้ว)', formatCurrency(basePrice))}
        ${row('VAT (7%, รวมในราคารถแล้ว)', `<span style="color:var(--text-muted)">${formatCurrency(vat)}</span>`)}
        ${row('ค่าจดทะเบียน', '+ ' + formatCurrency(regFee))}
        ${row('อุปกรณ์ซื้อเพิ่ม (' + (paid.length + customAccessories.length) + ' รายการ)', '+ ' + formatCurrency(accTotal))}
        ${free.length ? row('อุปกรณ์แถมฟรี (' + free.length + ' รายการ)', '฿0') : ''}
        ${row('ส่วนลด', discount ? ('- ' + formatCurrency(discount)) : '-')}
        ${row('เทิร์นอิน', tradeIn ? ('- ' + formatCurrency(tradeIn)) : '-')}
        <div class="qf-net" style="display:flex;justify-content:space-between;padding-top:6px;font-weight:700;font-size:0.9rem"><span>ราคาสุทธิ</span><span style="color:var(--success)">${formatCurrency(finalPrice)}</span></div>
        ${cash ? '<div class="qf-mo" style="padding-top:4px;font-size:0.82rem">💵 ชำระเงินสดเต็มจำนวน</div>' : moHtml}
      `
      // (v1.0.2309) แถบสรุปติดหัวฟอร์ม — เห็นราคาสุทธิ/ค่างวดตลอด ไม่ต้องเลื่อนลงไปดูท้ายฟอร์ม
      const live = document.getElementById('qf-live')
      if (live) live.innerHTML = `<div class="qf-live-i"><span>ราคาสุทธิ</span><b>${formatCurrency(finalPrice)}</b></div>${mo ? `<div class="qf-live-i"><span>งวดละ ~ (${mo.term} งวด)</span><b>${formatCurrency(mo.amt)}</b></div>` : cash ? '<div class="qf-live-i qf-live-hint"><span>การชำระ</span><b>💵 เงินสด</b></div>' : '<div class="qf-live-i qf-live-hint"><span>ใส่เงินดาวน์</span><b>เพื่อดูค่างวด</b></div>'}`
      renderPrograms()
    }

    const old = earlierQuote(prefill, quotes)
    const { el: formEl } = openModal({
      title: (prefill?.editId ? '✏️ แก้ใบเสนอราคา' : prefill?.fromQuote ? '✏️ ใบใหม่จากใบเดิม' : '+ สร้างใบเสนอราคา') + (customerId ? ' (ลิงค์กับลูกค้า)' : ''),
      size: 'lg',
      body: `
        <div id="qf-live" class="qf-live" aria-live="polite"></div>
        ${old ? `<div class="qf-appr" style="margin-bottom:10px">📄 ลูกค้ามีใบเสนอ <b>${escHtml(old.vehicleLabel || old.model || '')}</b> ${old.status === 'draft' ? '(ร่าง) ' : ''}เมื่อ ${formatDate(old.createdDate)} ${formatCurrency(old.finalPrice)} <button type="button" class="btn btn-xs btn-primary" id="qf-reuse">ใช้ตัวเลขใบเดิม</button></div>` : ''}
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px">
          <div class="input-group"><label class="input-label">ชื่อลูกค้า *</label><input class="input" id="qf-name" placeholder="ชื่อลูกค้า" value="${escHtml(prefill?.customerName || '')}"></div>
          <div class="input-group"><label class="input-label">โทรศัพท์</label><input class="input" id="qf-phone" placeholder="08x-xxx-xxxx" value="${escHtml(prefill?.phone || '')}"></div>
          <div id="qf-cust-sug" class="qf-cust-sug" style="grid-column:1/-1;display:none"></div>
          <div class="input-group" style="grid-column:1/-1">
            <label class="input-label">รถที่เสนอ *</label>
            <select class="input" id="qf-vehicle">
              ${noCar ? `<option value="" selected>— เลือกรุ่น (ในรายการรถไม่มี "${escHtml(prefill.interestedModel)}") —</option>` : ''}${getVehicles().map(m => `<option value="${__escA(m.id)}" ${matchedVehicle?.id === m.id ? 'selected' : ''}>${m.brand} ${m.model} ${m.variant} — ${formatCurrency(m.price)}</option>`).join('')}
            </select>
          </div>
          <div id="qf-stock" style="grid-column:1/-1;font-size:0.76rem;margin-top:-4px"></div>
          <div class="input-group"><label class="input-label">สี</label><input class="input" id="qf-color" placeholder="Cosmos Black" value="${escHtml(String(prefill?.interestedColor || '').replace(/^สี\s*/, ''))}"></div>
          <div class="input-group"><label class="input-label">ค่าจดทะเบียน (บาท)</label><input type="number" class="input" id="qf-regfee" value="${__escA(prefill?.fromQuote ? prefill.regFee : shopFee ?? QUOTE_REG_FEE)}"></div>
          <div class="input-group"><label class="input-label">ส่วนลด (บาท)</label><input type="number" class="input" id="qf-discount" value="${Number(prefill?.discount) > 0 ? Math.round(Number(prefill.discount)) : 0}"></div>
          <div id="qf-appr" style="grid-column:1/-1"></div>
          <div id="qf-rival" style="grid-column:1/-1"></div>
          <div class="input-group"><label class="input-label">มูลค่าเทิร์นอิน (บาท)</label><input type="number" class="input" id="qf-tradein" value="${Math.round(Number(prefill?.tradeIn) || 0)}"><div id="qf-ti-hint" style="font-size:0.72rem;color:var(--success);margin-top:3px"></div></div>
          <label class="qf-cash" style="grid-column:1/-1;display:flex;align-items:center;gap:8px;min-height:40px;font-size:0.85rem;cursor:pointer"><input type="checkbox" id="qf-cash" ${prefill?.payType === 'cash' ? 'checked' : ''} style="accent-color:var(--accent);width:18px;height:18px;flex-shrink:0"> 💵 ลูกค้าซื้อเงินสด (ไม่คิดค่างวด)</label>
          <div class="input-group" data-fin><label class="input-label">เงินดาวน์ (บาท)</label><input type="number" class="input" id="qf-down" placeholder="200000"${Number(prefill?.downPayment) > 0 ? ` value="${Math.round(Number(prefill.downPayment))}"` : ''}></div>
          <div class="input-group" data-fin><label class="input-label">ระยะผ่อน (เดือน)</label><select class="input" id="qf-term">${[...new Set([12, 24, 36, 48, 60, 72, 84, Number(prefill?.term) || 60])].filter(n => n > 0).sort((a, b) => a - b).map(n => `<option${n === (Number(prefill?.term) || 60) ? ' selected' : ''}>${n}</option>`).join('')}</select></div>
          <div class="input-group" data-fin><label class="input-label">ดอกเบี้ย (%/ปี)</label><input type="number" class="input" id="qf-rate" value="${Number.isFinite(Number(prefill?.rate)) && prefill?.rate !== '' && prefill?.rate != null ? Number(prefill.rate) : ''}" step="0.01" min="0" placeholder="ตามที่ไฟแนนซ์แจ้ง"><small id="qf-rate-note" style="color:var(--text-muted);font-size:0.7rem"></small></div>
          <div id="qf-programs" style="grid-column:1/-1"></div>

          <div class="input-group" style="grid-column:1/-1">
            <label class="input-label">อุปกรณ์เสริม (จากรายการ) — ราคาอาจต่างกันตามรุ่นรถที่เลือก</label>
            <div id="qf-acc-list" style="display:flex;flex-direction:column;gap:6px">
              ${getAccessories().map(a => `
                <div class="acc-row" data-id="${a.id}" style="display:flex;align-items:center;gap:8px;padding:6px 8px;border:1px solid var(--border);border-radius:var(--radius-sm);flex-wrap:wrap">
                  <span style="flex:1 1 140px;font-size:0.82rem;min-width:0">${escHtml(a.name)}</span>
                  <span class="acc-price" style="font-size:0.78rem;color:var(--text-muted);min-width:90px;text-align:right">${formatCurrency(getAccessoryPrice(a, matchedVehicle?.id || getVehicles()[0]?.id))}</span>
                  <select class="input acc-mode" style="width:130px;font-size:0.78rem;padding:2px 6px">
                    <option value="">ไม่รวม</option>
                    <option value="paid" ${accOld.modes[a.id] === 'paid' ? 'selected' : ''}>ซื้อเพิ่ม</option>
                    <option value="free" ${accOld.modes[a.id] === 'free' ? 'selected' : ''}>แถมฟรี</option>
                  </select>
                </div>`).join('')}
            </div>
          </div>

          <div class="input-group" style="grid-column:1/-1">
            <label class="input-label">อุปกรณ์เพิ่มเติม (พิมพ์เองนอกรายการ)</label>
            <div style="display:flex;gap:6px;align-items:center">
              <input class="input" id="qf-custom-name" placeholder="ชื่ออุปกรณ์" style="flex:2">
              <input type="number" class="input" id="qf-custom-price" placeholder="ราคา" style="flex:1">
              <button type="button" class="btn btn-sm btn-secondary" id="qf-custom-add">+ เพิ่ม</button>
            </div>
            <div id="qf-custom-list" style="margin-top:6px;display:flex;flex-direction:column;gap:4px"></div>
          </div>

          <div class="input-group"><label class="input-label">เซลส์</label><select class="input" id="qf-sales">${salesOptionsHtml(getSalesStaff(), { current: prefill?.salesperson || '', me: myDisplayName, isSales: getState('user')?.role === 'sales' })}</select></div>
          <div class="input-group"><label class="input-label">หมายเหตุ</label><input class="input" id="qf-notes" placeholder="บันทึก..." value="${escHtml(prefill?.notes || '')}"></div>

          <div class="input-group qf-sum-card" style="grid-column:1/-1;background:var(--bg-2);border-radius:var(--radius-sm);padding:10px">
            <label class="input-label" style="margin-bottom:6px">🧾 สรุปราคา (ประมาณการ)</label>
            <div id="qf-summary"></div>
          </div>
        </div>
      `,
      async onConfirm() {
        const name = document.getElementById('qf-name')?.value?.trim()
        if (!name) { showToast('❗ กรุณากรอกชื่อลูกค้า', 'error'); return false }
        const vehicleId = document.getElementById('qf-vehicle')?.value
        const vehicle = getVehicles().find(m => m.id === vehicleId)
        if (!vehicle) { showToast('❗ เลือกรุ่นรถก่อน', 'error'); return false }
        const regFee = numIn('qf-regfee')
        const discount = numIn('qf-discount')
        const tradeIn = numIn('qf-tradein')
        // (v1.0.2826) ซื้อเงินสด = ไม่มีดาวน์/งวด/ดอกเบี้ย (เดิมใบเสนอของลูกค้าเงินสดขึ้นว่าผ่อน 60 งวด)
        const cash = isCash()
        const downPayment = cash ? 0 : numIn('qf-down')
        const term = cash ? 0 : numIn('qf-term', 60) || 60
        const rate = cash ? null : rateVal(document.getElementById('qf-rate')?.value)
        const { paid, free } = collectCatalogAcc(vehicleId)
        const customItems = customAccessories.map(c => ({ id: null, name: c.name, price: c.price, free: !!c.free, source: 'custom' }))
        const accessories = [...paid, ...free, ...customItems]
        const accTotal = paid.reduce((a, i) => a + i.price, 0) + customItems.reduce((a, i) => a + (i.free ? 0 : i.price), 0)
        const finalPrice = (vehicle?.price || 0) + regFee + accTotal - discount - tradeIn
        const loanAmount = cash ? 0 : finalPrice - downPayment
        const monthly = flatPay(loanAmount, rate, term)
        // (v1.0.1989) ไม่ได้เลือกลูกค้า แต่เบอร์ตรงกับลูกค้าเดิมคนเดียว → ผูกให้อัตโนมัติ
        if (!customerId && custList) { const u = uniqueByPhone(custList, document.getElementById('qf-phone')?.value || ''); if (u) customerId = u.id }
        try {
          const rec = {
            customerId: customerId || null,
            customerName: name, phone: document.getElementById('qf-phone')?.value || '',
            vehicleLabel: `${vehicle?.brand} ${vehicle?.model} ${vehicle?.variant}`,
            brand: vehicle?.brand || '', model: vehicle?.model || '', variant: vehicle?.variant || '',
            basePrice: vehicle?.price || 0, color: document.getElementById('qf-color')?.value || '',
            regFee,
            downPayment, term, rate, accessories,
            discount, tradeIn, finalPrice, monthlyPayment: monthly,
            programIds: appliedIds, financeCo: cash ? '' : appliedFinanceCo, ...(cash ? { payType: 'cash' } : {}), promoUntil: (!appliedNew && prefill?.promoUntil) || promoUntilOf(programs.filter(p => appliedIds.includes(p.id))),
            status: 'draft', createdDate: addDays(0), validUntil: quoteUntil(vehicle, addDays(0), addDays(30)),
            salesperson: document.getElementById('qf-sales')?.value || '',
            notes: document.getElementById('qf-notes')?.value || '', variantOk: true, // คนเลือกรถเองในฟอร์ม
            companyId: myEffectiveCompanyId()
          }
          if (prefill?.editId) {
            const { status: _s, createdDate: _c, companyId: _co, ...patch } = rec
            await updateDocData('quotations', prefill.editId, { ...patch, payType: cash ? 'cash' : '' })
            showToast('✅ แก้ใบเสนอราคาแล้ว', 'success')
            await loadData()
            return
          }
          await createDoc('quotations', rec)
          // (v1.0.3150) ลูกค้ายังไม่มีเบอร์ แต่กรอกเบอร์ในใบเสนอ → เก็บเบอร์ไว้ที่ลูกค้าด้วย (ใบจองที่ทำต่อจะได้เบอร์ครบ)
          { const ph = String(rec.phone || '').trim(); const c = customerId && /\d{9,}/.test(ph.replace(/\D/g, '')) ? ((custList || []).find(x => x.id === customerId) || await readDoc('customers', customerId).catch(() => null)) : null
            if (c && !String(c.phone || '').trim() && /\d{9,}/.test(ph.replace(/\D/g, ''))) { try { await updateDocData('customers', customerId, { phone: ph }); c.phone = ph } catch { /* ไม่มีสิทธิ์แก้ลูกค้า — ใบเสนอบันทึกแล้ว */ } } }
          const back = await reviveIfLost(customerId)
          showToast(`✅ สร้างใบเสนอราคาแล้ว!${back ? ' ' + REVIVED_LINE : ''}`, 'success')
          await loadData()
        } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
      }
    })

    // (v1.0.2830) ลูกค้ามีใบเดิม → ยกดาวน์ งวด เทิร์น อุปกรณ์มา เหลือแค่ส่วนที่เปลี่ยน (เช่น ส่วนลดที่เพิ่งอนุมัติ)
    document.getElementById('qf-reuse')?.addEventListener('click', () => { formEl.remove(); openCreateForm(reuseQuote(old, prefill)) })

    // ── wire up interactivity หลังจาก modal ถูกแทรกเข้า DOM แล้ว ──────────────────
    document.getElementById('qf-vehicle')?.addEventListener('change', () => { refreshAllAccRows(); updateSummary(); showStock() })
    // (v1.0.1243) รุ่นที่เลือกมีรถว่างให้ลูกค้าใหม่ไหม (หลังหักคนที่จองรอ) — แตะสีเพื่อใส่ในช่องสี
    let stockRows = null, promoCars = [], freeCars = []
    const showStock = () => {
      const el = document.getElementById('qf-stock')
      if (!el || !stockRows) return
      const v = getVehicles().find(m => m.id === currentVehicleId())
      if (!v) { el.innerHTML = ''; return }
      const list = stockForModel(stockRows, v)
      const chip = r => `<button type="button" class="btn btn-xs btn-secondary qf-stock-c" data-c="${escHtml(r.color)}" style="white-space:nowrap">${escHtml(r.color)}${r.free ? ` ✅ ว่าง ${r.free}` : ''}${r.coming ? ` 🚢 มา ${r.coming}` : ''}</button>`
      const moved = v && prefill?.basePrice && v.id === matchedVehicle?.id && v.price !== prefill.basePrice
      const nx = priceNext(v, addDays(0))
      el.innerHTML = (nx ? `<div style="color:var(--${nx.diff > 0 ? 'warning' : 'success'});margin-bottom:4px">${nx.diff > 0 ? '⏫' : '⏬'} ราคาจะเป็น ${formatCurrency(nx.price)} ตั้งแต่ ${formatDate(nx.from)}${nx.diff > 0 ? ' ใบนี้จึงใช้ได้ถึงวันก่อนหน้า' : ''}</div>` : '') + (moved ? `<div style="color:var(--warning);margin-bottom:4px">💡 ราคารถวันนี้ ${formatCurrency(v.price)} (ใบเดิม ${formatCurrency(prefill.basePrice)}) — ใช้ราคาวันนี้</div>` : '') + (list.length
        ? `<div style="display:flex;gap:4px;flex-wrap:wrap;align-items:center"><span style="color:var(--text-muted)">🚗 สต็อกรุ่นนี้ (หักคนจองรอแล้ว):</span>${list.map(chip).join('')}</div>`
        : `<span style="color:var(--warning)">🚗 รุ่นนี้ไม่มีรถว่างหรือกำลังมาที่ยังไม่มีคนจอง — แจ้งลูกค้าว่าต้องรอสั่งรถ</span>`)
      // (v1.0.3344) รถค้างสต็อกที่ผู้จัดการตั้งลดเพิ่มไว้เฉพาะคัน
      // รถว่างที่ปีไม่ตรงกับรุ่นในใบเสนอราคา ต้องบอก ไม่ให้ลูกค้าเข้าใจผิด
      const yr = Number(String(v.model).match(/20[23]\d/)?.[0]) || 0, odd = yr ? freeCars.filter(c => modelKey(c) === modelKey(v) && Number(c.year) && Number(c.year) !== yr) : []
      if (odd.length) el.insertAdjacentHTML('beforeend', `<div style="color:var(--warning);margin-top:4px">⚠️ ในนี้เป็นรถปี ${[...new Set(odd.map(c => c.year))].sort().join(', ')} ${odd.length} คัน ไม่ใช่ปี ${yr}</div>`)
      const cut = promoCars.filter(c => modelKey(c) === modelKey(v))
      if (cut.length) el.insertAdjacentHTML('beforeend', cut.slice(0, 3).map(c => `<div style="color:var(--success);margin-top:4px">${promoNote(c)} ${escHtml([c.color, c.vin && `ตัวถัง ${String(c.vin).slice(-6)}`].filter(Boolean).join(' '))}</div>`).join(''))
      el.querySelectorAll('.qf-stock-c').forEach(b => b.addEventListener('click', () => { const c = document.getElementById('qf-color'); if (c) c.value = b.dataset.c === 'ไม่ระบุสี' ? '' : b.dataset.c }))
    }
    Promise.all([
      listDocs('vehicles', companyScopeFilters(), 'arrivedAt', 'desc', 1000),
      listDocs('bookings', companyScopeFilters(), 'createdAt', 'desc', 2000),
      listDocs('vehicle_orders', companyScopeFilters(), 'createdAt', 'desc', 500).catch(() => []),
    ]).then(([vs, bks, ords]) => { stockRows = orderNeeds({ bookings: bks, vehicles: vs, orders: ords }); freeCars = vs.filter(x => !x.deleted && (!x.status || x.status === 'available')); promoCars = freeCars.filter(promoNote); showStock() }).catch(() => {})
    // (v1.0.1906) ผู้จัดการอนุมัติส่วนลดให้ลูกค้าคนนี้/รุ่นนี้แล้ว (60 วัน) → แสดงยอด + ปุ่มใส่ให้ ไม่ต้องจำ/พิมพ์เอง
    let negs = []
    const showAppr = () => {
      const box = document.getElementById('qf-appr'); if (!box) return
      const v = getVehicles().find(x => x.id === currentVehicleId())
      const a = approvedDiscountFor(negs, { name: document.getElementById('qf-name')?.value || '', customerId: customerId || '', phone: document.getElementById('qf-phone')?.value || '', model: v?.model || '', today: todayBangkok() })
      const cur = +document.getElementById('qf-discount')?.value || 0
      // วาดใหม่เฉพาะเมื่อเนื้อหาเปลี่ยน — กดปุ่มหลังพิมพ์ชื่อ ช่องชื่อ blur → change → ถ้าวาดทับ ปุ่มหายแล้วกดไม่ติด
      const html = a && a.discount ? `<div class="qf-appr">💰 ส่วนลดที่อนุมัติแล้ว <b>${formatCurrency(a.discount)}</b>${a.date ? ` <small>(${formatDate(a.date)})</small>` : ''}${cur === a.discount ? ' <small>✓ ใส่แล้ว</small>' : ' <button type="button" class="btn btn-xs btn-primary" id="qf-appr-use">ใช้ส่วนลดนี้</button>'}</div>` : ''
      if (box.__html === html) return
      box.innerHTML = html; box.__html = html
      box.querySelector('#qf-appr-use')?.addEventListener('click', () => { document.getElementById('qf-discount').value = a.discount; updateSummary(); showAppr() })
    }
    listDocs('price_negotiations', companyScopeFilters(), 'date', 'desc', 500).then(rows => { negs = rows; showAppr() }).catch(() => {})
    // (v1.0.2109) ลูกค้ามีรถเทิร์นที่ประเมินราคาแล้ว → ใส่มูลค่าเทิร์นอิน (สุทธิหลังหักหนี้) ให้เอง
    let tiRows = null
    const fillTradeIn = async () => {
      const inp = document.getElementById('qf-tradein'), hint = document.getElementById('qf-ti-hint')
      if (!inp || !hint || prefill?.fromQuote || (Number(inp.value) > 0 && !inp.dataset.auto)) return
      if (!tiRows) tiRows = await listLive('trade_ins', companyScopeFilters(), 'date', 'desc', 500).catch(() => [])
      const ti = tradeInForCustomer(tiRows, { customerId: customerId || '', name: document.getElementById('qf-name')?.value || '' })
      if (!ti) { if (inp.dataset.auto) { inp.value = 0; delete inp.dataset.auto; hint.textContent = ''; updateSummary() } return }
      inp.value = ti.net; inp.dataset.auto = '1'
      hint.textContent = `🔄 จากการประเมินรถเทิร์น${ti.car ? ' ' + ti.car : ''}: เสนอ ${formatCurrency(ti.offer)}${ti.loan ? ` − หนี้ค้าง ${formatCurrency(ti.loan)}` : ''}`
      updateSummary()
    }
    document.getElementById('qf-tradein')?.addEventListener('input', e => { delete e.target.dataset.auto; const h = document.getElementById('qf-ti-hint'); if (h) h.textContent = '' })
    document.getElementById('qf-name')?.addEventListener('change', () => fillTradeIn().catch(() => {}))
    fillTradeIn().catch(() => {})
    document.getElementById('qf-name')?.addEventListener('change', showAppr)
    // (v1.0.2513) 🥊 ลูกค้าเคยเอาใบเสนอราคาร้านอื่นมา (AI อ่านไว้ในแฟ้ม) → เห็นตัวเลขคู่แข่งตอนทำใบ ไม่ต้องไปเปิดแฟ้ม
    let rivalDocs = null
    // (v1.0.2725) 🎁 ของแถมร้านอื่น (ประเมินจากราคาของแต่งเรา) เทียบกับของแถมที่ติ๊ก "แถม" ในใบนี้
    const giftHtml = d => {
      const gv = d?.rival?.gifts?.length ? giftValue(d.rival.gifts, getAccessories()) : null
      if (!gv?.sum) return ''
      const ourFree = collectCatalogAcc(currentVehicleId()).free.reduce((a, i) => a + (Number(i.price) || 0), 0)
      const b = n => Math.round(n).toLocaleString('en-US')
      const cmpTxt = ourFree ? (ourFree >= gv.sum ? ` · ✅ ใบนี้แถม ${b(ourFree)} บาท ไม่น้อยกว่า` : ` · ⚠️ ใบนี้แถม ${b(ourFree)} บาท น้อยกว่าอยู่ ${b(gv.sum - ourFree)} บาท`) : ' · ใบนี้ยังไม่ได้ติ๊กของแถม'
      // (v1.0.2730) แตะเดียว: ติ๊ก "แถมฟรี" ของแต่งชิ้นเดียวกับที่ร้านอื่นแถม
      const ids = [...new Set(gv.hits.map(h => h.id).filter(Boolean))].filter(id => document.querySelector(`.modal .acc-row[data-id="${CSS.escape(id)}"] .acc-mode`)?.value !== 'free')
      return `<br>${escHtml(giftValueLine(gv) + cmpTxt)}${ids.length ? ` <button type="button" class="btn btn-xs btn-secondary" data-giftmatch="${escHtml(ids.join(','))}">🎁 แถมให้เท่าร้านอื่น (${ids.length} ชิ้น)</button>` : ''}`
    }
    const showRival = async () => {
      const box = document.getElementById('qf-rival'); if (!box) return
      if (!rivalDocs) rivalDocs = (await listDocs('ai_documents', [...companyScopeFilters(), ['category', '==', 'rival_quote']], 'createdAt', 'desc', 300).catch(() => [])).filter(d => d.category === 'rival_quote')
      const d = rivalForCustomer(rivalDocs, { customerId: customerId || '', name: document.getElementById('qf-name')?.value || '', today: todayBangkok() })
      const veh = getVehicles().find(m => m.id === currentVehicleId())
      const gap = d ? rivalGapText(d.rival, { price: veh?.price || 0, discount: +document.getElementById('qf-discount')?.value || 0 }) : ''
      const ask = d ? rivalGapAmount(d.rival, { price: veh?.price || 0, discount: +document.getElementById('qf-discount')?.value || 0 }) : 0
      const askUrl = ask > 0 ? `/crm/price-negotiation?new=1&c=${encodeURIComponent(document.getElementById('qf-name')?.value || '')}&m=${encodeURIComponent([veh?.brand, veh?.model, veh?.variant].filter(Boolean).join(' '))}&d=${ask}` : ''
      const html = d ? `<div class="qf-appr">${escHtml(rivalLine(d.rival))}${gap ? `<br><b>${escHtml(gap)}</b>` : ''}${giftHtml(d)}${askUrl ? ` <button type="button" class="btn btn-xs btn-secondary" data-ask="${escHtml(askUrl)}">🙏 ขอส่วนลดเพิ่ม ${ask.toLocaleString('en-US')}</button>` : ''}</div>` : customerId ? `<div style="font-size:.78rem;color:var(--text-muted)">🥊 ลูกค้าเอาใบเสนอร้านอื่นมาด้วย? <button type="button" class="btn btn-xs btn-ghost" data-rdoc="1">📎 ถ่ายให้ AI อ่าน แล้วเทียบให้</button></div>` : ''
      // (v1.0.2695) 📎 ยังไม่มีใบร้านอื่นในแฟ้ม → เปิดหน้าโยนเอกสาร ผูกลูกค้านี้ (คอม: หน้าต่างใหม่ ฟอร์มนี้ยังอยู่)
      if (box.__html !== html) { box.innerHTML = html; box.__html = html; box.querySelector('[data-giftmatch]')?.addEventListener('click', e => {
        e.currentTarget.dataset.giftmatch.split(',').forEach(id => { const sel = document.querySelector(`.modal .acc-row[data-id="${CSS.escape(id)}"] .acc-mode`); if (sel) { sel.value = 'free'; sel.dispatchEvent(new Event('change', { bubbles: true })) } })
        showToast('🎁 ติ๊กแถมฟรีให้แล้ว — ดูยอดรวมด้านล่าง', 'success')
      }); box.querySelector('[data-rdoc]')?.addEventListener('click', async () => {
        const url = `/ai/doc-reader?customer=${encodeURIComponent(customerId || '')}`
        if (document.documentElement.dataset.device !== 'mobile') { const { openInNewWindow } = await import('../../utils/multiWindow.js'); openInNewWindow(url); rivalDocs = null; window.addEventListener('focus', () => { rivalDocs = null; showRival().catch(() => {}) }, { once: true }); return }
        if (await confirmDialog({ title: '📎 ให้ AI อ่านใบเสนอร้านอื่น', message: 'ใบเสนอที่ยังไม่กดบันทึกจะปิดไป — กดบันทึกร่างก่อนก็ได้ แล้วค่อยกลับมาทำใบสู้', confirmText: 'ไปถ่ายใบร้านอื่น', cancelText: 'อยู่ต่อ' })) navigate(url)
      }); box.querySelector('[data-ask]')?.addEventListener('click', async e => {
        // คอม: เปิดหน้าขอส่วนลดหน้าต่างใหม่ (ฟอร์มนี้ยังอยู่) · มือถือ: เตือนก่อนเพราะฟอร์มที่ยังไม่บันทึกจะปิด
        const url = e.currentTarget.dataset.ask
        if (document.documentElement.dataset.device !== 'mobile') { const { openInNewWindow } = await import('../../utils/multiWindow.js'); openInNewWindow(url); return }
        if (await confirmDialog({ title: '🙏 ขอส่วนลดเพิ่ม', message: 'ใบเสนอที่ยังไม่กดบันทึกจะปิดไป — กดบันทึกร่างก่อนก็ได้ แล้วค่อยกดปุ่มนี้อีกครั้ง', confirmText: 'ไปหน้าขอส่วนลด' })) navigate(url)
      }) }
    }
    document.getElementById('qf-name')?.addEventListener('change', () => showRival().catch(() => {}))
    document.getElementById('qf-discount')?.addEventListener('input', () => showRival().catch(() => {}))
    document.getElementById('qf-vehicle')?.addEventListener('change', () => showRival().catch(() => {}))
    showRival().catch(() => {})
    {
      const box = document.getElementById('qf-cust-sug')
      const showLinked = c => { box.style.display = ''; box.innerHTML = `<span class="qf-cust-linked">🔗 ผูกกับลูกค้า <b>${escHtml(customerFullName(c))}</b>${c.phone ? ' · ' + escHtml(c.phone) : ''}</span> <button type="button" class="btn btn-xs btn-ghost" id="qf-cust-unlink">ไม่ใช่คนนี้</button>`
        box.querySelector('#qf-cust-unlink').addEventListener('click', () => { customerId = null; box.style.display = 'none'; box.innerHTML = '' }) }
      const suggest = async e => {
        if (customerId && prefill?.customerId) return
        const txt = e.target.value
        const list = matchCustomers(await mineRows(loadCusts(), 'assignedTo'), txt, 4) // แนะนำเฉพาะลูกค้าของตัวเอง (ผูกด้วยเบอร์ตอนบันทึกยังเทียบทั้งร้าน กันลูกค้าซ้ำ)
        if (customerId) return
        if (!list.length) { box.style.display = 'none'; box.innerHTML = ''; return }
        box.style.display = ''
        box.innerHTML = '<div class="qf-cust-h">👤 ลูกค้าเดิม — กดเพื่อผูกใบเสนอกับลูกค้า</div>' + list.map(c => `<button type="button" class="qf-cust-i" data-cid="${__escA(c.id)}"><b>${escHtml(customerFullName(c))}</b>${c.phone ? ' · ' + escHtml(c.phone) : ''}${c.interestedModel ? ' · ' + escHtml(c.interestedModel) : ''}</button>`).join('')
        box.querySelectorAll('[data-cid]').forEach(b => b.addEventListener('click', () => {
          const c = (custList || []).find(x => x.id === b.dataset.cid); if (!c) return
          customerId = c.id
          document.getElementById('qf-name').value = customerFullName(c)
          fillTradeIn().catch(() => {})
          if (c.phone) document.getElementById('qf-phone').value = c.phone
          const mv = matchVehicle(c.interestedModel)
          const sel = document.getElementById('qf-vehicle')
          if (mv && sel && [...sel.options].some(o => o.value === mv.id)) { sel.value = mv.id; sel.dispatchEvent(new Event('change')) }
          showLinked(c); showAppr(); showRival().catch(() => {})
        }))
      }
      let tm = null
      const deb = e => { clearTimeout(tm); tm = setTimeout(() => suggest(e), 200) }
      if (!customerId) {
        document.getElementById('qf-name')?.addEventListener('input', deb)
        document.getElementById('qf-phone')?.addEventListener('input', deb)
      }
    }
    document.getElementById('qf-vehicle')?.addEventListener('change', showAppr)
    document.getElementById('qf-discount')?.addEventListener('change', showAppr)
    document.querySelectorAll('.modal .acc-mode').forEach(sel => sel.addEventListener('change', (e) => {
      refreshAccRow(e.target.closest('.acc-row'), currentVehicleId())
      updateSummary()
      showRival().catch(() => {}) // (v1.0.2725) ของแถมเทียบร้านอื่น
    }))
    ;['qf-cash', 'qf-regfee', 'qf-discount', 'qf-tradein', 'qf-down', 'qf-term', 'qf-rate'].forEach(id => {
      document.getElementById(id)?.addEventListener('input', updateSummary)
      document.getElementById(id)?.addEventListener('change', updateSummary)
    })
    document.getElementById('qf-custom-add')?.addEventListener('click', () => {
      const nameEl = document.getElementById('qf-custom-name')
      const priceEl = document.getElementById('qf-custom-price')
      const cname = nameEl?.value?.trim()
      const cprice = +priceEl?.value || 0
      if (!cname) { showToast('❗ กรอกชื่ออุปกรณ์ก่อนเพิ่ม', 'error'); return }
      customAccessories.push({ name: cname, price: cprice })
      nameEl.value = ''; priceEl.value = ''
      renderCustomList()
      updateSummary()
    })

    // (v1.0.3274) ดอกเบี้ยเติมจากแคมเปญ/เรทที่ร้านตั้ง ตามรุ่น ดาวน์ งวด · ไม่มี = เว้นว่าง · พิมพ์เอง = ไม่แตะ
    document.getElementById('qf-rate')?.addEventListener('input', () => { rateAuto = false; showRateNote('') })
    ;['qf-vehicle', 'qf-term', 'qf-down', 'qf-discount'].forEach(id => document.getElementById(id)?.addEventListener('change', fitRate))
    loadShopRates().then(r => { shopRates = r; fitRate() }).catch(() => {})

    refreshAllAccRows()
    renderCustomList()
    updateSummary()
  }

  await loadData()
  if (prefillData) openCreateForm(prefillData)
  else {
    // (v1.0.1071) เปิดจาก LAMI "ราคา S07 เท่าไหร่" → ปุ่มทำใบเสนอราคา: /crm/quotation?vehicle=<id> เปิดฟอร์มพร้อมรุ่นนั้น
    const vid = new URLSearchParams(location.search).get('vehicle')
    if (vid && getVehicles().some(v => v.id === vid)) openCreateForm({ vehicleId: vid })
    // (v1.0.1075) ?open=<id> → เปิดใบเสนอราคานั้นทันที (ลิงก์จากหน้างานวันนี้)
    const oid = new URLSearchParams(location.search).get('open')
    const oq = oid && quotes.find(q => q.id === oid)
    if (oq) {
      openQuoteDetail(oq)
      // (v1.0.1901) จาก LAMI "ใบเสนอ <ชื่อ> ตกลง/ไม่เอา/ต่ออายุ" → กดปุ่มนั้นให้ (ไม่เอา = เลือกเหตุผลไว้ให้ ยังต้องกดยืนยัน)
      const sp = new URLSearchParams(location.search), act = sp.get('act'), why = sp.get('r')
      setTimeout(() => {
        if (act === 'accept') document.getElementById('qt-accept')?.click()
        else if (act === 'think') document.getElementById('qt-think')?.click()
        else if (act === 'extend') document.getElementById('qt-extend')?.click()
        else if (act === 'reject') {
          document.getElementById('qt-reject')?.click()
          setTimeout(() => { if (why) [...document.querySelectorAll('.qt-rj')].find(b => b.dataset.r === why)?.click(); const n = document.getElementById('qt-rj-note'); if (n && sp.get('n')) n.value = sp.get('n') }, 50)
        }
      }, 50)
    }
  }
}

function row(l, v) { return `<div style="display:flex;justify-content:space-between;padding:5px 0;border-bottom:1px solid var(--border);font-size:0.82rem"><span style="color:var(--text-muted)">${l}</span><span>${v}</span></div>` }
