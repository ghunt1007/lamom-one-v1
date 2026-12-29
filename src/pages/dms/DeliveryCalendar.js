import { carOf, colorLabel } from '../../utils/carLabel.js'
/**
 * Delivery Calendar — ปฏิทินส่งมอบรถ
 * Route: /dms/delivery-calendar
 */
import { formatDate, todayBangkok, isMonthBangkok } from '../../utils/format.js'
import { openModal, confirmDialog } from '../../utils/modal.js'
import { showToast, getState } from '../../core/store.js'
import { listLive, listAllDocs, createDoc, updateDocData, seedDemoData } from '../../core/db.js'
import { companyScopeFilters, myEffectiveCompanyId } from '../../core/companyScope.js'
import { askDeliveryIncome, needsIncome, statusDatePatch } from '../../utils/deliveryIncome.js'
import { scheduleAfterSales } from '../../utils/afterSales.js'
import { maybeMarkCustomerDelivered, syncStockForBookings } from '../../utils/bookingSync.js'
import { escHtml as __escA } from '../../utils/escape.js'
import { escHtml } from '../../utils/escape.js'
import { kpi } from '../../utils/kpiCard.js'
import { addDaysBangkok as addDays } from '../../utils/format.js'
import { myName } from '../../utils/myName.js'
import { openQuickDatePop } from '../../utils/quickDatePop.js'
import { callLink } from '../../utils/callLink.js'
import { sendToCustomer, lineUidFor } from '../../utils/customerSend.js'
import { loadContactPrefs } from '../../utils/marketingOptOut.js'
import { deliveryApptText, addDaysYmd } from '../../utils/apptConfirmText.js'


const DLV_STATUS = {
  preparing: { label: 'เตรียมรถ', color: 'warning', icon: '🔧' },
  ready:     { label: 'พร้อมส่งมอบ', color: 'primary', icon: '✅' },
  delivered: { label: 'ส่งมอบแล้ว', color: 'success', icon: '🎉' },
  postponed: { label: 'เลื่อนนัด', color: 'danger', icon: '📅' },
}

const PREP_CHECKLIST = ['PDI ผ่านแล้ว', 'ติดฟิล์ม/อุปกรณ์ครบ', 'ล้างรถ + เติมไฟ 100%', 'เอกสาร/ป้ายแดงพร้อม', 'ของแถมจัดครบ']

// Local status -> real 'bookings' collection status string (shared with CRM/Bookings.js)
const LOCAL_TO_BOOKING_STATUS = { preparing: 'รอส่งมอบ', ready: 'ตัดตัวเลขรอส่งมอบ', delivered: 'ส่งมอบแล้ว' }

