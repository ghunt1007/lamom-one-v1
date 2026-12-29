import { navigate } from '../../core/router.js'
import { tapToOpen } from '../../utils/tapCard.js'
import { calButton } from '../../utils/calLink.js'
import { carOf } from '../../utils/carLabel.js'
import { formatDate, timeAgo, todayBangkok, ymdBangkok } from '../../utils/format.js'
import { openModal } from '../../utils/modal.js'
import { showToast, getState } from '../../core/store.js'
import { getVisibilityScope, scopeIncludesRecord } from '../../core/hierarchy.js'
import { exportToExcel } from '../../utils/importExport.js'
import { mineRows } from '../../utils/sellerView.js'
import { listLive, createDoc, updateDocData, seedDemoData } from '../../core/db.js'
import { companyScopeFilters, myEffectiveCompanyId } from '../../core/companyScope.js'
import { FOLLOWUP_PURPOSES, followupWindowFilters } from '../../utils/customerFollowups.js'
import { touchCustomerContact } from '../../utils/customerContact.js'
import { escHtml as __escA } from '../../utils/escape.js'
import { escHtml } from '../../utils/escape.js'
import { openQuickDatePop } from '../../utils/quickDatePop.js'
import { addDaysBangkok as addDays } from '../../utils/format.js'

const FOLLOWUP_TYPES = {
  call:     { label: 'โทรศัพท์', short: 'โทร', icon: '📞', color: 'primary' },
  line:     { label: 'LINE', icon: '💬', color: 'success' },
  visit:    { label: 'เยี่ยมบ้าน', short: 'เยี่ยม', icon: '🏠', color: 'warning' },
  email:    { label: 'อีเมล', icon: '📧', color: 'accent' },
  sms:      { label: 'SMS', icon: '📱', color: 'secondary' },
}

const FU_STATUS = {
  pending:   { label: 'รอติดตาม', color: 'warning' },
  done:      { label: 'ติดตามแล้ว', color: 'success' },
  skipped:   { label: 'ข้ามไป', color: 'secondary' },
  escalated: { label: 'Escalate', color: 'danger' },
}

const PURPOSES = FOLLOWUP_PURPOSES
export function defaultNextPurpose(f) { return PURPOSES.includes(f?.purpose) ? f.purpose : PURPOSES[0] }
// เบอร์โทรกดโทรออกได้เลยบนมือถือ
import { openRecord } from '../../utils/recordForm.js'
import { callLink, dialNumber } from '../../utils/callLink.js'
import { armAfterCall } from '../../utils/callLogger.js'
import { buildCallQueue, openCallQueue } from '../../utils/callQueue.js'
import { attachCustomerPicker } from '../../utils/customerPickUi.js'
import { uniqueByPhone } from '../../utils/customerPick.js'
import { quickResultsHtml, bindQuickResults } from '../../utils/quickResults.js'
import { attachSwipe } from '../../utils/swipeActions.js'

