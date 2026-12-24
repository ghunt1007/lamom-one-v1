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
import { LEAVE_TYPES, leaveBalance, balanceLine, countLeaveDays, normalizePolicy, staffName, dmyTh } from './leavePolicy.js'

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
      <div id="lf-days" style="font-size:0.82rem;color:var(--text-muted)"></div>
      <div class="input-group"><label class="input-label">เหตุผล *</label><textarea class="input" id="lf-reason" rows="2" placeholder="เช่น ไม่สบาย มีไข้ / พาแม่ไปหาหมอ"></textarea><span class="input-error" id="lf-reason-e"></span></div>
    </div>`,
    footer: `<button class="btn btn-secondary" id="lfc">ยกเลิก</button><button class="btn btn-primary" id="lfs">📤 ยื่นคำขอ</button>`,
  })
  const $ = s => el.querySelector(s)
  const year = () => +(($('#lf-from').value || today).slice(0, 4))
  const person = () => staffList[+$('#lf-staff').value] || staffList[0]
  function calc() {
    const from = $('#lf-from').value || today
    let to = $('#lf-to').value || from
    if (to < from) { to = from; $('#lf-to').value = from }
    return { from, to, ...countLeaveDays(from, to, holidays, person().dept || '') }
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
    $('#lf-days').innerHTML = `รวม <b>${c.days} วัน</b>${c.skipped.length ? ` · ไม่นับวันหยุด ${c.skipped.length} วัน (${c.skipped.map(s => `${dmyTh(s.date)} ${escHtml(s.name)}`).join(', ')})` : ''}`
  }
  ;['#lf-staff', '#lf-type', '#lf-from', '#lf-to'].forEach(s => { $(s).addEventListener('change', refresh); $(s).addEventListener('input', refresh) })
  refresh()
  $('#lfc').addEventListener('click', close)
  $('#lfs').addEventListener('click', async () => {
    const reason = $('#lf-reason').value.trim()
    if (!reason) { $('#lf-reason-e').textContent = 'กรุณาบอกเหตุผล'; $('#lf-reason').focus(); return }
    const c = calc()
    if (!c.days) { showToast('ช่วงที่เลือกเป็นวันหยุดของฝ่ายนี้ทั้งหมด ไม่ต้องลา', 'warning'); return }
    const p = person()
    const btn = $('#lfs'); btn.disabled = true
    const rec = {
      staff: staffName(p), dept: p.dept || '', type: $('#lf-type').value,
      from: c.from, to: c.to, days: c.days,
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
