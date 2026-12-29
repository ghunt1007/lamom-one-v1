import { onlyChanged } from '../../utils/freshEdit.js'
import { deletedToast } from '../../utils/undoDelete.js'
import { keepOpt } from '../../utils/keepOpt.js'
import { watchDocs, createDoc, updateDocData, softDelete, seedDemoData } from '../../core/db.js'
import { attachSwipe } from '../../utils/swipeActions.js'
import { showToast, getState, setState, on } from '../../core/store.js'
import { companyScopeFilters, myEffectiveCompanyId } from '../../core/companyScope.js'
import { formatDate, timeAgo, todayBangkok } from '../../utils/format.js'
import { openModal, confirmDialog } from '../../utils/modal.js'
import { REPEATS, parseSteps, loadByPerson } from '../../utils/repeatTask.js'
import { escHtml as __escA } from '../../utils/escape.js'
import { escHtml } from '../../utils/escape.js'
import { notifyTeam, deptRoles } from '../../utils/teamNotify.js'
import { isMyName } from '../../utils/defaultSalesperson.js'
import { getSalesStaff } from '../../data/masterData.js'

const DEPARTMENTS = {
  sales:     { label: 'ฝ่ายขาย', icon: '🚗' },
  finance:   { label: 'การเงิน/ไฟแนนซ์', icon: '💰' },
  service:   { label: 'ศูนย์บริการ', icon: '🔧' },
  dms:       { label: 'คลังรถ/สต็อก', icon: '📦' },
  marketing: { label: 'การตลาด', icon: '📣' },
  hr:        { label: 'HR', icon: '👤' },
  quality:   { label: 'คุณภาพ/QA', icon: '✅' },
  general:   { label: 'ทั่วไป', icon: '📋' },
}

const PRIORITY = {
  urgent:  { label: '🔴 เร่งด่วน', badge: 'danger', order: 0 },
  high:    { label: '🟠 สำคัญ',    badge: 'warning', order: 1 },
  medium:  { label: '🟡 ปานกลาง', badge: 'accent', order: 2 },
  low:     { label: '🟢 ต่ำ',      badge: 'success', order: 3 },
}

const STATUS = {
  todo:       { label: '📋 ต้องทำ',      badge: 'primary' },
  inprogress: { label: '⚙️ กำลังทำ',     badge: 'primary' },
  done:       { label: '✅ เสร็จแล้ว',   badge: 'success' },
  cancelled:  { label: '❌ ยกเลิก',       badge: 'danger'  },
}

