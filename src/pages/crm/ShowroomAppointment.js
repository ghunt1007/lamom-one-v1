import { showStats } from '../../utils/visitFacts.js'
import { monFull } from '../../utils/monthShort.js'
import { keepOpt } from '../../utils/keepOpt.js'
import { formatDate, timeAgo, todayBangkok } from '../../utils/format.js'
import { openModal, confirmDialog } from '../../utils/modal.js'
import { showToast, getState } from '../../core/store.js'
import { defaultSalesperson } from '../../utils/defaultSalesperson.js'
import { exportToExcel } from '../../utils/importExport.js'
import { createDoc, updateDocData, seedDemoData, listLive } from '../../core/db.js'
import { companyScopeFilters, myEffectiveCompanyId } from '../../core/companyScope.js'
import { getSalesStaff } from '../../data/masterData.js'
import { escHtml as __escA } from '../../utils/escape.js'
import { escHtml } from '../../utils/escape.js'
import { callLink } from '../../utils/callLink.js'
import { calButton } from '../../utils/calLink.js'
import { kpi } from '../../utils/kpiCard.js'
import { findDuplicate } from '../../utils/quickLead.js'
import { reviveIfLost, customerIdByPhone } from '../../utils/bookingSync.js'
import { REVIVED_LINE } from '../../utils/reviveCustomer.js'
import { navigate } from '../../core/router.js'
import { touchCustomerContact } from '../../utils/customerContact.js'
import { scheduleNoShowFollowup } from '../../utils/showroomFollowup.js'
import { sendToCustomer, lineUidFor } from '../../utils/customerSend.js'
import { loadContactPrefs } from '../../utils/marketingOptOut.js'
import { showroomApptText, addDaysYmd } from '../../utils/apptConfirmText.js'
import { tdShareUrl, tdLinkLine, tdReplyBadge, apptAsTd } from '../../utils/tdShare.js'
import { newShareToken } from '../../utils/quoteShare.js'

// (v1.0.1013) ลูกค้ามาถึงโชว์รูม → ถ้ามีในรายชื่อลูกค้าแล้ว บันทึกว่าติดต่อวันนี้ (หลุดจาก "Lead เงียบ") ·
// ถ้ายังไม่มี เปิดฟอร์ม + Lead ที่กรอกชื่อ/เบอร์/รุ่นให้แล้ว กดบันทึกทีเดียว
// (v1.0.1017) ลูกค้าไม่มา → นัดโทรนัดใหม่วันนี้ให้เซลส์เจ้าของนัด (ครั้งเดียวต่อนัด)
async function afterStatus(a, status) {
  if (status === 'arrived') return afterArrived(a)
  if (status !== 'noshow') return
  let c = null
  if (a.phone) { try { c = findDuplicate({ phone: a.phone }, await listLive('customers', companyScopeFilters(), 'createdAt', 'desc', 3000)) } catch {} }
  if (await scheduleNoShowFollowup(a, c?.id || '')) showToast(`📞 เพิ่ม "โทรนัดใหม่" ${a.custName || 'ลูกค้า'} ในงานวันนี้ของ ${a.salesperson || 'เซลส์'} แล้ว`, 'info')
}

async function afterArrived(a) {
  if (!a?.phone) return
  let customers = []
  try { customers = await listLive('customers', companyScopeFilters(), 'createdAt', 'desc', 3000) } catch { return }
  const c = findDuplicate({ phone: a.phone }, customers)
  if (c) {
    if (await touchCustomerContact(c.id)) showToast(`🏪 บันทึกว่า ${c.firstName || a.custName || 'ลูกค้า'} มาโชว์รูมวันนี้แล้ว`, 'success')
    return
  }
  const { openQuickLead } = await import('../../utils/quickLead.js')
  openQuickLead({ name: a.custName || '', contact: a.phone, model: a.interestedIn || '', source: 'walk-in' })
  showToast('🧲 ลูกค้ายังไม่อยู่ในรายชื่อ — กรอกให้แล้ว กดบันทึกได้เลย', 'info')
}