export default async function FollowUpPage(container) {
  const myGen = container.__routerGen
  const today = addDays(0) // ในฟังก์ชัน: เปิดแอปค้างข้ามวันแล้วเข้าหน้านี้ใหม่ต้องได้วันนี้จริง
  seedDemoData()

  let tab = 'today'
  let typeFilter = 'all'
  let salespersonFilter = 'all'
  let followups = []
  let salespersons = []
  let loading = true
  // เซลส์เห็นเฉพาะนัดของตัวเอง/ลูกทีม (นโยบายเดียวกับหน้าลูกค้า) — ผู้บริหาร/เจ้าของเห็นทั้งหมด
  const visScope = await getVisibilityScope()
  const myDisplayName = getState('user')?.displayName || ''

  async function loadData() {
    loading = true
    try {
      const fuWindow = followupWindowFilters(todayBangkok())
      const windowFrom = fuWindow[0][2]
      const stored = await listLive('followups', [...companyScopeFilters(), ...fuWindow], 'dueDate', 'asc', 2000)
      let virtual = []
      try {
        const bookings = await listLive('bookings', companyScopeFilters(), 'createdAt', 'desc', 2000)
        const delivered = bookings.filter(b => b.status === 'ส่งมอบแล้ว')
        virtual = delivered
          // ข้ามใบที่ระบบสร้างนัดหลังส่งมอบจริงไว้แล้ว (afterSalesScheduled) และใบที่ส่งมอบนานเกินช่วงที่โหลดนัดมา
          // (นัดที่ทำไปแล้วของใบเก่าอยู่นอกช่วง จะทำให้นัดเสมือนเด้งกลับมาเป็น "เกินกำหนด" ซ้ำ)
          .filter(b => !b.afterSalesScheduled && !stored.some(s => s.sourceBookingId === b.id))
          .filter(b => { const d = String(b.actualDeliveryDate || b.cutDate || ''); return !/^\d{4}-\d{2}-\d{2}/.test(d) || d.slice(0, 10) >= windowFrom })
          .map(b => {
            const deliveryDate = b.actualDeliveryDate
              || (b.updatedAt ? ymdBangkok(b.updatedAt) || null : null)
              || today
            const dueDate = (() => {
              const d = new Date(deliveryDate); d.setUTCDate(d.getUTCDate() + 7); return d.toISOString().slice(0, 10)
            })()
            return {
              id: 'FU-' + b.id, customerId: b.customerId || '', sourceBookingId: b.id,
              customerName: b.custName || 'ลูกค้า', phone: b.custPhone || b.phone || '',
              vehicleModel: carOf(b) || 'รถ',
              salesperson: b.salesName || '', type: 'call',
              purpose: 'หลังส่งมอบรถ', dueDate,
              status: 'pending',
              note: 'ส่งมอบแล้ว ' + (deliveryDate ? formatDate(deliveryDate) : '') + ' — ตรวจสอบความพึงพอใจ 7 วัน',
              result: '', _source: 'booking',
            }
          })
      } catch (e) {}
      followups = [...stored, ...virtual].filter(f => scopeIncludesRecord(visScope, f.salesperson, f))
    } catch (e) { followups = [] }
    salespersons = [...new Set(followups.map(f => f.salesperson).filter(Boolean))]
    loading = false
    if (container.__routerGen === myGen) renderPage()
  }

  function isOverdue(f) { return f.status === 'pending' && f.dueDate < today }
  function isToday(f) { return f.dueDate === today }
  function isUpcoming(f) { return f.status === 'pending' && f.dueDate > today }

  function getFiltered(subset) {
    return subset.filter(f => {
      if (typeFilter !== 'all' && f.type !== typeFilter) return false
      if (salespersonFilter !== 'all' && f.salesperson !== salespersonFilter) return false
      return true
    })
  }

  function renderPage() {
    if (loading) {
      container.innerHTML = `<div class="page-content"><div class="empty-state"><div class="empty-icon">⏳</div><div class="empty-title">กำลังโหลด...</div></div></div>`
      return
    }
    const overdueList = followups.filter(f => isOverdue(f))
    const todayList = followups.filter(f => isToday(f) && f.status === 'pending')
    const upcomingList = followups.filter(f => isUpcoming(f))
    const doneList = followups.filter(f => f.status === 'done')

    let subset
    // เลยกำหนดนานสุดขึ้นก่อน แล้วตามด้วยนัดวันนี้เรียงตามเวลา
    if (tab === 'today') subset = getFiltered([...overdueList.sort((a, b) => String(a.dueDate).localeCompare(String(b.dueDate))), ...todayList.sort((a, b) => String(a.time || '99').localeCompare(String(b.time || '99')))])
    else if (tab === 'upcoming') subset = getFiltered(upcomingList)
    else if (tab === 'done') subset = getFiltered(doneList)
    else subset = getFiltered(followups)

    container.innerHTML = `
      <div class="page-content animate-slide fx-page">
        <section class="fx-hero fx-compact">
        <div class="page-header">
          <div>
            <div class="page-title">📞 ติดตามลูกค้า</div>
            <div class="page-subtitle">นัดโทร/ทักลูกค้าทั้งก่อนและหลังการขาย — เลยกำหนดขึ้นก่อนเสมอ</div>
          </div>
          <div class="page-actions">
            <button class="btn btn-secondary" id="export-btn">📥 ส่งออก</button>
            <button class="btn btn-primary" id="add-fu-btn">+ เพิ่ม Follow-up</button>
          </div>
        </div>
        <!-- Tabs -->
        <div class="chip-scroll fx-tabs" style="overflow-x:auto;display:flex;gap:6px;flex-wrap:wrap">
          ${[['today', `🔥 วันนี้ ${todayList.length}${overdueList.length ? `<span style="background:var(--danger-solid);color:#fff;border-radius:999px;padding:1px 7px;margin-left:6px;font-size:0.7rem;font-weight:700">เกิน ${overdueList.length}</span>` : ''}`], ['upcoming', `📆 กำลังมา ${upcomingList.length}`], ['all', `📋 ทั้งหมด ${followups.length}`], ['done', `✅ ทำแล้ว ${doneList.length}`]]
            .map(([t, l]) => `<button class="btn btn-sm ${tab === t ? 'btn-primary' : 'btn-secondary'} tab-btn" data-t="${t}">${l}</button>`).join('')}
        </div>
        </section>

        <!-- Sub-filters -->
        <div style="display:flex;gap:8px;margin-bottom:12px;align-items:center;flex-wrap:wrap">
          <div class="chip-scroll" style="display:flex;gap:4px;flex-wrap:wrap;min-width:0;overflow-x:auto">
            <button class="btn btn-xs ${typeFilter==='all'?'btn-primary':'btn-secondary'} type-btn" data-t="all">ทั้งหมด</button>
            ${Object.entries(FOLLOWUP_TYPES).map(([k,v]) => `<button class="btn btn-xs ${typeFilter===k?'btn-primary':'btn-secondary'} type-btn" data-t="${k}" title="${v.label}">${v.icon} ${v.short || v.label}</button>`).join('')}
          </div>
          <select class="input" id="sales-filter" style="width:170px">
            <option value="all">เซลส์ทั้งหมด</option>
            ${salespersons.map(s => `<option value="${escHtml(s)}" ${salespersonFilter===s?'selected':''}>${escHtml(s)}</option>`).join('')}
          </select>
          <div style="margin-left:auto;font-size:0.82rem;color:var(--text-muted)">${subset.length} รายการ</div>
        </div>

        ${tab === 'today' && subset.filter(isOverdue).length >= 3 ? `<div class="fu-bulk"><span>⚠️ เลยกำหนด <b>${subset.filter(isOverdue).length}</b> รายการ — ถ้าวันนี้ทำไม่ทัน เลื่อนทีเดียวได้</span><button class="btn btn-sm btn-secondary" id="fu-snooze-all">📅 เลื่อนทั้งหมดไปพรุ่งนี้</button></div>` : ''}
        ${(() => { const n = tab === 'today' ? fuQueue(subset).length : 0; return n >= 2 ? `<button type="button" class="btn btn-primary" id="fu-callq" style="width:100%;margin-bottom:10px;padding:12px">📞 โทรไล่ทีละคน · ${n} คน</button>` : '' })()}
        ${subset.some(f => f.status === 'pending') ? '<div class="sw-hint">👉 ปัดการ์ดไปขวา = บันทึกผล · 👈 ปัดซ้าย = เลื่อนนัด</div>' : ''}
        <!-- List -->
        <div id="fu-list" style="display:flex;flex-direction:column;gap:8px">
          ${subset.map(f => renderCard(f)).join('')}
          ${!subset.length ? `<div class="empty-state"><div class="empty-state-icon">📞</div><div class="empty-title">ไม่มีรายการ Follow-up</div></div>` : ''}
        </div>
      </div>
    `

    // (v1.0.2325) มือถือ: ปัดการ์ด = กดปุ่มบันทึกผล / เลื่อน ของการ์ดนั้น
    tapToOpen(document.getElementById('fu-list'), '.fu-card', '.fu-detail-btn') // (v1.0.2356) แตะการ์ด = ดูรายละเอียด
    attachSwipe(document.getElementById('fu-list'), '.fu-card', { right: { btn: '.fu-done-btn', label: '✓ บันทึกผล' }, left: { btn: '.fu-snooze-btn', label: '📅 เลื่อน' } })
    document.querySelectorAll('.tab-btn').forEach(b => b.addEventListener('click', () => { tab = b.dataset.t; renderPage() }))
    document.querySelectorAll('.type-btn').forEach(b => b.addEventListener('click', () => { typeFilter = b.dataset.t; renderPage() }))
    document.getElementById('sales-filter')?.addEventListener('change', e => { salespersonFilter = e.target.value; renderPage() })
    document.getElementById('add-fu-btn')?.addEventListener('click', () => openFUForm(null))
    document.getElementById('export-btn')?.addEventListener('click', () => { exportToExcel(subset.map(f => ({ ID: f.id, ลูกค้า: f.customerName, รถ: f.vehicleModel, เซลส์: f.salesperson, ประเภท: FOLLOWUP_TYPES[f.type]?.label, วัตถุประสงค์: f.purpose, กำหนด: f.dueDate, สถานะ: FU_STATUS[f.status]?.label, ผลลัพธ์: f.result })), 'followup') })
    // (v1.0.2198) 📞 โทรไล่ทีละคน — นัดวันนี้ + เลยกำหนด (ตามลำดับในหน้า) โทร → วางสาย → ฟอร์มบันทึกผลนัดนี้ → คนถัดไป
    document.getElementById('fu-callq')?.addEventListener('click', () => {
      const fs = fuQueue(subset)
      const pseudo = fs.map(f => ({ _pseudo: true, id: f.id, customerId: f._source === 'booking' ? '' : f.customerId, name: f.customerName || 'ลูกค้า', phone: f.phone, interestedModel: f.vehicleModel, notes: [f.purpose, f.note].filter(Boolean).join(' · ') }))
      openCallQueue(buildCallQueue(fs.map(f => ({ cid: f.id, why: isOverdue(f) ? '⚠️ เลยกำหนด' : '🔥 นัดวันนี้' })), pseudo), {
        onCall: (e, advance) => {
          const f = followups.find(x => x.id === e.c.id)
          if (f) armAfterCall(() => { if (f.status === 'pending') openResultForm(f, { onSaved: advance }) })
        },
        onOpen: c => { const f = followups.find(x => x.id === c.id); if (f) openFUDetail(f) },
      })
    })
    // (v1.0.2194) 📞 โทรจากการ์ด → วางสายกลับมาแอป เปิดฟอร์มบันทึกผลนัดนี้ให้เลย
    document.querySelectorAll('.fu-call-btn').forEach(b => b.addEventListener('click', () => { const f = followups.find(x => x.id === b.dataset.id); if (f) armAfterCall(() => { if (f.status === 'pending') openResultForm(f) }) }))
    // ป้ายเบอร์สีเขียวในการ์ดก็โทรได้ → ให้เปิดฟอร์มบันทึกผลเหมือนปุ่ม 📞
    document.querySelectorAll('.fu-call-btn').forEach(b => b.closest('.fu-card')?.querySelector('a.call-pill')?.addEventListener('click', () => { const f = followups.find(x => x.id === b.dataset.id); if (f) armAfterCall(() => { if (f.status === 'pending') openResultForm(f) }) }))
    document.querySelectorAll('.fu-done-btn').forEach(b => b.addEventListener('click', () => { const f = followups.find(x => x.id === b.dataset.id); if (f) openResultForm(f) }))
    document.querySelectorAll('.fu-skip-btn').forEach(b => b.addEventListener('click', async () => {
      const f = followups.find(x => x.id === b.dataset.id)
      if (!f) return
      try {
        if (f._source === 'booking') {
          const { _source, id, ...rest } = f
          await createDoc('followups', { ...rest, status: 'skipped', companyId: myEffectiveCompanyId() })
        } else {
          await updateDocData('followups', f.id, { status: 'skipped' })
        }
        showToast('⏭ ข้ามรายการนี้แล้ว', 'warning')
        await loadData()
      } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
    }))
    // (v1.0.1946) นัดตามใบเสนอราคา: ตกลง/ไม่เอา → เปิดใบนั้นแล้วกดปุ่มให้ (ตกลง = ปิดนัดนี้ด้วย · ไม่เอา = เลือกเหตุผลก่อนยืนยัน)
    document.querySelectorAll('.fu-qt-btn').forEach(b => b.addEventListener('click', () => navigate('/crm/quotation?open=' + encodeURIComponent(b.dataset.q) + (b.dataset.act ? '&act=' + b.dataset.act : ''))))
    document.querySelectorAll('.fu-detail-btn').forEach(b => b.addEventListener('click', () => { const f = followups.find(x => x.id === b.dataset.id); if (f) openFUDetail(f) }))
    // (v1.0.1041) 📅 เลื่อน: แตะแล้วเลือก พรุ่งนี้ / 3 วัน / 7 วัน — ไม่ต้องเปิดฟอร์มแก้วันที่
    document.querySelectorAll('.fu-snooze-btn').forEach(b => b.addEventListener('click', e => {
      e.stopPropagation()
      const f = followups.find(x => x.id === b.dataset.id)
      if (!f) return
      openQuickDatePop(b, { onPick: async to => {
        try { await snooze(f, to); showToast(`📅 เลื่อน ${f.customerName} ไป ${formatDate(to)} แล้ว`, 'success'); await loadData() }
        catch (err) { showToast('เลื่อนไม่สำเร็จ ลองใหม่อีกครั้ง', 'error') }
      } })
    }))
    document.getElementById('fu-snooze-all')?.addEventListener('click', async () => {
      const list = subset.filter(isOverdue), to = addDays(1)
      const { confirmDialog } = await import('../../utils/modal.js')
      if (!await confirmDialog({ title: '📅 เลื่อนนัดที่เลยกำหนด', message: `เลื่อน ${list.length} รายการที่เลยกำหนดไปเป็นวันที่ ${formatDate(to)} ใช่ไหม<br><small>แต่ละรายการจะจดไว้ว่าเลื่อนจากวันไหน</small>`, confirmText: 'เลื่อนทั้งหมด' })) return
      let ok = 0, fail = 0
      for (const f of list) { try { await snooze(f, to); ok++ } catch (e) { fail++ } }
      showToast(`📅 เลื่อนแล้ว ${ok} รายการ${fail ? ` · ไม่สำเร็จ ${fail}` : ''}`, fail ? 'warning' : 'success')
      await loadData()
    })
  }

  // เลื่อนนัดไปวันใหม่ + จดว่าเลื่อนจากวันไหน (นัดเสมือนจากใบจองที่ส่งมอบ → สร้างเป็นนัดจริงในวันใหม่)
  async function snooze(f, to) {
    const note = `${f.note ? f.note + ' · ' : ''}เลื่อนจาก ${formatDate(f.dueDate)}`.slice(0, 200)
    if (f._source === 'booking') {
      const { _source, id, ...rest } = f
      await createDoc('followups', { ...rest, dueDate: to, note, companyId: myEffectiveCompanyId() })
    } else await updateDocData('followups', f.id, { dueDate: to, note })
  }

  // คิวโทร: นัดที่ยังค้าง มีเบอร์ คนละ 1 นัด
  function fuQueue(list) {
    const seen = new Set()
    return list.filter(f => {
      if (f.status !== 'pending' || String(f.phone || '').replace(/\D/g, '').length < 9) return false
      const k = f.customerId || f.phone
      if (seen.has(k)) return false
      seen.add(k); return true
    })
  }

  function renderCard(f) {
    const tp = FOLLOWUP_TYPES[f.type] || FOLLOWUP_TYPES.call
    const st = FU_STATUS[f.status] || FU_STATUS.pending
    const overdue = isOverdue(f)
    const isT = isToday(f)
    const borderColor = overdue ? 'var(--danger)' : isT ? 'var(--warning)' : f.status === 'done' ? 'var(--success)' : 'var(--border)'

    return `<div class="card fu-card" style="padding:14px 16px;--tone:${borderColor}">
      <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px">
        <div class="fu-main" style="flex:1;min-width:0">
          <div style="display:flex;align-items:center;gap:8px;margin-bottom:4px;flex-wrap:wrap">
            <span class="fx-chip fx-chip-sm" style="--c:var(--${tp.color})">${tp.icon}</span>
            <span class="fu-name">${escHtml(f.customerName)}</span>
            <span class="badge badge-${tp.color}" style="font-size:0.65rem">${tp.label}</span>
            <span class="badge badge-${st.color}" style="font-size:0.65rem">${st.label}</span>
            ${overdue ? `<span class="badge badge-danger" style="font-size:0.65rem">⚠️ เลย ${Math.max(1, Math.round((Date.parse(today) - Date.parse(String(f.dueDate).slice(0, 10))) / 86400e3))} วัน</span>` : ''}
            ${isT && f.status === 'pending' ? `<span class="badge badge-warning" style="font-size:0.65rem">📅 วันนี้</span>` : ''}
          </div>
          <div style="font-size:0.8rem;color:var(--text-muted)">${[f.vehicleModel ? escHtml(f.vehicleModel) : '', f.salesperson ? '👤 ' + escHtml(f.salesperson) : '', callLink(f.phone, f.customerName)].filter(Boolean).join(' · ')}</div>
          <div class="fu-purpose"><strong>${escHtml(f.purpose)}</strong>${f.note ? ` — ${escHtml(f.note)}` : ''}</div>
          ${f.result ? `<div style="font-size:0.8rem;margin-top:4px;color:var(--success)">✓ ${escHtml(f.result)}</div>` : ''}
          ${f.sourceQuotationId && f.status === 'pending' ? `<div style="display:flex;gap:4px;flex-wrap:wrap;margin-top:6px" title="ผลของใบเสนอราคา — บันทึกที่ใบเสนอและปิดนัดนี้ให้">
            <button class="btn btn-xs btn-success fu-qt-btn" data-q="${escHtml(f.sourceQuotationId)}" data-act="accept">✅ ลูกค้าตกลง</button>
            <button class="btn btn-xs btn-secondary fu-qt-btn" data-q="${escHtml(f.sourceQuotationId)}" data-act="reject">✗ ไม่เอา</button>
            <button class="btn btn-xs btn-secondary fu-qt-btn" data-q="${escHtml(f.sourceQuotationId)}" data-act="">📄 ดูใบเสนอ</button>
          </div>` : ''}
        </div>
        <div class="fu-side" style="display:flex;flex-direction:column;align-items:flex-end;gap:6px;flex-shrink:0">
          <div class="fu-when${overdue ? ' fu-late' : ''}">📅 ${formatDate(f.dueDate)}${f.time ? ' ' + escHtml(f.time) + ' น.' : ''}</div>
          <div style="display:flex;gap:4px;flex-wrap:wrap;justify-content:flex-end">
            <button class="btn btn-xs btn-secondary fu-detail-btn" data-id="${f.id}" title="ดูรายละเอียด">👁 ดู</button>
            ${f.status === 'pending' ? `
              ${dialNumber(f.phone) ? `<a class="btn btn-xs btn-primary fu-call-btn" data-id="${f.id}" href="tel:${escHtml(dialNumber(f.phone))}" title="โทรแล้วกลับมาที่แอป ระบบเปิดฟอร์มบันทึกผลให้">📞 โทร</a>` : ''}
              <button class="btn btn-xs btn-success fu-done-btn" data-id="${f.id}">✓ บันทึกผล</button>
              <button class="btn btn-xs btn-secondary fu-snooze-btn" data-id="${f.id}" title="เลื่อนนัดไปวันอื่น">📅 เลื่อน</button>
              <button class="btn btn-xs btn-secondary fu-skip-btn" data-id="${f.id}" title="ข้ามนัดนี้ (ไม่ต้องติดตามแล้ว)">⏭ ข้าม</button>
            ` : ''}
          </div>
        </div>
      </div>
    </div>`
  }

  function openResultForm(f, { onSaved } = {}) {
    openModal({
      title: '✓ บันทึกผล Follow-up — ' + escHtml(f.customerName),
      size: 'md',
      body: `<div style="display:flex;flex-direction:column;gap:12px">
        <div style="padding:10px;background:var(--surface-2);border-radius:var(--radius-sm);font-size:0.82rem">
          <strong>${FOLLOWUP_TYPES[f.type]?.icon ?? ''} ${f.purpose}</strong><br>
          <span style="color:var(--text-muted)">${escHtml(f.note)}</span>
        </div>
        <div class="input-group"><label class="input-label">ผลการติดต่อ *</label><textarea class="input" id="fu-result" rows="3" placeholder="บันทึกผลการติดต่อ เช่น ลูกค้าพอใจ รับทราบ นัดหมายครั้งถัดไป..."></textarea></div>
        ${quickResultsHtml()}
        <div class="input-group"><label class="input-label">Follow-up ครั้งถัดไป (ถ้ามี)</label><input type="date" class="input" id="fu-next">
          <div class="fu-qr" style="margin-top:6px">${[[1, 'พรุ่งนี้'], [3, 'อีก 3 วัน'], [7, 'สัปดาห์หน้า']].map(([d, l]) => `<button type="button" class="fx-pill fu-qd-b" data-d="${d}">${l}</button>`).join('')}</div></div>
        <div class="input-group"><label class="input-label">วัตถุประสงค์ครั้งถัดไป</label>
          <select class="input" id="fu-next-purpose">
            <option value="">— ไม่มี —</option>
            ${PURPOSES.map(p => `<option>${p}</option>`).join('')}
          </select>
        </div>
      </div>`,
      async onConfirm() {
        const result = document.getElementById('fu-result')?.value?.trim()
        if (!result) { showToast('❗ กรุณากรอกผลการติดต่อ', 'error'); return false }
        const nextDate = document.getElementById('fu-next')?.value
        // (v1.0.2328) เลือกวันนัดถัดไปแต่ลืมเลือกวัตถุประสงค์ → เดิมไม่สร้างนัดเลย (หายเงียบ) ตอนนี้ใช้วัตถุประสงค์เดิมของนัดนี้
        const nextPurpose = document.getElementById('fu-next-purpose')?.value || (nextDate ? defaultNextPurpose(f) : '')
        try {
          if (f._source === 'booking') {
            const { _source, id, ...rest } = f
            await createDoc('followups', { ...rest, status: 'done', result, companyId: myEffectiveCompanyId() })
          } else {
            await updateDocData('followups', f.id, { status: 'done', result })
          }
          if (f.customerId) touchCustomerContact(f.customerId)
          if (nextDate && nextPurpose) {
            await createDoc('followups', { customerId: f.customerId, customerName: f.customerName, phone: f.phone, vehicleModel: f.vehicleModel, salesperson: f.salesperson, type: f.type, purpose: nextPurpose, dueDate: nextDate, status: 'pending', note: '', result: '', ...(f.sourceQuotationId ? { sourceQuotationId: f.sourceQuotationId } : {}), companyId: myEffectiveCompanyId() })
          }
          showToast('✅ บันทึกผล Follow-up แล้ว!', 'success')
          f.status = 'done'
          try { onSaved?.(result) } catch {}
          await loadData()
        } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
      }
    })
    // (v1.0.2328) แตะผลที่พบบ่อย = ใส่ข้อความให้ (พิมพ์เพิ่มต่อได้) · บางอันตั้งวันนัดถัดไปให้ด้วย · แตะวัน = ตั้งวันนัดถัดไป
    const ta = document.getElementById('fu-result'), nx = document.getElementById('fu-next'), pu = document.getElementById('fu-next-purpose')
    const setNext = d => { if (!nx) return; nx.value = addDays(d); if (pu && !pu.value) pu.value = defaultNextPurpose(f) }
    bindQuickResults(ta, d => { if (d != null && nx && !nx.value) setNext(d) })
    document.querySelectorAll('.fu-qd-b').forEach(b => b.addEventListener('click', () => setNext(+b.dataset.d)))
    nx?.addEventListener('change', () => { if (nx.value && pu && !pu.value) pu.value = defaultNextPurpose(f) })
  }

  function openFUDetail(f) {
    const tp = FOLLOWUP_TYPES[f.type] || FOLLOWUP_TYPES.call
    const st = FU_STATUS[f.status] || FU_STATUS.pending
    openModal({
      title: `${tp.icon} นัดติดตาม — ${escHtml(f.customerName || 'ลูกค้า')}`,
      size: 'md',
      body: `
        ${rowD('ลูกค้า', escHtml(f.customerName))}${rowD('โทร', callLink(f.phone, f.customerName))}${rowD('รถ', escHtml(f.vehicleModel))}${rowD('เซลส์', escHtml(f.salesperson))}
        ${rowD('ประเภท', `${tp.icon} ${tp.label}`)}
        ${rowD('วัตถุประสงค์', escHtml(f.purpose))}
        ${rowD('กำหนดวันที่', formatDate(f.dueDate) + (/^\d{2}:\d{2}$/.test(f.time || '') ? ' ' + f.time + ' น.' : ''))}
        ${rowD('สถานะ', `<span class="badge badge-${st.color}">${st.label}</span>`)}
        ${f.note ? rowD('หมายเหตุ', escHtml(f.note)) : ''}
        ${f.draft ? `<div style="margin-top:10px;padding:10px;background:var(--surface-2);border-radius:var(--radius-sm);font-size:0.82rem"><strong>💬 ข้อความที่ AI ร่างไว้:</strong><div style="white-space:pre-wrap;margin-top:4px">${escHtml(f.draft)}</div><button class="btn btn-secondary btn-xs fu-draft-copy" style="margin-top:6px">📋 คัดลอกข้อความ</button></div>` : ''}
        ${f.result ? `<div style="margin-top:10px;padding:10px;background:rgba(34,197,94,.1);border-radius:var(--radius-sm);font-size:0.82rem;--tone:var(--success)"><strong>ผลลัพธ์:</strong> ${escHtml(f.result)}</div>` : ''}
      `,
      footer: f.status === 'pending' ? `${f._source === 'booking' ? '' : '<button class="btn btn-secondary fu-modal-edit">✏️ แก้ไข</button>'}${String(f.dueDate || '').slice(0, 10) >= todayBangkok() ? calButton({ title: `${tp.label} ${f.customerName || ''}${f.vehicleModel ? ' · ' + f.vehicleModel : ''}`, date: String(f.dueDate).slice(0, 10), time: /^\d{2}:\d{2}$/.test(f.time || '') ? f.time : '', minutes: 15, details: [f.purpose, f.phone && 'โทร ' + f.phone].filter(Boolean).join('\n') }, '📅 ลงปฏิทิน') : ''}<button class="btn btn-success fu-modal-done">✓ บันทึกผล</button>` : ''
    })
    // (v1.0.2672) นัดที่มาจากแชต/เสียงคุย → คัดลอกข้อความที่ AI ร่างไว้ส่งลูกค้า
    setTimeout(() => { document.querySelector('.modal .fu-draft-copy')?.addEventListener('click', () => import('../../utils/copyText.js').then(m => m.copyText(f.draft || ''))) }, 50)
    setTimeout(() => { const b = document.querySelector('.modal .fu-modal-edit'); b?.addEventListener('click', () => { b.closest('.modal-overlay')?.remove(); openRecord(FU_FORM, f, { reload: loadData }) }) }, 50)
    setTimeout(() => { document.querySelector('.modal .fu-modal-done')?.addEventListener('click', () => { document.querySelector('.modal .fu-modal-done')?.closest('.modal-overlay')?.remove(); openResultForm(f) }) }, 50)
  }

  // (v1.0.3349) แก้นัดที่กรอกผิดได้ เดิมเปลี่ยนได้แค่วัน
  const FU_FORM = {
    icon: '📞', editText: 'แก้นัดติดตาม', col: 'followups', nameOf: r => r.customerName, formValue: r => ({ ...r, dueDate: String(r.dueDate || '').slice(0, 10) }),
    fields: [
      { key: 'customerName', label: 'ชื่อลูกค้า', required: true }, { key: 'phone', label: 'โทรศัพท์', type: 'tel' },
      { key: 'vehicleModel', label: 'รุ่นรถ' }, { key: 'type', label: 'ประเภทการติดต่อ', type: 'select', options: Object.fromEntries(Object.entries(FOLLOWUP_TYPES).map(([k, v]) => [k, v.label])) },
      { key: 'purpose', label: 'วัตถุประสงค์', type: 'select', options: Object.fromEntries(PURPOSES.map(p => [p, p])) },
      { key: 'dueDate', label: 'กำหนดวันที่', type: 'date', required: true }, { key: 'time', label: 'เวลา (ถ้ามี)', type: 'time' },
      { key: 'note', label: 'หมายเหตุ', type: 'textarea' },
    ],
  }

  function openFUForm(existing) {
    let picker = null
    setTimeout(() => {
      const box = document.getElementById('ff-cust-sug'); if (!box) return
      picker = attachCustomerPicker({ nameEl: document.getElementById('ff-name'), phoneEl: document.getElementById('ff-phone'), box,
        load: () => mineRows(listLive('customers', companyScopeFilters(), 'createdAt', 'desc', 3000), 'assignedTo'),
        onPick: c => { const car = document.getElementById('ff-car'); if (car && !car.value && c.interestedModel) car.value = c.interestedModel } })
    }, 0)
    openModal({
      title: '+ เพิ่ม Follow-up ใหม่',
      size: 'md',
      body: `<div style="display:flex;flex-direction:column;gap:12px">
        <div class="input-group"><label class="input-label">ชื่อลูกค้า *</label><input class="input" id="ff-name" placeholder="ชื่อลูกค้า"></div>
        <div class="input-group"><label class="input-label">โทรศัพท์</label><input class="input" id="ff-phone" placeholder="08x-xxx-xxxx"></div>
        <div id="ff-cust-sug" class="cp-box"></div>
        <div class="input-group"><label class="input-label">รุ่นรถ</label><input class="input" id="ff-car" placeholder="เช่น DEEPAL S07"></div>
        <div class="input-group"><label class="input-label">ประเภทการติดต่อ</label>
          <select class="input" id="ff-type">${Object.entries(FOLLOWUP_TYPES).map(([k,v])=>`<option value="${__escA(k)}">${v.icon} ${v.label}</option>`).join('')}</select>
        </div>
        <div class="input-group"><label class="input-label">วัตถุประสงค์</label>
          <select class="input" id="ff-purpose">${PURPOSES.map(p=>`<option>${p}</option>`).join('')}</select>
        </div>
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:0 8px">
          <div class="input-group"><label class="input-label">กำหนดวันที่</label><input type="date" class="input" id="ff-date" value="${__escA(today)}"></div>
          <div class="input-group"><label class="input-label">เวลา (ถ้ามี)</label><input type="time" class="input" id="ff-time" step="900"></div>
        </div>
        <div class="input-group"><label class="input-label">หมายเหตุ</label><textarea class="input" id="ff-note" rows="2"></textarea></div>
      </div>`,
      async onConfirm() {
        const name = document.getElementById('ff-name')?.value?.trim()
        if (!name) { showToast('❗ กรุณากรอกชื่อลูกค้า', 'error'); return false }
        // (v1.0.1990) เลือกลูกค้าเดิม หรือเบอร์ตรงกับลูกค้าคนเดียว → ผูก customerId (นัดขึ้นในประวัติลูกค้า/ปิดอัตโนมัติเมื่อจอง)
        const cid = picker?.id || uniqueByPhone(picker?.list() || [], document.getElementById('ff-phone')?.value || '')?.id || ''
        try {
          await createDoc('followups', { customerId: cid, customerName: name, phone: document.getElementById('ff-phone')?.value||'', vehicleModel: document.getElementById('ff-car')?.value||'', salesperson: myDisplayName || salespersons[0] || '', type: document.getElementById('ff-type')?.value, purpose: document.getElementById('ff-purpose')?.value, dueDate: document.getElementById('ff-date')?.value||today, ...(/^\d{2}:\d{2}$/.test(document.getElementById('ff-time')?.value || '') ? { time: document.getElementById('ff-time').value } : {}), status: 'pending', note: document.getElementById('ff-note')?.value||'', result: '', companyId: myEffectiveCompanyId() })
          showToast('✅ เพิ่ม Follow-up แล้ว!', 'success')
          tab = 'today'
          await loadData()
        } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
      }
    })
  }

  await loadData()
  // ?new=1 (คำสั่งจากช่องค้นหารวม) = เปิดฟอร์มเพิ่มใหม่ทันที
  if (container.__routerGen === myGen && new URLSearchParams(window.location.search).get('new') === '1') { window.history.replaceState({}, '', window.location.pathname); openFUForm(null) }
}

function rowD(label, value) {
  return `<div style="display:flex;justify-content:space-between;padding:6px 0;border-bottom:1px solid var(--border);font-size:0.82rem"><span style="color:var(--text-muted)">${label}</span><span>${value}</span></div>`
}
