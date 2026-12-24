// (v1.0.2997) ฟอร์มยื่นลา ใช้ร่วมกัน: หน้าวันลา (/hr/leave) และปุ่ม ＋ ในปฏิทินงาน (/calendar)
// โชว์สิทธิ์ใช้แล้ว/คงเหลือของคนที่เลือกทันที · นับวันลาไม่รวมวันหยุดของฝ่ายนั้น · แจ้ง HR/ผู้จัดการตอนยื่น
import { openModal } from './modal.js'
import { showToast, getState } from '../core/store.js'
import { createDoc, readDoc } from '../core/db.js'
import { myEffectiveCompanyId } from '../core/companyScope.js'
import { escHtml } from './escape.js'
import { todayBangkok } from './format.js'
import { myName } from './myName.js'
import { notifyTeam } from './teamNotify.js'
import { leaveNotice } from './leaveNotice.js'
import { LEAVE_TYPES, leaveBalance, balanceLine, countLeaveDays, normalizePolicy, staffName, dmyTh, weeklyOffOf, weeklyOffLabel, HALF_LABEL } from './leavePolicy.js'

let policyCache = null
export async function loadLeavePolicy(force = false) {
  if (!policyCache || force) {
    policyCache = readDoc('settings', 'leave_policy').then(d => normalizePolicy(d || {})).catch(() => normalizePolicy({}))
  }
  return policyCache
}
export function resetLeavePolicy() { policyCache = null }

const nk = s => String(s || '').replace(/\s+/g, '').toLowerCase()
export function findMe(staffList = []) {
  const me = nk(myName(''))
  const uid = getState('user')?.uid
  return staffList.find(s => (uid && (s.uid === uid || s.userId === uid))) || (me ? staffList.find(s => nk(staffName(s)) === me) : null) || null
}