const APPT_STATUS = {
  scheduled:  { label: 'นัดแล้ว', color: 'primary' },
  confirmed:  { label: 'ยืนยัน', color: 'success' },
  arrived:    { label: 'มาถึงแล้ว', color: 'warning' },
  done:       { label: 'เสร็จสิ้น', color: 'success' },
  noshow:     { label: 'ไม่มา', color: 'danger' },
  cancelled:  { label: 'ยกเลิก', color: 'danger' },
}

const APPT_PURPOSE = [
  'ดูรถ / สอบถาม', 'ทดลองขับ', 'รับใบเสนอราคา', 'ปิดดีล / เซ็นสัญญา',
  'รับรถ (Delivery)', 'พูดคุยไฟแนนซ์', 'อื่นๆ',
]

// เดิม hardcode ชื่อปลอม 2 คน — เปลี่ยนใช้ getSalesStaff() จริงเหมือน Bookings.js/ActionPlan.js
function salespersonOptions() {
  const staff = getSalesStaff()
  return [...staff, 'ยังไม่ระบุ']
}


export default async function ShowroomAppointmentPage(container) {
  const myGen = container.__routerGen
  seedDemoData()

  let appts = []
  // เดิม new Date().toISOString().slice(0,10) คืนวันที่ตาม UTC เสมอ ทำให้ "วันนี้" ผิดไป 1 วันทุกครั้งที่
  // เวลาไทยยังไม่ถึง 07:00 น. (เที่ยงคืน UTC ตรงกับเวลาไทย 07:00 น.) — แก้ให้ยึดวันที่ไทยจริงจาก todayBangkok()
  let viewDate = todayBangkok()
  let statusFilter = 'all'
  let salesFilter = 'all'
  let tab = 'today' // today | upcoming | all
  let loading = true

  async function loadData() {
    loading = true
    try { appts = await listLive('appointments', companyScopeFilters(), 'date', 'desc', 2000) } catch (e) { appts = [] }
    loading = false
    if (container.__routerGen === myGen) renderPage()
  }

  function getFiltered() {
    let list = appts
    if (statusFilter !== 'all') list = list.filter(a => a.status === statusFilter)
    if (salesFilter !== 'all') list = list.filter(a => a.salesperson === salesFilter)
    if (tab === 'today') list = list.filter(a => a.date === viewDate)
    else if (tab === 'upcoming') {
      list = list.filter(a => a.date >= viewDate && !['done','cancelled','noshow'].includes(a.status))
    }
    return list.sort((a, b) => (String(a.date || '') + String(a.time || '')).localeCompare(String(b.date || '') + String(b.time || '')))
  }

  function getStats() {
    const today = todayBangkok()
    const todayList = appts.filter(a => a.date === today)
    return {
      today: todayList.length,
      confirmed: todayList.filter(a => a.status === 'confirmed').length,
      arrived: todayList.filter(a => a.status === 'arrived').length,
      done: todayList.filter(a => a.status === 'done').length,
      upcoming: appts.filter(a => a.date > today && !['cancelled','noshow'].includes(a.status)).length,
    }
  }

  // (v1.0.3359) มาตามนัดกี่เปอร์เซ็นต์ แยกตามเซลส์ และนัดที่เลยวันแล้วไม่ได้ลงผล
  function showHtml() {
    const today = todayBangkok(), s = showStats(appts, today.slice(0, 7), today)
    if (s.rate == null && !s.open) return ''
    return `<details class="card" style="padding:12px 14px;margin-bottom:16px;font-size:0.82rem"><summary style="cursor:pointer;line-height:1.6"><b>${s.rate == null ? 'ยังไม่มีนัดที่ลงผล' : `มาตามนัด ${s.rate}%`}</b> <span style="color:var(--text-muted)">${monFull(today.slice(0, 7))} มา ${s.came} ไม่มา ${s.miss}</span>${s.open ? `<br><span style="color:var(--warning)">⚠️ เลยวันนัดแล้วยังไม่ลงผล ${s.open} นัด</span>` : ''}</summary>
      ${s.staff.map(x => `<div style="display:flex;justify-content:space-between;gap:10px;padding:8px 0;border-top:1px solid var(--border)"><span>${escHtml(x.name)}</span><span>${x.rate}% <small style="color:var(--text-muted)">มา ${x.came} ไม่มา ${x.miss}</small></span></div>`).join('')}</details>`
  }

  function renderPage() {
    if (loading) {
      container.innerHTML = `<div class="page-content"><div class="empty-state"><div class="empty-icon">⏳</div><div class="empty-title">กำลังโหลด...</div></div></div>`
      return
    }
    const s = getStats()
    const filtered = getFiltered()

    container.innerHTML = `
      <div class="page-content animate-slide fx-page">
        <section class="fx-hero fx-compact">
        <div class="page-header">
          <div>
            <div class="page-title">🏪 นัดเข้าโชว์รูม</div>
            <div class="page-subtitle">จัดการนัดหมายลูกค้าเข้าโชว์รูม</div>
          </div>
          <div class="page-actions">
            <button class="btn btn-secondary" id="sa-export">📥 ส่งออก</button>
            <button class="btn btn-primary" id="new-sa-btn">+ นัดหมายใหม่</button>
          </div>
        </div>
        </section>

        <!-- KPI -->
        <div class="kpi-grid" style="grid-template-columns:repeat(5,1fr);margin-bottom:20px">
          ${kpi('📅 วันนี้', s.today, 'primary')}
          ${kpi('✅ ยืนยัน', s.confirmed, 'success')}
          ${kpi('🏪 มาถึงแล้ว', s.arrived, 'warning')}
          ${kpi('🏁 เสร็จ', s.done, 'success')}
          ${kpi('📆 รออยู่', s.upcoming, 'primary')}
        </div>

        ${showHtml()}
        <!-- Tabs + Filters -->
        <div style="display:flex;align-items:center;gap:8px;margin-bottom:16px;flex-wrap:wrap">
          <div style="display:flex;gap:4px">
            ${[['today','📅 วันนี้'],['upcoming','📆 กำลังมา'],['all','📋 ทั้งหมด']].map(([t,l]) => `<button class="btn btn-sm ${tab===t?'btn-primary':'btn-secondary'} tab-btn" data-t="${t}">${l}</button>`).join('')}
          </div>
          ${tab === 'today' ? `<input type="date" class="input" id="view-date" value="${__escA(viewDate)}" style="width:150px;flex:0 0 auto">` : ''}
          <div class="filter-pair" style="display:flex;gap:4px;margin-left:auto;flex:1 1 260px;max-width:340px;min-width:0">
            <select class="input" id="sales-sel" style="flex:1 1 150px;min-width:0">
              <option value="all">ทุกเซลส์</option>
              ${salespersonOptions().map(s => `<option value="${escHtml(s)}" ${salesFilter===s?'selected':''}>${escHtml(s)}</option>`).join('')}
            </select>
            <select class="input" id="status-sel" style="flex:1 1 130px;min-width:0">
              <option value="all">ทุกสถานะ</option>
              ${Object.entries(APPT_STATUS).map(([k,v]) => `<option value="${__escA(k)}" ${statusFilter===k?'selected':''}>${v.label}</option>`).join('')}
            </select>
          </div>
        </div>

        <!-- Timeline for today -->
        ${tab === 'today' ? renderTimeline(filtered) : renderTable(filtered)}
      </div>
    `

    document.querySelectorAll('.tab-btn').forEach(b => b.addEventListener('click', () => { tab = b.dataset.t; renderPage() }))
    document.getElementById('view-date')?.addEventListener('change', e => { viewDate = e.target.value; renderPage() })
    document.getElementById('sales-sel')?.addEventListener('change', e => { salesFilter = e.target.value; renderPage() })
    document.getElementById('status-sel')?.addEventListener('change', e => { statusFilter = e.target.value; renderPage() })
    document.getElementById('new-sa-btn')?.addEventListener('click', () => openForm())
    document.getElementById('sa-export')?.addEventListener('click', () => exportToExcel(filtered.map(a => ({ วันที่:a.date, เวลา:a.time, ลูกค้า:a.custName, วัตถุประสงค์:a.purpose, รุ่นที่สนใจ:a.interestedIn, เซลส์:a.salesperson, สถานะ:(APPT_STATUS[a.status] || APPT_STATUS.scheduled).label })), 'ShowroomAppts'))
    // (v1.0.2492) ลูกค้ามาถึงแล้ว → ออกใบเสนอราคาต่อได้เลย (กรอกชื่อ/เบอร์/รุ่น/เซลส์ให้)
    document.querySelectorAll('.sa-quote').forEach(btn => btn.addEventListener('click', () => {
      const a = appts.find(x => x.id === btn.dataset.id); if (!a) return
      try { sessionStorage.setItem('lamom_quote_prefill', JSON.stringify({ customerId: a.customerId || '', customerName: a.custName || '', phone: a.phone || '', interestedModel: a.interestedIn || '', salesperson: a.salesperson || '' })) } catch { /* เปิดฟอร์มเปล่า */ }
      navigate('/crm/quotation')
    }))
    document.querySelectorAll('.status-quick-btn').forEach(btn => {
      btn.addEventListener('click', async e => {
        e.stopPropagation()
        const a = appts.find(x => x.id === btn.dataset.id)
        if (!a) return
        try {
          // (v1.0.1888) นัดวันนี้ที่ยังไม่ยืนยันกด "มาถึง" ได้เลย (ไม่ต้องยืนยันก่อน) · เก็บเวลาที่มาถึง/ไม่มา
          const at = new Date().toISOString()
          await updateDocData('appointments', a.id, { status: btn.dataset.s, ...(btn.dataset.s === 'arrived' ? { arrivedAt: at } : btn.dataset.s === 'noshow' ? { noshowAt: at } : {}) })
          showToast('✅ อัพเดตแล้ว', 'success')
          await loadData()
          afterStatus(a, btn.dataset.s)
        } catch (err) { showToast('บันทึกไม่สำเร็จ', 'error') }
      })
    })
    document.querySelectorAll('.appt-row, .appt-card-click').forEach(el => {
      el.addEventListener('click', () => { const a = appts.find(x => x.id === el.dataset.id); if (a) openDetail(a) })
    })
  }

  function renderTimeline(list) {
    if (!list.length) return `<div class="empty-state"><div class="empty-icon">📅</div><div class="empty-title">ไม่มีนัดหมายวันนี้</div></div>`

    const hours = [...new Set(list.map(a => String(a.time || '').slice(0,2) || '--'))].sort()
    return `<div style="display:flex;flex-direction:column;gap:0">
      ${hours.map(h => {
        const slotAppts = list.filter(a => (String(a.time || '').slice(0,2) || '--') === h)
        return `<div style="display:flex;gap:12px;margin-bottom:16px">
          <div style="min-width:52px;text-align:right;padding-top:4px">
            <div style="font-size:1rem;font-weight:700;color:var(--primary)">${h === '--' ? 'ไม่ระบุ' : h + ':00'}</div>
          </div>
          <div style="flex:1;display:flex;flex-direction:column;gap:8px">
            ${slotAppts.map(a => renderApptCard(a)).join('')}
          </div>
        </div>`
      }).join('')}
    </div>`
  }

  function renderApptCard(a) {
    const st = APPT_STATUS[a.status] || APPT_STATUS.scheduled
    const isToday = a.date === todayBangkok()
    return `<div class="appt-card-click" data-id="${a.id}" style="
      padding:12px 16px;background:var(--surface);border:1px solid var(--border);
      --tone:var(--${st.color});border-radius:var(--radius-md);cursor:pointer;
    ">
      <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:10px">
        <div style="flex:1">
          <div style="display:flex;align-items:center;gap:6px;margin-bottom:3px">
            <span style="font-weight:700;font-size:0.88rem">${escHtml(a.custName)}${a.via === 'line' ? ' <span title="ลงนัดทาง LINE" style="font-size:0.66rem;font-weight:600;color:#06c755">📱LINE</span>' : ''}${a.rescheduledVia === 'line' ? ' <span title="เลื่อนนัดทาง LINE" style="font-size:0.66rem;color:var(--text-muted)">↻เลื่อนแล้ว</span>' : ''}</span>
            <span class="badge badge-${st.color}" style="font-size:0.63rem">${st.label}</span>${(a.status === 'arrived' && a.arrivedVia === 'line') || (a.status === 'noshow' && a.noshowVia === 'line') ? '<span title="บันทึกทาง LINE" style="font-size:0.66rem;font-weight:600;color:#06c755">📱</span>' : ''}
          </div>
          <div style="font-size:0.78rem;color:var(--text-muted)">${escHtml(a.purpose)} · ${escHtml(a.interestedIn)}</div>
          <div style="font-size:0.72rem;color:var(--text-muted);margin-top:2px">${callLink(a.phone, a.custName)} · 👤 ${escHtml(a.salesperson)} · 📣 ${escHtml(a.source)}</div>
          ${(rb => rb ? `<div class="sa-reply" style="font-size:0.72rem;font-weight:600;color:${rb.startsWith('✅') ? 'var(--success,#15803d)' : rb.startsWith('👀') ? 'var(--text-muted)' : 'var(--warning-text,#b45309)'};overflow-wrap:anywhere">${escHtml(rb)}</div>` : '')(tdReplyBadge(apptAsTd(a), todayBangkok()))}
          ${a.note ? `<div style="font-size:0.72rem;margin-top:4px;color:var(--primary)">📝 ${escHtml(a.note)}</div>` : ''}
        </div>
        <div style="display:flex;flex-direction:column;gap:4px;flex-shrink:0" onclick="event.stopPropagation()">
          ${a.status === 'scheduled' ? `<button class="btn btn-xs btn-success status-quick-btn" data-id="${a.id}" data-s="confirmed">ยืนยัน</button>` : ''}
          ${a.status === 'confirmed' || (a.status === 'scheduled' && a.date === todayBangkok()) ? `<button class="btn btn-xs btn-warning status-quick-btn" data-id="${a.id}" data-s="arrived">มาถึง</button>` : ''}
          ${a.status === 'arrived' ? `<button class="btn btn-xs btn-success status-quick-btn" data-id="${a.id}" data-s="done">เสร็จ</button><button class="btn btn-xs btn-secondary sa-quote" data-id="${a.id}" title="ออกใบเสนอราคาให้ลูกค้าที่มาถึงแล้ว (กรอกชื่อ/เบอร์/รุ่นให้)">📄 ใบเสนอ</button>` : ''}
          ${['scheduled','confirmed'].includes(a.status) ? `<button class="btn btn-xs btn-danger status-quick-btn" data-id="${a.id}" data-s="noshow">ไม่มา</button>` : ''}
        </div>
      </div>
    </div>`
  }

  function renderTable(list) {
    return `<div class="card" style="padding:0;overflow:hidden">
      <div class="table-wrap"><table class="table">
        <thead><tr><th>วันที่/เวลา</th><th>ลูกค้า</th><th>วัตถุประสงค์</th><th>รุ่นที่สนใจ</th><th>เซลส์</th><th>สถานะ</th><th></th></tr></thead>
        <tbody>
          ${list.map(a => {
            const st = APPT_STATUS[a.status] || APPT_STATUS.scheduled
            return `<tr class="appt-row" data-id="${a.id}" style="cursor:pointer">
              <td style="font-size:0.8rem;white-space:nowrap">${formatDate(a.date)}<br><span style="color:var(--primary);font-weight:700">${escHtml(a.time)}</span></td>
              <td><div style="font-weight:600;font-size:0.85rem">${escHtml(a.custName)}${a.via === 'line' ? ' <span title="ลงนัดทาง LINE" style="font-size:0.66rem;font-weight:600;color:#06c755">📱LINE</span>' : ''}${a.rescheduledVia === 'line' ? ' <span title="เลื่อนนัดทาง LINE" style="font-size:0.66rem;color:var(--text-muted)">↻เลื่อนแล้ว</span>' : ''}</div><div style="font-size:0.72rem;color:var(--text-muted)">${callLink(a.phone, a.custName)}</div>${(rb => rb ? `<div class="sa-reply" style="font-size:0.72rem;font-weight:600;color:${rb.startsWith('✅') ? 'var(--success,#15803d)' : rb.startsWith('👀') ? 'var(--text-muted)' : 'var(--warning-text,#b45309)'};overflow-wrap:anywhere">${escHtml(rb)}</div>` : '')(tdReplyBadge(apptAsTd(a), todayBangkok()))}</td>
              <td style="font-size:0.82rem">${escHtml(a.purpose)}</td>
              <td style="font-size:0.82rem">${escHtml(a.interestedIn)}</td>
              <td style="font-size:0.8rem">${escHtml(a.salesperson)}</td>
              <td><span class="badge badge-${st.color}">${st.label}</span></td>
              <td onclick="event.stopPropagation()">
                <div style="display:flex;gap:4px">
                  ${a.status === 'scheduled' ? `<button class="btn btn-xs btn-success status-quick-btn" data-id="${a.id}" data-s="confirmed">ยืนยัน</button>` : ''}
                  ${a.status === 'confirmed' || (a.status === 'scheduled' && a.date === todayBangkok()) ? `<button class="btn btn-xs btn-warning status-quick-btn" data-id="${a.id}" data-s="arrived">มาถึง</button>` : ''}
                  ${a.status === 'arrived' ? `<button class="btn btn-xs btn-success status-quick-btn" data-id="${a.id}" data-s="done">เสร็จ</button><button class="btn btn-xs btn-secondary sa-quote" data-id="${a.id}" title="ออกใบเสนอราคาให้ลูกค้าที่มาถึงแล้ว (กรอกชื่อ/เบอร์/รุ่นให้)">📄 ใบเสนอ</button>` : ''}
                </div>
              </td>
            </tr>`
          }).join('')}
          ${!list.length ? `<tr><td colspan="7" style="text-align:center;padding:32px;color:var(--text-muted)">ไม่มีนัดหมาย</td></tr>` : ''}
        </tbody>
      </table></div>
    </div>`
  }

  function openForm(appt = null) {
    const today = todayBangkok()
    const { el, close } = openModal({
      title: appt ? '✏️ แก้ไขนัดหมาย' : '🏪 นัดหมายใหม่', size: 'md',
      body: `<div style="display:flex;flex-direction:column;gap:12px">
        <div class="grid-2">
          <div class="input-group"><label class="input-label">ชื่อลูกค้า *</label><input class="input" id="sa-name" value="${escHtml(appt?.custName||'')}" placeholder="ชื่อ-นามสกุล"></div>
          <div class="input-group"><label class="input-label">เบอร์โทร *</label><input class="input" id="sa-phone" value="${escHtml(appt?.phone||'')}" placeholder="08x-xxx-xxxx"></div>
        </div>
        <div class="grid-2">
          <div class="input-group"><label class="input-label">วัตถุประสงค์</label>
            <select class="input" id="sa-purpose">
              ${keepOpt(appt?.purpose, APPT_PURPOSE, appt)}${APPT_PURPOSE.map(p => `<option value="${__escA(p)}" ${appt?.purpose===p?'selected':''}>${p}</option>`).join('')}
            </select>
          </div>
          <div class="input-group"><label class="input-label">รุ่นรถที่สนใจ</label><input class="input" id="sa-interest" value="${escHtml(appt?.interestedIn||'')}" placeholder="เช่น DEEPAL S07"></div>
        </div>
        <div class="grid-2">
          <div class="input-group"><label class="input-label">วันที่นัด *</label><input class="input" type="date" id="sa-date" value="${__escA(appt?.date||today)}"></div>
          <div class="input-group"><label class="input-label">เวลา *</label><input class="input" type="time" id="sa-time" value="${__escA(appt?.time||'10:00')}"></div>
        </div>
        <div class="grid-2">
          <div class="input-group"><label class="input-label">เซลส์ผู้ดูแล</label>
            <select class="input" id="sa-sales">
              ${(() => { const d = appt ? { options: salespersonOptions(), selected: appt.salesperson } : defaultSalesperson(salespersonOptions(), getState('user')?.displayName || '', { addIfMissing: getState('user')?.role === 'sales' }); return d.options.map(s => `<option value="${escHtml(s)}" ${d.selected===s?'selected':''}>${escHtml(s)}</option>`).join('') })()}
            </select>
          </div>
          <div class="input-group"><label class="input-label">ช่องทางที่มา</label>
            <select class="input" id="sa-source">
              ${keepOpt(appt?.source, ['LINE OA','Facebook','TikTok','Walk-in','Referral','Sale Team','อื่นๆ'], appt)}${['LINE OA','Facebook','TikTok','Walk-in','Referral','Sale Team','อื่นๆ'].map(s => `<option value="${__escA(s)}" ${appt?.source===s?'selected':''}>${s}</option>`).join('')}
            </select>
          </div>
        </div>
        <div class="input-group"><label class="input-label">งบประมาณ (฿)</label><input class="input" type="number" id="sa-budget" value="${__escA(appt?.budget||'')}" placeholder="0"></div>
        <div class="input-group"><label class="input-label">หมายเหตุ</label><textarea class="input" id="sa-note" rows="2">${escHtml(appt?.note||'')}</textarea></div>
      </div>`,
      footer: `<button class="btn btn-secondary" id="sa-c">ยกเลิก</button><button class="btn btn-primary" id="sa-s">💾 บันทึก</button>`
    })
    el.querySelector('#sa-c').addEventListener('click', close)
    // (v1.0.1018) ใส่เบอร์ลูกค้าที่มีในระบบแล้ว → เติมชื่อ/รุ่นที่สนใจให้ (ช่องที่ยังว่างเท่านั้น)
    if (!appt) el.querySelector('#sa-phone').addEventListener('change', async e => {
      const phone = e.target.value.trim(); if (phone.replace(/\D/g, '').length < 9) return
      try {
        const c = findDuplicate({ phone }, await listLive('customers', companyScopeFilters(), 'createdAt', 'desc', 3000))
        if (!c) return
        const nm = el.querySelector('#sa-name'), md = el.querySelector('#sa-interest')
        if (nm && !nm.value.trim()) nm.value = [c.firstName, c.lastName].filter(Boolean).join(' ')
        if (md && !md.value.trim() && c.interestedModel) md.value = c.interestedModel
        showToast(`👤 พบลูกค้าในระบบ: ${c.firstName || ''}${c.assignedTo ? ` (ผู้ดูแล ${c.assignedTo})` : ''}`, 'info')
      } catch {}
    })
    el.querySelector('#sa-s').addEventListener('click', async (e) => {
      const custName = el.querySelector('#sa-name').value.trim()
      const phone = el.querySelector('#sa-phone').value.trim()
      const date = el.querySelector('#sa-date').value
      const time = el.querySelector('#sa-time').value
      if (!custName || !phone || !date || !time) return showToast('❗ กรอกข้อมูลที่จำเป็น', 'warning')
      const data = { custName, phone, date, time, purpose: el.querySelector('#sa-purpose').value, interestedIn: el.querySelector('#sa-interest').value, salesperson: el.querySelector('#sa-sales').value, source: el.querySelector('#sa-source').value, budget: +el.querySelector('#sa-budget').value || 0, note: el.querySelector('#sa-note').value }
      // เดิมปุ่มนี้ไม่ disable ระหว่างรอบันทึก กดซ้ำเร็วๆตอนสร้างนัดใหม่จะสร้างนัดหมายซ้ำ 2 รายการ
      const btn = e.currentTarget
      btn.disabled = true
      let back = false
      try {
        if (appt) await updateDocData('appointments', appt.id, data)
        else {
          const customerId = await customerIdByPhone(phone)
          await createDoc('appointments', { ...data, ...(customerId ? { customerId } : {}), status: 'scheduled', email: '', companyId: myEffectiveCompanyId() })
          back = await reviveIfLost(customerId)
        }
        showToast(`📅 บันทึกนัดหมายแล้ว${back ? ' ' + REVIVED_LINE : ''}`, 'success'); close()
        await loadData()
      } catch (e) { btn.disabled = false; showToast('บันทึกไม่สำเร็จ', 'error') }
    })
  }

  function openDetail(a) {
    const st = APPT_STATUS[a.status] || APPT_STATUS.scheduled
    openModal({
      title: '🏪 ' + escHtml(a.custName), size: 'sm',
      body: `<div style="display:flex;flex-direction:column;gap:10px;font-size:0.85rem">
        <span class="badge badge-${st.color}">${st.label}</span>
        <div class="grid-2" style="gap:8px">
          <div>${callLink(a.phone)}</div><div>📅 ${formatDate(a.date)} ${escHtml(a.time)}</div>
          <div>🎯 ${escHtml(a.purpose)}</div><div>🚗 ${escHtml(a.interestedIn)}</div>
          <div>👤 ${escHtml(a.salesperson)}</div><div>📣 ${escHtml(a.source)}</div>
        </div>
        ${a.note ? `<div style="background:var(--surface-2);padding:10px;border-radius:var(--radius-sm)">📝 ${escHtml(a.note)}</div>` : ''}
        <div style="display:flex;gap:6px;flex-wrap:wrap;padding-top:8px;border-top:1px solid var(--border)">
          ${Object.entries(APPT_STATUS).filter(([k]) => k !== a.status).map(([k,v]) => `<button class="btn btn-xs btn-secondary det-status-btn" data-s="${k}">${v.label}</button>`).join('')}
          ${a.phone && ['scheduled', 'confirmed'].includes(a.status || 'scheduled') && String(a.date || '') >= todayBangkok() ? `<button class="btn btn-xs btn-success" id="sa-confirm-send">💬 ส่งยืนยันนัด${a.confirmSentAt ? ' (ส่งแล้ว)' : ''}</button>` : ''}
          ${['scheduled', 'confirmed'].includes(a.status || 'scheduled') && String(a.date || '') >= todayBangkok() ? calButton({ title: `นัดโชว์รูม ${a.custName || ''}${a.interestedIn ? ' · ' + a.interestedIn : ''}`, date: a.date, time: a.time, details: [a.purpose && 'เรื่อง ' + a.purpose, a.phone && 'โทร ' + a.phone, a.note].filter(Boolean).join('\n') }).replace('btn-sm', 'btn-xs') : ''}
          <button class="btn btn-xs btn-primary edit-det-btn" style="margin-left:auto">✏️</button>
        </div>
      </div>`, footer: ''
    })
    document.querySelectorAll('.det-status-btn').forEach(btn => { btn.addEventListener('click', async () => {
      try {
        await updateDocData('appointments', a.id, { status: btn.dataset.s })
        document.querySelector('.modal-overlay')?.remove()
        showToast('✅ อัพเดตแล้ว', 'success')
        await loadData()
        afterStatus(a, btn.dataset.s)
      } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
    }) })
    document.querySelector('.edit-det-btn')?.addEventListener('click', () => { document.querySelector('.modal-overlay')?.remove(); openForm(a) })
    // (v1.0.1375) ส่งยืนยันนัดเข้าโชว์รูมให้ลูกค้า — ผูก LINE = LINE · ไม่ผูก = SMS · นัดพรุ่งนี้ = จด lineRemindFor (ระบบเตือนไม่ส่งซ้ำ)
    document.getElementById('sa-confirm-send')?.addEventListener('click', async e => {
      const btn = e.currentTarget
      btn.disabled = true
      const today = todayBangkok()
      let prefs = null
      try { prefs = await loadContactPrefs() } catch { prefs = null }
      const via = lineUidFor(a.phone, prefs) ? 'LINE' : 'SMS'
      // (v1.0.2618) + ลิงก์ให้ลูกค้ากดยืนยัน/ขอเลื่อนเอง (เซลส์ได้แจ้งเตือน LINE ทันที)
      const tok = a.shareToken || newShareToken()
      const text = showroomApptText(a, today) + tdLinkLine(tdShareUrl(tok))
      const ok = await confirmDialog({ title: '💬 ส่งยืนยันนัดเข้าโชว์รูม', message: `ส่งทาง ${via} ถึง ${a.custName || a.phone}:\n\n${text}`, confirmText: `ส่ง ${via}` })
      if (!ok) { btn.disabled = false; return }
      try {
        // (v1.0.2803) เก็บรหัสลิงก์ก่อนส่ง — เดิมส่งก่อน ถ้าเก็บไม่เข้า ลูกค้าได้ลิงก์ที่เปิดไม่ได้
        if (!a.shareToken) { const s = { shareToken: tok, shareAt: new Date().toISOString() }; await updateDocData('appointments', a.id, s); Object.assign(a, s) }
        const used = await sendToCustomer(a.phone, text, prefs)
        const patch = { confirmSentAt: new Date().toISOString(), confirmSentVia: used }
        if (String(a.date || '').slice(0, 10) === addDaysYmd(today, 1)) patch.lineRemindFor = String(a.date).slice(0, 10)
        await updateDocData('appointments', a.id, patch).catch(() => {})
        Object.assign(a, patch)
        btn.textContent = '✔ ส่งแล้ว'
        showToast(`✅ ส่งยืนยันนัดทาง ${used} แล้ว`, 'success')
      } catch (err) { btn.disabled = false; showToast('❌ ส่งไม่สำเร็จ: ' + (err?.message || err), 'error') }
    })
  }

  await loadData()
}

