import { keepOpt } from '../../utils/keepOpt.js'
import { formatDate, todayBangkok, weekDatesOf } from '../../utils/format.js'
import { openModal, confirmDialog } from '../../utils/modal.js'
import { showToast } from '../../core/store.js'
import { listDocs, listLive, createDoc, updateDocData, seedDemoData } from '../../core/db.js'
import { companyScopeFilters, myEffectiveCompanyId } from '../../core/companyScope.js'
import { escHtml as __escA } from '../../utils/escape.js'
import { escHtml } from '../../utils/escape.js'
import { kpi } from '../../utils/kpiCard.js'
import { callLink } from '../../utils/callLink.js'
import { serviceApptText, addDaysYmd } from '../../utils/apptConfirmText.js'
import { loadContactPrefs } from '../../utils/marketingOptOut.js'
import { JOB_HOURS, hoursOf, endTime, slotCheck, nextFree, techLoad } from '../../utils/serviceSlots.js'
import { apptParts, AHEAD_DAYS } from '../../utils/apptParts.js'
import { techBoard } from '../../utils/techBoard.js'
import { navigate } from '../../core/router.js'
import { sendToCustomer, lineUidFor } from '../../utils/customerSend.js'

const APPT_STATUS = {
  scheduled: { label: 'นัดแล้ว', color: 'primary' },
  confirmed: { label: 'ยืนยัน', color: 'success' },
  inservice:  { label: 'กำลังซ่อม', color: 'warning' },
  done:       { label: 'เสร็จ', color: 'success' },
  cancelled:  { label: 'ยกเลิก', color: 'danger' },
  noshow:     { label: 'ไม่มา', color: 'danger' },
}

const SERVICE_TYPES = [
  'เช็กระยะ 10,000 km', 'เช็กระยะ 20,000 km', 'เปลี่ยนถ่ายน้ำมัน', 'ตรวจสภาพรถ',
  'แก้ไขปัญหา / ซ่อม', 'ติดตั้งอุปกรณ์', 'รับประกัน (Warranty)', 'อื่นๆ'
]

