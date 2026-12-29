// (v1.0.3354) ปุ่ม "นัดช่วงลา" ในหน้าวันลา: ดูนัดที่ตกวันลา แล้วฝากเพื่อนร่วมทีมดูแทน
import { leaveWork, coverPatch, uncoverPatch } from './leaveWork.js'
import { leaveOverlap } from './leaveOverlap.js'
import { staffName } from './leavePolicy.js'
import { listLive, updateDocData } from '../core/db.js'
import { companyScopeFilters } from '../core/companyScope.js'
import { showToast } from '../core/store.js'
import { openModal } from './modal.js'
import { formatDate, todayBangkok } from './format.js'
import { notifyTeam } from './teamNotify.js'
import { escHtml } from './escape.js'

export async function loadLeaveWork() {
  const f = companyScopeFilters(), get = (c, by) => listLive(c, f, by, 'desc', 2000).catch(() => [])
  const [followups, appointments, test_drives, bookings] = await Promise.all([get('followups', 'dueDate'), get('appointments', 'date'), get('test_drives', 'date'), get('bookings', 'createdAt')])
  return { followups, appointments, test_drives, bookings }
}
export function workOf(l, data, staffList) {
  const me = staffList.find(s => staffName(s) === String(l.staff || '').trim())
  return leaveWork(l, data, { nickname: me?.nickname || '', today: todayBangkok(), others: staffList.map(s => ({ name: staffName(s), nickname: s.nickname })) })
}

export function openLeaveWork(l, { data, staffList, leaves, onSaved }) {
  const rows = workOf(l, data, staffList), free = rows.filter(w => !w.fixed && !w.by), away = leaveOverlap({ ...l, dept: '' }, leaves, () => '').map(x => x.name)
  const dept = l.dept || staffList.find(s => staffName(s) === l.staff)?.dept || ''
  // คนที่ลาช่วงเดียวกันรับฝากไม่ได้ · คนฝ่ายเดียวกันขึ้นก่อน
  const can = staffList.filter(s => s.status !== 'inactive' && staffName(s) && staffName(s) !== l.staff && !away.includes(staffName(s))).sort((a, b) => (b.dept === dept) - (a.dept === dept) || staffName(a).localeCompare(staffName(b), 'th'))
  const { el, close } = openModal({
    title: `📌 นัดช่วงที่ ${escHtml(l.staff)} ลา`, size: 'md',
    body: `${rows.map((w, i) => `<label style="display:flex;gap:10px;align-items:center;padding:10px 0;border-bottom:1px solid var(--border);font-size:0.88rem">
        ${w.fixed || w.by ? '' : `<input type="checkbox" class="lw-c" data-i="${i}" checked style="flex:none">`}
        <span style="flex:1;min-width:0;overflow-wrap:anywhere"><b>${escHtml(w.cust)}</b><br><small style="color:var(--text-muted)">${w.label} ${formatDate(w.date)}${w.time ? ' ' + escHtml(w.time) : ''}</small>${w.fixed ? '<br><small style="color:var(--warning)">ให้หัวหน้าจัดคนส่งมอบแทน ชื่อในใบจองไม่เปลี่ยน</small>' : ''}</span>
        ${w.by ? `<span style="font-size:0.8rem;text-align:right">ฝาก ${escHtml(w.by)}<br><button type="button" class="btn btn-xs btn-ghost" data-back="${i}">เอาคืน</button></span>` : ''}</label>`).join('')}
      ${free.length ? `<div class="input-group" style="margin-top:14px"><label class="input-label" for="lw-to">ฝากให้ใครดูแทน</label><select class="input" id="lw-to"><option value="">เลือกคน</option>${can.map(s => `<option value="${escHtml(staffName(s))}">${escHtml(staffName(s))}${s.dept ? ` (${escHtml(s.dept)})` : ''}</option>`).join('')}</select></div>
      <div style="font-size:0.78rem;color:var(--text-muted);margin-top:6px">ย้ายเฉพาะนัดเหล่านี้ ลูกค้ายังเป็นของคนเดิม</div>` : ''}`,
    footer: `<button class="btn btn-secondary" id="lw-x">ปิด</button>${free.length ? '<button class="btn btn-primary" id="lw-ok">🤝 ฝากงาน</button>' : ''}`,
  })
  const apply = async list => {
    const res = await Promise.allSettled(list.map(p => updateDocData(...p))), bad = res.filter(r => r.status === 'rejected').length
    list.forEach(([c, id, patch], i) => { if (res[i].status === 'fulfilled') Object.assign((data[c] || []).find(r => r.id === id) || {}, patch) })
    return bad
  }
  el.querySelector('#lw-x').addEventListener('click', close)
  el.querySelectorAll('[data-back]').forEach(b => b.addEventListener('click', async e => {
    e.preventDefault(); b.disabled = true
    if (await apply([uncoverPatch(rows[+b.dataset.back])])) { b.disabled = false; return showToast('บันทึกไม่สำเร็จ', 'error') }
    showToast('เอานัดคืนแล้ว', 'success'); close(); onSaved?.()
  }))
  el.querySelector('#lw-ok')?.addEventListener('click', async e => {
    const to = el.querySelector('#lw-to').value, pick = [...el.querySelectorAll('.lw-c:checked')].map(c => rows[+c.dataset.i])
    if (!to || !pick.length) return showToast(to ? '❗ เลือกนัดที่จะฝาก' : '❗ เลือกคนที่จะฝาก', 'warning')
    const btn = e.target; btn.disabled = true
    const bad = await apply(pick.map(w => coverPatch(w, to)))
    if (bad < pick.length) notifyTeam({ type: 'followup', title: `🤝 ฝากนัดของ ${l.staff} ${pick.length - bad} ราย`, body: pick.slice(0, 5).map(w => `${w.cust} ${formatDate(w.date)}`).join(', '), link: '/tasks/calendar', names: [to] }).catch(() => {})
    showToast(bad ? `⚠️ ฝากไม่สำเร็จ ${bad} นัด` : `🤝 ฝาก ${pick.length} นัดให้ ${to} แล้ว`, bad ? 'error' : 'success')
    close(); onSaved?.()
  })
}
