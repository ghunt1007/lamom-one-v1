import { openModal } from '../../utils/modal.js'
import { showToast, getState } from '../../core/store.js'
import { exportToExcel } from '../../utils/importExport.js'
import { listLive, createDoc, updateDocData, seedDemoData } from '../../core/db.js'
import { todayBangkok, formatDate, addDaysBangkok, weekDatesOf } from '../../utils/format.js'
import { companyScopeFilters, myEffectiveCompanyId } from '../../core/companyScope.js'
import { escHtml as __escA } from '../../utils/escape.js'
import { escHtml } from '../../utils/escape.js'
import { SHIFTS, hoursReady, shiftOf, shiftTime } from '../../utils/workHours.js'
import { askHours, loadHours } from '../../utils/workHoursSet.js'
import { isManagerRole } from '../../utils/managerRole.js'
import { leaveCalendarDays, weeklyOffOf, holidayAppliesTo, LEAVE_TYPES } from '../../utils/leavePolicy.js'

const getWeekDates = (weekOffset = 0) => weekDatesOf(todayBangkok(), weekOffset)

function roleToDeptKey(role) {
  if (role === 'sales' || /ขาย/.test(String(role || ''))) return 'sales' // (v1.0.3073) ชื่อฝ่ายภาษาไทย
  if (role === 'service' || /บริการ|ศูนย์|ช่าง/.test(String(role || ''))) return 'service'
  return 'admin'
}

