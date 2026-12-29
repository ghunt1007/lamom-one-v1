import { showToast, getState } from '../../core/store.js'
import { exportToExcel } from '../../utils/importExport.js'
import { listDocs, listLive, createDoc, updateDocData } from '../../core/db.js'
import { companyScopeFilters } from '../../core/companyScope.js'
import { getVisibilityScope, scopeIncludesStaff } from '../../core/hierarchy.js'
import { todayBangkok, nowBangkokTime, formatDate, addDaysBangkok } from '../../utils/format.js'
import { escHtml as __escA } from '../../utils/escape.js'
import { escHtml } from '../../utils/escape.js'
import { kpi } from '../../utils/kpiCard.js'
import { leaveCalendarDays, weeklyOffOf, LEAVE_TYPES } from '../../utils/leavePolicy.js'
import { SHIFTS, hoursReady, lateMinutes, shiftOf, shiftTime, statusOf } from '../../utils/workHours.js'
import { askHours, loadHours } from '../../utils/workHoursSet.js'
import { openRecord } from '../../utils/recordForm.js'
import { isManagerRole } from '../../utils/managerRole.js'

// เดิมใช้ new Date().toISOString().slice(0,10) ซึ่งคืนวันที่ตาม UTC เสมอ — ผิดไป 1 วันทุกครั้งที่พนักงาน
// ลงเวลาเข้างานก่อน 07:00 น. เวลาไทย (กะเช้าของศูนย์บริการ/แผนกขายเปิดเช้าเป็นเรื่องปกติ) ทำให้บันทึกการ
// ลงเวลาไปติดอยู่ในวันก่อนหน้าแทนที่จะเป็นวันจริง แก้ให้ใช้วันที่/เวลาตามเวลาไทยจริงเสมอ ไม่ผูกกับ timezone
// ของเครื่อง/คีออสก์
function todayStr() { return todayBangkok() }
function nowStr() { return nowBangkokTime() }

const STATUS_TH = { present: 'มาทำงาน', late: 'มาสาย', absent: 'ขาดงาน', pending: 'รอบันทึก', leave: 'ลา', off: 'วันหยุด' }

