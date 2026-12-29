/**
 * Overtime Tracking — ติดตาม OT
 * Route: /hr/overtime
 */
import { myName } from '../../utils/myName.js'
import { deciderLine, okToDecide, isOwnRequest } from '../../utils/ownRequest.js'
import { needNum } from '../../utils/numInput.js'
import { otWeekHours, otWeekWarn, OT_WEEK_MAX } from '../../utils/otWeek.js'
import { formatCurrency, formatDate, todayBangkok } from '../../utils/format.js'
import { openModal } from '../../utils/modal.js'
import { showToast, getState } from '../../core/store.js'
import { listDocs, listLive, createDoc, updateDocData, seedDemoData } from '../../core/db.js'
import { companyScopeFilters, myEffectiveCompanyId } from '../../core/companyScope.js'
import { escHtml as __escA } from '../../utils/escape.js'
import { escHtml } from '../../utils/escape.js'
import { kpi } from '../../utils/kpiCard.js'
import { notifyTeam } from '../../utils/teamNotify.js'
import { requestNotice } from '../../utils/leaveNotice.js'
import { addDaysBangkok as addDays } from '../../utils/format.js'

const OT_STATUS = {
  pending:  { label: 'รออนุมัติ', color: 'warning', icon: '⏳' },
  approved: { label: 'อนุมัติแล้ว', color: 'success', icon: '✅' },
  rejected: { label: 'ไม่อนุมัติ', color: 'danger', icon: '❌' },
  paid:     { label: 'จ่ายแล้ว', color: 'secondary', icon: '💸' },
  cancelled: { label: 'ยกเลิกแล้ว', color: 'secondary', icon: '🚫' },
}

import { OT_KINDS, otMult } from '../../utils/payrollAuto.js'
import { countLeaveDays, weeklyOffOf } from '../../utils/leavePolicy.js'
import { editBtn, bindEdit } from '../../utils/recordForm.js'
const OT_RATE = 1.5 // เท่าของค่าจ้างปกติ

// (v1.0.318) เดิม "+ บันทึก OT" ใหม่ทุกรายการเขียน hourlyRate: 200 ตายตัวเสมอ ไม่ว่าพนักงานคนนั้นได้ค่าแรง
// จริงเท่าไหร่ — ค่า OT ที่คำนวณ (hours × hourlyRate × 1.5) ผิดสำหรับทุกคนที่ไม่ได้รับ ฿200/ชม. พอดี แก้ให้
// คำนวณจากเงินเดือนจริงของพนักงานคนนั้น (ดึงจาก staff_salaries ก่อน fallback ไป staff.salary เดิมที่ยังไม่
// ย้ายข้อมูล — dual-read pattern เดียวกับ Staff.js/Payroll.js) หารเป็นค่าแรงต่อชั่วโมงด้วยฐาน 30 วัน × 8 ชม.
// (ฐานคำนวณมาตรฐานที่ใช้แปลงเงินเดือนเป็นค่าแรงรายวัน/รายชั่วโมงทั่วไป)
// ต้องเป็น HR/การเงิน/ผู้จัดการขึ้นไปเท่านั้นถึงบันทึก OT ใหม่ได้ (เดิมไม่มีการจำกัดสิทธิ์เลย) เพราะต้อง
// อ่านเงินเดือนจริงมาคำนวณ — ตรงกับสิทธิ์อ่าน staff_salaries ที่จำกัดไว้แล้วที่ระดับ Firestore Rules
// (v1.0.1851) firestore.rules: overtime_records อ่าน/แก้ได้เฉพาะ HR/ผู้จัดการ/เจ้าของ/แอดมิน — การเงินกดอนุมัติแล้วบันทึกไม่ได้
const OT_MANAGE_ROLES = ['owner', 'admin', 'manager', 'hr']
function hourlyRateFromSalary(salary) { return Math.round((Number(salary) || 0) / 30 / 8) }

// (v1.0.3021) ใบ OT จาก LINE ไม่มีค่าแรง/ชม. → ใช้ค่าจากเงินเดือนของคนนั้น (rateOf) เหมือนหน้าเงินเดือน
function otPay(o, rate = Number(o.hourlyRate) || 0) { return Math.round((Number(o.hours) || 0) * rate * otMult(o)) }

