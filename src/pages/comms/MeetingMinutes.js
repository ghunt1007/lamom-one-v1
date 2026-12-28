/**
 * บันทึกประชุม
 * Route: /comms/meetings
 * (v1.0.3289) แก้และลบได้ งานที่มอบหมายขึ้นในงานของคนนั้น และทำเสร็จที่ไหนก็ขึ้นว่าเสร็จที่นี่ (เดิมงานพิมพ์เพิ่มเองไม่ได้ ติ๊กเสร็จก็ไม่ได้)
 * (v1.0.3294) รวมหน้าประชุมทีมมาไว้ที่นี่ (เดิมมีสองหน้า และงานที่มอบหมายในหน้าประชุมทีมไม่เคยขึ้นในรายการงานของใคร)
 */
import { recordBook } from '../../utils/recordBook.js'
import { createDoc, updateDocData, listLive } from '../../core/db.js'
import { companyScopeFilters, myEffectiveCompanyId } from '../../core/companyScope.js'
import { staffChoices } from '../../utils/leadAssign.js'
import { formatDate, todayBangkok, addDaysBangkok } from '../../utils/format.js'
import { escHtml } from '../../utils/escape.js'

const what = a => a.task || a.text || a.what || ''
const KIND = { daily: '☀️ ประชุมเช้า', weekly: '📅 ประจำสัปดาห์', monthly: '📊 ประจำเดือน', adhoc: '🚨 ประชุมด่วน' }
const ST = { upcoming: ['นัดไว้', 'primary'], in_progress: ['กำลังประชุม', 'warning'], completed: ['เสร็จแล้ว', 'success'] }

/** ประชุมทั้งหมด: หน้านี้ + ที่นัดไว้ในหน้าประชุมทีมเดิม */
async function loadMeetings() {
  const [a, b] = await Promise.all([listLive('meeting_minutes', [], 'date', 'desc', 1000).catch(() => []), listLive('team_meetings', companyScopeFilters(), 'date', 'desc', 500).catch(() => [])])
  return [...a, ...b.map(teamRow)].sort((x, y) => String(y.date || '').localeCompare(String(x.date || '')))
}
export const teamRow = m => ({ ...m, _col: 'team_meetings', status: m.done ? 'completed' : m.status || 'upcoming', minutes: m.minutes ?? m.notes ?? '', attendees: Array.isArray(m.attendees) ? m.attendees : String(m.attendees || '').split(/[,\n]/).map(x => x.trim()).filter(x => x && x !== '—') })

