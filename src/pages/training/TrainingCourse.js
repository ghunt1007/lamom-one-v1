/**
 * หลักสูตรอบรม — ลงชื่อพนักงาน บันทึกผล และดูว่าใครเรียนอะไรไปแล้ว
 * Route: /training/courses (รวมหน้า /training/progress เดิม)
 */
import { formatDate, todayBangkok } from '../../utils/format.js'
import { openModal } from '../../utils/modal.js'
import { showToast } from '../../core/store.js'
import { listLive, updateDocData } from '../../core/db.js'
import { companyScopeFilters } from '../../core/companyScope.js'
import { escHtml } from '../../utils/escape.js'
import { kpi } from '../../utils/kpiCard.js'
import { openRecord } from '../../utils/recordForm.js'
import { RESULTS, staffName, withScore, addPeople, courseState, byPerson } from '../../utils/courseBook.js'

const TYPES = { product: ['ความรู้เรื่องรถ', '🚗'], sales: ['การขาย', '🎯'], service: ['ช่าง', '🔧'], soft: ['การทำงานร่วมกัน', '🤝'], compliance: ['กฎหมายและข้อมูลส่วนตัว', '📋'], system: ['การใช้ระบบ', '💻'] }
const FORMATS = { Classroom: 'ในห้องเรียน', Online: 'ออนไลน์', Workshop: 'ลงมือทำ', 'Hands-on Lab': 'ฝึกกับรถจริง' }
const GROUPS = [['result', '✏️ เรียนแล้ว รอลงผล'], ['now', '🟢 กำลังเรียน'], ['next', '📅 กำลังจะถึง'], ['nodate', 'ยังไม่กำหนดวัน'], ['past', 'จบแล้ว']]

const FORM = {
  icon: '🎓', addText: 'เพิ่มหลักสูตร', editText: 'แก้ไขหลักสูตร', col: 'training_courses', nameOf: c => c.title,
  fields: [
    { key: 'title', label: 'ชื่อหลักสูตร', required: true, wide: true }, { key: 'type', label: 'เรื่อง', type: 'select', required: true, options: Object.fromEntries(Object.entries(TYPES).map(([k, [l, i]]) => [k, `${i} ${l}`])) }, { key: 'format', label: 'รูปแบบ', type: 'select', required: true, options: FORMATS },
    { key: 'startDate', label: 'วันเรียน', type: 'date' }, { key: 'endDate', label: 'ถึงวันที่ (ถ้าหลายวัน)', type: 'date' }, { key: 'duration', label: 'ใช้เวลา' }, { key: 'instructor', label: 'ผู้สอน' }, { key: 'maxEnroll', label: 'รับได้กี่คน (ไม่จำกัดให้เว้นว่าง)', type: 'number' }, { key: 'passScore', label: 'เกณฑ์ผ่าน % (ไม่มีสอบให้เว้นว่าง)', type: 'number' }, { key: 'description', label: 'รายละเอียด', type: 'textarea' },
  ],
  defaults: () => ({ type: 'product', format: 'Classroom' }), check: r => r.endDate && r.startDate && r.endDate < r.startDate ? 'วันสุดท้ายต้องไม่ก่อนวันเริ่ม' : '',
  toSave: (r, old) => ({ ...r, endDate: r.endDate || r.startDate, ...(old ? {} : { enrolled: [] }) }),
}