const OT_FORM = {
  icon: '⏱', editText: 'แก้รายการ OT', col: 'overtime_records', nameOf: r => `${r.staff} ${formatDate(r.date)}`,
  fields: [
    { key: 'date', label: 'วันที่', type: 'date', required: true },
    { key: 'hours', label: 'จำนวนชั่วโมง', type: 'number', required: true },
    { key: 'otKind', label: 'ประเภท', type: 'select', required: true, options: Object.fromEntries(Object.entries(OT_KINDS).map(([k, v]) => [k, `${v.label} (× ${v.mult})`])) },
    { key: 'reason', label: 'เหตุผล', required: true, wide: true },
  ],
  formValue: r => ({ ...r, otKind: r.otKind || 'ot' }),
  check: row => row.hours > 24 ? 'จำนวนชั่วโมงไม่ถูกต้อง' : '',
}

export default async function OvertimeTrackingPage(container) {
  const myGen = container.__routerGen
  seedDemoData()
  const myRole = getState('role') || getState('user')?.role || 'staff'
  const canManage = OT_MANAGE_ROLES.includes(myRole)

  let records = []
  const rateOf = o => Number(o.hourlyRate) || staffList.find(x => x.name === String(o.staff || '').trim())?.hourlyRate || 0
  let holidays = [] // (v1.0.3021) วันหยุดบริษัท — เตือนเมื่อ OT ตรงวันหยุดแต่ยังเป็นประเภท 1.5 เท่า
  let staffList = [] // { id, name, dept, hourlyRate } — ใช้ทั้งแบบ dropdown และคำนวณค่าแรงจริง
  let statusFilter = 'all'
  let loading = true

  async function loadData() {
    loading = true
    try { records = await listLive('overtime_records', companyScopeFilters(), 'date', 'desc', 2000) } catch (e) { records = [] }
    try {
      const [staffDocs, hol, salaryDocs] = await Promise.all([
        listDocs('staff', companyScopeFilters(), 'firstName', 'asc', 500).catch(() => []),
        listDocs('holidays', [], 'date', 'asc', 500).catch(() => []),
        listDocs('staff_salaries', [], 'updatedAt', 'desc', 500).catch(() => []), // permission-denied ได้ถ้าไม่มีสิทธิ์ — fallback ไป staff.salary เดิม
      ])
      const salaryMap = Object.fromEntries(salaryDocs.map(d => [d.id, d.salary]))
      staffList = staffDocs.filter(s => !s.deleted && s.status !== 'inactive').map(s => ({ // (v1.0.3086)
        id: s.id,
        name: `${s.firstName || ''} ${s.lastName || ''}`.trim() || '—',
        dept: s.dept || '-',
        hourlyRate: hourlyRateFromSalary(salaryMap[s.id] != null ? salaryMap[s.id] : s.salary),
        weeklyOff: weeklyOffOf(s),
      }))
      holidays = hol
    } catch (e) { staffList = [] }
    loading = false
    if (container.__routerGen === myGen) renderPage()
  }

  // (v1.0.3348) เพดานตามกฎกระทรวงคิดเป็นสัปดาห์ รวม OT กับทำงานวันหยุด จึงโชว์สัปดาห์นี้ · คนที่ไม่มี OT สัปดาห์นี้ไม่ต้องขึ้นแถว
  const weekByStaff = () => staffList.map(s => ({ name: s.name, limit: OT_WEEK_MAX, ...otWeekHours(records, s.name, todayBangkok()) })).filter(s => s.hours > 0).sort((x, y) => y.hours - x.hours)

  function renderPage() {
    if (loading) {
      container.innerHTML = `<div class="page-content"><div class="empty-state"><div class="empty-icon">⏳</div><div class="empty-title">กำลังโหลด...</div></div></div>`
      return
    }
    const list = records.filter(o => statusFilter === 'all' || o.status === statusFilter)
    const pending = records.filter(o => o.status === 'pending')
    const ymNow = todayBangkok().slice(0, 7)
    const monthHours = records.filter(o => o.status !== 'rejected' && o.status !== 'cancelled' && (o.date || '').startsWith(ymNow)).reduce((a, o) => a + (Number(o.hours) || 0), 0)
    const monthCost = records.filter(o => ['approved','paid'].includes(o.status) && (o.date || '').startsWith(ymNow)).reduce((a, o) => a + otPay(o, rateOf(o)), 0)
    const byStaff = weekByStaff()
    const nearLimit = byStaff.filter(s => s.hours / s.limit >= 0.75)

    container.innerHTML = `
      <div class="page-content animate-slide fx-page">
        <section class="fx-hero fx-compact">
        <div class="page-header">
          <div>
            <div class="page-title">⏱ โอที</div>
            <div class="page-subtitle">ติดตาม OT — อนุมัติ คำนวณ (วันทำงาน ×${OT_RATE} · วันหยุด ×1 · OT วันหยุด ×3)</div>
          </div>
          <div class="page-actions">
            ${canManage && pending.length > 0 ? `<button class="btn btn-success" id="approve-all-btn">✅ อนุมัติทั้งหมด (${pending.length})</button>` : ''}
            ${canManage ? `<button class="btn btn-primary" id="add-ot-btn">+ บันทึก OT</button>` : ''}
          </div>
        </div>
        </section>

        <div class="kpi-grid" style="grid-template-columns:repeat(4,1fr);margin-bottom:16px">
          ${kpi('⏱ OT เดือนนี้', monthHours + ' ชม.', 'primary')}
          ${kpi('💰 ค่า OT เดือนนี้', formatCurrency(monthCost), 'warning')}
          ${kpi('⏳ รออนุมัติ', pending.length, pending.length > 0 ? 'warning' : 'success')}
          ${kpi('⚠️ ใกล้เพดานสัปดาห์', nearLimit.length + ' คน', nearLimit.length > 0 ? 'danger' : 'success')}
        </div>

        <!-- Monthly hours by staff -->
        <div class="card" style="padding:14px;margin-bottom:14px">
          <div style="font-size:0.8rem;font-weight:700;color:var(--text-muted);margin-bottom:10px">📊 OT และทำงานวันหยุดสัปดาห์นี้ (กฎหมายให้ไม่เกิน ${OT_WEEK_MAX} ชม. ต่อสัปดาห์)</div>
          ${byStaff.map(s => {
            const pct = Math.round(s.hours / s.limit * 100)
            const color = pct >= 90 ? 'danger' : pct >= 75 ? 'warning' : 'success'
            return `<div style="margin-bottom:8px">
              <div style="display:flex;justify-content:space-between;font-size:0.73rem;margin-bottom:3px">
                <span>${escHtml(s.name)}</span><span style="color:var(--${color})">${s.hours}/${s.limit} ชม. (${pct}%)</span>
              </div>
              <div style="background:var(--surface-2);border-radius:3px;height:8px">
                <div style="width:${Math.min(100, pct)}%;background:var(--${color});height:8px;border-radius:3px"></div>
              </div>
            </div>`
          }).join('')}
          ${!byStaff.length ? `<div style="font-size:0.75rem;color:var(--text-muted)">${staffList.length ? 'สัปดาห์นี้ยังไม่มีใครทำ OT' : 'ยังไม่มีข้อมูลพนักงาน'}</div>` : ''}
        </div>

        <!-- Status filter -->
        <div style="display:flex;gap:4px;margin-bottom:12px">
          <button class="btn btn-xs ${statusFilter==='all'?'btn-primary':'btn-secondary'} sf-btn" data-s="all">ทั้งหมด</button>
          ${Object.entries(OT_STATUS).map(([k,v]) => `<button class="btn btn-xs ${statusFilter===k?'btn-'+v.color:'btn-secondary'} sf-btn" data-s="${k}">${v.icon} ${v.label}</button>`).join('')}
        </div>

        <!-- OT records -->
        <div style="display:flex;flex-direction:column;gap:8px">
          ${list.map(o => {
            const os = OT_STATUS[o.status]
            return `<div class="card" style="padding:12px 14px;--tone:var(--${os?.color ?? 'secondary'})">
              <div style="display:flex;justify-content:space-between;align-items:start;margin-bottom:6px">
                <div>
                  <div style="font-weight:700;font-size:0.85rem">${escHtml(o.staff)}${o.via === 'line' ? ' <span title="ยื่นทาง LINE" style="font-size:0.66rem;font-weight:600;color:#06c755">📱LINE</span>' : ''} <span style="font-size:0.7rem;color:var(--text-muted)">· ${escHtml(o.dept)}</span></div>
                  <div style="font-size:0.72rem;color:var(--text-muted)">📅 ${formatDate(o.date)} · ⏱ ${o.hours} ชม. × ${rateOf(o) ? formatCurrency(rateOf(o)) : '(ยังไม่มีเงินเดือน)'} × ${otMult(o)}${o.otKind && o.otKind !== 'ot' ? ` · ${OT_KINDS[o.otKind]?.label || ''}` : ''}</div>
                  <div style="font-size:0.72rem;color:var(--text-muted);font-style:italic">📌 ${escHtml(o.reason)}</div>${deciderLine(o)}
                  ${(() => { if ((o.otKind || 'ot') !== 'ot') return ''; const st = staffList.find(x => x.name === o.staff); const off = countLeaveDays(String(o.date || '').slice(0, 10), String(o.date || '').slice(0, 10), holidays, st?.dept || o.dept || '', st?.weeklyOff || []).skipped[0]; return off ? `<div style="font-size:0.7rem;color:var(--warning)">⚠️ ตรง${escHtml(off.name)} — ชั่วโมงปกติเลือก "ทำงานวันหยุด" · เกินเวลาเลือก "ล่วงเวลาวันหยุด" (× 3)</div>` : '' })()}
                  ${['pending', 'approved'].includes(o.status) ? (w => w ? `<div style="font-size:0.7rem;color:var(--danger);font-weight:600">${escHtml(w)}</div>` : '')(otWeekWarn(otWeekHours(records, o.staff, o.date))) : ''}
                  ${canManage && ['pending', 'approved'].includes(o.status) ? `<select class="input ot-kind-sel" data-id="${__escA(o.id)}" aria-label="ประเภท OT" style="margin-top:4px;max-width:220px;padding:2px 6px;font-size:0.72rem">${Object.entries(OT_KINDS).map(([k, v]) => `<option value="${k}" ${(o.otKind || 'ot') === k ? 'selected' : ''}>${v.label} (× ${v.mult})</option>`).join('')}</select>` : ''}
                </div>
                <div style="display:flex;flex-direction:column;align-items:flex-end;gap:4px">
                  <span class="badge badge-${os?.color ?? 'secondary'}" style="font-size:0.62rem">${os?.icon ?? ''} ${os?.label ?? '-'}</span>
                  <div style="font-size:0.88rem;font-weight:700;color:var(--success)">${formatCurrency(otPay(o, rateOf(o)))}</div>
                </div>
              </div>
              ${o.status === 'pending' ? `
                <div style="display:flex;gap:6px">
                  <button class="btn btn-xs btn-success approve-btn" data-id="${o.id}">✅ อนุมัติ</button>
                  <button class="btn btn-xs btn-danger reject-btn" data-id="${o.id}">❌ ไม่อนุมัติ</button>
                  ${editBtn(o.id)}
                </div>
              ` : ''}
              ${o.status === 'approved' ? `<button class="btn btn-xs btn-secondary pay-btn" data-id="${o.id}">💸 จ่ายพร้อมเงินเดือน</button> ${canManage ? editBtn(o.id) : ''}` : ''}
            </div>`
          }).join('')}
          ${!list.length ? `<div class="empty-state"><div class="empty-icon">⏱</div><div class="empty-title">ไม่มีรายการ OT</div></div>` : ''}
        </div>
      </div>
    `

    // (v1.0.1785) แจ้งผลอนุมัติ OT กลับพนักงาน (ในแอป + LINE ที่ลงทะเบียนไว้)
    function otNotify(id, status) {
      const o = records.find(x => x.id === id)
      if (!o) return
      notifyTeam(requestNotice({ what: ` OT ${o.hours || ''} ชม.${o.date ? ` วันที่ ${formatDate(o.date)}` : ''}`, staff: o.staff, status, link: '/hr/overtime' })).catch(() => {})
    }
    container.querySelectorAll('.sf-btn').forEach(b => b.addEventListener('click', () => { statusFilter = b.dataset.s; renderPage() }))
    // (v1.0.3018) เปลี่ยนประเภท OT (เช่น ใบจาก LINE ที่ทำในวันหยุด) ก่อนจ่าย
    container.querySelectorAll('.ot-kind-sel').forEach(sl => sl.addEventListener('change', async () => {
      try { await updateDocData('overtime_records', sl.dataset.id, { otKind: sl.value }); const o = records.find(x => x.id === sl.dataset.id); if (o) o.otKind = sl.value; showToast('✅ เปลี่ยนประเภท OT แล้ว', 'success'); renderPage() }
      catch { showToast('บันทึกไม่สำเร็จ', 'error') }
    }))
    bindEdit(container, OT_FORM, records, loadData)
    container.querySelectorAll('.approve-btn').forEach(b => b.addEventListener('click', async () => {
      const o = records.find(x => x.id === b.dataset.id)
      if (!o || !await okToDecide(o.staff)) return
      try {
        await updateDocData('overtime_records', o.id, { status: 'approved', approvedBy: myName() })
        otNotify(b.dataset.id, 'approved')
        showToast('✅ อนุมัติ OT แล้ว', 'success'); await loadData()
      } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
    }))
    container.querySelectorAll('.reject-btn').forEach(b => b.addEventListener('click', async () => {
      try {
        await updateDocData('overtime_records', b.dataset.id, { status: 'rejected', approvedBy: myName() })
        otNotify(b.dataset.id, 'rejected')
        await loadData()
      } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
    }))
    container.querySelectorAll('.pay-btn').forEach(b => b.addEventListener('click', async () => {
      try {
        await updateDocData('overtime_records', b.dataset.id, { status: 'paid' })
        showToast('💸 ส่งเข้ารอบเงินเดือนแล้ว', 'success'); await loadData()
      } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
    }))
    document.getElementById('approve-all-btn')?.addEventListener('click', async () => {
      const wait = records.filter(o => o.status === 'pending'), toApprove = wait.filter(o => !isOwnRequest(o.staff)), mine = wait.length - toApprove.length
      if (!toApprove.length) { showToast(mine ? 'เหลือแต่ OT ของคุณเอง กดอนุมัติทีละใบ' : 'ไม่มี OT รออนุมัติ', 'info'); return }
      try {
        for (const o of toApprove) { await updateDocData('overtime_records', o.id, { status: 'approved', approvedBy: myName() }); otNotify(o.id, 'approved') }
        showToast(`✅ อนุมัติ OT ${toApprove.length} ใบแล้ว${mine ? ` เหลือของคุณเอง ${mine} ใบ` : ''}`, 'success'); await loadData()
      } catch (e) { showToast('บันทึกไม่สำเร็จ — บางรายการอาจอนุมัติไปแล้ว', 'error'); await loadData() }
    })
    document.getElementById('add-ot-btn')?.addEventListener('click', () => {
      if (!staffList.length) { showToast('❗ ยังไม่มีข้อมูลพนักงาน', 'error'); return }
      openModal({
        title: '+ บันทึก OT',
        size: 'sm',
        body: `<div style="display:grid;gap:10px">
          <div class="input-group"><label class="input-label">พนักงาน *</label>
            <select class="input" id="ot-staff">${staffList.map(s=>`<option value="${__escA(s.id)}">${escHtml(s.name)}</option>`).join('')}</select>
          </div>
          <div class="input-group"><label class="input-label">วันที่</label><input class="input" type="date" id="ot-date" value="${addDays(0)}"></div>
          <div class="input-group"><label class="input-label">จำนวนชั่วโมง</label><input class="input" type="number" min="0.5" max="8" step="0.5" id="ot-hours"></div>
          <div class="input-group"><label class="input-label">ประเภท</label><select class="input" id="ot-kind">${Object.entries(OT_KINDS).map(([k, v]) => `<option value="${k}">${v.label} (× ${v.mult})</option>`).join('')}</select></div>
          <div class="input-group"><label class="input-label">เหตุผล *</label><input class="input" id="ot-reason"></div>
        </div>`,
        async onConfirm() {
          const reason = document.getElementById('ot-reason')?.value?.trim()
          if (!reason) { showToast('❗ กรุณากรอกเหตุผล', 'error'); return false }
          const staffId = document.getElementById('ot-staff')?.value
          const staff = staffList.find(s => s.id === staffId)
          if (!staff) { showToast('❗ กรุณาเลือกพนักงาน', 'error'); return false }
          const hours = needNum('#ot-hours', 'จำนวนชั่วโมง', { min: 0.5, max: 24 }); if (hours === null) return false
          try {
            const newId = await createDoc('overtime_records', {
              staff: staff.name, dept: staff.dept,
              date: document.getElementById('ot-date')?.value||addDays(0),
              hours, hourlyRate: staff.hourlyRate, otKind: document.getElementById('ot-kind')?.value || 'ot', reason, status: 'pending',
              companyId: myEffectiveCompanyId(),
            })
            // (v1.0.1813) แจ้ง HR/ผู้จัดการตอนยื่น OT (กดอนุมัติจากแจ้งเตือนได้)
            notifyTeam({ ...requestNotice({ what: `OT ${hours} ชม.`, staff: staff.name, link: '/hr/overtime', detail: reason || '' }), apprRef: newId ? 'overtime_records/' + newId : '' }).catch(() => {})
            showToast('✅ บันทึก OT แล้ว — รออนุมัติ', 'success'); await loadData()
          } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error'); return false }
        }
      })
    })
  }

  await loadData()
}