export default async function MeetingMinutesPage(container) {
  const today = todayBangkok()
  const staff = staffChoices(await listLive('staff', companyScopeFilters(), 'firstName', 'asc', 1000).catch(() => [])).map(s => s.name)
  const line = (a = {}) => `<div class="mt-act" data-task="${escHtml(a.taskId || '')}" style="display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin-bottom:10px">
    <input type="checkbox" class="mt-done" aria-label="เสร็จแล้ว" ${a.done ? 'checked' : ''} style="flex:none;width:20px;height:20px"><input class="input mt-what" aria-label="งาน" placeholder="งานที่ต้องทำ" value="${escHtml(what(a))}" style="flex:2 1 180px">
    <input class="input mt-who" aria-label="ผู้รับผิดชอบ" placeholder="ใครทำ" list="mt-staff" value="${escHtml(a.owner && !/^[-—]$/.test(a.owner) ? a.owner : '')}" style="flex:1 1 120px"><input class="input mt-due" type="date" aria-label="กำหนดเสร็จ" value="${escHtml(a.due || '')}" style="flex:1 1 130px"></div>`

  return recordBook(container, {
    title: 'บันทึกประชุม', sub: 'มติและงานของแต่ละคน งานขึ้นในรายการงานให้เอง', icon: '📋', addText: 'เพิ่มการประชุม', col: 'meeting_minutes', sort: ['date', 'desc'], empty: 'ยังไม่มีบันทึกประชุม',
    load: loadMeetings,
    fields: [
      { key: 'title', label: 'ชื่อการประชุม', required: true, wide: true }, { key: 'date', label: 'วันที่', type: 'date', required: true }, { key: 'time', label: 'เวลา', type: 'time' },
      { key: 'type', label: 'ประเภท', type: 'select', options: KIND }, { key: 'dept', label: 'ฝ่าย' }, { key: 'status', label: 'สถานะ', type: 'select', options: Object.fromEntries(Object.entries(ST).map(([k, v]) => [k, v[0]])), required: true },
      { key: 'attendees', label: 'ผู้เข้าร่วม (คั่นด้วยจุลภาค)', list: ',', wide: true }, { key: 'agenda', label: 'หัวข้อที่คุย (บรรทัดละเรื่อง)', type: 'textarea', list: '\n' }, { key: 'minutes', label: 'สรุปและมติ', type: 'textarea' },
    ],
    // ประชุมที่มาจากหน้าเดิมใช้ช่อง done/notes ให้คำตอบ LAMI กับ LINE ตรงกัน
    toSave: (row, r) => r?._col ? { ...row, done: row.status === 'completed', notes: row.minutes } : row,
    defaults: () => ({ date: today, status: 'upcoming' }), groups: { key: 'status', labels: Object.fromEntries(Object.entries(ST).map(([k, v]) => [k, v[0]])) },
    async prepare(rows) {
      const ids = new Set(rows.flatMap(m => (m.actions || []).map(a => a.taskId).filter(Boolean)))
      const tasks = ids.size ? new Map((await listLive('tasks', companyScopeFilters(), 'createdAt', 'desc', 2000).catch(() => [])).map(t => [t.id, t])) : new Map()
      rows.forEach(m => { m.actions = (m.actions || []).map(a => tasks.has(a.taskId) ? { ...a, done: tasks.get(a.taskId).status === 'done' } : a) })
    },
    kpis: rows => { const open = rows.flatMap(m => m.actions).filter(a => !a.done); return [['ทั้งหมด', rows.length + ' ครั้ง', 'primary'], ['นัดไว้', rows.filter(m => m.status === 'upcoming').length + ' ครั้ง', 'warning'], ['งานที่ยังไม่เสร็จ', open.length + ' งาน', open.length ? 'danger' : 'success'], ['เลยกำหนด', open.filter(a => a.due && a.due < today).length + ' งาน', 'danger']] },
    card: m => {
      const n = m.actions.length, done = m.actions.filter(a => a.done).length
      return { title: m.title || '-', badge: ST[m.status] || ['-', 'secondary'], lines: [[formatDate(m.date), m.time && m.time + ' น.', KIND[m.type], m.dept !== '-' && m.dept].filter(Boolean).map(escHtml).join(' · '), (m.attendees || []).map(escHtml).join(', '), n ? `งาน ${done}/${n} เสร็จ` : '', ...m.actions.filter(a => !a.done).slice(0, 3).map(a => `▫️ ${escHtml(what(a))}${a.owner && !/^[-—]$/.test(a.owner) ? ' · ' + escHtml(a.owner) : ''}${a.due ? ` · <span style="color:var(--${a.due < today ? 'danger' : 'text-muted'})">${formatDate(a.due)}</span>` : ''}`)] }
    },
    more: {
      html: m => `<datalist id="mt-staff">${staff.map(n => `<option value="${escHtml(n)}"></option>`).join('')}</datalist><div style="display:flex;align-items:center;margin:16px 0 8px"><b style="flex:1">งานที่ต้องทำ</b><button type="button" class="btn btn-sm btn-secondary" id="mt-more">+ เพิ่มงาน</button></div><div id="mt-acts">${(m.actions || []).map(line).join('') || line()}</div>`,
      bind: el => el.querySelector('#mt-more').addEventListener('click', () => { el.querySelector('#mt-acts').insertAdjacentHTML('beforeend', line()); el.querySelector('#mt-acts .mt-act:last-child .mt-what').focus() }),
      async read(el, old, row) {
        const actions = [...el.querySelectorAll('.mt-act')].map(d => ({ taskId: d.dataset.task, task: d.querySelector('.mt-what').value.trim(), owner: d.querySelector('.mt-who').value.trim(), due: d.querySelector('.mt-due').value, done: d.querySelector('.mt-done').checked })).filter(a => a.task)
        for (const a of actions) {
          const was = (old?.actions || []).find(x => x.taskId && x.taskId === a.taskId)
          if (was) { if (['task', 'owner', 'due', 'done'].some(k => (k === 'task' ? what(was) : was[k] || '') !== (a[k] || ''))) await updateDocData('tasks', a.taskId, { title: `📌 ${a.task}`, assignedTo: a.owner, dueDate: a.due || addDaysBangkok(3), ...(was.done === a.done ? {} : { status: a.done ? 'done' : 'todo' }) }) }
          // งานเก่าที่ไม่มีเลขงาน (รวมที่ AI อ่านเอกสารแล้วลงงานให้ไปแล้ว) ไม่สร้างซ้ำ
          else if (a.owner && !a.done && !(old?._col !== 'team_meetings' && old?.actions || []).some(x => what(x) === a.task)) a.taskId = await createDoc('tasks', { title: `📌 ${a.task}`, desc: `จากประชุม: ${row.title}`, priority: 'high', status: 'todo', dueDate: a.due || addDaysBangkok(3), assignedTo: a.owner, department: '', originDept: '', companyId: myEffectiveCompanyId() || null })
          a.text = a.task
        }
        return { actions }
      },
    },
  })
}