export default async function ShiftSchedulePage(container) {
  const myGen = container.__routerGen
  seedDemoData()
  let activeStaff = [], hours = null
  const canSet = isManagerRole() || getState('user')?.role === 'hr'
  let weekOffset = 0
  let schedule = {}        // schedule[date][staffId] = shift — persisted assignments only
  let scheduleDocs = []     // raw shift_schedules docs, for id lookup on save
  let deptFilter = 'all'
  let leaveOn = {}          // (v1.0.3073) leaveOn[date][staffId] = ใบลา (อนุมัติแล้ว/รออนุมัติ)
  let holidayOn = {}        // holidayOn[date] = [วันหยุด]
  let loading = true

  async function loadData() {
    loading = true
    try {
      const [staff, shifts, leaves, holidays, hrs] = await Promise.all([
        listLive('staff', companyScopeFilters(), 'firstName', 'asc', 200),
        // (v1.0.1321) ดึงตั้งแต่ 120 วันก่อนเป็นต้นไป — เดิมดึง 2,000 กะ "เก่าสุดก่อน" เมื่อกะสะสมเกิน 2,000 (พนักงาน 15 คน ≈ 4 เดือน)
        // กะสัปดาห์นี้/สัปดาห์หน้าจะหายจากตารางเงียบๆ
        listLive('shift_schedules', [...companyScopeFilters(), ['date', '>=', addDaysBangkok(-120)]], 'date', 'asc', 3000),
        listLive('leave_requests', companyScopeFilters(), 'createdAt', 'desc', 500).catch(() => []),
        listLive('holidays', [], 'date', 'asc', 500).catch(() => []), loadHours(),
      ])
      hours = hrs
      activeStaff = staff.filter(s => !s.deleted && s.status !== 'inactive').map(s => ({ // (v1.0.3086) ไม่เอาคนที่พ้นสภาพ/ลบแล้ว
        id: s.id,
        name: `${s.firstName || ''} ${s.lastName || ''}`.trim() || s.name || 'พนักงาน',
        dept: roleToDeptKey(s.dept || s.role),
        position: s.role || s.position || '',
        realDept: String(s.dept || '').trim(),
        weeklyOff: weeklyOffOf(s),
      }))
      const hols = (holidays || []).filter(h => h && !h.deleted && h.date)
      holidayOn = {}
      hols.forEach(h => { const d = String(h.date).slice(0, 10); (holidayOn[d] = holidayOn[d] || []).push(h) })
      leaveOn = {}
      const byName = new Map(activeStaff.map(x => [x.name, x]))
      ;(leaves || []).forEach(l => {
        const st = byName.get(String(l?.staff || '').trim())
        if (!st) return
        leaveCalendarDays(l, hols, st.realDept, st.weeklyOff).forEach(d => { (leaveOn[d] = leaveOn[d] || {})[st.id] = l })
      })
      scheduleDocs = shifts
      schedule = {}
      shifts.forEach(s => {
        if (!schedule[s.date]) schedule[s.date] = {}
        schedule[s.date][s.staffId] = s.shift
      })
    } catch (e) { activeStaff = []; scheduleDocs = []; schedule = {} }
    loading = false
    if (container.__routerGen === myGen) renderPage()
  }

  function getWeek() { return getWeekDates(weekOffset) }

  function getShift(date, staffId, s) {
    return shiftOf(s, date, { assigned: schedule[date]?.[staffId], holidays: holidayOn[date] })
  }

  function getFilteredStaff() {
    if (deptFilter === 'all') return activeStaff
    return activeStaff.filter(s => s.dept === deptFilter)
  }

  function renderPage() {
    if (loading) {
      container.innerHTML = `<div class="page-content"><div class="empty-state"><div class="empty-icon">⏳</div><div class="empty-title">กำลังโหลด...</div></div></div>`
      return
    }
    const dates = getWeek()
    const staff = getFilteredStaff()
    // เดิม new Date().toISOString().slice(0,10) คืนวันที่ตาม UTC เสมอ ทำให้ "วันนี้" ผิดไป 1 วันทุกครั้งที่
    // เวลาไทยยังไม่ถึง 07:00 น. (เที่ยงคืน UTC ตรงกับเวลาไทย 07:00 น.) — แก้ให้ยึดวันที่ไทยจริงจาก todayBangkok()
    const today = todayBangkok()

    const dayNames = ['จ.','อ.','พ.','พฤ.','ศ.','ส.','อา.']
    const dateObjs = dates.map(d => new Date(d))

    container.innerHTML = `
      <div class="page-content animate-slide fx-page">
        <section class="fx-hero fx-compact">
        <div class="page-header">
          <div>
            <div class="page-title">📆 Shift & Schedule</div>
            <div class="page-subtitle">ตารางกะและจัดการเวลาทำงาน</div>
          </div>
          <div class="page-actions">
            <button class="btn btn-secondary" id="prev-week">◀ สัปดาห์ก่อน</button>
            <button class="btn btn-secondary" id="this-week">วันนี้</button>
            <button class="btn btn-secondary" id="next-week">สัปดาห์ถัดไป ▶</button>
            ${canSet ? '<button class="btn btn-secondary" id="sch-hours">⏰ เวลาทำงาน</button>' : ''}
            <button class="btn btn-secondary" id="sch-export">📥 ส่งออก</button>
          </div>
        </div>
        </section>

        <!-- Dept filter -->
        <div style="display:flex;gap:4px;margin-bottom:16px;align-items:center;flex-wrap:wrap">
          ${['all','sales','service','admin'].map(d => `<button class="btn btn-sm ${deptFilter===d?'btn-primary':'btn-secondary'} dept-btn" data-d="${d}">${{all:'ทุกแผนก',sales:'Sales',service:'Service',admin:'Admin'}[d]}</button>`).join('')}
          <!-- Shift legend -->
          <div style="margin-left:auto;display:flex;gap:8px;flex-wrap:wrap">
            ${Object.entries(SHIFTS).map(([k,v]) => `<span style="font-size:0.72rem;padding:2px 8px;border-radius:99px;background:var(--${v.color}-dim);color:var(--${v.color})">${v.icon} ${v.label} ${shiftTime(hours, k)}</span>`).join('')}
            <span style="font-size:0.72rem;padding:2px 8px;border-radius:99px;background:var(--danger-dim);color:var(--danger)">🤒 ลา (เส้นประ = รออนุมัติ)</span>
            <span style="font-size:0.72rem;padding:2px 8px;border-radius:99px;border:1px solid var(--danger);color:var(--danger)">🎌 ทำงานวันหยุด (จ่ายค่าทำงานวันหยุด)</span>
          </div>
        </div>

        ${(() => {
          const no = staff.filter(s => !s.weeklyOff.length).length, l = [hoursReady(hours) ? '' : 'ร้านยังไม่ได้ตั้งเวลาทำงาน', no ? `${no} คนยังไม่ได้ตั้งวันหยุดประจำสัปดาห์ จึงแสดงเป็นวันทำงานทุกวัน (ตั้งที่หน้าพนักงาน)` : ''].filter(Boolean)
          return l.length ? `<div class="card" style="padding:12px 16px;margin-bottom:12px;font-size:0.82rem;--tone:var(--warning)">⏰ ${l.join(' · ')}${canSet && !hoursReady(hours) ? ' <button class="btn btn-xs btn-primary" id="sch-hours2" style="margin-left:6px">⏰ ตั้งเลย</button>' : ''}</div>` : ''
        })()}
        <div class="shift-scroll"><div class="shift-inner">
        <!-- Summary row -->
        <div class="shift-grid" style="gap:4px;margin-bottom:4px">
          <div style="font-size:0.72rem;color:var(--text-muted);padding:4px 8px">แผนก / พนักงาน</div>
          ${dates.map((d, i) => {
            const isToday = d === today; const isWeekend = [5,6].includes(i)
            return `<div style="text-align:center;padding:4px;background:${isToday?'var(--primary-dim)':isWeekend?'var(--surface-2)':'transparent'};border-radius:var(--radius-sm)">
              <div style="font-size:0.75rem;color:${isToday?'var(--primary)':isWeekend?'var(--text-muted)':'var(--text)'};font-weight:${isToday?700:400}">${dayNames[i]}</div>
              <div style="font-size:0.68rem;color:var(--text-muted)">${formatDate(d).slice(0, 5)}</div>
            </div>`
          }).join('')}
        </div>

        <!-- Schedule grid -->
        <div style="display:flex;flex-direction:column;gap:3px">
          ${staff.map(s => `
            <div class="shift-grid" style="gap:4px;align-items:center">
              <div style="padding:6px 8px">
                <div style="font-size:0.82rem;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${escHtml(s.name)}</div>
                <div style="font-size:0.68rem;color:var(--text-muted)">${escHtml(s.position)}</div>
              </div>
              ${dates.map(d => {
                const shiftKey = getShift(d, s.id, s)
                const shift = SHIFTS[shiftKey]
                const lv = shiftKey !== 'off' && leaveOn[d]?.[s.id]
                // (v1.0.3086) จัดให้ทำงานตรงวันหยุดของฝ่าย → ต้องจ่ายค่าทำงานในวันหยุด (บันทึก OT ประเภท "ทำงานวันหยุด")
                const holWork = shiftKey !== 'off' && !lv && (holidayOn[d] || []).find(h => h.type !== 'special' && holidayAppliesTo(h, s.realDept))
                if (holWork) return `<div class="shift-cell" data-date="${d}" data-sid="${s.id}" style="text-align:center;padding:6px 2px;border-radius:var(--radius-sm);background:var(--${shift.color}-dim);cursor:pointer;border:2px solid var(--danger)" title="${escHtml(`ทำงานวันหยุด (${holWork.name || 'วันหยุด'}) — ต้องจ่ายค่าทำงานในวันหยุด`)}">
                  <div style="font-size:0.9rem">${shift.icon}🎌</div>
                  <div style="font-size:0.6rem;color:var(--danger)">${shift.label}·วันหยุด</div>
                </div>`
                if (lv) return `<div class="shift-cell" data-date="${d}" data-sid="${s.id}" style="text-align:center;padding:6px 2px;border-radius:var(--radius-sm);background:var(--danger-dim);cursor:pointer;border:1px ${lv.status === 'pending' ? 'dashed' : 'solid'} var(--danger)" title="${escHtml(LEAVE_TYPES[lv.type]?.short || 'ลา')}${lv.status === 'pending' ? ' (รออนุมัติ)' : ''}">
                  <div style="font-size:0.9rem">${(LEAVE_TYPES[lv.type]?.label || '📋').split(' ')[0]}</div>
                  <div style="font-size:0.6rem;color:var(--danger)">${lv.status === 'pending' ? 'รอลา' : 'ลา'}</div>
                </div>`
                return `<div class="shift-cell" data-date="${d}" data-sid="${s.id}" style="
                  text-align:center;padding:6px 2px;border-radius:var(--radius-sm);
                  background:var(--${shift.color}-dim);cursor:pointer;
                  border:1px solid var(--${shift.color});
                " title="${shift.label} ${shiftTime(hours, shiftKey)}">
                  <div style="font-size:0.9rem">${shift.icon}</div>
                  <div style="font-size:0.6rem;color:var(--${shift.color})">${shift.label}</div>
                </div>`
              }).join('')}
            </div>
          `).join('')}
        </div>

        <!-- Daily summary -->
        <div class="shift-grid" style="gap:4px;margin-top:10px;padding-top:10px;border-top:1px solid var(--border)">
          <div style="font-size:0.72rem;color:var(--text-muted);padding:4px 8px">รวมคน (ไม่นับหยุด/ลา)</div>
          ${dates.map(d => {
            const working = staff.filter(s => getShift(d, s.id, s) !== 'off' && leaveOn[d]?.[s.id]?.status !== 'approved').length
            return `<div style="text-align:center;font-size:0.8rem;font-weight:700;color:${working<2?'var(--danger)':'var(--success)'}">${working}</div>`
          }).join('')}
        </div>
        </div></div>
      </div>
    `

    document.getElementById('prev-week')?.addEventListener('click', () => { weekOffset--; renderPage() })
    document.getElementById('this-week')?.addEventListener('click', () => { weekOffset=0; renderPage() })
    document.getElementById('next-week')?.addEventListener('click', () => { weekOffset++; renderPage() })
    document.querySelectorAll('.dept-btn').forEach(b => b.addEventListener('click', () => { deptFilter = b.dataset.d; renderPage() }))
    container.querySelectorAll('#sch-hours,#sch-hours2').forEach(b => b.addEventListener('click', () => askHours(h => { hours = h; renderPage() })))
    document.getElementById('sch-export')?.addEventListener('click', () => {
      const rows = []
      dates.forEach(d => staff.forEach(s => { const k = getShift(d, s.id, s), sh = SHIFTS[k], lv = k !== 'off' && leaveOn[d]?.[s.id]; rows.push({ วันที่:formatDate(d), พนักงาน:s.name, แผนก:s.dept, กะ:lv ? `${LEAVE_TYPES[lv.type]?.short || 'ลา'}${lv.status === 'pending' ? ' (รออนุมัติ)' : ''}` : sh.label, เวลา:lv ? '-' : shiftTime(hours, k) }) }))
      exportToExcel(rows, 'ShiftSchedule')
    })

    document.querySelectorAll('.shift-cell').forEach(cell => {
      cell.addEventListener('click', () => {
        const d = cell.dataset.date; const sid = cell.dataset.sid
        openShiftEditor(d, sid)
      })
    })
  }

  function openShiftEditor(date, staffId) {
    const s = activeStaff.find(x => x.id === staffId)
    const current = getShift(date, staffId, s)
    const { el, close } = openModal({
      title: `📆 กำหนดกะ — ${escHtml(s?.name || '')}`, size: 'sm',
      body: `<div>
        <div style="font-size:0.83rem;color:var(--text-muted);margin-bottom:12px">วันที่: ${formatDate(date)}</div>
        <div style="display:flex;flex-direction:column;gap:8px">
          ${Object.entries(SHIFTS).map(([k, v]) => `
            <label style="display:flex;align-items:center;gap:10px;padding:10px 12px;border:1px solid ${current===k?'var(--'+v.color+')':'var(--border)'};border-radius:var(--radius-md);cursor:pointer;background:${current===k?'var(--'+v.color+'-dim)':'transparent'}">
              <input type="radio" name="shift-opt" value="${__escA(k)}" ${current===k?'checked':''} style="width:16px;height:16px">
              <span style="font-size:1.1rem">${v.icon}</span>
              <div>
                <div style="font-size:0.85rem;font-weight:600">${v.label}</div>
                <div style="font-size:0.72rem;color:var(--text-muted)">${shiftTime(hours, k) || (k === 'off' ? '' : 'ยังไม่ได้ตั้งเวลา')}</div>
              </div>
            </label>
          `).join('')}
        </div>
      </div>`,
      footer: `<button class="btn btn-secondary" id="se-c">ยกเลิก</button><button class="btn btn-primary" id="se-s">💾 บันทึก</button>`
    })
    el.querySelector('#se-c').addEventListener('click', close)
    el.querySelector('#se-s').addEventListener('click', async () => {
      const selected = el.querySelector('input[name="shift-opt"]:checked')?.value
      if (!selected) { close(); return }
      try {
        const existing = scheduleDocs.find(x => x.date === date && x.staffId === staffId)
        if (existing) await updateDocData('shift_schedules', existing.id, { shift: selected })
        else await createDoc('shift_schedules', { staffId, date, shift: selected, companyId: myEffectiveCompanyId() })
        showToast(`✅ กำหนดกะ ${SHIFTS[selected].label} แล้ว`, 'success')
        close()
        await loadData()
      } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
    })
  }

  await loadData()
}