export default async function TrainingCoursePage(container) {
  const myGen = container.__routerGen, today = todayBangkok()
  let courses = [], staff = [], view = 'course'
  async function load() {
    try { [courses, staff] = await Promise.all([listLive('training_courses', [], 'startDate', 'desc', 1000), listLive('staff', companyScopeFilters(), 'firstName', 'asc', 1000).catch(() => [])]) } catch { showToast('โหลดหลักสูตรไม่สำเร็จ', 'error') }
    if (container.__routerGen === myGen) render()
  }
  const active = () => staff.filter(s => !['resigned', 'inactive', 'ลาออก'].includes(s.status)).map(s => ({ staffId: s.id, name: staffName(s), dept: s.dept || s.department || '' })).filter(s => s.name)

  function openPeople(c) {
    let people = (c.enrolled || []).map(p => ({ ...p }))
    const { el, close } = openModal({ title: `👥 ${escHtml(c.title)}`, size: 'md', body: '<div id="tc-list"></div>', footer: '<button class="btn btn-secondary" id="tc-x">ปิด</button><button class="btn btn-primary" id="tc-ok">💾 บันทึก</button>' })
    const draw = () => {
      const left = active().filter(s => !people.some(p => p.staffId === s.staffId || p.name === s.name)), depts = [...new Set(left.map(s => s.dept).filter(Boolean))]
      el.querySelector('#tc-list').innerHTML = `
        <div style="display:flex;gap:8px"><select class="input" id="tc-add" style="flex:1;min-width:0" aria-label="เลือกคนเรียน"><option value="">+ เพิ่มคนเรียน</option>${depts.map(d => `<option value="d:${escHtml(d)}">ทั้งฝ่าย ${escHtml(d)}</option>`).join('')}${left.map(s => `<option value="s:${escHtml(s.staffId)}">${escHtml(s.name)}${s.dept ? ` (${escHtml(s.dept)})` : ''}</option>`).join('')}</select></div>
        <div style="font-size:0.8rem;color:var(--text-muted);margin:8px 0">${c.passScore ? `ใส่คะแนน ระบบตัดสินให้ ผ่านที่ ${escHtml(c.passScore)}%` : 'แตะเลือกผลของแต่ละคน'}</div>
        ${people.map((p, i) => `<div style="padding:11px 0;border-top:1px solid var(--border)"><div style="display:flex;align-items:center;gap:8px"><b style="flex:1;min-width:0;overflow-wrap:anywhere">${escHtml(p.name)}</b><input class="input tc-s" data-i="${i}" type="number" inputmode="numeric" min="0" max="100" value="${p.score ?? ''}" placeholder="คะแนน" aria-label="คะแนน ${escHtml(p.name)}" style="width:92px"><button class="btn btn-sm btn-ghost tc-d" data-i="${i}" aria-label="เอาออก">✕</button></div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:7px">${Object.entries(RESULTS).map(([k, [l, t]]) => `<button type="button" class="btn btn-xs ${p.status === k ? 'btn-' + t : 'btn-secondary'} tc-r" data-i="${i}" data-k="${k}">${l}</button>`).join('')}</div></div>`).join('') || '<div style="padding:14px 0;color:var(--text-muted);font-size:0.88rem">ยังไม่มีใครลงชื่อ</div>'}`
      const on = (s, ev, fn) => el.querySelectorAll(s).forEach(b => b.addEventListener(ev, () => { fn(b); draw() }))
      on('#tc-add', 'change', b => { const [k, v] = [b.value[0], b.value.slice(2)], pick = k === 'd' ? left.filter(s => s.dept === v) : left.filter(s => s.staffId === v), room = Number(c.maxEnroll) > 0 ? Number(c.maxEnroll) - people.length : Infinity; if (pick.length > room) return showToast(`หลักสูตรนี้รับได้อีก ${Math.max(0, room)} คน`, 'warning'); people = addPeople(people, pick) })
      on('.tc-s', 'change', b => { people[b.dataset.i] = withScore(people[b.dataset.i], b.value, c.passScore) }); on('.tc-r', 'click', b => { people[b.dataset.i].status = b.dataset.k }); on('.tc-d', 'click', b => people.splice(b.dataset.i, 1))
    }
    draw()
    el.querySelector('#tc-x').addEventListener('click', close)
    el.querySelector('#tc-ok').addEventListener('click', async e => { const b = e.currentTarget; b.disabled = true; try { await updateDocData('training_courses', c.id, { enrolled: people }); showToast('✅ บันทึกแล้ว', 'success'); close(); await load() } catch { b.disabled = false; showToast('บันทึกไม่สำเร็จ', 'error') } })
  }

  const card = ({ c, s }) => `<div class="card" style="padding:14px 16px;display:flex;flex-direction:column;--tone:var(--${s.needResult ? 'warning' : s.when === 'past' ? 'border' : 'primary'})"><div style="display:flex;gap:10px"><span style="font-size:1.5rem">${TYPES[c.type]?.[1] || '🎓'}</span><div style="min-width:0"><b style="overflow-wrap:anywhere">${escHtml(c.title)}</b><div style="font-size:0.82rem;color:var(--text-muted)">${[c.startDate ? formatDate(c.startDate) + (c.endDate && c.endDate !== c.startDate ? ` ถึง ${formatDate(c.endDate)}` : '') : '', FORMATS[c.format] || escHtml(c.format || ''), c.duration ? escHtml(c.duration) : '', c.instructor ? 'สอนโดย ' + escHtml(c.instructor) : ''].filter(Boolean).join(' · ')}</div></div></div>
    ${c.description ? `<div style="font-size:0.84rem;margin-top:8px;white-space:pre-wrap;overflow-wrap:anywhere">${escHtml(c.description)}</div>` : ''}
    <div style="font-size:0.88rem;margin:10px 0">👥 <b>${s.n}</b>${c.maxEnroll ? `/${escHtml(c.maxEnroll)}` : ''} คน${s.passed ? ` · <span style="color:var(--success)">ผ่าน ${s.passed}</span>` : ''}${s.failed ? ` · <span style="color:var(--danger)">ไม่ผ่าน ${s.failed}</span>` : ''}${s.needResult ? ` · <span style="color:var(--warning)">รอลงผล ${s.pending}</span>` : ''}</div>
    <div style="display:flex;gap:7px;margin-top:auto"><button class="btn btn-sm ${s.needResult ? 'btn-primary' : 'btn-secondary'} tc-p" data-id="${escHtml(c.id)}">${s.needResult ? '✏️ ลงผล' : '👥 คนเรียนและผล'}</button><button class="btn btn-sm btn-ghost tc-e" data-id="${escHtml(c.id)}">แก้ไข</button></div></div>`
  function render() {
    const rows = courses.map(c => ({ c, s: courseState(c, today) })), grp = { result: rows.filter(r => r.s.needResult) }, people = byPerson(courses, today), sum = k => rows.reduce((a, r) => a + r.s[k], 0)
    for (const r of rows) if (!r.s.needResult) (grp[r.s.when] ||= []).push(r)
    container.innerHTML = `
      <div class="page-content animate-slide fx-page">
        <section class="fx-hero fx-compact"><div class="page-header"><div><div class="page-title">🎓 อบรมพนักงาน</div><div class="page-subtitle">ลงชื่อ บันทึกผล ดูได้ว่าใครเรียนอะไรแล้ว</div></div><div class="page-actions"><button class="btn btn-primary" id="tc-new">+ เพิ่มหลักสูตร</button></div></div></section>
        <div class="kpi-grid" style="grid-template-columns:repeat(4,1fr);margin-bottom:14px">${kpi('📅 กำลังจะถึง', grp.next?.length || 0, 'primary')}${kpi('✏️ รอลงผล', sum('needResult') ? grp.result.reduce((a, r) => a + r.s.pending, 0) + ' คน' : 0, grp.result.length ? 'warning' : 'success')}${kpi('✅ ผ่านแล้ว', sum('passed') + ' ครั้ง', 'success')}${kpi('👥 เคยเรียน', people.length + ' คน', 'primary')}</div>
        <div style="display:flex;gap:7px;margin-bottom:12px">${[['course', 'ดูตามหลักสูตร'], ['person', 'ดูตามคน']].map(([k, l]) => `<button class="btn btn-sm ${view === k ? 'btn-primary' : 'btn-secondary'} tc-v" data-v="${k}">${l}</button>`).join('')}</div>
        ${view === 'person' ? people.map(p => `<div class="card" style="padding:13px 16px;margin-bottom:9px"><div style="display:flex;justify-content:space-between;gap:10px"><b style="overflow-wrap:anywhere">${escHtml(p.name)}${p.dept ? ` <span style="font-weight:400;font-size:0.84rem;color:var(--text-muted)">${escHtml(p.dept)}</span>` : ''}</b><span style="flex:none;font-size:0.86rem">ผ่าน ${p.passed}/${p.items.length}</span></div>${p.items.map(i => `<div style="display:flex;justify-content:space-between;gap:10px;font-size:0.86rem;padding-top:7px"><span style="min-width:0;overflow-wrap:anywhere">${escHtml(i.title)}${i.date ? ` <span style="color:var(--text-muted)">${formatDate(i.date)}</span>` : ''}</span><span style="flex:none;color:var(--${i.late ? 'warning' : RESULTS[i.status]?.[1] || 'text-muted'})">${i.late ? 'รอลงผล' : RESULTS[i.status]?.[0] || ''}${i.score != null ? ` ${escHtml(i.score)}%` : ''}</span></div>`).join('')}</div>`).join('') || '<div class="card empty-state" style="padding:30px"><div class="empty-title">ยังไม่มีใครลงชื่อเรียน</div></div>'
          : GROUPS.filter(([k]) => grp[k]?.length).map(([k, l]) => `<b style="display:block;margin:16px 0 9px">${l} <span style="font-weight:400;color:var(--text-muted)">${grp[k].length}</span></b><div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(min(320px,100%),1fr));gap:10px">${grp[k].map(card).join('')}</div>`).join('') || '<div class="card empty-state" style="padding:30px"><div class="empty-icon">🎓</div><div class="empty-title">ยังไม่มีหลักสูตร</div></div>'}
      </div>`
    const on = (s, fn) => container.querySelectorAll(s).forEach(b => b.addEventListener('click', () => fn(b.dataset))), of = d => courses.find(c => c.id === d.id)
    on('#tc-new', () => openRecord(FORM, null, { rows: courses, reload: load })); on('.tc-e', d => openRecord(FORM, of(d), { rows: courses, reload: load })); on('.tc-p', d => openPeople(of(d))); on('.tc-v', d => { view = d.v; render() })
  }
  container.innerHTML = '<div class="page-content"><div class="empty-state"><div class="empty-icon">⏳</div><div class="empty-title">กำลังโหลด...</div></div></div>'
  await load()
}
