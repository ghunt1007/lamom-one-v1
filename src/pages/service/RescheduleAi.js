/**
 * Appointment Rescheduler AI — AI จัดตารางนัดใหม่อัตโนมัติเมื่อมีการยกเลิก
 * Route: /service/reschedule-ai
 */
import { deletedToast } from '../../utils/undoDelete.js'
import { UNKNOWN_STATUS } from '../../utils/unknownStatus.js'
import { rescheduleRows, matchWaitlist, toRealAppt } from '../../utils/rescheduleRows.js'
import { companyScopeFilters, myEffectiveCompanyId } from '../../core/companyScope.js'
import { formatDate, todayBangkok, addDaysBangkok } from '../../utils/format.js'
import { openModal, confirmDialog } from '../../utils/modal.js'
import { showToast } from '../../core/store.js'
import { createDoc, updateDocData, softDelete, seedDemoData, listLive } from '../../core/db.js'
import { escHtml } from '../../utils/escape.js'

const SLOTS = ['09:00','09:30','10:00','10:30','11:00','11:30','13:00','13:30','14:00','14:30','15:00','15:30','16:00','16:30']

const ST = {
  confirmed:  { label:'ยืนยันแล้ว', color:'var(--success)' },
  cancelled:  { label:'ยกเลิก',     color:'var(--danger)'  },
  waitlist:   { label:'รอคิว',   color:'var(--warning)' },
  rescheduled:{ label:'เจอช่องแล้ว รอยืนยัน', color:'var(--primary)' },
}