export default async function AttendancePage(container) {
  const myGen = container.__routerGen
  let activeStaff = [], hours = null
  const canEdit = isManagerRole() || getState('user')?.role === 'hr'

  try {
    // เดิม orderBy('name') + map ใช้ s.name/s.staffName — พนักงานจริงเก็บเป็น firstName/lastName แยกกัน
    // ไม่มี field 'name' รวมเลย (ดู Staff.js) ทำให้ Firestore orderBy ตัดพนักงานทุกคนออกจากผลลัพธ์ตั้งแต่ query
    // แรกแล้ว และแม้จะแก้ query ก็ยังจะได้ name ว่างเปล่าอยู่ดีเพราะ map หา field ผิดชื่อ — เห็นพนักงาน 0 คน
    // ในหน้าลงเวลามาตลอด แก้ทั้ง query และการรวมชื่อให้ตรงกับ schema จริง
    const staffList = await listDocs('staff', companyScopeFilters(), 'firstName', 'asc', 200)
    if (container.__routerGen !== myGen) return
    // (v1.0.465) เดิมกรองแค่ตามตัวกรอง Topbar (activeCompanyFilter — ปิดได้/ข้ามได้) ไม่ใช่บริษัทที่สังกัดจริง
    // เปลี่ยนไปใช้ companyScopeFilters() ในคำสั่ง query ด้านบนแล้ว (บังคับจริงเหมือนหน้าอื่นๆ) ตรงนี้กรองซ้ำอีก
    // ชั้นตามสายบังคับบัญชาจริง (managerId) — เจ้าของโปรแกรม/แอดมิน/เจ้าของบริษัทไม่ถูกกรองชั้นนี้ ส่วนพนักงาน
    // ทั่วไปยังลงเวลาของตัวเองได้เสมอ (getVisibilityScope() รวมตัวเองไว้ในขอบเขตเสมอ)
    let scope = { unrestricted: true }
    try { scope = await getVisibilityScope() } catch {}
    activeStaff = staffList
      // softDelete() ไม่ได้ลบเอกสารจริง แค่ตั้ง deleted:true — พนักงานที่ "ลบ" ไปแล้วต้องไม่มาลงเวลา/รับเงินเดือนต่อ
      .filter(s => !s.deleted && s.status !== 'inactive') // (v1.0.3086) คนที่พ้นสภาพไม่ต้องลงเวลา
      .filter(s => scopeIncludesStaff(scope, s))
      .map(s => ({
        id: s.id,
        name: s.name || s.staffName || [s.firstName, s.lastName].filter(Boolean).join(' '),
        dept: s.department || s.dept || 'ทั่วไป',
        position: s.position || s.role || '',
        realDept: String(s.dept || s.department || '').trim(),
        weeklyOff: weeklyOffOf(s),
      })).filter(s => s.name)
  } catch { activeStaff = [] }

  // attendanceDb: { [date]: [{ id, staffId, staffName, date, checkIn, checkOut, status, note }] } — สร้างจากข้อมูลจริงใน Firestore เท่านั้น ไม่มีข้อมูลสุ่ม/ปลอมปนอีกต่อไป
  let attendanceDb = {}
  async function loadRows() {
    const db = {}
    try { (await listLive('attendance', [], 'date', 'desc', 3000)).forEach(r => { (db[r.date] ||= []).push(r) }) } catch { return }
    attendanceDb = db
  }
  ;[hours] = await Promise.all([loadHours(), loadRows()])
  if (container.__routerGen !== myGen) return

  // (v1.0.3074) ใบลา (อนุมัติแล้ว/รออนุมัติ) + วันหยุด — คนที่ลาไม่ใช่ "รอบันทึก"/"ขาดงาน"
  let leaveOn = {}, holidayOn = {}, shiftOn = {}
  try {
    const [leaves, holidays, shifts] = await Promise.all([
      listDocs('leave_requests', companyScopeFilters(), 'createdAt', 'desc', 500).catch(() => []),
      listDocs('holidays', [], 'date', 'asc', 500).catch(() => []),
      listLive('shift_schedules', [...companyScopeFilters(), ['date', '>=', addDaysBangkok(-120)]], 'date', 'asc', 3000).catch(() => []),
    ])
    if (container.__routerGen !== myGen) return
    const hols = holidays.filter(h => h && !h.deleted && h.date)
    hols.forEach(h => { (holidayOn[String(h.date).slice(0, 10)] ||= []).push(h) })
    shifts.forEach(x => { (shiftOn[x.date] ||= {})[x.staffId] = x.shift })
    const byName = new Map(activeStaff.map(x => [x.name, x]))
    leaves.forEach(l => {
      const st = byName.get(String(l?.staff || '').trim())
      if (st) leaveCalendarDays(l, hols, st.dept, st.weeklyOff).forEach(d => { (leaveOn[d] ||= {})[st.id] = l })
    })
  } catch {}

  let viewDate = todayStr()
  let viewMonth = todayStr().slice(0, 7)
  let tab = 'today' // today | monthly | report

  function getTodayRecords() {
    // กรองตาม activeStaff ที่ผ่านตัวกรองบริษัทแล้ว (ไม่ใช่ raw attendanceDb) กันพนักงานบริษัทอื่นที่ถูกกรอง
    // ออกไปแล้วโผล่กลับมาตอนมีบันทึกลงเวลาของวันนั้นอยู่แล้ว
    const activeIds = new Set(activeStaff.map(s => s.id))
    // (v1.0.3074) เดิมถ้ามีคนลงเวลาแล้วแม้คนเดียว คนที่ยังไม่ลงหายจากรายการทั้งหมด — รวมทุกคนเสมอ
    const recs = (attendanceDb[viewDate] || []).filter(r => activeIds.has(r.staffId))
    const byId = new Map(recs.map(r => [r.staffId, r]))
    return activeStaff.map(s => byId.get(s.id) || {
      staffId: s.id, staffName: s.name, date: viewDate,
      checkIn: null, checkOut: null, status: leaveOn[viewDate]?.[s.id]?.status === 'approved' ? 'leave' : shiftNow(s) === 'off' ? 'off' : 'pending', note: ''
    })
  }

  function getMonthRecords() {
    return Object.entries(attendanceDb)
      .filter(([d]) => d.startsWith(viewMonth))
      .sort(([a], [b]) => b.localeCompare(a))
  }

  function getStats(records) {
    const flat = records.flat ? records : records.flatMap(([, arr]) => arr)
    return {
      present: flat.filter(r => r.status === 'present').length,
      late: flat.filter(r => r.status === 'late').length,
      absent: flat.filter(r => r.status === 'absent').length,
      pending: flat.filter(r => r.status === 'pending').length,
      leave: flat.filter(r => r.status === 'leave').length,
    }
  }

  const shiftNow = s => shiftOf(s, viewDate, { assigned: shiftOn[viewDate]?.[s.id], holidays: holidayOn[viewDate] })
  const halfLeave = id => { const l = leaveOn[viewDate]?.[id]; return !!l?.half && l.status === 'approved' }

  async function checkIn(staffId) {
    const staff = activeStaff.find(s => s.id === staffId)
    if (!staff) return
    if (viewDate !== todayStr()) return editRec(staffId) // ลงย้อนหลังต้องใส่เวลาเอง ไม่ใช่เวลาตอนนี้
    if (!attendanceDb[viewDate]) attendanceDb[viewDate] = []
    let rec = attendanceDb[viewDate].find(r => r.staffId === staffId)
    if (rec?.checkIn) return showToast('ลงเวลาเข้าแล้ว', 'warning')

    const checkInTime = nowStr()
    const key = shiftNow(staff), status = statusOf(hours, key, checkInTime, { half: halfLeave(staffId) }), late = status === 'late' ? lateMinutes(hours, key, checkInTime) : 0

    try {
      // ส่ง staff.name เป็น actorOverride ให้ audit_log — หน้านี้เป็น shared kiosk (พนักงานหลายคนลงเวลา
      // บนอุปกรณ์เดียวที่ล็อกอินค้างไว้เป็นบัญชีเดียว) ถ้าไม่ระบุ audit_log จะบันทึกชื่อบัญชีที่ล็อกอินอยู่
      // บนเครื่องเสมอ ไม่ใช่ชื่อพนักงานที่กดลงเวลาจริง
      if (rec) {
        await updateDocData('attendance', rec.id, { checkIn: checkInTime, status }, staff.name)
        rec.checkIn = checkInTime; rec.status = status
      } else {
        const data = { staffId, staffName: staff.name, date: viewDate, checkIn: checkInTime, checkOut: null, status, note: '' }
        const id = await createDoc('attendance', data, staff.name)
        attendanceDb[viewDate].push({ ...data, id })
      }
    } catch { return showToast('บันทึกไม่สำเร็จ', 'error') }

    showToast(`✅ ${staff.name} เข้างาน ${checkInTime} ${late ? '⚠️ สาย ' + late + ' นาที' : ''}`, status === 'late' ? 'warning' : 'success')
    renderPage()
  }

  /** แก้เวลา / ลงย้อนหลัง / บันทึกขาดงาน — หัวหน้าหรือ HR */
  function editRec(staffId) {
    if (!canEdit) return showToast('ลงเวลาย้อนหลังได้เฉพาะผู้จัดการหรือฝ่ายบุคคล', 'warning')
    const staff = activeStaff.find(s => s.id === staffId), date = viewDate, day = (attendanceDb[date] ||= []), rec = day.find(r => r.staffId === staffId) || null
    openRecord({
      icon: '🕐', editText: `แก้เวลา ${staff.name}`, addText: `ลงเวลา ${staff.name}`, col: 'attendance', nameOf: r => `${r.staffName} ${formatDate(r.date)}`,
      detail: () => `<div style="font-size:0.8rem;color:var(--text-muted);margin-bottom:10px">วันที่ ${formatDate(date)}</div>`,
      fields: [
        { key: 'checkIn', label: 'เวลาเข้า', type: 'time' }, { key: 'checkOut', label: 'เวลาออก', type: 'time' },
        { key: 'absent', label: 'ผล', type: 'select', required: true, options: { no: 'มาทำงาน', yes: 'ขาดงาน' } }, { key: 'note', label: 'หมายเหตุ' },
      ],
      defaults: () => ({ absent: 'no' }), formValue: r => ({ ...r, absent: r.status === 'absent' ? 'yes' : 'no' }),
      check: row => row.absent === 'yes' ? '' : !row.checkIn ? 'ใส่เวลาเข้า หรือเลือกขาดงาน' : row.checkOut && row.checkOut <= row.checkIn ? 'เวลาออกต้องหลังเวลาเข้า' : '',
      toSave: row => {
        const gone = row.absent === 'yes'
        return { staffId, staffName: staff.name, date, checkIn: gone ? null : row.checkIn, checkOut: gone ? null : row.checkOut || null, note: row.note,
          status: gone ? 'absent' : statusOf(hours, shiftNow(staff), row.checkIn, { half: halfLeave(staffId) }) }
      },
    }, rec, { reload: async () => { await loadRows(); renderPage() } })
  }

  async function checkOut(staffId) {
    const rec = attendanceDb[viewDate]?.find(r => r.staffId === staffId)
    if (!rec || !rec.checkIn) return showToast('ยังไม่ได้ลงเวลาเข้า', 'warning')
    if (rec.checkOut) return showToast('ลงเวลาออกแล้ว', 'warning')
    if (viewDate !== todayStr()) return editRec(staffId)
    const checkOutTime = nowStr()
    try {
      // ส่ง rec.staffName เป็น actorOverride ให้ audit_log — ดูเหตุผลเดียวกับ checkIn() ด้านบน
      await updateDocData('attendance', rec.id, { checkOut: checkOutTime }, rec.staffName)
      rec.checkOut = checkOutTime
    } catch { return showToast('บันทึกไม่สำเร็จ', 'error') }
    showToast(`👋 ${rec.staffName} ออกงาน ${checkOutTime}`, 'success')
    renderPage()
  }

  function renderPage() {
    const todayRecs = getTodayRecords()
    const todayStats = getStats(todayRecs)

    container.innerHTML = `
      <div class="page-content animate-slide fx-page">
        <section class="fx-hero fx-compact">
        <div class="page-header">
          <div>
            <div class="page-title">🕐 ลงเวลาทำงาน</div>
            <div class="page-subtitle">ลงเวลาเข้า-ออกงาน</div>
          </div>
          <div class="page-actions">
            ${canEdit ? '<button class="btn btn-secondary" id="att-hours">⏰ เวลาทำงาน</button>' : ''}
            <button class="btn btn-secondary" id="att-export">📥 ส่งออก</button>
          </div>
        </div>
        </section>

        ${!activeStaff.length ? `<div class="empty-state" style="padding:40px;text-align:center;color:var(--text-muted)">
          ยังไม่มีข้อมูลพนักงานในระบบ — เพิ่มพนักงานที่หน้า HR &gt; พนักงาน ก่อน
        </div>` : `
        ${hoursReady(hours) ? '' : `<div class="card" style="padding:12px 16px;margin-bottom:14px;font-size:0.82rem;--tone:var(--warning)">⏰ ร้านยังไม่ได้ตั้งเวลาทำงาน ระบบจึงเก็บเวลาเข้า-ออกไว้ แต่ยังไม่ตัดสินว่าใครมาสาย${canEdit ? ' <button class="btn btn-xs btn-primary" id="att-hours2" style="margin-left:6px">⏰ ตั้งเลย</button>' : ''}</div>`}
        <!-- KPI Today -->
        <div class="kpi-grid" style="grid-template-columns:repeat(${todayStats.leave ? 5 : 4},1fr);margin-bottom:20px">
          ${kpi('✅ มาทำงาน', todayStats.present, 'success')}
          ${kpi('⏰ มาสาย', todayStats.late, 'warning')}
          ${kpi('❌ ขาดงาน', todayStats.absent, 'danger')}
          ${kpi('⏳ รอบันทึก', todayStats.pending, 'secondary')}
          ${todayStats.leave ? kpi('🏖 ลา', todayStats.leave, 'primary') : ''}
        </div>

        <!-- Tabs -->
        <div style="display:flex;gap:4px;margin-bottom:16px">
          <button class="btn btn-sm ${tab==='today'?'btn-primary':'btn-secondary'} tab-btn" data-t="today">📅 วันนี้</button>
          <button class="btn btn-sm ${tab==='monthly'?'btn-primary':'btn-secondary'} tab-btn" data-t="monthly">📆 รายเดือน</button>
          <button class="btn btn-sm ${tab==='report'?'btn-primary':'btn-secondary'} tab-btn" data-t="report">📊 รายงาน</button>
        </div>

        ${tab === 'today' ? renderToday(todayRecs) : tab === 'monthly' ? renderMonthly() : renderReport()}
        `}
      </div>
    `

    document.querySelectorAll('.tab-btn').forEach(b => b.addEventListener('click', () => { tab = b.dataset.t; renderPage() }))
    document.querySelectorAll('.checkin-btn').forEach(btn => btn.addEventListener('click', () => checkIn(btn.dataset.id)))
    document.querySelectorAll('.checkout-btn').forEach(btn => btn.addEventListener('click', () => checkOut(btn.dataset.id)))
    container.querySelectorAll('#att-hours,#att-hours2').forEach(b => b.addEventListener('click', () => askHours(h => { hours = h; renderPage() })))
    document.querySelectorAll('.att-edit').forEach(b => b.addEventListener('click', () => editRec(b.dataset.id)))
    document.getElementById('att-export')?.addEventListener('click', () => {
      const activeIds = new Set(activeStaff.map(s => s.id))
      const rows = Object.entries(attendanceDb).filter(([d]) => d.startsWith(viewMonth)).flatMap(([, recs]) => recs).filter(r => activeIds.has(r.staffId))
      exportToExcel(rows.map(r => ({ วันที่:formatDate(r.date), พนักงาน:r.staffName, เข้า:r.checkIn||'-', ออก:r.checkOut||'-', สถานะ:STATUS_TH[r.status] || r.status, หมายเหตุ:r.note||'' })), 'Attendance')
    })
    document.getElementById('view-month')?.addEventListener('change', e => { viewMonth = e.target.value; renderPage() })
    document.getElementById('view-date')?.addEventListener('change', e => { viewDate = e.target.value; renderPage() })
  }

  function renderToday(recs) {
    return `
      <div style="display:flex;align-items:center;gap:10px;margin-bottom:12px">
        <span style="font-size:0.85rem;color:var(--text-muted)">วันที่:</span>
        <input type="date" class="input" id="view-date" value="${__escA(viewDate)}" style="width:160px">
      </div>
      <div style="display:flex;flex-direction:column;gap:8px">
        ${recs.map(r => {
          const s = activeStaff.find(x => x.id === r.staffId)
          const lv = leaveOn[viewDate]?.[r.staffId]
          const statusColor = { present:'success', late:'warning', absent:'danger', pending:'secondary', leave:'primary', off:'secondary' }[r.status]
          const statusLabel = r.status === 'leave' ? (LEAVE_TYPES[lv?.type]?.short || 'ลา') : STATUS_TH[r.status]
          const key = s ? shiftNow(s) : '', hrs = shiftTime(hours, key)
          return `<div style="display:flex;flex-wrap:wrap;align-items:center;gap:8px 12px;padding:12px 16px;background:var(--surface);border:1px solid var(--border);border-radius:var(--radius-md)">
            <div style="width:36px;height:36px;border-radius:50%;background:var(--primary-dim);display:flex;align-items:center;justify-content:center;font-weight:700;flex-shrink:0">${escHtml((r.staffName||'?').charAt(0))}</div>
            <div style="flex:1 1 180px;min-width:0">
              <div style="font-weight:600;font-size:0.88rem">${escHtml(r.staffName)}</div>
              <div style="font-size:0.75rem;color:var(--text-muted)">${key && key !== 'day' || hrs ? `${key === 'day' ? '' : `${SHIFTS[key]?.icon || ''} ${SHIFTS[key]?.label || ''} `}${hrs} · ` : ''}${escHtml(s?.dept||'')}${r.note ? ` · 📝 ${escHtml(r.note)}` : ''}${lv && r.status !== 'leave' ? ` · <span style="color:var(--primary)">${escHtml(LEAVE_TYPES[lv.type]?.short || 'ลา')}${lv.status === 'pending' ? ' (รออนุมัติ)' : ''}</span>` : ''}</div>
            </div>
            <div style="display:flex;align-items:center;gap:8px;flex:0 1 auto">
            <div style="text-align:center;min-width:56px">
              <div style="font-size:0.8rem;font-weight:700;color:var(--success)">${r.checkIn||'--:--'}</div>
              <div style="font-size:0.68rem;color:var(--text-muted)">เข้างาน</div>
            </div>
            <div style="text-align:center;min-width:56px">
              <div style="font-size:0.8rem;font-weight:700;color:var(--warning)">${r.checkOut||'--:--'}</div>
              <div style="font-size:0.68rem;color:var(--text-muted)">ออกงาน</div>
            </div>
            <span class="badge badge-${statusColor}">${statusLabel}</span>
            <div style="display:flex;gap:4px">
              ${!r.checkIn ? `<button class="btn btn-xs btn-success checkin-btn" data-id="${r.staffId}">เข้างาน</button>` : ''}
              ${r.checkIn && !r.checkOut ? `<button class="btn btn-xs btn-warning checkout-btn" data-id="${r.staffId}">ออกงาน</button>` : ''}
              ${canEdit ? `<button class="btn btn-xs btn-secondary att-edit" data-id="${r.staffId}" aria-label="แก้เวลา ${escHtml(r.staffName)}">✏️</button>` : ''}
            </div>
            </div>
          </div>`
        }).join('')}
      </div>
    `
  }

  function renderMonthly() {
    const monthRecs = getMonthRecords()
    return `
      <div style="display:flex;align-items:center;gap:10px;margin-bottom:12px">
        <span style="font-size:0.85rem;color:var(--text-muted)">เดือน:</span>
        <input type="month" class="input" id="view-month" value="${__escA(viewMonth)}" style="width:160px">
      </div>
      <div class="card" style="padding:0;overflow:hidden">
        <div class="table-wrap"><table class="table">
          <thead><tr><th>วันที่</th>${activeStaff.map(s=>`<th style="text-align:center;font-size:0.78rem">${escHtml(s.name.split(' ')[0])}</th>`).join('')}</tr></thead>
          <tbody>
            ${monthRecs.map(([date, recs]) => `
              <tr>
                <td style="font-size:0.8rem;white-space:nowrap">${formatDate(date)}</td>
                ${activeStaff.map(s => {
                  const r = recs.find(x => x.staffId === s.id)
                  if (!r) return '<td style="text-align:center">-</td>'
                  const emoji = { present:'✅', late:'⏰', absent:'❌', pending:'⏳' }[r.status] || ''
                  return `<td style="text-align:center;font-size:0.88rem" title="${r.checkIn||''}-${r.checkOut||''}">${emoji}</td>`
                }).join('')}
              </tr>
            `).join('')}
          </tbody>
        </table></div>
        ${monthRecs.length ? '' : '<div class="empty-state" style="padding:24px"><div class="empty-title">เดือนนี้ยังไม่มีการลงเวลา</div></div>'}
      </div>
    `
  }

  function renderReport() {
    const monthRecs = getMonthRecords().flatMap(([, recs]) => recs)
    return `
      <div style="display:flex;align-items:center;gap:10px;margin-bottom:12px">
        <span style="font-size:0.85rem;color:var(--text-muted)">เดือน:</span>
        <input type="month" class="input" id="view-month" value="${__escA(viewMonth)}" style="width:160px">
      </div>
      <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:12px">
        ${activeStaff.map(s => {
          const recs = monthRecs.filter(r => r.staffId === s.id)
          const present = recs.filter(r => r.status === 'present').length
          const late = recs.filter(r => r.status === 'late').length
          const absent = recs.filter(r => r.status === 'absent').length
          const total = present + late + absent
          const rate = total ? Math.round((present + late) / total * 100) : null
          return `<div class="card" style="padding:16px">
            <div style="font-weight:700;margin-bottom:4px">${escHtml(s.name)}</div>
            <div style="font-size:0.75rem;color:var(--text-muted);margin-bottom:12px">${escHtml(s.dept)} · ลงเวลา ${total} วัน</div>
            <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:4px;text-align:center;margin-bottom:10px">
              <div><div style="font-size:1.1rem;font-weight:700;color:var(--success)">${present}</div><div style="font-size:0.68rem;color:var(--text-muted)">ปกติ</div></div>
              <div><div style="font-size:1.1rem;font-weight:700;color:var(--warning)">${late}</div><div style="font-size:0.68rem;color:var(--text-muted)">สาย</div></div>
              <div><div style="font-size:1.1rem;font-weight:700;color:var(--danger)">${absent}</div><div style="font-size:0.68rem;color:var(--text-muted)">ขาด</div></div>
            </div>
            <div style="margin-bottom:4px;display:flex;justify-content:space-between;font-size:0.75rem"><span>อัตราการมาทำงาน</span><span>${rate == null ? '—' : rate + '%'}</span></div>
            <div style="height:6px;background:var(--surface-3);border-radius:99px"><div style="height:100%;width:${rate || 0}%;background:${rate>=90?'var(--success)':rate>=75?'var(--warning)':'var(--danger)'};border-radius:99px"></div></div>
          </div>`
        }).join('')}
      </div>
    `
  }

  renderPage()
}