export default async function DeliveryCalendarPage(container) {
  const myGen = container.__routerGen
  seedDemoData()

  let deliveries = []
  let unscheduled = [] // รถพร้อมส่ง (รอส่งมอบ/ตัดตัวเลขแล้ว) ที่ยังไม่มีวันนัดส่งมอบ
  let loading = true

  async function loadData() {
    loading = true
    try {
      const docs = await listLive('bookings', companyScopeFilters(), 'createdAt', 'desc', 3000)
      const pending = docs.map(d => d.deliveryDate || d.status !== 'ส่งมอบแล้ว' ? d : { ...d, deliveryDate: d.actualDeliveryDate || '' }).filter(d => d.deliveryDate && ['จองแล้ว','รอส่งมอบ','ตัดตัวเลขรอส่งมอบ','ส่งมอบแล้ว'].includes(d.status))
      deliveries = pending.sort((a, b) => String(a.deliveryDate).localeCompare(String(b.deliveryDate))).map(d => ({
        id: d.id,
        customer: d.customerName || d.custName || 'ลูกค้า',
        phone: d.phone || '',
        model: d.model || d.vehicleModel || '',
        color: d.colorOut || d.color || '',
        vin: d.vin || d.chassisNo || '',
        date: d.deliveryDate || d.bookingDate || '',
        time: d.deliveryTime || '', // (v1.0.3260) ยังไม่ระบุเวลา = บอกตรง ๆ ไม่ใส่ 10:00 ให้เอง
        status: d.status === 'ส่งมอบแล้ว' ? 'delivered' : (d.status === 'รอส่งมอบ' || d.status === 'ตัดตัวเลขรอส่งมอบ') ? 'ready' : 'preparing',
        staff: d.salesName || d.salesPerson || '',
        prep: Array.isArray(d.prep) ? d.prep : [false, false, false, false, false],
        raw: d,
      }))
    } catch (e) { deliveries = [] }
    try {
      unscheduled = (await listAllDocs('bookings', companyScopeFilters(), 'createdAt', 'desc'))
        .filter(d => !d.deleted && ['รอส่งมอบ', 'ตัดตัวเลขรอส่งมอบ'].includes(d.status) && !/^\d{4}-\d{2}-\d{2}/.test(d.deliveryDate || ''))
    } catch (e) { unscheduled = [] }
    loading = false
    if (container.__routerGen === myGen) renderPage()
  }

  function renderPage() {
    if (loading) {
      container.innerHTML = `<div class="page-content"><div class="empty-state"><div class="empty-icon">⏳</div><div class="empty-title">กำลังโหลด...</div></div></div>`
      return
    }
    const today = addDays(0)
    const todayList = deliveries.filter(d => d.date === today && d.status !== 'delivered')
    const overdue = deliveries.filter(d => d.date < today && d.status !== 'delivered')
    const upcoming = deliveries.filter(d => d.date > today)
    const done = deliveries.filter(d => d.status === 'delivered' && isMonthBangkok(d.raw?.actualDeliveryDate || d.date))
    const notReady = todayList.filter(d => d.status === 'preparing').length

    container.innerHTML = `
      <div class="page-content animate-slide fx-page">
        <section class="fx-hero fx-compact">
        <div class="page-header">
          <div>
            <div class="page-title">🎉 ปฏิทินส่งมอบ</div>
            <div class="page-subtitle">ปฏิทินส่งมอบรถ — เตรียมความพร้อมทุกคัน</div>
          </div>
          <div class="page-actions">
            <button class="btn btn-primary" id="add-dlv-btn">+ นัดส่งมอบ</button>
          </div>
        </div>
        </section>

        <div class="kpi-grid" style="grid-template-columns:repeat(5,1fr);margin-bottom:16px">
          ${kpi('⚠️ เลยกำหนด', overdue.length + ' คัน', overdue.length > 0 ? 'danger' : 'success')}
          ${kpi('🎉 ส่งมอบวันนี้', todayList.length + ' คัน', 'primary')}
          ${kpi('⚠️ ยังไม่พร้อม', notReady + ' คัน', notReady > 0 ? 'danger' : 'success')}
          ${kpi('📅 คิวถัดไป', upcoming.length + ' คัน', 'secondary')}
          ${kpi('✅ เดือนนี้', done.length + ' คัน', 'success')}
        </div>

        ${unscheduled.length ? `<div style="font-size:0.8rem;font-weight:700;color:var(--warning);margin:14px 0 8px">📭 รถพร้อมส่งแต่ยังไม่ได้นัดวัน (${unscheduled.length})</div>
        <div class="card" style="padding:0;overflow:hidden">${unscheduled.map(b => `<div style="display:flex;align-items:center;gap:10px;padding:10px 14px;border-bottom:1px solid var(--border);flex-wrap:wrap">
          <div style="flex:1;min-width:180px"><div style="font-weight:700;font-size:0.85rem">${escHtml(b.custName || b.customerName || 'ลูกค้า')} · ${escHtml(carOf(b) || '—')}</div>
          <div style="font-size:0.72rem;color:var(--text-muted)">${escHtml(b.status)}${b.bookingNo ? ` · ${escHtml(b.bookingNo)}` : ''} · เซลส์: ${escHtml(b.salesName || '—')}${b.phone ? ` · ${callLink(b.phone)}` : ''}</div></div>
          <button class="btn btn-primary btn-xs dc-sched" data-id="${escHtml(b.id)}">📅 นัดวันส่งมอบ</button></div>`).join('')}</div>` : ''}
        ${section('⚠️ เลยกำหนด', overdue)}
        ${section('🎉 วันนี้', deliveries.filter(d => d.date === today))}
        ${section('📅 กำลังจะถึง', upcoming)}
        ${section('✅ ส่งมอบแล้ว', done.filter(d => d.date !== today))}
      </div>
    `

    function section(title, list) {
      if (!list.length) return ''
      return `
        <div style="font-size:0.8rem;font-weight:700;color:var(--text-muted);margin:14px 0 8px">${title}</div>
        <div style="display:flex;flex-direction:column;gap:10px">
          ${list.map(d => {
            const ds = DLV_STATUS[d.status]
            const prepDone = d.prep.filter(Boolean).length
            const prepPct = Math.round(prepDone / PREP_CHECKLIST.length * 100)
            return `<div class="card" style="padding:13px 14px;--tone:var(--${ds?.color ?? 'secondary'})">
              <div style="display:flex;justify-content:space-between;align-items:start;margin-bottom:8px">
                <div>
                  <div style="font-weight:700;font-size:0.88rem">${escHtml([d.model || 'รถ', colorLabel(d.color)].filter(Boolean).join(' '))}${d.vin ? ` <span style="font-size:0.7rem;color:var(--text-muted)">VIN ${escHtml(d.vin)}</span>` : ''}</div>
                  <div style="font-size:0.72rem;color:var(--text-muted)">👤 ${escHtml(d.customer)} ${callLink(d.phone)} · 🗓 ${formatDate(d.date)} ${escHtml(d.time || 'ยังไม่ระบุเวลา')} · เซลส์: ${escHtml(d.staff)}</div>
                </div>
                <span class="badge badge-${ds?.color ?? 'secondary'}" style="font-size:0.63rem">${ds?.icon ?? ''} ${ds?.label ?? '-'}</span>
              </div>
              ${d.status !== 'delivered' ? `
                <div style="margin-bottom:8px">
                  <div style="display:flex;justify-content:space-between;font-size:0.7rem;margin-bottom:3px">
                    <span style="color:var(--text-muted)">เตรียมรถ</span>
                    <span style="color:var(--${prepPct===100?'success':'warning'})">${prepDone}/${PREP_CHECKLIST.length}</span>
                  </div>
                  <div style="background:var(--surface-2);border-radius:3px;height:7px">
                    <div style="width:${prepPct}%;background:var(--${prepPct===100?'success':'warning'});height:7px;border-radius:3px"></div>
                  </div>
                </div>
                <div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:8px">
                  ${PREP_CHECKLIST.map((item, i) => `
                    <label style="display:flex;align-items:center;gap:4px;font-size:0.68rem;cursor:pointer;background:var(--surface-2);padding:3px 8px;border-radius:10px">
                      <input type="checkbox" class="prep-check" data-id="${d.id}" data-i="${i}" ${d.prep[i]?'checked':''} style="accent-color:var(--success)">
                      <span style="${d.prep[i]?'color:var(--success)':''}">${item}</span>
                    </label>
                  `).join('')}
                </div>
                <div style="display:flex;gap:6px;flex-wrap:wrap">
                  ${d.status === 'ready' ? `<button class="btn btn-xs btn-success deliver-btn" data-id="${d.id}">🎉 ส่งมอบ + ถ่ายรูป</button>` : ''}
                  ${d.status === 'preparing' && prepPct === 100 ? `<button class="btn btn-xs btn-primary ready-btn" data-id="${d.id}">✅ พร้อมส่งมอบ</button>` : ''}
                  <button class="btn btn-xs btn-secondary postpone-btn" data-id="${d.id}">📅 เลื่อนนัด</button>
                  ${d.phone && /^\d{4}-\d{2}-\d{2}/.test(d.raw.deliveryDate || '') && String(d.raw.deliveryDate).slice(0, 10) >= todayBangkok() ? `<button class="btn btn-xs btn-success dc-confirm-send" data-id="${d.id}">💬 ส่งยืนยันนัด${d.raw.deliveryConfirmSentAt ? ' (ส่งแล้ว)' : ''}</button>` : ''}
                </div>
              ` : `<div style="font-size:0.72rem;color:var(--success)">🎉 ส่งมอบเรียบร้อย — นัดโทรดูแลหลังการขาย (7 / 30 วัน) และเตือนเช็กระยะครั้งแรก 6 เดือน อยู่ในหน้าติดตามลูกค้าและหน้าแจ้งเตือนเช็คระยะ</div>`}
            </div>`
          }).join('')}
        </div>
      `
    }

    container.querySelectorAll('.prep-check').forEach(cb => cb.addEventListener('change', async () => {
      const d = deliveries.find(x => x.id === cb.dataset.id)
      if (!d) return
      const prep = [...d.prep]
      prep[parseInt(cb.dataset.i)] = cb.checked
      try { await updateDocData('bookings', d.id, { prep }); await loadData() }
      catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
    }))
    container.querySelectorAll('.ready-btn').forEach(b => b.addEventListener('click', async () => {
      const d = deliveries.find(x => x.id === b.dataset.id)
      if (!d) return
      try {
        await updateDocData('bookings', d.id, { status: LOCAL_TO_BOOKING_STATUS.ready, ...statusDatePatch(d.raw, LOCAL_TO_BOOKING_STATUS.ready, todayBangkok()) })
        showToast('✅ พร้อมส่งมอบแล้ว — โทรนัดวันรับรถกับลูกค้าได้เลย', 'success')
        await loadData()
      } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
    }))
    container.querySelectorAll('.deliver-btn').forEach(b => b.addEventListener('click', async () => {
      const d = deliveries.find(x => x.id === b.dataset.id)
      if (!d) return
      try {
        await updateDocData('bookings', d.id, { status: LOCAL_TO_BOOKING_STATUS.delivered, actualDeliveryDate: addDays(0) })
        // เหมือนเปลี่ยนสถานะในหน้าใบจอง: ลูกค้า → ส่งมอบแล้ว, รถในสต็อก (VIN ตรงกัน) → ขายแล้ว
        const delivered = { ...d.raw, id: d.id, status: LOCAL_TO_BOOKING_STATUS.delivered }
        await maybeMarkCustomerDelivered(delivered)
        await syncStockForBookings([delivered])
        const fu = await scheduleAfterSales({ ...d.raw, id: d.id, actualDeliveryDate: addDays(0) })
        showToast(`🎉 ส่งมอบสำเร็จ!${fu ? ' ระบบนัดโทรหาลูกค้า 7 วัน / 30 วัน / เช็กระยะ 6 เดือน และตั้งเตือนเช็กระยะครั้งแรกให้แล้ว' : ''}`, 'success')
        await loadData()
        const bk = { ...d.raw, id: d.id, status: LOCAL_TO_BOOKING_STATUS.delivered }
        if (needsIncome(bk)) await askDeliveryIncome(bk, { title: '🎉 ส่งมอบแล้ว — กรอกรายได้คันนี้' })
      } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
    }))
    // (v1.0.1377) ส่งยืนยันนัดรับรถให้ลูกค้า — ผูก LINE = LINE · ไม่ผูก = SMS · นัดพรุ่งนี้ = จด lineRemindFor (ระบบเตือน 17:00 ไม่ส่งซ้ำ)
    container.querySelectorAll('.dc-confirm-send').forEach(btn => btn.addEventListener('click', async () => {
      const d = deliveries.find(x => x.id === btn.dataset.id)
      if (!d) return
      btn.disabled = true
      const today = todayBangkok()
      let prefs = null
      try { prefs = await loadContactPrefs() } catch { prefs = null }
      const via = lineUidFor(d.phone, prefs) ? 'LINE' : 'SMS'
      const text = deliveryApptText(d.raw, today)
      const ok = await confirmDialog({ title: '💬 ส่งยืนยันนัดรับรถ', message: `ส่งทาง ${via} ถึง ${d.customer || d.phone}:\n\n${text}`, confirmText: `ส่ง ${via}` })
      if (!ok) { btn.disabled = false; return }
      try {
        const used = await sendToCustomer(d.phone, text, prefs)
        const day = String(d.raw.deliveryDate || '').slice(0, 10)
        const patch = { deliveryConfirmSentAt: new Date().toISOString(), deliveryConfirmVia: used }
        if (day === addDaysYmd(today, 1)) patch.lineRemindFor = day
        await updateDocData('bookings', d.id, patch).catch(() => {})
        Object.assign(d.raw, patch)
        btn.textContent = '✔ ส่งแล้ว'
        showToast(`✅ ส่งยืนยันนัดรับรถทาง ${used} แล้ว`, 'success')
      } catch (err) { btn.disabled = false; showToast('❌ ส่งไม่สำเร็จ: ' + (err?.message || err), 'error') }
    }))
    container.querySelectorAll('.postpone-btn').forEach(b => b.addEventListener('click', () => {
      const d = deliveries.find(x => x.id === b.dataset.id)
      if (d) openModal({
        title: '📅 เลื่อนนัดส่งมอบ',
        size: 'sm',
        body: `<div style="display:grid;gap:10px">
          <div class="input-group"><label class="input-label">วันใหม่</label><input class="input" type="date" id="pp-date" value="${addDays(3)}"></div>
          <div class="input-group"><label class="input-label">เวลา</label><input class="input" type="time" id="pp-time" value="${__escA(d.time)}"></div>
        </div>`,
        async onConfirm() {
          const deliveryDate = document.getElementById('pp-date')?.value || d.date
          const deliveryTime = document.getElementById('pp-time')?.value || d.time
          try {
            await updateDocData('bookings', d.id, { deliveryDate, deliveryTime, deliveryConfirmSentAt: null, deliveryConfirmVia: null })
            showToast('📅 เลื่อนนัดแล้ว — กด 💬 ส่งยืนยันนัด เพื่อแจ้งลูกค้าวันใหม่', 'primary')
            await loadData()
          } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
        }
      })
    }))
    // (v1.0.1044) แตะเดียวเลือกพรุ่งนี้ / อีก 3 วัน / สัปดาห์หน้า (เวลา 10:00) หรือ "เลือกวัน/เวลาเอง" เปิดฟอร์มเดิม
    container.querySelectorAll('.dc-sched').forEach(btn => btn.addEventListener('click', e => {
      e.stopPropagation()
      const b = unscheduled.find(x => x.id === btn.dataset.id)
      if (!b) return
      openQuickDatePop(btn, {
        extra: { label: '🗓️ เลือกวัน/เวลาเอง', onClick: () => pickCustom(b) },
        onPick: async to => {
          try {
            await updateDocData('bookings', b.id, { deliveryDate: to, deliveryTime: b.deliveryTime || '' })
            showToast(`📅 นัดส่งมอบ ${formatDate(to)}${b.deliveryTime ? ' ' + b.deliveryTime : ' (ยังไม่ระบุเวลา)'} แล้ว`, 'success')
            await loadData()
          } catch (err) { showToast('บันทึกไม่สำเร็จ', 'error') }
        },
      })
    }))
    function pickCustom(b) {
      openModal({
        title: `📅 นัดวันส่งมอบ ${escHtml(b.custName || 'ลูกค้า')}`, size: 'sm',
        body: `<div class="input-group"><label class="input-label">วันส่งมอบ *</label><input class="input" type="date" id="dc-date" value="${addDays(3)}"></div>
          <div class="input-group"><label class="input-label">เวลา</label><input class="input" type="time" id="dc-time" value="10:00"></div>`,
        async onConfirm() {
          const deliveryDate = document.getElementById('dc-date')?.value
          if (!/^\d{4}-\d{2}-\d{2}$/.test(deliveryDate || '')) { showToast('❗ กรุณาเลือกวัน', 'error'); return false }
          try {
            await updateDocData('bookings', b.id, { deliveryDate, deliveryTime: document.getElementById('dc-time')?.value || '' })
            showToast(`📅 นัดส่งมอบ ${formatDate(deliveryDate)} แล้ว`, 'success')
            await loadData()
          } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error'); return false }
        },
      })
    }
    document.getElementById('add-dlv-btn')?.addEventListener('click', () => {
      openModal({
        title: '+ นัดส่งมอบรถ',
        size: 'md',
        body: `<div style="display:grid;grid-template-columns:1fr 1fr;gap:12px">
          <div class="input-group"><label class="input-label">ลูกค้า *</label><input class="input" id="dl-name"></div>
          <div class="input-group"><label class="input-label">โทร</label><input class="input" id="dl-phone"></div>
          <div class="input-group"><label class="input-label">รุ่น</label><input class="input" id="dl-model"></div>
          <div class="input-group"><label class="input-label">สี</label><input class="input" id="dl-color"></div>
          <div class="input-group"><label class="input-label">วันส่งมอบ</label><input class="input" type="date" id="dl-date" value="${addDays(3)}"></div>
          <div class="input-group"><label class="input-label">เวลา</label><input class="input" type="time" id="dl-time" value="10:00"></div>
        </div>`,
        async onConfirm() {
          const name = document.getElementById('dl-name')?.value?.trim()
          if (!name) { showToast('❗ กรุณากรอกชื่อ', 'error'); return false }
          try {
            await createDoc('bookings', {
              custName: name, phone: document.getElementById('dl-phone')?.value||'—',
              model: document.getElementById('dl-model')?.value||'—', colorOut: document.getElementById('dl-color')?.value||'—',
              vin: '', deliveryDate: document.getElementById('dl-date')?.value||addDays(3), deliveryTime: document.getElementById('dl-time')?.value||'',
              status: LOCAL_TO_BOOKING_STATUS.preparing, salesName: myName(), prep: [false,false,false,false,false],
              bookingNo: '', address: '', province: '', source: 'Walk-in',
              brand: '', variant: '', colorIn: '', motorNo: '', batNo: '',
              price: 0, cost: 0, bookingDeposit: 0, down: 0, financeCo: '', financeAmount: 0, finStatus: '', installments: 0, interestRate: 0, monthly: 0, campaign: '',
              margin: 0, budgetUsed: 0, com70: 0, comFinance: 0, marginLeft: 0, totalIncome: 0,
              bookingDate: addDays(0), submitDate: '', approveDate: '', signDate: '', cutDate: '', actualDeliveryDate: '', notes: '',
              companyId: myEffectiveCompanyId(),
            })
            showToast('✅ นัดส่งมอบแล้ว', 'success')
            await loadData()
          } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
        }
      })
    })
  }

  await loadData()
}