export default async function RescheduleAiPage(container) {
  const myGen = container.__routerGen
  seedDemoData()

  let filterDate = 'all'
  let APPTS = []
  let loading = true

  async function loadData() {
    loading = true
    // (v1.0.3263) ใช้นัดเข้าศูนย์จริง (service_appointments) ร่วมกับหน้านัดหมาย · เก็บเองเฉพาะคนที่รอคิว
    const [own, real] = await Promise.all([
      listLive('reschedule_appointments', [], 'date', 'desc', 1000).catch(() => []),
      listLive('service_appointments', companyScopeFilters(), 'date', 'desc', 2000).catch(() => []),
    ])
    APPTS = rescheduleRows(own, real, todayBangkok())
    loading = false
    if (container.__routerGen === myGen) render()
  }

  // นัดจริง → แก้ที่นัดเข้าศูนย์ · คนรอคิวที่ยืนยันแล้ว → กลายเป็นนัดเข้าศูนย์จริง
  async function save(a, patch) {
    if (a._real) return updateDocData('service_appointments', a.id, { ...toRealAppt(patch), status: patch.status === 'cancelled' ? 'cancelled' : 'scheduled' })
    if (patch.status !== 'confirmed') return updateDocData('reschedule_appointments', a.id, patch)
    await createDoc('service_appointments', { ...toRealAppt({ ...a, ...patch }), status: 'scheduled', companyId: myEffectiveCompanyId() })
    await softDelete('reschedule_appointments', a.id)
  }

  function render() {
    if (loading) {
      container.innerHTML = `<div class="page-content"><div class="empty-state"><div class="empty-icon">⏳</div><div class="empty-title">กำลังโหลด...</div></div></div>`
      return
    }
    const cancelled = APPTS.filter(a => a.status === 'cancelled').length
    const waitlist  = APPTS.filter(a => a.status === 'waitlist').length
    const rows = filterDate === 'all' ? APPTS : APPTS.filter(a => a.date === filterDate)
    const dates = [...new Set(APPTS.map(a => a.date))].sort()

    container.innerHTML = `
      <div class="page-content animate-slide fx-page">
        <section class="fx-hero fx-compact">
        <div class="page-header">
          <div>
            <div class="page-title">🤖 จัดคิวนัดเข้าศูนย์</div>
            <div class="page-subtitle">เลื่อนคนรอคิวเข้าช่องที่ถูกยกเลิก · ${cancelled} ยกเลิก · ${waitlist} รอคิว รอสล็อต</div>
          </div>
          <div class="page-actions">
            <button class="btn btn-secondary" id="add-appt-btn">+ เพิ่มนัด</button>
            <button class="btn btn-primary" id="ai-run-btn">⚡ จัดคิวให้ทั้งหมด</button>
          </div>
        </div>
        </section>

        <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:12px;margin-bottom:16px">
          ${sc('📅 นัดทั้งหมด', APPTS.length, 'var(--primary)')}
          ${sc('✅ ยืนยัน', APPTS.filter(a=>a.status==='confirmed').length, 'var(--success)')}
          ${sc('❌ ยกเลิก', cancelled, 'var(--danger)')}
          ${sc('⏳ รอคิว', waitlist, 'var(--warning)')}
        </div>

        <!-- Date filter -->
        <div class="chip-scroll" style="display:flex;gap:6px;overflow-x:auto;margin-bottom:12px">
          <button class="btn btn-xs ${filterDate==='all'?'btn-primary':'btn-secondary'} date-btn" data-d="all">ทุกวัน</button>
          ${dates.map(d=>`<button class="btn btn-xs ${filterDate===d?'btn-primary':'btn-secondary'} date-btn" data-d="${d}">${formatDate(d)}</button>`).join('')}
        </div>

        <div style="display:flex;flex-direction:column;gap:10px">
          ${rows.length ? rows.map(a => apptCard(a)).join('') : '<div class="empty-state"><div class="empty-icon">📅</div><div class="empty-title">ยังไม่มีนัดเข้าศูนย์ที่กำลังจะถึง</div><div class="empty-desc">นัดจากหน้านัดหมายจะขึ้นที่นี่เอง หรือกด + เพิ่มนัด</div></div>'}
        </div>

        <!-- AI suggestion panel -->
        ${cancelled > 0 || waitlist > 0 ? `
        <div class="card" style="padding:14px;margin-top:14px;border:2px solid var(--primary)44;background:var(--primary)08">
          <div style="font-size:0.78rem;font-weight:700;color:var(--primary);margin-bottom:8px">🤖 AI แนะนำ</div>
          <div style="font-size:0.78rem;color:var(--text-muted)">
            พบ <b>${cancelled} ช่อง</b> ที่ยกเลิก และ <b>${waitlist} คน</b> ที่รอคิว —
            กดเพื่อจับคู่คนรอคิวเข้าช่องที่ว่าง
          </div>
          <button class="btn btn-primary" id="ai-match-btn" style="margin-top:10px;font-size:0.8rem">⚡ จับคู่ช่องว่าง</button>
        </div>` : ''}
      </div>`

    container.querySelectorAll('.date-btn').forEach(b => b.addEventListener('click', () => { filterDate = b.dataset.d; render() }))
    document.getElementById('ai-run-btn')?.addEventListener('click', () => runAiReschedule())
    document.getElementById('ai-match-btn')?.addEventListener('click', () => runAiReschedule())
    container.querySelectorAll('.cancel-btn').forEach(b => b.addEventListener('click', async () => {
      const a = APPTS.find(x => x.id === b.dataset.id)
      if (!a) return
      try {
        await save(a, { status: 'cancelled' })
        showToast(`❌ ยกเลิกนัด ${a.customer} แล้ว ช่องนี้ว่างให้คนรอคิว`, 'warning')
        await loadData()
      } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
    }))
    container.querySelectorAll('.reschedule-btn').forEach(b => b.addEventListener('click', () => {
      const a = APPTS.find(x => x.id === b.dataset.id)
      if (a) openRescheduleModal(a)
    }))
    container.querySelectorAll('.confirm-ai-btn').forEach(b => b.addEventListener('click', async () => {
      const a = APPTS.find(x => x.id === b.dataset.id)
      if (!a) return
      try {
        await save(a, { status: 'confirmed', date: a.date, slot: a.slot, bay: a.bay })
        showToast(`✅ ยืนยันนัดใหม่ของ ${a.customer} แล้ว`, 'success')
        await loadData()
      } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
    }))
    document.getElementById('add-appt-btn')?.addEventListener('click', () => openAddAppt())
    container.querySelectorAll('.del-appt-btn').forEach(b => b.addEventListener('click', async () => {
      const a = APPTS.find(x => x.id === b.dataset.id)
      if (!a) return
      const ok = await confirmDialog({ title: 'ลบนัด', message: `ยืนยันลบนัดของ "${escHtml(a.customer)}" ออกจากระบบหรือไม่?`, confirmText: 'ลบ', danger: true })
      if (!ok) return
      try {
        await softDelete(a._real ? 'service_appointments' : 'reschedule_appointments', a.id)
        deletedToast(a._real ? 'service_appointments' : 'reschedule_appointments', a.id, loadData, '🗑 ลบนัดแล้ว')
        await loadData()
      } catch (e) { showToast('ลบไม่สำเร็จ', 'error') }
    }))
  }

  function apptCard(a) {
    const s = ST[a.status] || UNKNOWN_STATUS
    return `
      <div class="card" style="padding:14px;--tone:${s.color}">
        <div style="display:flex;justify-content:space-between;align-items:flex-start">
          <div style="flex:1">
            <div style="display:flex;align-items:center;gap:8px;margin-bottom:4px">
              <span style="font-weight:700;font-size:0.86rem">${escHtml(a.customer)}</span>
              <span style="font-size:0.64rem;background:${s.color};color:#fff;padding:2px 8px;border-radius:10px">${s.label}</span>
              ${a.aiSuggested ? '<span style="font-size:0.62rem;background:var(--primary);color:#fff;padding:2px 7px;border-radius:10px">🤖 AI แนะนำ</span>' : ''}
            </div>
            <div style="font-size:0.72rem;color:var(--text-muted)">${escHtml(a.model)} · ${escHtml(a.service)}</div>
            <div style="font-size:0.76rem;margin-top:4px">📅 ${formatDate(a.date)} · ⏰ ${escHtml(a.slot)} · ${a.bay ? `🏗 ช่อง ${escHtml(a.bay)}` : ''}</div>
          </div>
          <div style="display:flex;gap:6px;flex-shrink:0">
            ${a.status==='confirmed' ? `<button class="btn btn-xs btn-secondary cancel-btn" data-id="${a.id}" style="font-size:0.7rem;color:var(--danger)">ยกเลิก</button>` : ''}
            ${a.status==='cancelled'||a.status==='waitlist' ? `<button class="btn btn-xs btn-secondary reschedule-btn" data-id="${a.id}" style="font-size:0.7rem">📅 นัดใหม่</button>` : ''}
            ${a.aiSuggested ? `<button class="btn btn-xs btn-primary confirm-ai-btn" data-id="${a.id}" style="font-size:0.7rem">✅ ยืนยัน</button>` : ''}
            ${a.status==='cancelled'||a.status==='waitlist' ? `<button class="btn btn-xs btn-secondary del-appt-btn" data-id="${a.id}" title="ลบ" style="font-size:0.7rem;color:var(--danger)">🗑</button>` : ''}
          </div>
        </div>
      </div>`
  }

  async function runAiReschedule() {
    const updates = matchWaitlist(APPTS).map(({ w, slot }) => updateDocData('reschedule_appointments', w.id, { date: slot.date, slot: slot.slot, bay: slot.bay, status: 'rescheduled', aiSuggested: true }))
    try {
      await Promise.all(updates)
      if (updates.length > 0) showToast(`🤖 หาช่องว่างให้ ${updates.length} คนแล้ว โทรถามลูกค้าก่อนกดยืนยัน`, 'success')
      else showToast('ยังไม่มีช่องว่างที่ตรงกับคนรอคิว', 'success')
      await loadData()
    } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
  }

  function openRescheduleModal(a) {
    openModal({
      title: `📅 นัดใหม่ — ${escHtml(a.customer)}`, size:'sm',
      body: `<div style="font-size:0.8rem;display:flex;flex-direction:column;gap:10px">
        <div style="background:var(--surface-2);padding:8px 10px;border-radius:var(--radius-sm);font-size:0.76rem">
          ${escHtml(a.model)} · ${escHtml(a.service)}<br>
          <span style="color:var(--text-muted)">เดิม: ${formatDate(a.date)} ${escHtml(a.slot)}</span>
        </div>
        <div><label style="font-size:0.72rem;color:var(--text-muted)">วันที่ใหม่</label>
          <input class="input" id="new-date" type="date" value="${addDaysBangkok(1)}" style="width:100%;margin-top:4px"></div>
        <div><label style="font-size:0.72rem;color:var(--text-muted)">เวลา</label>
          <select class="input" id="new-slot" style="width:100%;margin-top:4px">
            ${SLOTS.map(s=>`<option>${s}</option>`).join('')}
          </select></div>
        <div><label style="font-size:0.72rem;color:var(--text-muted)">Bay</label>
          <select class="input" id="new-bay" style="width:100%;margin-top:4px">
            ${[1,2,3,4,5].map(b=>`<option>${b}</option>`).join('')}
          </select></div>
      </div>`,
      confirmText:'✅ ยืนยันนัดใหม่',
      async onConfirm() {
        const date = document.getElementById('new-date')?.value || a.date
        const slot = document.getElementById('new-slot')?.value || a.slot
        const bay  = parseInt(document.getElementById('new-bay')?.value) || a.bay
        try {
          await save(a, { date, slot, bay, status: 'confirmed' })
          showToast(`✅ นัดใหม่ ${a.customer} → ${formatDate(date)} ${slot} แล้ว`, 'success')
          await loadData()
        } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
      }
    })
  }

  function openAddAppt() {
    openModal({
      title: '➕ เพิ่มนัด', size: 'sm',
      body: `<div style="font-size:0.8rem;display:flex;flex-direction:column;gap:10px">
        <div><label style="font-size:0.72rem;color:var(--text-muted)">ชื่อลูกค้า *</label>
          <input class="input" id="na-customer" style="width:100%;margin-top:4px"></div>
        <div><label style="font-size:0.72rem;color:var(--text-muted)">เบอร์โทร</label>
          <input class="input" id="na-phone" inputmode="tel" style="width:100%;margin-top:4px"></div>
        <label style="display:flex;gap:8px;align-items:center"><input type="checkbox" id="na-wait"> คิวเต็ม ให้รอคิวไว้ก่อน (วันเวลาด้านล่างคือที่ลูกค้าอยากได้)</label>
        <div><label style="font-size:0.72rem;color:var(--text-muted)">รุ่นรถ</label>
          <input class="input" id="na-model" style="width:100%;margin-top:4px"></div>
        <div><label style="font-size:0.72rem;color:var(--text-muted)">บริการ</label>
          <input class="input" id="na-service" style="width:100%;margin-top:4px"></div>
        <div><label style="font-size:0.72rem;color:var(--text-muted)">วันที่</label>
          <input class="input" id="na-date" type="date" value="${todayBangkok()}" style="width:100%;margin-top:4px"></div>
        <div><label style="font-size:0.72rem;color:var(--text-muted)">เวลา</label>
          <select class="input" id="na-slot" style="width:100%;margin-top:4px">${SLOTS.map(s=>`<option>${s}</option>`).join('')}</select></div>
        <div><label style="font-size:0.72rem;color:var(--text-muted)">Bay</label>
          <select class="input" id="na-bay" style="width:100%;margin-top:4px">${[1,2,3,4,5].map(b=>`<option>${b}</option>`).join('')}</select></div>
      </div>`,
      confirmText: '✅ บันทึก',
      async onConfirm() {
        const customer = document.getElementById('na-customer')?.value?.trim()
        if (!customer) { showToast('❗ กรุณากรอกชื่อลูกค้า', 'error'); return false }
        try {
          const v = id => document.getElementById(id)?.value?.trim() || ''
          const row = { customer, phone: v('na-phone'), model: v('na-model'), service: v('na-service'), date: v('na-date'), slot: v('na-slot'), bay: parseInt(v('na-bay')) || 1 }
          if (document.getElementById('na-wait')?.checked) await createDoc('reschedule_appointments', { ...row, status: 'waitlist', aiSuggested: false })
          else await createDoc('service_appointments', { ...toRealAppt(row), status: 'scheduled', companyId: myEffectiveCompanyId() })
          showToast(`✅ เพิ่มนัด ${customer} แล้ว`, 'success')
          await loadData()
        } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
      }
    })
  }

  function sc(l, v, c) {
    return `<div class="card" style="padding:14px 16px">
      <div style="font-size:0.72rem;color:var(--text-muted)">${l}</div>
      <div style="font-size:1.4rem;font-weight:900;color:${c};margin-top:2px">${v}</div>
    </div>`
  }

  await loadData()
}