export default async function ServiceAppointmentPage(container) {
  const myGen = container.__routerGen
  seedDemoData()

  let appts = []
  // (v1.0.538) เดิม TECHS hardcode รายชื่อช่างปลอม 4 คนเสมอ ไม่ผูกกับพนักงานจริงเลย — ทั้งดึงมาเป็นตัวเลือก
  // ใน dropdown มอบหมายช่าง และใช้ TECHS.length เป็น "จำนวนช่างทั้งหมด" ตอนเช็ค capacity (v1.0.526) ด้วย
  // ทำให้ระบบเข้าใจผิดว่ามีช่างพอดี 4 คนเสมอไม่ว่าความจริงจะมีกี่คน — ดึงช่างจริงจาก staff (แผนกบริการ) แทน
  let roster = {}
  let TECHS = [], prep = null // prep = อะไหล่ที่นัด 7 วันนี้ต้องใช้ (อ่านไม่ได้ = null ไม่บอกว่าครบ)
  const qDate = new URLSearchParams(location.search).get('date') || ''
  let viewDate = /^\d{4}-\d{2}-\d{2}$/.test(qDate) ? qDate : todayBangkok() // ?date= = เปิดตรงวันที่นัด (จากโยนเอกสาร)
  let viewMode = 'day' // day | week | list
  let statusFilter = 'all'
  let loading = true

  async function loadData() {
    loading = true
    try { appts = await listDocs('service_appointments', companyScopeFilters(), 'date', 'desc', 500) } catch (e) { appts = [] }
    try {
      const f = companyScopeFilters(), soft = p => p.catch(() => [])
      const [staff, shifts, leaves, holidays] = await Promise.all([listDocs('staff', f, 'createdAt', 'desc', 500), soft(listLive('shift_schedules', [...f, ['date', '>=', todayBangkok()]], 'date', 'asc', 3000)), soft(listLive('leave_requests', f, 'createdAt', 'desc', 500)), soft(listLive('holidays', [], 'date', 'asc', 500))])
      roster = { staff, shifts, leaves, holidays }
      TECHS = staff.filter(s => !s.deleted && s.status !== 'inactive' && s.dept === 'ฝ่ายบริการ')
        .map(s => ((s.firstName || '') + ' ' + (s.lastName || '')).trim() || s.name || 'พนักงาน')
    } catch { TECHS = [] }
    try {
      const f = companyScopeFilters(), [schedules, stock, orders] = await Promise.all([listDocs('maintenance_schedules', [], 'intervalKm', 'asc', 1000).then(r => r.filter(x => !x.deleted)), listLive('parts', f, 'name', 'asc', 1000), listLive('parts_orders', [], 'createdDate', 'desc', 500)])
      prep = apptParts({ appts, schedules, stock, orders, today: todayBangkok() })
    } catch { prep = null }
    loading = false
    if (container.__routerGen === myGen) renderPage()
  }

  function getFiltered() {
    let list = appts
    if (statusFilter !== 'all') list = list.filter(a => a.status === statusFilter)
    if (viewMode === 'day') list = list.filter(a => a.date === viewDate)
    else if (viewMode === 'week') {
      const wk = weekDatesOf(viewDate)
      list = list.filter(a => a.date >= wk[0] && a.date <= wk[6])
    }
    return list.sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time))
  }

  function getStats() {
    const today = todayBangkok()
    const todayAppts = appts.filter(a => a.date === today)
    return {
      total: todayAppts.length,
      confirmed: todayAppts.filter(a => a.status === 'confirmed').length,
      inservice: todayAppts.filter(a => a.status === 'inservice').length,
      done: todayAppts.filter(a => a.status === 'done').length,
    }
  }

  function renderPage() {
    if (loading) {
      container.innerHTML = `<div class="page-content"><div class="empty-state"><div class="empty-icon">⏳</div><div class="empty-title">กำลังโหลด...</div></div></div>`
      return
    }
    const s = getStats()
    const filtered = getFiltered()
    const today = todayBangkok()

    container.innerHTML = `
      <div class="page-content animate-slide fx-page">
        <section class="fx-hero fx-compact">
        <div class="page-header">
          <div>
            <div class="page-title">📅 นัดเข้าศูนย์</div>
            <div class="page-subtitle">การนัดหมายงานซ่อม</div>
          </div>
          <div class="page-actions">
            <button class="btn btn-primary" id="new-appt-btn">+ นัดใหม่</button>
          </div>
        </div>
        </section>

        <!-- KPI -->
        <div class="kpi-grid" style="grid-template-columns:repeat(4,1fr);margin-bottom:20px">
          ${kpi('📅 นัดวันนี้', s.total, 'primary')}
          ${kpi('✅ ยืนยันแล้ว', s.confirmed, 'success')}
          ${kpi('🔧 กำลังซ่อม', s.inservice, 'warning')}
          ${kpi('🏁 เสร็จแล้ว', s.done, 'success')}
        </div>

        <!-- View controls -->
        <div style="display:flex;align-items:center;gap:8px;margin-bottom:16px;flex-wrap:wrap">
          <div style="display:flex;gap:4px">
            ${['day','week','list'].map(m => `<button class="btn btn-sm ${viewMode===m?'btn-primary':'btn-secondary'} vm-btn" data-m="${m}">${{day:'วัน',week:'สัปดาห์',list:'รายการ'}[m]}</button>`).join('')}
          </div>
          ${viewMode !== 'list' ? `<input type="date" class="input" id="view-date" value="${__escA(viewDate)}" style="width:160px">` : ''}
          <div style="display:flex;gap:4px;margin-left:auto;flex-wrap:wrap;max-width:100%">
            <button class="btn btn-sm ${statusFilter==='all'?'btn-primary':'btn-secondary'} sf-btn" data-s="all">ทั้งหมด</button>
            ${Object.entries(APPT_STATUS).slice(0,4).map(([k,v]) => `<button class="btn btn-sm ${statusFilter===k?'btn-primary':'btn-secondary'} sf-btn" data-s="${k}">${v.label}</button>`).join('')}
          </div>
        </div>

        ${viewMode === 'day' && techLoad(appts, viewDate).length ? `<div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:12px;font-size:0.8rem">${techLoad(appts, viewDate).map(x => `<span class="badge badge-${x.tech ? 'secondary' : 'warning'}">${x.tech ? `🔧 ${escHtml(x.tech)}` : 'ยังไม่มอบหมาย'} ${x.jobs} งาน ${x.hours} ชม.</span>`).join('')}</div>` : ''}
        ${buyBar()}
        <!-- Appointment cards / table -->
        ${filtered.length ? `
          <div style="display:flex;flex-direction:column;gap:10px">
            ${filtered.map(a => renderApptCard(a)).join('')}
          </div>
        ` : `
          <div class="empty-state"><div class="empty-icon">📅</div><div class="empty-title">ไม่มีการนัดหมาย</div><div class="empty-desc">ในช่วงเวลาที่เลือก</div></div>
        `}
      </div>
    `

    document.getElementById('new-appt-btn')?.addEventListener('click', () => openApptForm())
    document.getElementById('ap-buy')?.addEventListener('click', () => navigate('/service/parts-order?need=' + prep.buy.filter(b => b.order > 0).map(b => `${b.part.id}:${b.order}`).join(',')))
    document.querySelectorAll('.vm-btn').forEach(b => b.addEventListener('click', () => { viewMode = b.dataset.m; renderPage() }))
    document.querySelectorAll('.sf-btn').forEach(b => b.addEventListener('click', () => { statusFilter = b.dataset.s; renderPage() }))
    document.getElementById('view-date')?.addEventListener('change', e => { viewDate = e.target.value; renderPage() })
    document.querySelectorAll('.appt-status-btn').forEach(btn => {
      btn.addEventListener('click', async e => {
        e.stopPropagation()
        const id = btn.dataset.id; const status = btn.dataset.status
        const a = appts.find(x => x.id === id)
        if (!a) return
        try {
          await updateDocData('service_appointments', a.id, { status })
          showToast(`✅ อัพเดตสถานะเป็น "${APPT_STATUS[status].label}"`, 'success')
          await loadData()
        } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
      })
    })
    document.querySelectorAll('.appt-card').forEach(card => {
      card.addEventListener('click', () => {
        const a = appts.find(x => x.id === card.dataset.id)
        if (a) openApptDetail(a)
      })
    })
  }

  function partsLine(a) {
    const p = prep?.byAppt.get(a.id)
    if (!p) return ''
    const [tone, text] = p.short.length ? ['danger', `อะไหล่ขาด: ${p.short.join(', ')}`] : p.unknown.length ? ['text-muted', `ยังไม่มีในคลังอะไหล่: ${p.unknown.join(', ')}`] : ['success', 'อะไหล่พร้อม']
    return `<div style="font-size:0.75rem;color:var(--${tone});margin-top:2px">📦 ${escHtml(text)}</div>`
  }
  function buyBar() {
    if (!prep?.buy.length) return ''
    const order = prep.buy.filter(b => b.order > 0)
    return `<div class="card" style="padding:12px 16px;margin-bottom:12px;--tone:var(--warning);display:flex;flex-wrap:wrap;align-items:center;gap:8px 14px;font-size:0.84rem">
      <div style="flex:1 1 200px;min-width:0"><b>อะไหล่ไม่พอสำหรับนัดใน ${AHEAD_DAYS} วันนี้</b><div style="color:var(--text-muted);font-size:0.78rem">${prep.buy.map(b => `${escHtml(b.part.name)} ต้องใช้ ${b.need} มี ${b.qty}${b.coming ? ` กำลังมา ${b.coming}` : ''}`).join(' · ')}</div></div>
      ${order.length ? '<button class="btn btn-sm btn-primary" id="ap-buy">🛒 สั่งให้พอ</button>' : '<span class="badge badge-secondary">สั่งไว้แล้ว</span>'}</div>`
  }

  function renderApptCard(a) {
    const st = APPT_STATUS[a.status] || APPT_STATUS.scheduled
    const isToday = a.date === todayBangkok()
    return `
      <div class="appt-card" data-id="${a.id}" style="
        padding:14px 16px;background:var(--surface);border:1px solid var(--border);
        border-radius:var(--radius-md);cursor:pointer;display:flex;align-items:center;gap:16px;
        ${isToday?'--tone:var(--primary);':''}
      ">
        <!-- Time block -->
        <div style="min-width:54px;text-align:center;flex-shrink:0">
          <div style="font-size:1.2rem;font-weight:800;color:var(--primary)">${escHtml(a.time)}</div>
          <div style="font-size:0.68rem;color:var(--text-muted)">ถึง ${endTime(a)}</div>
          ${viewMode !== 'day' ? `<div style="font-size:0.68rem;color:var(--text-muted)">${formatDate(a.date)}</div>` : ''}
        </div>
        <!-- Info -->
        <div style="flex:1 1 170px;min-width:0">
          <div style="display:flex;flex-wrap:wrap;align-items:center;gap:2px 8px;margin-bottom:3px">
            <span style="font-weight:700;font-size:0.9rem">${escHtml(a.custName)}</span>
            <span class="badge badge-${st.color}" style="font-size:0.65rem">${st.label}</span>
            ${isToday ? '<span class="badge badge-accent" style="font-size:0.65rem">วันนี้</span>' : ''}
          </div>
          <div style="font-size:0.8rem;color:var(--text-muted)">${[a.model, a.plate, a.type].filter(Boolean).map(escHtml).join(' · ')}</div>
          <div style="font-size:0.75rem;color:var(--text-muted)">🔧 ${escHtml(a.tech || 'ยังไม่ได้มอบหมาย')}</div>
          ${partsLine(a)}
          ${a.note ? `<div style="font-size:0.75rem;color:var(--text-muted);margin-top:2px">📝 ${escHtml(a.note)}</div>` : ''}
        </div>
        <!-- Quick status -->
        <div style="display:flex;gap:4px;flex-shrink:0" onclick="event.stopPropagation()">
          ${a.status === 'scheduled' ? `<button class="btn btn-xs btn-success appt-status-btn" data-id="${a.id}" data-status="confirmed">ยืนยัน</button>` : ''}
          ${a.status === 'confirmed' ? `<button class="btn btn-xs btn-warning appt-status-btn" data-id="${a.id}" data-status="inservice">เริ่มซ่อม</button>` : ''}
          ${a.status === 'inservice' ? `<button class="btn btn-xs btn-success appt-status-btn" data-id="${a.id}" data-status="done">เสร็จ</button>` : ''}
          ${['scheduled','confirmed'].includes(a.status) ? `<button class="btn btn-xs btn-danger appt-status-btn" data-id="${a.id}" data-status="cancelled">ยกเลิก</button>` : ''}
        </div>
      </div>
    `
  }

  function openApptForm(appt = null) {
    const today = todayBangkok()
    const { el, close } = openModal({
      title: appt ? '✏️ แก้ไขนัดหมาย' : '📅 นัดหมายใหม่', size: 'md',
      body: `<div style="display:flex;flex-direction:column;gap:12px">
        <div class="grid-2">
          <div class="input-group"><label class="input-label">ชื่อลูกค้า *</label><input class="input" id="ap-cust" value="${escHtml(appt?.custName||'')}" placeholder="ชื่อ-นามสกุล"></div>
          <div class="input-group"><label class="input-label">เบอร์โทร</label><input class="input" id="ap-phone" value="${escHtml(appt?.phone||'')}" placeholder="08x-xxx-xxxx"></div>
        </div>
        <div class="grid-2">
          <div class="input-group"><label class="input-label">รุ่นรถ</label><input class="input" id="ap-model" value="${escHtml(appt?.model||'')}" placeholder="เช่น DEEPAL S07"></div>
          <div class="input-group"><label class="input-label">ทะเบียน</label><input class="input" id="ap-plate" value="${escHtml(appt?.plate||'')}" placeholder="กข-1234 กทม."></div>
        </div>
        <div class="input-group"><label class="input-label">ประเภทงาน *</label>
          <select class="input" id="ap-type">
            ${keepOpt(appt?.type, SERVICE_TYPES, appt)}${SERVICE_TYPES.map(t => `<option value="${escHtml(t)}" ${appt?.type===t?'selected':''}>${escHtml(t)}</option>`).join('')}
          </select>
        </div>
        <div class="grid-2">
          <div class="input-group"><label class="input-label">วันที่นัด *</label><input class="input" type="date" id="ap-date" value="${escHtml(appt?.date||today)}"></div>
          <div class="input-group"><label class="input-label">เวลา *</label><input class="input" type="time" id="ap-time" value="${escHtml(appt?.time||'09:00')}"></div>
        </div>
        <div class="input-group"><label class="input-label">ใช้เวลาประมาณ</label>
          <select class="input" id="ap-hours">${JOB_HOURS.map(([h, l]) => `<option value="${h}" ${hoursOf(appt) === h ? 'selected' : ''}>${l}</option>`).join('')}</select>
        </div>
        <div class="grid-2">
          <div class="input-group"><label class="input-label">ช่างผู้รับผิดชอบ</label>
            <select class="input" id="ap-tech"><option value="">-- ยังไม่ระบุ --</option>${keepOpt(appt?.tech, TECHS)}${TECHS.map(t=>`<option value="${escHtml(t)}" ${appt?.tech===t?'selected':''}>${escHtml(t)}</option>`).join('')}</select>
          </div>
          <div class="input-group"><label class="input-label">เลขไมล์ (km)</label><input class="input" type="number" id="ap-km" value="${escHtml(appt?.km||'')}"></div>
        </div>
        <div id="ap-slot" role="status" style="font-size:0.82rem"></div>
        <div class="input-group"><label class="input-label">หมายเหตุ</label><textarea class="input" id="ap-note" rows="2">${escHtml(appt?.note||'')}</textarea></div>
      </div>`,
      footer: `<button class="btn btn-secondary" id="ap-c">ยกเลิก</button><button class="btn btn-primary" id="ap-s">💾 บันทึก</button>`
    })
    const val = id => el.querySelector(id).value
    const want = () => ({ id: appt?.id, date: val('#ap-date'), time: val('#ap-time'), hours: +val('#ap-hours'), tech: val('#ap-tech') })
    // (v1.0.3336) ช่างที่ลาหรือหยุดวันนั้นไม่นับเป็นคนว่าง
    const crew = date => { const off = new Set(techBoard({ ...roster, day: date }).list.filter(p => p.away).map(p => p.name)), away = TECHS.filter(t => off.has(t)); return { n: TECHS.length - away.length, away } }
    const showSlot = () => {
      const w = want(), { n, away } = crew(w.date), { clash, full, peak } = slotCheck(appts, w, n), box = el.querySelector('#ap-slot')
      const gone = away.length ? `<div style="color:var(--text-muted)">วันนั้นหยุดหรือลา: ${away.map(escHtml).join(', ')}</div>` : ''
      if (w.tech && away.includes(w.tech)) { box.innerHTML = `<span style="color:var(--warning)">⚠️ ${escHtml(w.tech)} หยุดหรือลาวันนั้น เลือกช่างคนอื่นหรือเปลี่ยนวัน</span>`; return }
      if (TECHS.length && !n) { box.innerHTML = '<span style="color:var(--warning)">⚠️ วันนั้นช่างหยุดทุกคน เลือกวันอื่น</span>'; return }
      if (!clash && !full) { box.innerHTML = n && w.time ? `<span style="color:var(--success)">✓ ช่างว่าง ${n - peak} จาก ${n} คน งานเสร็จราว ${endTime(w)} น.</span>${gone}` : gone; return }
      const free = nextFree(appts, w, n)
      box.innerHTML = `<span style="color:var(--warning)">⚠️ ${clash ? `ช่างติดงานของ ${escHtml(clash.custName)} ถึง ${endTime(clash)} น.` : `ช่างติดงานครบ ${n} คน`}</span> ${free ? `<button type="button" class="btn btn-sm btn-secondary" id="ap-free">ใช้เวลา ${free} น. แทน</button>` : 'วันนี้ไม่มีช่วงว่างก่อน 17:00 น. แล้ว'}${gone}`
      box.querySelector('#ap-free')?.addEventListener('click', () => { el.querySelector('#ap-time').value = free; showSlot() })
    }
    ;['#ap-date', '#ap-time', '#ap-hours', '#ap-tech'].forEach(q => el.querySelector(q).addEventListener('change', showSlot))
    showSlot()
    el.querySelector('#ap-c').addEventListener('click', close)
    el.querySelector('#ap-s').addEventListener('click', async (e) => {
      const custName = el.querySelector('#ap-cust').value.trim()
      const date = el.querySelector('#ap-date').value
      const time = el.querySelector('#ap-time').value
      if (!custName || !date || !time) return showToast('❗ กรุณากรอกข้อมูลที่จำเป็น', 'warning')
      const tech = el.querySelector('#ap-tech').value
      // (v1.0.538) ยังไม่มีช่างในแผนกบริการเลย = ไม่เช็กจำนวนช่าง (v1.0.3333) เช็กตามเวลาที่งานใช้จริง
      const { n, away } = crew(date), { clash, full } = slotCheck(appts, want(), n)
      if (tech && away.includes(tech) && (appt?.tech !== tech || appt?.date !== date)) { showToast(`❗ ${tech} หยุดหรือลาวันนั้น เลือกช่างคนอื่นหรือเปลี่ยนวัน`, 'error'); return }
      if (TECHS.length && !n && appt?.date !== date) { showToast('❗ วันนั้นช่างหยุดทุกคน กรุณาเลือกวันอื่น', 'error'); return }
      if (clash) { showToast(`❗ ช่าง${tech} ทำงานของ ${clash.custName} อยู่ ${clash.time} ถึง ${endTime(clash)} น.`, 'error'); return }
      if (full) { showToast(`❗ เวลา ${time} ช่างติดงานครบ ${n} คนแล้ว กรุณาเลือกเวลาอื่น`, 'error'); return }
      const data = { custName, date, time, phone: el.querySelector('#ap-phone').value, model: el.querySelector('#ap-model').value, plate: el.querySelector('#ap-plate').value, type: el.querySelector('#ap-type').value, tech, hours: +el.querySelector('#ap-hours').value || 1, km: +el.querySelector('#ap-km').value||0, note: el.querySelector('#ap-note').value }
      // เดิมปุ่มนี้ไม่ disable ระหว่างรอบันทึก กดซ้ำเร็วๆตอนสร้างนัดใหม่จะสร้างนัดหมายซ้ำ 2 รายการ
      const btn = e.currentTarget
      btn.disabled = true
      try {
        if (appt) await updateDocData('service_appointments', appt.id, data)
        else await createDoc('service_appointments', { ...data, status:'scheduled', companyId: myEffectiveCompanyId() })
        showToast('📅 บันทึกนัดหมายแล้ว', 'success'); close(); await loadData()
      } catch (e) { btn.disabled = false; showToast('บันทึกไม่สำเร็จ', 'error') }
    })
  }

  function openApptDetail(a) {
    const st = APPT_STATUS[a.status] || APPT_STATUS.scheduled
    openModal({
      title: '📅 ' + escHtml(a.custName) + ' — ' + escHtml(a.date) + ' ' + escHtml(a.time), size: 'md',
      body: `
        <div style="display:flex;flex-direction:column;gap:12px">
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <span class="badge badge-${st.color}">${st.label}</span>
            <span class="badge badge-primary">${escHtml(a.type)}</span>
          </div>
          <div class="grid-2" style="gap:8px;font-size:0.85rem">
            <div>${a.phone ? callLink(a.phone, a.custName, { icon: '📱 ' }) : ''}</div>
            <div>🚗 ${escHtml(a.model)}</div>
            <div>🔖 ${escHtml(a.plate)}</div>
            <div>📏 ${escHtml(a.km?.toLocaleString()||'-')} km</div>
            <div>🔧 ${escHtml(a.tech||'ยังไม่ระบุช่าง')}</div>
          </div>
          ${a.note ? `<div style="background:var(--surface-2);padding:10px;border-radius:var(--radius-sm);font-size:0.83rem">📝 ${escHtml(a.note)}</div>` : ''}
          <div style="display:flex;gap:6px;flex-wrap:wrap;padding-top:8px;border-top:1px solid var(--border)">
            ${Object.entries(APPT_STATUS).filter(([k])=>k!==a.status).map(([k,v])=>`<button class="btn btn-sm btn-secondary status-change-btn" data-s="${k}">${v.label}</button>`).join('')}
            ${a.phone && ['scheduled','confirmed'].includes(a.status) && String(a.date || '') >= todayBangkok() ? `<button class="btn btn-sm btn-success appt-notify-btn">💬 ส่งยืนยันนัดให้ลูกค้า${a.confirmSentAt ? ' (ส่งแล้ว)' : ''}</button>` : ''}
            <button class="btn btn-sm btn-primary edit-btn" style="margin-left:auto">✏️ แก้ไข</button>
          </div>
        </div>`,
      footer: ''
    })
    document.querySelectorAll('.status-change-btn').forEach(btn => {
      btn.addEventListener('click', async () => {
        try {
          await updateDocData('service_appointments', a.id, { status: btn.dataset.s })
          showToast('✅ อัพเดตแล้ว', 'success')
          document.querySelector('.modal-overlay')?.remove()
          await loadData()
        } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
      })
    })
    document.querySelector('.edit-btn')?.addEventListener('click', () => { document.querySelector('.modal-overlay')?.remove(); openApptForm(a) })
    // (v1.0.1373) ส่งยืนยันนัดให้ลูกค้าเอง — ผูก LINE = LINE (ฟรี) · ไม่ผูก = SMS · วันนัดคือพรุ่งนี้ = จด lineRemindFor ระบบเตือน 17:00 จะไม่ส่งซ้ำ
    document.querySelector('.appt-notify-btn')?.addEventListener('click', async e => {
      const btn = e.currentTarget
      btn.disabled = true
      const today = todayBangkok()
      let prefs = null
      try { prefs = await loadContactPrefs() } catch { prefs = null }
      const via = lineUidFor(a.phone, prefs) ? 'LINE' : 'SMS'
      const text = serviceApptText(a, today)
      const ok = await confirmDialog({ title: '💬 ส่งยืนยันนัดให้ลูกค้า', message: `ส่งทาง ${via} ถึง ${a.custName || a.phone}:\n\n${text}`, confirmText: `ส่ง ${via}` })
      if (!ok) { btn.disabled = false; return }
      try {
        const used = await sendToCustomer(a.phone, text, prefs)
        const patch = { confirmSentAt: new Date().toISOString(), confirmSentVia: used }
        if (String(a.date || '').slice(0, 10) === addDaysYmd(today, 1)) patch.lineRemindFor = String(a.date).slice(0, 10)
        await updateDocData('service_appointments', a.id, patch).catch(() => {})
        Object.assign(a, patch)
        btn.textContent = '✔ ส่งแล้ว'
        showToast(`✅ ส่งยืนยันนัดทาง ${used} แล้ว`, 'success')
      } catch (err) { btn.disabled = false; showToast('❌ ส่งไม่สำเร็จ: ' + (err?.message || err), 'error') }
    })
  }

  await loadData()
}