export async function openLeaveRequestForm({ staffList = [], leaves = [], holidays = [], defaultDate = '', defaultType = 'sick', onSaved } = {}) {
  if (!staffList.length) { showToast('❗ ยังไม่มีรายชื่อพนักงาน — เพิ่มที่หน้าพนักงานก่อน', 'error'); return }
  const policy = await loadLeavePolicy()
  const today = todayBangkok()
  const start = defaultDate || today
  const me = findMe(staffList)
  const { el, close } = openModal({
    title: '🏖 ยื่นคำขอลา', size: 'md',
    body: `<div style="display:flex;flex-direction:column;gap:12px">
      <div class="input-group"><label class="input-label">พนักงาน *</label>
        <select class="input" id="lf-staff">${staffList.map((s, i) => `<option value="${i}" ${s === me ? 'selected' : ''}>${escHtml(staffName(s) || '—')}${s.dept ? ' · ' + escHtml(s.dept) : ''}</option>`).join('')}</select>
      </div>
      <div class="input-group"><label class="input-label">ประเภทการลา</label>
        <select class="input" id="lf-type">${Object.entries(LEAVE_TYPES).map(([k, v]) => `<option value="${k}" ${k === defaultType ? 'selected' : ''}>${v.label}</option>`).join('')}</select>
      </div>
      <div id="lf-bal" class="card" style="padding:10px 12px;font-size:0.82rem;background:var(--surface-2)"></div>
      <div class="grid-2">
        <div class="input-group"><label class="input-label">วันที่เริ่ม</label><input class="input" type="date" id="lf-from" value="${escHtml(start)}"></div>
        <div class="input-group"><label class="input-label">วันที่สิ้นสุด</label><input class="input" type="date" id="lf-to" value="${escHtml(start)}"></div>
      </div>
      <div id="lf-halfbox" class="input-group" hidden><label class="input-label">ลาแบบ</label>
        <div role="group" aria-label="ลาทั้งวันหรือครึ่งวัน" style="display:flex;gap:6px;flex-wrap:wrap">
          ${[['', 'ทั้งวัน'], ['am', '🌅 ครึ่งเช้า'], ['pm', '🌇 ครึ่งบ่าย']].map(([v, l], i) => `<button type="button" class="btn btn-sm ${i ? 'btn-secondary' : 'btn-primary'} lf-half" data-v="${v}" aria-pressed="${!i}">${l}</button>`).join('')}
        </div>
      </div>
      <div id="lf-days" style="font-size:0.82rem;color:var(--text-muted)"></div>
      <div class="input-group"><label class="input-label">เหตุผล *</label><textarea class="input" id="lf-reason" rows="2" placeholder="เช่น ไม่สบาย มีไข้ / พาแม่ไปหาหมอ"></textarea><span class="input-error" id="lf-reason-e"></span></div>
    </div>`,
    footer: `<button class="btn btn-secondary" id="lfc">ยกเลิก</button><button class="btn btn-primary" id="lfs">📤 ยื่นคำขอ</button>`,
  })
  const $ = s => el.querySelector(s)
  let half = ''
  el.querySelectorAll('.lf-half').forEach(b => b.addEventListener('click', () => {
    half = b.dataset.v
    el.querySelectorAll('.lf-half').forEach(x => { const on = x === b; x.classList.toggle('btn-primary', on); x.classList.toggle('btn-secondary', !on); x.setAttribute('aria-pressed', on) })
    refresh()
  }))
  const year = () => +(($('#lf-from').value || today).slice(0, 4))
  const person = () => staffList[+$('#lf-staff').value] || staffList[0]
  function calc() {
    const from = $('#lf-from').value || today
    let to = $('#lf-to').value || from
    if (to < from) { to = from; $('#lf-to').value = from }
    const c = countLeaveDays(from, to, holidays, person().dept || '', weeklyOffOf(person()))
    const oneDay = from === to && c.days === 1
    $('#lf-halfbox').hidden = !oneDay
    if (!oneDay) half = ''
    return { from, to, ...c, days: oneDay && half ? 0.5 : c.days, half: oneDay ? half : '' }
  }
  function refresh() {
    const p = person(), t = $('#lf-type').value
    const bal = leaveBalance({ name: staffName(p), leaves, year: year(), policy, startDate: p.startDate || '' })
    const c = calc()
    const b = bal[t]
    const after = b.total != null ? b.total - b.used - b.pending - c.days : null
    const warn = after != null && after < 0
      ? `<div style="color:var(--danger);font-weight:600;margin-top:4px">⚠️ เกินสิทธิ์ ${-after} วัน${t === 'sick' ? ' (ส่วนที่เกิน 30 วันไม่ได้ค่าจ้างตามกฎหมาย)' : ' — อาจต้องเป็นลาไม่รับค่าจ้าง'}</div>` : ''
    $('#lf-bal').innerHTML = `<div><b>${escHtml(balanceLine(t, b))}</b> · ปี ${year() + 543}</div>${t === 'sick' && c.days >= 3 ? '<div style="color:var(--text-muted)">ลาป่วยตั้งแต่ 3 วันทำงานขึ้นไป นายจ้างขอใบรับรองแพทย์ได้</div>' : ''}${warn}`
    const wk = weeklyOffLabel(weeklyOffOf(p))
    $('#lf-days').innerHTML = `รวม <b>${c.days} วัน${c.half ? ' (' + HALF_LABEL[c.half] + ')' : ''}</b>${c.skipped.length ? ` · ไม่นับวันหยุด ${c.skipped.length} วัน (${c.skipped.map(s => `${dmyTh(s.date)} ${escHtml(s.name)}`).join(', ')})` : ''}<div style="font-size:0.74rem">${wk ? `วันหยุดประจำสัปดาห์: ${escHtml(wk)}` : 'ยังไม่ได้ตั้งวันหยุดประจำสัปดาห์ของคนนี้ (ตั้งได้ที่หน้าพนักงาน) — ตอนนี้นับทุกวัน'}</div>`
  }
  ;['#lf-staff', '#lf-type', '#lf-from', '#lf-to'].forEach(s => { $(s).addEventListener('change', refresh); $(s).addEventListener('input', refresh) })
  refresh()
  $('#lfc').addEventListener('click', close)
  $('#lfs').addEventListener('click', async () => {
    const reason = $('#lf-reason').value.trim()
    if (!reason) { $('#lf-reason-e').textContent = 'กรุณาบอกเหตุผล'; $('#lf-reason').focus(); return }
    const c = calc()
    if (!c.days) { showToast('ช่วงที่เลือกเป็นวันหยุดของคนนี้อยู่แล้ว ไม่ต้องลา', 'warning'); return }
    const p = person()
    const btn = $('#lfs'); btn.disabled = true
    const rec = {
      staff: staffName(p), dept: p.dept || '', type: $('#lf-type').value,
      from: c.from, to: c.to, days: c.days, ...(c.half ? { half: c.half } : {}),
      reason, status: 'pending', approvedBy: null,
      byUid: getState('user')?.uid || '',
      companyId: myEffectiveCompanyId(),
    }
    try {
      const newId = await createDoc('leave_requests', rec)
      notifyTeam({ ...leaveNotice(rec), apprRef: newId ? 'leave_requests/' + newId : '' }).catch(() => {})
      showToast('📤 ยื่นคำขอลาแล้ว — รอ HR/ผู้จัดการอนุมัติ', 'success'); close()
      onSaved?.({ id: newId, ...rec })
    } catch { showToast('บันทึกไม่สำเร็จ', 'error'); btn.disabled = false }
  })
}

// (v1.0.3000) อนุมัติ/ไม่อนุมัติใบลา ใช้ร่วมกัน (หน้าวันลา + แผ่นรายการในปฏิทินงาน)
// สิทธิ์ตามกฎฐานข้อมูล: HR/ผู้จัดการ/เจ้าของ/แอดมิน และไม่ใช่ใบของตัวเอง
const APPROVER_ROLES = ['hr', 'manager', 'owner', 'admin']
export function canApproveLeave(staff) {
  return APPROVER_ROLES.includes(getState('role') || getState('user')?.role || '') && String(staff || '').trim() !== String(myName() || '').trim()
}
export async function decideLeave(l, approve) {
  const { updateDocData } = await import('../core/db.js')
  const patch = approve ? { status: 'approved', approvedBy: myName() } : { status: 'rejected' }
  await updateDocData('leave_requests', l.id, patch)
  notifyTeam(leaveNotice({ ...l, ...patch })).catch(() => {})
  return patch
}
