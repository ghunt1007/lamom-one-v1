import { keepOpt } from '../../utils/keepOpt.js'
import { formatDate, timeAgo, todayBangkok } from '../../utils/format.js'
import { openModal, confirmDialog } from '../../utils/modal.js'
import { showToast } from '../../core/store.js'
import { exportToExcel } from '../../utils/importExport.js'
import { createDoc, updateDocData, seedDemoData, listLive } from '../../core/db.js'
import { companyScopeFilters, myEffectiveCompanyId } from '../../core/companyScope.js'
import { escHtml as __escA } from '../../utils/escape.js'
import { escHtml } from '../../utils/escape.js'
import { notifyTeam } from '../../utils/teamNotify.js'
import { myName } from '../../utils/myName.js'
import { callLink } from '../../utils/callLink.js'
import { kpi } from '../../utils/kpiCard.js'

const PRIORITY = {
  critical: { label: 'วิกฤต 🚨', color: 'danger', sla: 4 },
  high:     { label: 'สูง', color: 'danger', sla: 24 },
  medium:   { label: 'ปานกลาง', color: 'warning', sla: 72 },
  low:      { label: 'ต่ำ', color: 'primary', sla: 168 },
}

const CATEGORIES = {
  product:   'ปัญหารถ / ผลิตภัณฑ์',
  service:   'บริการซ่อม',
  sales:     'ทีมขาย',
  delivery:  'การส่งมอบรถ',
  billing:   'การเงิน / บิล',
  staff:     'พนักงาน',
  other:     'อื่นๆ',
}

const STATUS = {
  open:        { label: 'เปิด', color: 'warning' },
  investigating:{ label: 'กำลังสอบสวน', color: 'primary' },
  resolved:    { label: 'แก้ไขแล้ว', color: 'success' },
  closed:      { label: 'ปิด', color: 'primary' },
  escalated:   { label: 'ส่งต่อผู้จัดการ', color: 'danger' },
}

const LIVE = ['open', 'investigating', 'escalated']
// นับจากเวลาที่รับเรื่องจริง · เรื่องเก่ามีแต่วันที่
const slaLate = (c, hours) => LIVE.includes(c.status) && new Date(c.openAt || c.openDate).getTime() + hours * 3600000 < Date.now()