export default async function TasksPage(container) {
  const myGen = container.__routerGen
  seedDemoData()

  let tasks = []
  let viewFilter = 'active' // active | all | done | mine
  let priorityFilter = 'all'
  let deptFilter = 'all'
  let who = null // null = ทุกคน · '' = ยังไม่มอบหมาย
  const currentUser = getState('user')
  const myName = currentUser?.displayName || currentUser?.email || currentUser?.uid || ''

  // Real-time: อัปเดตสดเมื่อมีคนสร้าง/แก้ไข/ปิดงานจากเครื่องอื่น — หน้านี้ไม่มีช่องค้นหาจึงอัปเดตได้ทันทีไม่ต้องกันโฟกัส
  let unsubTasks = () => {}
  // (v1.0.453) การกรองตามบริษัทย้ายเข้า query จริงแล้ว (companyScopeFilters()) — ต้องยกเลิก subscription
  // เก่าแล้วยิงใหม่ทุกครั้งที่ activeCompanyFilter (ตัวกรอง Topbar) เปลี่ยน ไม่งั้นตัวกรองจะหยุดทำงาน
  function startWatchTasks() {
    unsubTasks()
    unsubTasks = watchDocs('tasks', companyScopeFilters(), 'dueDate', 'asc', 3000, rows => {
      if (container.__routerGen !== myGen) { unsubTasks(); return }
      tasks = rows.filter(r => !r.deleted) // (v1.0.3260) งานที่ลบแล้วไม่โผล่บนบอร์ด
      renderBoard()
    })
  }
  startWatchTasks()
  const offCompanyFilter = on('activeCompanyFilter', startWatchTasks)

  // (v1.0.1022) ช่อง "มอบหมายให้" มีรายชื่อให้เลือก (ตัวเอง + รายชื่อเซลส์ + คนที่เคยได้รับมอบหมาย) — พิมพ์ชื่ออื่นได้เหมือนเดิม
  function peopleList() {
    const names = [...new Set([currentUser?.displayName, ...getSalesStaff(), ...tasks.map(t => t.assignedTo)].map(x => String(x || '').trim()).filter(Boolean))]
    return `<datalist id="task-people">${names.map(n => `<option value="${escHtml(n)}"></option>`).join('')}</datalist>`
  }

  function getFiltered() {
    // (v1.0.453) การกรองตามบริษัทย้ายเข้า query จริงแล้ว (companyScopeFilters() ใน startWatchTasks()) —
    // ไม่ต้องกรองซ้ำที่นี่อีก
    let t = tasks.filter(t => {
      if (viewFilter === 'mine') return isMyName(t.assignedTo, myName) || (currentUser?.email && t.assignedTo === currentUser.email)
      if (viewFilter === 'active') return t.status !== 'done' && t.status !== 'cancelled'
      if (viewFilter === 'done') return t.status === 'done' || t.status === 'cancelled'
      return true
    })
    if (priorityFilter !== 'all') t = t.filter(x => x.priority === priorityFilter)
    if (deptFilter !== 'all') t = t.filter(x => (x.department || 'general') === deptFilter)
    if (who !== null) t = t.filter(x => String(x.assignedTo || '').trim() === who)
    return t.sort((a, b) => (PRIORITY[a.priority]?.order ?? 9) - (PRIORITY[b.priority]?.order ?? 9))
  }

  function renderBoard() {
    const wrap = document.getElementById('tasks-board')
    if (!wrap) return
    const filtered = getFiltered()

    // Department filter row
    const deptRow = document.getElementById('dept-filter-row')
    if (deptRow) {
      const deptsInUse = Object.keys(DEPARTMENTS).filter(k => tasks.some(t => (t.department || 'general') === k))
      // (v1.0.2371) ไม่มีงานแยกแผนกเลย → ซ่อนแถวนี้ (เหลือปุ่ม "ทุกแผนก" ปุ่มเดียวไม่มีประโยชน์)
      deptRow.style.display = deptsInUse.length || deptFilter !== 'all' ? 'flex' : 'none'
      deptRow.innerHTML =
        `<button class="btn btn-sm df-btn ${deptFilter==='all'?'btn-primary':'btn-secondary'}" data-df="all">ทุกแผนก</button>` +
        deptsInUse.map(k => {
          const v = DEPARTMENTS[k]
          const n = tasks.filter(t => (t.department || 'general') === k && t.status !== 'done' && t.status !== 'cancelled').length
          return `<button class="btn btn-sm df-btn ${deptFilter===k?'btn-primary':'btn-secondary'}" data-df="${k}">${v.icon} ${v.label} (${n})</button>`
        }).join('')
      deptRow.querySelectorAll('.df-btn').forEach(b => b.addEventListener('click', () => { deptFilter = b.dataset.df; renderBoard() }))
    }

    // (v1.0.3344) งานค้างรายคน: เห็นว่าใครงานเยอะก่อนมอบหมายเพิ่ม แตะเพื่อดูเฉพาะคนนั้น
    const whoRow = document.getElementById('who-row'), load = loadByPerson(tasks, todayBangkok())
    if (whoRow) {
      if (who !== null && !load.some(p => p.name === who)) who = null
      whoRow.style.display = load.length > 1 ? 'flex' : 'none'
      whoRow.innerHTML = load.map((p, i) => `<button class="btn btn-sm ${who === p.name ? 'btn-primary' : 'btn-secondary'}" data-i="${i}">👤 ${escHtml(p.name || 'ยังไม่มอบหมาย')} ${p.n}${p.late ? ` · เลย ${p.late}` : ''}</button>`).join('')
      whoRow.onclick = e => { const b = e.target.closest('[data-i]'); if (!b) return; const n = load[b.dataset.i].name; who = who === n ? null : n; renderBoard() }
    }

    // Stats
    const statEl = document.getElementById('tasks-stat')
    if (statEl) {
      const todo = tasks.filter(t => t.status === 'todo').length
      const inprog = tasks.filter(t => t.status === 'inprogress').length
      const done = tasks.filter(t => t.status === 'done').length
      const overdue = tasks.filter(t => t.status !== 'done' && t.status !== 'cancelled' && t.dueDate && t.dueDate < todayBangkok()).length
      statEl.innerHTML = `
        <span class="badge badge-primary">📋 ต้องทำ ${todo}</span>
        <span class="badge badge-primary">⚙️ กำลังทำ ${inprog}</span>
        <span class="badge badge-success">✅ เสร็จ ${done}</span>
        ${overdue ? `<span class="badge badge-danger">⏰ เกินกำหนด ${overdue}</span>` : ''}
      `
    }

    if (!filtered.length) {
      const emptyMsg = viewFilter === 'done' ? 'ยังไม่มีงานที่เสร็จ' : (viewFilter === 'mine' ? 'ยังไม่มีงานที่มอบหมายให้คุณ' : 'ไม่มีงานค้าง!')
      wrap.innerHTML = `<div class="empty-state" style="padding:48px"><div class="empty-icon">✅</div><div class="empty-title">${emptyMsg}</div></div>`
      return
    }

    wrap.innerHTML = filtered.map(t => taskCard(t)).join('')
    // (v1.0.2334) มือถือ: ปัดการ์ดไปขวา = ปุ่มขั้นต่อไป (▶ เริ่ม / ✅ เสร็จ)
    attachSwipe(wrap, '.task-card', { right: { btn: '.task-status-btn' } })

    document.querySelectorAll('.task-card').forEach(card => {
      card.addEventListener('click', e => {
        if (e.target.closest('.task-status-btn,.task-del,.task-edit')) return
        openDetail(tasks.find(x => x.id === card.dataset.id))
      })
    })
    document.querySelectorAll('.task-status-btn').forEach(btn => btn.addEventListener('click', async e => {
      e.stopPropagation()
      const t = tasks.find(x => x.id === btn.dataset.id)
      if (!t) return
      const order = ['todo','inprogress','done']
      const next = order[order.indexOf(t.status) + 1] || 'done'
      try {
        await updateDocData('tasks', t.id, { status: next })
        t.status = next
        showToast(`→ ${STATUS[next]?.label ?? '-'}`, 'success'); renderBoard()
      } catch { showToast('เกิดข้อผิดพลาด','error') }
    }))
    document.querySelectorAll('.task-del').forEach(btn => btn.addEventListener('click', async e => {
      e.stopPropagation()
      const t = tasks.find(x => x.id === btn.dataset.id)
      if (!await confirmDialog({ title:'ลบงาน', message:`ลบ "${t?.title}"?`, confirmText:'ลบ', danger:true })) return
      try {
        await softDelete('tasks', btn.dataset.id)
        tasks = tasks.filter(x => x.id !== btn.dataset.id)
        deletedToast('tasks', btn.dataset.id, () => { if (t && !tasks.some(x => x.id === t.id)) tasks.push(t); renderBoard() }); renderBoard()
      } catch { showToast('เกิดข้อผิดพลาด','error') }
    }))
    document.querySelectorAll('.task-edit').forEach(btn => btn.addEventListener('click', e => {
      e.stopPropagation(); openForm(tasks.find(x => x.id === btn.dataset.id))
    }))
    document.querySelectorAll('.task-route').forEach(btn => btn.addEventListener('click', e => {
      e.stopPropagation(); openRouteModal(tasks.find(x => x.id === btn.dataset.id))
    }))
  }

  function taskCard(t) {
    const pr = PRIORITY[t.priority] || PRIORITY.medium
    const st = STATUS[t.status] || STATUS.todo
    const dept = DEPARTMENTS[t.department] || DEPARTMENTS.general
    const isOverdue = t.status !== 'done' && t.status !== 'cancelled' && t.dueDate && t.dueDate < todayBangkok()
    const isDone = t.status === 'done' || t.status === 'cancelled'
    const wasRouted = t.originDept && t.originDept !== t.department
    const nextLabel = { todo:'▶ เริ่ม', inprogress:'✅ เสร็จ' }[t.status]
    return `
      <div class="card task-card" data-id="${t.id}" style="padding:14px;cursor:pointer;margin-bottom:10px;${isDone?'opacity:0.6':''}">
        <div class="tk-row">
          <div class="tk-main">
            <div style="font-weight:700;${isDone?'text-decoration:line-through;color:var(--text-muted)':''}">${escHtml(t.title)}</div>
            ${t.desc ? `<div style="font-size:0.78rem;color:var(--text-muted);margin-top:3px">${escHtml(t.desc)}</div>` : ''}
            <div style="display:flex;gap:6px;align-items:center;margin-top:7px;flex-wrap:wrap">
              ${isOverdue ? `<span class="badge badge-danger" style="font-size:0.68rem">⏰ เกินกำหนด</span>` : ''}
              <span class="badge badge-${pr.badge}" style="font-size:0.68rem">${pr.label}</span>
              <span class="badge badge-${st.badge}" style="font-size:0.68rem">${st.label}</span>
              <span class="badge badge-secondary" style="font-size:0.68rem">${dept.icon} ${dept.label}</span>
              ${REPEATS[t.repeat] ? `<span class="badge badge-secondary" style="font-size:0.68rem">🔁 ${REPEATS[t.repeat]}</span>` : ''}
              ${t.steps?.length ? `<span class="badge badge-${t.steps.every(s => s.done) ? 'success' : 'secondary'}" style="font-size:0.68rem">☑ ${t.steps.filter(s => s.done).length}/${t.steps.length}</span>` : ''}
              ${wasRouted ? `<span class="badge badge-accent" style="font-size:0.68rem">🔀 ส่งต่อจาก ${DEPARTMENTS[t.originDept]?.icon || ''} ${DEPARTMENTS[t.originDept]?.label || t.originDept}</span>` : ''}
            </div>
            <div style="display:flex;gap:12px;margin-top:6px;font-size:0.75rem;color:var(--text-muted);flex-wrap:wrap">
              ${t.dueDate ? `<span>📅 กำหนด ${formatDate(t.dueDate)}${t.time ? ` ${escHtml(t.time)} น.` : ''}</span>` : ''}
              ${t.assignedTo ? `<span>👤 ${escHtml(t.assignedTo)}</span>` : ''}
              <span>สร้าง ${timeAgo(t.createdAt)}</span>
            </div>
          </div>
          <div class="tk-acts">
            ${nextLabel && !isDone ? `<button class="btn btn-primary btn-sm task-status-btn" data-id="${t.id}">${nextLabel}</button>` : ''}
            ${!isDone ? `<button class="btn btn-ghost btn-sm task-route" data-id="${t.id}" title="ส่งต่อแผนกอื่น" aria-label="ส่งต่อแผนกอื่น">🔀</button>` : ''}
            <button class="btn btn-ghost btn-sm task-edit" data-id="${t.id}" title="แก้ไข" aria-label="แก้ไขงาน">✏️</button>
            <button class="btn btn-ghost btn-sm task-del" data-id="${t.id}" style="color:var(--danger)" title="ลบ" aria-label="ลบงาน">🗑</button>
          </div>
        </div>
      </div>`
  }

  function openDetail(t) {
    if (!t) return
    const pr = PRIORITY[t.priority] || PRIORITY.medium
    const st = STATUS[t.status] || STATUS.todo
    openModal({
      title: '✅ ' + escHtml(t.title), size: 'md',
      body: `
        <div style="display:flex;flex-direction:column;gap:10px">
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <span class="badge badge-${pr.badge}">${pr.label}</span>
            <span class="badge badge-${st.badge}">${st.label}</span>
          </div>
          ${t.desc ? `<div style="background:var(--surface-2);padding:10px;border-radius:var(--radius-md);font-size:0.85rem">${escHtml(t.desc)}</div>` : ''}
          ${t.steps?.length ? `<div id="t-steps">${t.steps.map((s, i) => `<label style="display:flex;gap:10px;align-items:center;min-height:40px;border-bottom:1px solid var(--border);cursor:pointer"><input type="checkbox" data-i="${i}" ${s.done ? 'checked' : ''} style="width:20px;height:20px;flex:none"><span style="overflow-wrap:anywhere;min-width:0">${escHtml(s.t)}</span></label>`).join('')}</div>` : ''}
          ${REPEATS[t.repeat] ? dRow('🔁', 'ทำซ้ำ', `${REPEATS[t.repeat]} รอบถัดไปขึ้นเองเมื่อปิดงานนี้`) : ''}
          ${dRow('📅','กำหนด',formatDate(t.dueDate) + (t.dueDate && t.time ? ` ${escHtml(t.time)} น.` : ''))}
          ${dRow('👤','มอบหมาย',t.assignedTo||'-')}
          ${dRow('🕐','สร้างเมื่อ',timeAgo(t.createdAt))}
        </div>
      `,
      footer: `<button class="btn btn-secondary" onclick="this.closest('.modal-overlay').remove()">ปิด</button>
               <button class="btn btn-primary" id="t-edit">✏️ แก้ไข</button>`
    })
    document.getElementById('t-steps')?.addEventListener('change', async e => {
      const i = Number(e.target.dataset.i), steps = t.steps.map((s, j) => j === i ? { ...s, done: e.target.checked } : s)
      try { await updateDocData('tasks', t.id, { steps }); t.steps = steps; renderBoard() } catch { e.target.checked = !e.target.checked; showToast('บันทึกไม่สำเร็จ', 'error') }
    })
    document.getElementById('t-edit')?.addEventListener('click', () => { document.querySelector('.modal-overlay')?.remove(); openForm(t) })
  }

  function openRouteModal(t) {
    if (!t) return
    const curDept = DEPARTMENTS[t.department] || DEPARTMENTS.general
    const { el, close } = openModal({
      title: '🔀 ส่งต่องานข้ามแผนก',
      size: 'sm',
      body: `
        <div style="font-size:0.82rem;margin-bottom:10px">"<b>${escHtml(t.title)}</b>" — ขณะนี้อยู่ที่ ${curDept.icon} <b>${curDept.label}</b></div>
        <div class="input-group"><label class="input-label">ส่งต่อไปยังแผนก *</label>
          <select class="input" id="rt-dept">${Object.entries(DEPARTMENTS).filter(([k]) => k !== (t.department || 'general')).map(([k, v]) => `<option value="${__escA(k)}">${v.icon} ${v.label}</option>`).join('')}</select>
        </div>
        <div class="input-group"><label class="input-label">มอบหมายให้ (ถ้าทราบ)</label><input class="input" id="rt-assign" placeholder="ชื่อผู้รับผิดชอบ" list="task-people">${peopleList()}</div>
        <div class="input-group"><label class="input-label">หมายเหตุถึงแผนกรับ</label><textarea class="input" id="rt-note" rows="2"></textarea></div>
      `,
      footer: `<button class="btn btn-secondary" id="rt-c">ยกเลิก</button><button class="btn btn-primary" id="rt-s">🔀 ส่งต่อ</button>`
    })
    el.querySelector('#rt-c').addEventListener('click', close)
    el.querySelector('#rt-s').addEventListener('click', async () => {
      const toDept = el.querySelector('#rt-dept').value
      const assignedTo = el.querySelector('#rt-assign').value.trim()
      const note = el.querySelector('#rt-note').value.trim()
      const data = {
        department: toDept,
        originDept: t.originDept || t.department || 'general',
        assignedTo: assignedTo || t.assignedTo || '',
        desc: note ? (t.desc ? t.desc + '\n\n🔀 ' + note : '🔀 ' + note) : t.desc,
        status: 'todo',
      }
      try {
        await updateDocData('tasks', t.id, data)
        Object.assign(t, data)
        try {
          await notifyTeam({ type: 'task', title: 'มีงานถูกส่งต่อมาที่แผนกคุณ', body: `"${t.title}" ถูกส่งต่อมาจาก ${curDept.label} → ${DEPARTMENTS[toDept]?.label ?? '-'}`, link: '/tasks', roles: deptRoles(toDept) })
        } catch {}
        showToast(`🔀 ส่งต่อไปยัง ${DEPARTMENTS[toDept]?.label ?? '-'} แล้ว`, 'success')
        close(); renderBoard()
      } catch { showToast('ส่งต่อไม่สำเร็จ', 'error') }
    })
  }

  function openForm(existing = null) {
    const isEdit = !!existing, opened = { ...existing } // ค่าตอนเปิดฟอร์ม
    // เดิม new Date().toISOString().slice(0,10) คืนวันที่ตาม UTC เสมอ ทำให้ "วันนี้/พรุ่งนี้" ผิดไป 1 วันทุกครั้งที่
    // เวลาไทยยังไม่ถึง 07:00 น. (เที่ยงคืน UTC ตรงกับเวลาไทย 07:00 น.) — แก้ให้ยึดวันที่ไทยจริงจาก todayBangkok()
    // เป็นจุดตั้งต้นเสมอ แล้วบวกวันด้วย UTC methods (ไม่ผูกกับ timezone ของเครื่อง/เบราว์เซอร์ผู้ใช้)
    const today = todayBangkok()
    const [ty, tm, td] = today.split('-').map(Number)
    const tomorrowDt = new Date(Date.UTC(ty, tm - 1, td))
    tomorrowDt.setUTCDate(tomorrowDt.getUTCDate() + 1)
    const tomorrow = tomorrowDt.toISOString().slice(0, 10)
    const { el, close } = openModal({
      title: isEdit ? '✏️ แก้ไขงาน' : '➕ งานใหม่', size: 'md',
      body: `
        <div style="display:flex;flex-direction:column;gap:12px">
          <div class="input-group"><label class="input-label">ชื่องาน *</label><input class="input" id="tf-title" value="${escHtml(existing?.title||'')}"><span class="input-error" id="tf-title-e"></span></div>
          <div class="input-group"><label class="input-label">รายละเอียด</label><textarea class="input" id="tf-desc" rows="2">${escHtml(existing?.desc||'')}</textarea></div>
          <div class="input-group"><label class="input-label">รายการย่อย (บรรทัดละข้อ)</label><textarea class="input" id="tf-steps" rows="3">${escHtml((existing?.steps || []).map(s => s.t).join('\n'))}</textarea></div>
          <div class="input-group"><label class="input-label">แผนกที่รับผิดชอบ</label>
            <select class="input" id="tf-dept">
              ${keepOpt(existing?.department, Object.keys(DEPARTMENTS))}${Object.entries(DEPARTMENTS).map(([k,v]) => `<option value="${__escA(k)}" ${(existing?.department||'general')===k?'selected':''}>${v.icon} ${v.label}</option>`).join('')}
            </select>
          </div>
          <div class="grid-2">
            <div class="input-group"><label class="input-label">ความสำคัญ</label>
              <select class="input" id="tf-prio">
                ${keepOpt(existing?.priority, Object.keys(PRIORITY))}${Object.entries(PRIORITY).map(([k,v]) => `<option value="${__escA(k)}" ${existing?.priority===k?'selected':''}>${v.label}</option>`).join('')}
              </select>
            </div>
            <div class="input-group"><label class="input-label">สถานะ</label>
              <select class="input" id="tf-status">
                ${keepOpt(existing?.status, Object.keys(STATUS))}${Object.entries(STATUS).map(([k,v]) => `<option value="${__escA(k)}" ${existing?.status===k?'selected':''}>${v.label}</option>`).join('')}
              </select>
            </div>
          </div>
          <div class="grid-2">
            <div class="input-group"><label class="input-label">กำหนดส่ง</label><input class="input" type="date" id="tf-due" value="${__escA(existing?.dueDate||tomorrow)}"></div>
            <div class="input-group"><label class="input-label">มอบหมายให้</label><input class="input" id="tf-assign" value="${escHtml(existing?.assignedTo||'')}" list="task-people" placeholder="พิมพ์หรือเลือกชื่อ">${peopleList()}</div>
          </div>
          <div class="input-group"><label class="input-label">ทำซ้ำ</label>
            <select class="input" id="tf-repeat"><option value="">ไม่ซ้ำ</option>${Object.entries(REPEATS).map(([k, v]) => `<option value="${k}" ${existing?.repeat === k ? 'selected' : ''}>${v}</option>`).join('')}</select>
          </div>
        </div>
      `,
      footer: `<button class="btn btn-secondary" id="tfc">ยกเลิก</button><button class="btn btn-primary" id="tfs">💾 บันทึก</button>`
    })
    el.querySelector('#tfc').addEventListener('click', close)
    el.querySelector('#tfs').addEventListener('click', async () => {
      const title = el.querySelector('#tf-title').value.trim()
      if (!title) { el.querySelector('#tf-title-e').textContent = 'กรุณาระบุ'; return }
      const repeat = el.querySelector('#tf-repeat').value, dueDate = el.querySelector('#tf-due').value
      if (repeat && !dueDate) { showToast('งานที่ทำซ้ำต้องมีกำหนดส่ง', 'error'); return }
      const btn = el.querySelector('#tfs'); btn.disabled = true; btn.innerHTML = '<span class="spinner spinner-sm"></span>'
      const dept = el.querySelector('#tf-dept').value
      const data = {
        title, desc: el.querySelector('#tf-desc').value.trim(),
        department: dept, originDept: existing?.originDept || dept,
        priority: el.querySelector('#tf-prio').value,
        status: el.querySelector('#tf-status').value,
        dueDate, repeat, repeatDay: repeat ? (repeat === existing?.repeat && dueDate === existing?.dueDate && existing?.repeatDay) || Number(dueDate.slice(8, 10)) : 0,
        steps: parseSteps(el.querySelector('#tf-steps').value, existing?.steps),
        assignedTo: el.querySelector('#tf-assign').value.trim(),
        createdAt: existing?.createdAt || new Date().toISOString(),
      }
      try {
        if (isEdit) { const patch = onlyChanged(data, opened); if (Object.keys(patch).length) await updateDocData('tasks', existing.id, patch); Object.assign(existing, patch) }
        else {
          // Phase 2 หลายบริษัท — ติด companyId ของบริษัทหลักที่พนักงานคนสร้างสังกัดอยู่ (ถ้ามี) งานเดิมที่ไม่มี
          // companyId ยังเห็นได้ทุกคนเหมือนเดิม (ไม่ถูกกรองออก)
          const payload = { ...data, companyId: myEffectiveCompanyId() }
          const id = await createDoc('tasks', payload); tasks.unshift({ ...payload, id })
        }
        showToast(isEdit ? 'แก้ไขแล้ว' : '✅ เพิ่มงานแล้ว', 'success')
        close(); renderBoard()
      } catch { showToast('บันทึกไม่สำเร็จ','error') }
    })
  }

  container.innerHTML = `
    <div class="page-content animate-slide fx-page">
      <section class="fx-hero fx-compact">
      <div class="page-header">
        <div>
          <div class="page-title">✅ งานที่ต้องทำ</div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:4px" id="tasks-stat"></div>
        </div>
        <div class="page-actions">
          <button class="btn btn-primary" id="add-task-btn">+ งานใหม่</button>
        </div>
      </div>
      </section>

      <!-- View Filter -->
      <div class="tk-filters" style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px">
        <div class="chip-scroll" style="overflow-x:auto;display:flex;gap:4px">
          <button class="btn btn-sm vf-btn btn-primary" data-vf="active">🔥 ยังไม่เสร็จ</button>
          <button class="btn btn-sm vf-btn btn-secondary" data-vf="mine">👤 งานของฉัน</button>
          <button class="btn btn-sm vf-btn btn-secondary" data-vf="all">ทั้งหมด</button>
          <button class="btn btn-sm vf-btn btn-secondary" data-vf="done">✅ เสร็จแล้ว</button>
        </div>
        <div class="chip-scroll" style="overflow-x:auto;display:flex;gap:4px">
          <button class="btn btn-sm pf-btn btn-secondary" data-pf="all">ทุกระดับ</button>
          ${Object.entries(PRIORITY).map(([k,v]) => `<button class="btn btn-sm pf-btn btn-secondary" data-pf="${k}">${v.label}</button>`).join('')}
        </div>
        <div class="chip-scroll" style="overflow-x:auto;display:flex;gap:4px;flex-wrap:wrap" id="dept-filter-row"></div>
        <div class="chip-scroll" style="overflow-x:auto;display:flex;gap:4px" id="who-row"></div>
      </div>

      <div id="tasks-board">
        ${[...Array(3)].map(() => `<div class="skeleton" style="height:80px;border-radius:var(--radius-md);margin-bottom:10px"></div>`).join('')}
      </div>
    </div>
  `

  document.getElementById('add-task-btn').addEventListener('click', () => openForm())
  document.querySelectorAll('.vf-btn').forEach(btn => btn.addEventListener('click', () => {
    viewFilter = btn.dataset.vf
    document.querySelectorAll('.vf-btn').forEach(b => b.className = `btn btn-sm vf-btn ${b.dataset.vf === viewFilter ? 'btn-primary' : 'btn-secondary'}`)
    renderBoard()
  }))
  document.querySelectorAll('.pf-btn').forEach(btn => btn.addEventListener('click', () => {
    priorityFilter = btn.dataset.pf
    document.querySelectorAll('.pf-btn').forEach(b => b.className = `btn btn-sm pf-btn ${b.dataset.pf === priorityFilter ? 'btn-primary' : 'btn-secondary'}`)
    renderBoard()
  }))

  return function cleanupTasks() { unsubTasks(); offCompanyFilter() }
}

function dRow(icon, label, value) {
  return `<div style="font-size:0.83rem;display:flex;gap:6px"><span>${icon}</span><span style="color:var(--text-muted);min-width:80px;flex-shrink:0">${label}</span><span style="color:var(--text-2)">${escHtml(String(value ?? ''))}</span></div>`
}