export default async function ComplaintsPage(container) {
  const myGen = container.__routerGen
  seedDemoData()

  let complaints = []
  let statusFilter = 'all'
  let priorityFilter = 'all'
  let loading = true

  async function loadData() {
    loading = true
    try { complaints = await listLive('complaints', companyScopeFilters(), 'createdAt', 'desc', 2000) } catch (e) { complaints = [] }
    loading = false
    if (container.__routerGen === myGen) renderPage()
  }

  function getFiltered() {
    let list = complaints
    if (statusFilter !== 'all') list = list.filter(c => c.status === statusFilter)
    if (priorityFilter !== 'all') list = list.filter(c => c.priority === priorityFilter)
    return list.sort((a, b) => {
      const pOrder = { critical:0, high:1, medium:2, low:3 }, done = c => LIVE.includes(c.status) ? 0 : 1 // เรื่องที่ยังไม่จบมาก่อน วิกฤตขึ้นบนสุด
      return done(a) - done(b) || (pOrder[a.priority] ?? 9) - (pOrder[b.priority] ?? 9) || String(a.openDate || '').localeCompare(String(b.openDate || ''))
    })
  }

  function getStats() {
    return {
      open: complaints.filter(c => LIVE.includes(c.status)).length,
      critical: complaints.filter(c => c.priority === 'critical' && LIVE.includes(c.status)).length,
      resolved: complaints.filter(c => c.status === 'resolved' || c.status === 'closed').length,
      total: complaints.length,
    }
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
            <div class="page-title">📢 ร้องเรียน</div>
            <div class="page-subtitle">จัดการเรื่องร้องเรียนและ Case ลูกค้า</div>
          </div>
          <div class="page-actions">
            <button class="btn btn-secondary" id="cp-export">📥 ส่งออก</button>
            <button class="btn btn-primary" id="new-cp-btn">+ บันทึกเรื่องร้องเรียน</button>
          </div>
        </div>
        </section>

        <!-- KPI -->
        <div class="kpi-grid" style="grid-template-columns:repeat(4,1fr);margin-bottom:20px">
          ${kpi('📋 ทั้งหมด', s.total, 'primary')}
          ${kpi('🔴 เปิดอยู่', s.open, 'warning')}
          ${kpi('🚨 วิกฤต', s.critical, 'danger')}
          ${kpi('✅ แก้ไขแล้ว', s.resolved, 'success')}
        </div>

        <!-- Filters -->
        <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:16px">
          <div style="display:flex;gap:4px">
            <button class="btn btn-sm ${statusFilter==='all'?'btn-primary':'btn-secondary'} sf-btn" data-s="all">ทั้งหมด</button>
            ${Object.entries(STATUS).map(([k,v]) => `<button class="btn btn-sm ${statusFilter===k?'btn-primary':'btn-secondary'} sf-btn" data-s="${k}">${v.label}</button>`).join('')}
          </div>
          <div style="display:flex;gap:4px;margin-left:auto">
            ${Object.entries(PRIORITY).map(([k,v]) => `<button class="btn btn-sm ${priorityFilter===k?'btn-primary':'btn-secondary'} pf-btn" data-p="${k}">${v.label}</button>`).join('')}
          </div>
        </div>

        <!-- List -->
        <div style="display:flex;flex-direction:column;gap:10px">
          ${filtered.map(c => renderComplaintCard(c)).join('')}
          ${!filtered.length ? `<div class="empty-state"><div class="empty-icon">📢</div><div class="empty-title">ไม่มีเรื่องร้องเรียน</div></div>` : ''}
        </div>
      </div>
    `

    document.querySelectorAll('.sf-btn').forEach(b => b.addEventListener('click', () => { statusFilter = b.dataset.s; renderPage() }))
    document.querySelectorAll('.pf-btn').forEach(b => b.addEventListener('click', () => { priorityFilter = b.dataset.p; renderPage() }))
    document.getElementById('new-cp-btn')?.addEventListener('click', () => openComplaintForm())
    document.getElementById('cp-export')?.addEventListener('click', () => exportToExcel(filtered.map(c => ({ วันที่:c.openDate, ลูกค้า:c.custName, หมวด:CATEGORIES[c.category]||c.category, ความเร่งด่วน:(PRIORITY[c.priority]||PRIORITY.medium).label, หัวเรื่อง:c.subject, สถานะ:(STATUS[c.status]||STATUS.open).label })), 'Complaints'))
    document.querySelectorAll('.cp-card').forEach(card => {
      card.addEventListener('click', () => { const c = complaints.find(x => x.id === card.dataset.id); if (c) openComplaintDetail(c) })
    })
  }

  function renderComplaintCard(c) {
    const pr = PRIORITY[c.priority] || PRIORITY.medium; const st = STATUS[c.status] || STATUS.open
    const isOverdue = slaLate(c, pr.sla)
    return `
      <div class="cp-card" data-id="${c.id}" style="
        padding:14px 16px;background:var(--surface);
        border:1px solid ${isOverdue?'var(--danger)':c.priority==='critical'?'var(--danger)':'var(--border)'};
        --tone:var(--${pr.color});
        border-radius:var(--radius-md);cursor:pointer;
      ">
        <div style="display:flex;align-items:flex-start;justify-content:space-between;margin-bottom:6px">
          <div style="flex:1">
            <div style="display:flex;align-items:center;gap:6px;margin-bottom:3px">
              <span class="badge badge-${pr.color}" style="font-size:0.65rem">${pr.label}</span>
              <span class="badge badge-${st.color}" style="font-size:0.65rem">${st.label}</span>
              ${isOverdue ? `<span class="badge badge-danger" style="font-size:0.65rem">⚠️ เกิน SLA</span>` : ''}
            </div>
            <div style="font-weight:700;font-size:0.9rem">${escHtml(c.subject)}</div>
            <div style="font-size:0.78rem;color:var(--text-muted)">${escHtml(c.custName)} · ${escHtml(c.vehicle)}</div>
          </div>
          <div style="text-align:right;flex-shrink:0">
            <div style="font-size:0.72rem;color:var(--text-muted)">${timeAgo(c.openDate)}</div>
            ${c.assignedTo ? `<div style="font-size:0.72rem;color:var(--primary)">👤 ${escHtml(c.assignedTo)}</div>` : `<div style="font-size:0.72rem;color:var(--danger)">⚠️ ยังไม่มอบหมาย</div>`}
          </div>
        </div>
        <div style="font-size:0.78rem;color:var(--text-muted);line-height:1.5">${escHtml((c.detail || '').slice(0, 100))}${(c.detail || '').length > 100 ? '...' : ''}</div>
        ${c.response ? `<div style="margin-top:6px;font-size:0.75rem;background:var(--success-dim);padding:5px 8px;border-radius:var(--radius-sm);color:var(--success)">💬 ${escHtml(c.response)}</div>` : ''}
      </div>
    `
  }

  // (v1.0.3349) มอบหมายให้ใคร คนนั้นได้แจ้งเตือน
  const tellOwner = c => { if (c.assignedTo) notifyTeam({ type: 'crm', title: '📢 มีเรื่องร้องเรียนมอบหมายให้คุณ', body: `${c.custName}: ${c.subject}`, link: '/crm/complaints', names: [c.assignedTo] }).catch(() => {}) }

  function openComplaintForm(comp = null) {
    // เดิม new Date().toISOString().slice(0,10) คืนวันที่ตาม UTC เสมอ — แก้ให้ยึดวันที่ไทยจริงจาก todayBangkok()
    const today = todayBangkok()
    const { el, close } = openModal({
      title: comp ? '✏️ แก้ไขเรื่องร้องเรียน' : '📢 บันทึกเรื่องร้องเรียนใหม่', size: 'md',
      body: `<div style="display:flex;flex-direction:column;gap:12px">
        <div class="grid-2">
          <div class="input-group"><label class="input-label">ชื่อลูกค้า *</label><input class="input" id="cp-cust" value="${escHtml(comp?.custName||'')}" placeholder="ชื่อ-นามสกุล"></div>
          <div class="input-group"><label class="input-label">เบอร์โทร</label><input class="input" id="cp-phone" value="${escHtml(comp?.phone||'')}" placeholder="08x-xxx-xxxx"></div>
        </div>
        <div class="input-group"><label class="input-label">รถ / ทะเบียน</label><input class="input" id="cp-vehicle" value="${escHtml(comp?.vehicle||'')}" placeholder="รุ่นรถ + ทะเบียน"></div>
        <div class="grid-2">
          <div class="input-group"><label class="input-label">หมวดหมู่</label>
            <select class="input" id="cp-cat">
              ${keepOpt(comp?.category, Object.keys(CATEGORIES))}${Object.entries(CATEGORIES).map(([k,v]) => `<option value="${__escA(k)}" ${comp?.category===k?'selected':''}>${v}</option>`).join('')}
            </select>
          </div>
          <div class="input-group"><label class="input-label">ความเร่งด่วน</label>
            <select class="input" id="cp-pri">
              ${keepOpt(comp?.priority, Object.keys(PRIORITY))}${Object.entries(PRIORITY).map(([k,v]) => `<option value="${__escA(k)}" ${(comp?.priority||'medium')===k?'selected':''}>${v.label}</option>`).join('')}
            </select>
          </div>
        </div>
        <div class="input-group"><label class="input-label">หัวเรื่อง *</label><input class="input" id="cp-sub" value="${escHtml(comp?.subject||'')}" placeholder="สรุปปัญหาสั้นๆ"></div>
        <div class="input-group"><label class="input-label">รายละเอียด</label><textarea class="input" id="cp-detail" rows="3">${escHtml(comp?.detail||'')}</textarea></div>
        <div class="input-group"><label class="input-label">มอบหมายให้</label><input class="input" id="cp-assign" value="${escHtml(comp?.assignedTo||'')}" placeholder="ชื่อผู้รับผิดชอบ"></div>
      </div>`,
      footer: `<button class="btn btn-secondary" id="cp-c">ยกเลิก</button><button class="btn btn-primary" id="cp-s">💾 บันทึก</button>`
    })
    el.querySelector('#cp-c').addEventListener('click', close)
    el.querySelector('#cp-s').addEventListener('click', async () => {
      const custName = el.querySelector('#cp-cust').value.trim()
      const subject = el.querySelector('#cp-sub').value.trim()
      if (!custName || !subject) return showToast('❗ กรอกข้อมูลให้ครบ', 'warning')
      const data = { custName, phone:el.querySelector('#cp-phone').value, vehicle:el.querySelector('#cp-vehicle').value, category:el.querySelector('#cp-cat').value, priority:el.querySelector('#cp-pri').value, subject, detail:el.querySelector('#cp-detail').value, assignedTo:el.querySelector('#cp-assign').value }
      try {
        if (comp) await updateDocData('complaints', comp.id, data)
        else await createDoc('complaints', { ...data, status:'open', openDate:today, openAt: new Date().toISOString(), closedDate:null, response:'', createdAt:today, companyId: myEffectiveCompanyId() })
        if (data.assignedTo && data.assignedTo.trim() !== (comp?.assignedTo || '').trim()) tellOwner(data)
        showToast('📢 บันทึกแล้ว', 'success'); close()
        await loadData()
      } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
    })
  }

  function openComplaintDetail(c) {
    const pr = PRIORITY[c.priority] || PRIORITY.medium; const st = STATUS[c.status] || STATUS.open
    const { el, close } = openModal({
      title: '📢 ' + escHtml(c.subject), size: 'md',
      body: `<div style="display:flex;flex-direction:column;gap:12px">
        <div style="display:flex;gap:6px"><span class="badge badge-${pr.color}">${pr.label}</span><span class="badge badge-${st.color}">${st.label}</span></div>
        <div class="grid-2" style="font-size:0.83rem">
          <div>👤 ${escHtml(c.custName)}</div><div>${callLink(c.phone, c.custName, { icon: '📱 ' })}</div>
          <div>🚗 ${escHtml(c.vehicle)}</div><div>📅 ${escHtml(formatDate(c.openDate))}</div>
          <div>🗂 ${escHtml(CATEGORIES[c.category]||c.category)}</div>
          <div>👤 ${escHtml(c.assignedTo||'ยังไม่มอบหมาย')}</div>
          ${c.closedDate ? `<div>✅ ปิดเรื่อง ${formatDate(c.closedDate)}${c.handledBy ? ` โดย ${escHtml(c.handledBy)}` : ''}</div>` : ''}
        </div>
        <div style="background:var(--surface-2);padding:12px;border-radius:var(--radius-sm);font-size:0.85rem;line-height:1.6">${escHtml(c.detail)}</div>
        <div class="input-group"><label class="input-label">การดำเนินการ / ตอบกลับ</label><textarea class="input" id="cp-resp" rows="3">${escHtml(c.response||'')}</textarea></div>
        <div style="display:flex;gap:6px;flex-wrap:wrap">
          ${Object.entries(STATUS).filter(([k])=>k!==c.status).map(([k,v])=>`<button class="btn btn-sm btn-secondary status-change" data-s="${k}">${v.label}</button>`).join('')}
        </div>
      </div>`,
      footer: `<button class="btn btn-secondary" id="det-c">ปิด</button><button class="btn btn-secondary" id="det-e">✏️ แก้ไข</button><button class="btn btn-primary" id="det-s">💾 บันทึกการตอบ</button>`
    })
    el.querySelector('#det-c').addEventListener('click', close)
    el.querySelector('#det-e').addEventListener('click', () => { close(); openComplaintForm(c) })
    el.querySelector('#det-s').addEventListener('click', async () => {
      try {
        await updateDocData('complaints', c.id, { response: el.querySelector('#cp-resp').value })
        showToast('💾 บันทึกแล้ว', 'success'); close()
        await loadData()
      } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
    })
    el.querySelectorAll('.status-change').forEach(btn => {
      btn.addEventListener('click', async () => {
        const fields = { status: btn.dataset.s, response: el.querySelector('#cp-resp').value }
        if (btn.dataset.s === 'closed' || btn.dataset.s === 'resolved') fields.closedDate = c.closedDate || todayBangkok()
        else fields.closedDate = null // เปิดเรื่องใหม่ ไม่นับว่าปิดแล้ว
        fields.handledBy = myName()
        try {
          await updateDocData('complaints', c.id, fields)
          showToast('✅ อัพเดตสถานะแล้ว','success'); close()
          await loadData()
        } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
      })
    })
  }

  await loadData()
}

