import { okToDecide, canDecideFor, isOwnRequest } from '../../utils/ownRequest.js'
import { leaveOverlap, overlapText } from '../../utils/leaveOverlap.js'
import { ownOrTeam } from '../../utils/sellerView.js'
import { showToast, getState } from '../../core/store.js'
import { formatDate, timeAgo, todayBangkok } from '../../utils/format.js'
import { openModal, confirmDialog } from '../../utils/modal.js'
import { exportToExcel } from '../../utils/importExport.js'
import { listLive, listDocs, updateDocData, setDocData, seedDemoData } from '../../core/db.js'
import { companyScopeFilters, myEffectiveCompanyId } from '../../core/companyScope.js'
import { escHtml as __escA } from '../../utils/escape.js'
import { escHtml } from '../../utils/escape.js'
import { myName } from '../../utils/myName.js'
import { notifyTeam } from '../../utils/teamNotify.js'
import { loadLeaveWork, workOf, openLeaveWork } from '../../utils/leaveWorkUi.js'
import { leaveNotice } from '../../utils/leaveNotice.js'
import { LEAVE_TYPES, MAIN_TYPES, LAW_NOTE, LAW_MIN, DEFAULT_POLICY, leaveBalance, leaveDaysInYear, staffName, dmyTh, daysLabel, weeklyOffOf, weeklyOffLabel, WEEKDAYS_SHORT } from '../../utils/leavePolicy.js'
import { openLeaveRequestForm, loadLeavePolicy, resetLeavePolicy, findMe } from '../../utils/leaveForm.js'
import { isProgramOwner } from '../../core/hierarchy.js'

// (v1.0.339) เดิม DEMO_QUOTA ด้านบนหน้าเป็นตัวเลข hardcode ของพนักงานสมมติ ไม่เกี่ยวกับข้อมูลลาจริงเลย
// (ต่างจากแท็บ "สิทธิ์ลา" ที่คำนวณจากข้อมูลจริงอยู่แล้ว) และ dropdown "พนักงาน" ในฟอร์มยื่นลาเป็นชื่อปลอม
// 5 คนตายตัว (บัคเดียวกับที่แก้ใน OvertimeTracking.js) ทำให้ทุกคำขอลาที่บันทึกจริงผูกกับชื่อปลอมเสมอ แก้ให้
// dropdown ใช้พนักงานจริง และ Quota Summary รวมทั้งบริษัทคำนวณจากวันลาจริงที่อนุมัติแล้วปีนี้ เทียบกับสิทธิ์
// จริง (จำนวนพนักงานจริง × maxDays ต่อคนตามประเภทการลา)


// (v1.0.1849) ปุ่ม ✅/❌ เฉพาะคนที่กฎฐานข้อมูลให้อนุมัติได้ (HR/ผู้จัดการ/เจ้าของ/แอดมิน) และไม่ใช่ใบของตัวเอง
// เดิมพนักงานทุกคนเห็นปุ่ม กดแล้วขึ้น "บันทึกไม่สำเร็จ" · HR อนุมัติใบลาของตัวเองได้
const APPROVER_ROLES = ['hr', 'manager', 'owner', 'admin']
const canApprove = staffName => canDecideFor(APPROVER_ROLES, staffName)
const LEAVE_STATUS = {
  pending:  { label: '⏳ รอพิจารณา', badge: 'warning' },
  approved: { label: '✅ อนุมัติ', badge: 'success' },
  rejected: { label: '❌ ไม่อนุมัติ', badge: 'danger' },
  cancelled: { label: '🚫 ยกเลิกแล้ว', badge: 'secondary' },
}

function calcDays(from, to) {
  const d1 = new Date(from), d2 = new Date(to)
  return Math.max(1, Math.round((d2 - d1) / 86400000) + 1)
}

export default async function LeavePage(container) {
  const myGen = container.__routerGen
  seedDemoData()
  let leaves = []
  let mine = [], quotaStaff = [] // (v1.0.3322) ที่เห็นรายละเอียดได้: HR/ผู้จัดการทั้งร้าน คนอื่นเฉพาะตัวเองกับลูกทีม (ปฏิทินยังเห็นว่าใครหยุดวันไหน)
  let staffList = []
  let activeTab = 'requests' // requests | quota | calendar
  // (v1.0.2446) แท็บสิทธิ์ลา: นับเฉพาะปีที่เลือก (เดิมรวมทุกปี — ขึ้นปีใหม่แล้วสิทธิ์ไม่รีเซ็ต) · ปีตามเวลาไทย
  const curYear = +String(todayBangkok()).slice(0, 4) || new Date().getFullYear()
  let quotaYear = curYear
  let filterStatus = 'all'
  let loading = true
  let holidays = [], work = null // work = นัดของทุกคน โหลดหลังหน้าขึ้นแล้ว ไม่ให้หน้าช้า
  let policy = { ...DEFAULT_POLICY }

  async function loadData() {
    loading = true
    // (v1.0.3004) เดิมโหลดแค่ 200 ใบ — ยอดลาทั้งปีขาดเมื่อใบลาเยอะ
    try { leaves = await listLive('leave_requests', companyScopeFilters(), 'createdAt', 'desc', 1000) } catch (e) { leaves = [] }
    try {
      const docs = await listLive('staff', companyScopeFilters(), 'firstName', 'asc', 500)
      staffList = docs.filter(s => !s.deleted)
    } catch (e) { staffList = [] }
    mine = await ownOrTeam(leaves, 'staff').catch(() => [])
    quotaStaff = await ownOrTeam(staffList.map(s => ({ ...s, _n: staffName(s) })), '_n').catch(() => [])
    try { holidays = (await listDocs('holidays', [], 'date', 'asc', 500)).filter(h => !h.deleted) } catch { holidays = [] }
    policy = await loadLeavePolicy()
    loading = false
    if (container.__routerGen === myGen) renderPage()
    if (!work && mine.some(ahead)) loadLeaveWork().then(w => { work = w; if (container.__routerGen === myGen && activeTab === 'requests' && !document.querySelector('.modal-overlay')) renderPage() }).catch(() => {})
  }
  // ใบลาที่ยังมาไม่ถึงหรือกำลังลา
  const ahead = l => ['pending', 'approved'].includes(l.status) && String(l.to || l.from || '') >= todayBangkok()
  function workBtn(l) {
    if (!work || !ahead(l) || !(canApprove(l.staff) || l.byUid === getState('user')?.uid)) return ''
    const w = workOf(l, work, staffList), left = w.filter(x => !x.by).length
    return w.length ? `<div style="margin-top:6px"><button class="btn btn-xs btn-secondary lv-work" data-id="${l.id}">${left ? `📌 มีนัดช่วงลา ${left}` : `🤝 ฝากแล้ว ${w.length}`}</button></div>` : ''
  }

  // (v1.0.2997) ยอดลาของฉันปีนี้ (ใช้แล้ว/คงเหลือ ตามสิทธิ์กฎหมายแรงงาน) — ไม่เจอชื่อในรายชื่อพนักงาน = ไม่โชว์
  function myBalanceCards() {
    const me = findMe(staffList)
    if (!me) return ''
    const bal = leaveBalance({ name: staffName(me), leaves, year: curYear, policy, startDate: me.startDate || '' })
    return `<div style="font-size:0.78rem;color:var(--text-muted);margin:0 0 8px">วันลาของฉันปี ${curYear + 543} · ${escHtml(staffName(me))}</div>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:10px;margin-bottom:8px">
        ${MAIN_TYPES.map(t => balCard(t, bal[t])).join('')}
      </div>`
  }
  function balCard(t, b) {
    const lt = LEAVE_TYPES[t]
    const pct = b.total ? Math.min(100, Math.round(b.used / b.total * 100)) : (b.used ? 100 : 0)
    const sub = t === 'annual' && !b.total && b.eligibleOn ? `ได้สิทธิ์ ${dmyTh(b.eligibleOn)}` : `ใช้ ${b.used} จาก ${b.total} วัน${b.carry ? ` (ยกมา ${b.carry})` : ''}${b.pending ? ` · รอ ${b.pending}` : ''}`
    return `<div class="card" style="padding:12px">
      <div style="font-size:0.8rem;color:var(--text-muted);margin-bottom:4px;white-space:nowrap">${lt.label}</div>
      <div style="font-size:1.15rem;font-weight:700">เหลือ ${b.left ?? '-'} วัน</div>
      <div style="font-size:0.74rem;color:var(--text-muted);margin-bottom:6px">${sub}${b.over ? ` · <b style="color:var(--danger)">เกิน ${b.over}</b>` : ''}</div>
      <div style="background:var(--surface-3);border-radius:99px;height:6px;overflow:hidden">
        <div style="height:100%;width:${pct}%;background:var(--${pct>=80?'danger':pct>=50?'warning':'success'});border-radius:99px"></div>
      </div>
    </div>`
  }

  function renderPage() {
    if (loading) {
      container.innerHTML = `<div class="page-content"><div class="empty-state"><div class="empty-icon">⏳</div><div class="empty-title">กำลังโหลด...</div></div></div>`
      return
    }
    const pending = mine.filter(l => l.status === 'pending').length
    container.innerHTML = `
      <div class="page-content animate-slide fx-page">
        <section class="fx-hero fx-compact">
        <div class="page-header">
          <div>
            <div class="page-title">🏖 ลาพนักงาน</div>
            <div class="page-subtitle">บริหารการลาพนักงาน</div>
          </div>
          <div class="page-actions">
            ${pending > 0 ? `<span class="badge badge-warning">⏳ รออนุมัติ ${pending}</span>` : ''}
            ${clear().length > 1 ? `<button class="btn btn-success" id="lv-clear">✅ อนุมัติใบที่ไม่ติดอะไร (${clear().length})</button>` : ''}
            <button class="btn btn-secondary" id="lv-export">📥 ส่งออก</button>
            <button class="btn btn-primary" id="new-leave-btn">+ ยื่นลา</button>
          </div>
        </div>
        </section>

        ${myBalanceCards()}
        <div style="font-size:0.72rem;color:var(--text-muted);margin:0 0 16px">⚖️ ${escHtml(LAW_NOTE)}${isProgramOwner() ? ' · <button class="btn btn-ghost btn-xs" id="lv-policy">⚙ ตั้งสิทธิ์ลาบริษัท</button>' : ''}</div>

        <!-- Tabs -->
        <div style="display:flex;gap:4px;margin-bottom:12px">
          ${[['requests','📋 คำขอลา'],['quota','📊 สิทธิ์ลา'],['calendar','📅 ปฏิทิน']].map(([t,l]) =>
            `<button class="btn btn-sm ${activeTab===t?'btn-primary':'btn-secondary'} lv-tab" data-t="${t}">${l}</button>`
          ).join('')}
        </div>

        ${activeTab === 'requests' ? `
          <!-- Status filter -->
          <div style="display:flex;gap:6px;margin-bottom:12px">
            ${['all','pending','approved','rejected'].map(s => `
              <button class="btn btn-sm ${filterStatus===s?'btn-primary':'btn-secondary'} sf-btn" data-s="${s}">
                ${s==='all'?'ทั้งหมด':LEAVE_STATUS[s]?.label||s}
              </button>
            `).join('')}
          </div>
        ` : ''}

        <div id="lv-content">${renderTab()}</div>
      </div>
    `

    document.querySelectorAll('.lv-tab').forEach(b => b.addEventListener('click', () => { activeTab = b.dataset.t; renderPage() }))
    document.querySelectorAll('.lv-wk').forEach(b => b.addEventListener('click', () => openWeeklyOff(b.dataset.id)))
    document.querySelectorAll('.lv-qy').forEach(b => b.addEventListener('click', () => { quotaYear = +b.dataset.y; renderPage() }))
    document.querySelectorAll('.sf-btn').forEach(b => b.addEventListener('click', () => { filterStatus = b.dataset.s; renderPage() }))
    document.getElementById('new-leave-btn')?.addEventListener('click', () => openLeaveRequestForm({ staffList: staffList.filter(s => s.status !== 'inactive'), leaves, holidays, onSaved: () => loadData() }))
    document.getElementById('lv-policy')?.addEventListener('click', openPolicyForm)
    document.getElementById('lv-export')?.addEventListener('click', () => {
      exportToExcel(mine.map(l => ({ รหัส:l.id, พนักงาน:l.staff, ประเภท:LEAVE_TYPES[l.type]?.label, ฝ่าย:l.dept||'', จาก:l.from, ถึง:l.to, วัน:l.days, เหตุผล:l.reason, สถานะ:LEAVE_STATUS[l.status]?.label })), 'Leave_Report')
    })
    bindTableEvents()
  }

  function renderTab() {
    if (activeTab === 'requests') return renderRequests()
    if (activeTab === 'quota') return renderQuota()
    if (activeTab === 'calendar') return renderCalendar()
    return ''
  }

  function renderRequests() {
    const filtered = filterStatus === 'all' ? mine : mine.filter(l => l.status === filterStatus)
    if (!filtered.length) return `<div class="empty-state"><div class="empty-icon">🏖</div><div class="empty-title">ไม่มีคำขอลา</div></div>`
    return `
      <div class="card tbl-cards-wrap" style="padding:0;overflow:hidden">
        <div class="table-wrap"><table class="table tbl-cards">
          <thead><tr><th>พนักงาน</th><th>ประเภท</th><th>วันที่</th><th>จำนวน</th><th>เหตุผล</th><th>สถานะ</th><th></th></tr></thead>
          <tbody>
            ${filtered.map(l => {
              const tp = LEAVE_TYPES[l.type] || { badge: 'secondary', label: escHtml(l.type || '-') }
              const st = LEAVE_STATUS[l.status]
              return `<tr>
                <td style="font-weight:600">${escHtml(l.staff)}${l.via === 'line' ? ' <span title="ยื่นทาง LINE" style="font-size:0.66rem;font-weight:600;color:#06c755">📱LINE</span>' : ''}</td>
                <td><span class="badge badge-${tp?.badge}">${tp?.label ?? '-'}</span>${l.status === 'pending' && canApprove(l.staff) ? pendingBal(l) + pendingOverlap(l) : ''}${workBtn(l)}${certBtn(l)}</td>
                <td style="font-size:0.82rem" data-l="📅">${l.from ? formatDate(l.from) : '-'}${l.to && l.from !== l.to ? ` → ${formatDate(l.to)}` : ''}</td>
                <td class="text-center" style="font-weight:700">${Number(l.days) > 0 ? daysLabel(l) : (l.from && l.to ? calcDays(l.from, l.to) + ' วัน' : '-')}</td>
                <td style="font-size:0.82rem;color:var(--text-muted);max-width:150px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${l.reason ? escHtml(l.reason) : '<span class="tbl-empty">-</span>'}</td>
                <td><span class="badge badge-${st?.badge}">${st?.label ?? '-'}</span></td>
                <td>
                  ${l.status === 'pending' && canApprove(l.staff) ? `
                    <div style="display:flex;gap:4px">
                      <button class="btn btn-success btn-sm approve-btn" data-id="${l.id}">✅</button>
                      <button class="btn btn-ghost btn-sm reject-btn" data-id="${l.id}" style="color:var(--danger)">❌</button>
                    </div>
                  ` : l.approvedBy ? `<span style="font-size:0.75rem;color:var(--text-muted)">${escHtml(l.approvedBy)}</span>` : '<span class="tbl-empty">-</span>'}
                </td>
              </tr>`
            }).join('')}
          </tbody>
        </table></div>
      </div>
    `
  }

  // (v1.0.3369) ลาป่วย 3 วันทำงานขึ้นไป ร้านขอใบรับรองแพทย์ได้ (ม.32 พ.ร.บ. คุ้มครองแรงงาน) · จดแค่ว่าได้รับแล้ว ไม่เก็บรูปในใบลาเพราะทั้งร้านเปิดอ่านได้
  const certBtn = l => l.type === 'sick' && Number(l.days) >= 3 && ['pending', 'approved'].includes(l.status) && canApprove(l.staff)
    ? l.certOk ? '<div style="font-size:0.7rem;margin-top:4px;color:var(--success)">🏥 ได้ใบรับรองแพทย์แล้ว</div>' : `<div style="margin-top:6px"><button class="btn btn-xs btn-secondary lv-cert" data-id="${l.id}">🏥 ได้ใบรับรองแพทย์แล้ว</button></div>` : ''

  // (v1.0.3368) ใบที่กดรวดเดียวได้: วันลายังพอ ไม่ชนกับคนฝ่ายเดียวกัน และไม่มีนัดค้างช่วงลา · ที่เหลือต้องดูทีละใบ
  const clear = () => mine.filter(l => l.status === 'pending' && !isOwnRequest(l.staff) && canApprove(l.staff) && !pendingOverlap(l) && !/อนุมัติแล้วเกิน/.test(pendingBal(l)) && !/มีนัดช่วงลา/.test(workBtn(l)))

  // (v1.0.3071) ใบรออนุมัติ: คนฝ่ายเดียวกันที่ลาช่วงเดียวกันอยู่แล้ว
  function pendingOverlap(l) {
    const deptOf = x => x?.dept || staffList.find(s => staffName(s) === String(x?.staff || '').trim())?.dept || ''
    const t = overlapText(leaveOverlap(l, leaves, deptOf), deptOf(l))
    return t ? `<div style="font-size:0.7rem;margin-top:2px;color:var(--warning)">${escHtml(t)}</div>` : ''
  }

  // (v1.0.3048) ใบรออนุมัติ: สิทธิ์ที่เหลือของคนนั้น (ใช้แล้ว + รออนุมัติทั้งหมด) ให้ผู้อนุมัติเห็นก่อนกด ✅
  function pendingBal(l) {
    if (!LEAVE_TYPES[l.type] || l.type === 'unpaid') return ''
    const p = staffList.find(s => staffName(s) === String(l.staff || '').trim())
    const yy = Number(String(l.from || '').slice(0, 4)) || curYear
    const b = leaveBalance({ name: String(l.staff || '').trim(), leaves, year: yy, policy, startDate: p?.startDate || '' })[l.type]
    if (!b || b.total == null) return ''
    const over = Math.max(0, b.used + b.pending - b.total)
    return `<div style="font-size:0.7rem;margin-top:2px;color:var(--${over ? 'danger' : 'text-muted'})">ใช้แล้ว ${b.used} · เหลือ ${b.left}/${b.total}${over ? ` · อนุมัติแล้วเกิน ${over}` : ''}</div>`
  }

  // (v1.0.2997) สิทธิ์ลารายคน: ใช้แล้ว / คงเหลือ ของลาป่วย ลาพักร้อน ลากิจ (ตามกฎหมาย + อายุงาน) + ประเภทอื่นที่ใช้จริง
  function renderQuota() {
    const y = quotaYear
    const inYear = mine.filter(l => ['approved', 'pending'].includes(l.status) && !l.deleted && leaveDaysInYear(l, y) > 0)
    const people = [...quotaStaff.filter(s => s.status !== 'inactive').map(s => // (v1.0.3086) คนที่พ้นสภาพไม่ต้องมีสิทธิ์ลา
      ({ name: staffName(s), dept: s.dept || '', startDate: s.startDate || '', id: s.id, wk: weeklyOffLabel(weeklyOffOf(s)) }))]
    inYear.forEach(l => { const n = String(l.staff || '').trim(); if (n && !people.some(p => p.name === n)) people.push({ name: n, dept: l.dept || '', startDate: '' }) })
    const extra = Object.keys(LEAVE_TYPES).filter(t => !MAIN_TYPES.includes(t) && inYear.some(l => l.type === t && l.status === 'approved'))
    const chips = [curYear - 1, curYear].map(yy => `<button class="btn btn-sm ${yy === y ? 'btn-primary' : 'btn-secondary'} lv-qy" data-y="${yy}" aria-pressed="${yy === y}">ปี ${yy + 543}</button>`).join('')
    const head = `<div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;margin:0 0 8px">${chips}<span style="font-size:0.78rem;color:var(--text-muted)">ใช้แล้ว/สิทธิ์ · เหลือ — นับใบที่อนุมัติแล้ว ไม่นับวันหยุดของฝ่าย · ลาพักร้อนได้เมื่อทำงานครบ 1 ปี</span></div>`
    if (!people.length) return head + `<div class="empty-state"><div class="empty-icon">🏖</div><div class="empty-title">ยังไม่มีรายชื่อพนักงาน</div></div>`
    const cell = (t, b) => {
      if (t === 'annual' && !b.total && b.eligibleOn) return `<td class="text-center" style="font-size:0.78rem;color:var(--text-muted)">${b.used ? b.used + ' วัน · ' : ''}ได้สิทธิ์ ${dmyTh(b.eligibleOn)}</td>`
      const tone = b.over ? 'danger' : b.left <= 1 ? 'warning' : 'success'
      return `<td class="text-center" style="font-size:0.85rem;white-space:nowrap">${b.used}/${b.total}${b.carry ? `<span style="font-size:0.66rem;color:var(--text-muted)" title="ยกมาจากปีก่อน"> (+${b.carry})</span>` : ''} <span class="badge badge-${tone}" style="font-size:0.66rem">เหลือ ${b.left}</span>${b.pending ? `<div style="font-size:0.68rem;color:var(--text-muted)">รออนุมัติ ${b.pending}</div>` : ''}${b.over ? `<div style="font-size:0.68rem;color:var(--danger);font-weight:700">เกิน ${b.over}</div>` : ''}</td>`
    }
    return head + yearEndCard(people, y) + `
      <div class="card" style="padding:0;overflow:hidden">
        <div class="table-wrap"><table class="table">
          <thead><tr><th>พนักงาน</th>${MAIN_TYPES.map(t => `<th class="text-center">${LEAVE_TYPES[t].label}</th>`).join('')}${extra.map(t => `<th class="text-center">${LEAVE_TYPES[t].label}</th>`).join('')}</tr></thead>
          <tbody>
            ${people.map(p => {
              const bal = leaveBalance({ name: p.name, leaves, year: y, policy, startDate: p.startDate })
              return `<tr>
                <td style="font-weight:600">${escHtml(p.name)}<div style="font-size:0.7rem;color:var(--text-muted);font-weight:400">${p.dept ? escHtml(p.dept) + ' · ' : ''}${p.id ? `<button type="button" class="btn btn-ghost btn-xs lv-wk" data-id="${escHtml(p.id)}" title="วันหยุดประจำสัปดาห์ (ลาตรงวันนี้ไม่ถูกหักวันลา)">🛌 ${p.wk ? escHtml(p.wk) : 'ตั้งวันหยุด'}</button>` : ''}</div></td>
                ${MAIN_TYPES.map(t => cell(t, bal[t])).join('')}
                ${extra.map(t => `<td class="text-center" style="font-size:0.85rem">${bal[t].used}${bal[t].total != null ? '/' + bal[t].total : ''} วัน</td>`).join('')}
              </tr>`
            }).join('')}
          </tbody>
        </table></div>
      </div>
    `
  }

  // (v1.0.3004) ต.ค.–ธ.ค.: ใครยังเหลือพักร้อนปีนี้ — ม.30 นายจ้างต้องจัดให้หยุด ไม่ได้ใช้/ไม่ยก ต้องจ่ายเป็นเงิน
  function yearEndCard(people, y) {
    const m = +String(todayBangkok()).slice(5, 7)
    if (y !== curYear || m < 10) return ''
    const rows = people.map(p => ({ p, b: leaveBalance({ name: p.name, leaves, year: y, policy, startDate: p.startDate }).annual })).filter(x => x.b.total && x.b.left > 0)
    if (!rows.length) return ''
    const cm = policy.annualCarryMax || 0
    const daysLeft = Math.round((Date.parse(`${y}-12-31`) - Date.parse(String(todayBangkok()).slice(0, 10))) / 864e5)
    return `<div class="card" id="lv-yearend" style="padding:12px 14px;margin-bottom:10px;border:1px solid color-mix(in srgb,var(--warning) 45%,transparent)">
      <div style="font-weight:700;margin-bottom:4px">🏖 พักร้อนที่ยังเหลือ ${rows.length} คน · อีก ${Math.max(0, daysLeft)} วันสิ้นปี</div>
      <div style="font-size:0.75rem;color:var(--text-muted);margin-bottom:8px">${cm ? `ยกไปปีหน้าได้คนละไม่เกิน ${cm} วัน (ตั้งใน ⚙ สิทธิ์ลา)` : 'บริษัทยังไม่ได้ตั้งให้ยกวันพักร้อนไปปีหน้า (ตั้งได้ใน ⚙ สิทธิ์ลา)'} · ที่เหลือควรให้ใช้ก่อน 31/12 หรือจ่ายเป็นเงิน (พ.ร.บ.คุ้มครองแรงงาน ม.30)</div>
      <div style="display:flex;flex-direction:column;gap:4px">${rows.map(({ p, b }) => {
        const carry = Math.min(cm, b.left), rest = b.left - carry
        return `<div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:space-between;font-size:0.84rem;padding:4px 0;border-top:1px solid var(--border)"><span style="font-weight:600">${escHtml(p.name)}</span><span>เหลือ ${b.left} วัน${carry ? ` · ยกไป ${carry}` : ''}${rest ? ` · <b style="color:var(--warning)">ต้องใช้/จ่าย ${rest}</b>` : ''}</span></div>`
      }).join('')}</div>
    </div>`
  }

  // (v1.0.3001) ตั้งวันหยุดประจำสัปดาห์รายคนจากแท็บสิทธิ์ลาได้เลย (ไม่ต้องไปหน้าพนักงาน)
  function openWeeklyOff(id) {
    const s = staffList.find(x => x.id === id)
    if (!s) return
    const cur = weeklyOffOf(s)
    const { el, close } = openModal({
      title: `🛌 วันหยุดประจำสัปดาห์ · ${escHtml(staffName(s))}`, size: 'sm',
      body: `<div style="display:flex;gap:8px;flex-wrap:wrap">${WEEKDAYS_SHORT.map((d, i) => `<label style="display:flex;align-items:center;gap:4px;font-size:0.95rem;cursor:pointer;padding:6px 10px;border:1px solid var(--border);border-radius:var(--radius-sm)"><input type="checkbox" class="wk-d" value="${i}" ${cur.includes(i) ? 'checked' : ''} style="accent-color:var(--primary)"> ${d}</label>`).join('')}</div>
        <div style="font-size:0.74rem;color:var(--text-muted);margin-top:8px">ลาตรงวันหยุดประจำสัปดาห์ไม่ถูกหักวันลา · ใบลาที่ยื่นไปแล้วไม่เปลี่ยน</div>`,
      footer: '<button class="btn btn-secondary" id="wkc">ยกเลิก</button><button class="btn btn-primary" id="wks">💾 บันทึก</button>',
    })
    el.querySelector('#wkc').addEventListener('click', close)
    el.querySelector('#wks').addEventListener('click', async () => {
      const weeklyOff = [...el.querySelectorAll('.wk-d:checked')].map(c => Number(c.value))
      try { await updateDocData('staff', s.id, { weeklyOff }); s.weeklyOff = weeklyOff; showToast('✅ บันทึกวันหยุดประจำสัปดาห์แล้ว', 'success'); close(); renderPage() }
      catch { showToast('บันทึกไม่สำเร็จ (ต้องเป็น HR/ผู้จัดการ)', 'error') }
    })
  }

  // เจ้าของตั้งสิทธิ์ลาบริษัท (ให้มากกว่ากฎหมายได้ ต่ำกว่าขั้นต่ำไม่ได้)
  function openPolicyForm() {
    const rows = Object.keys(DEFAULT_POLICY)
    const { el, close } = openModal({
      title: '⚙ สิทธิ์ลาของบริษัท (วัน/ปี)', size: 'sm',
      body: `<div style="display:grid;gap:8px">
        ${rows.map(k => `<label style="display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:0.85rem">${LEAVE_TYPES[k].label}${LAW_MIN[k] ? ` <span style="font-size:0.7rem;color:var(--text-muted)">(กฎหมาย ≥ ${LAW_MIN[k]})</span>` : ' <span style="font-size:0.7rem;color:var(--text-muted)">(สวัสดิการบริษัท)</span>'}<input class="input" type="number" min="${LAW_MIN[k] || 0}" max="365" id="lp-${k}" value="${policy[k]}" style="width:80px"></label>`).join('')}
        <label style="display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:0.85rem;border-top:1px solid var(--border);padding-top:8px">🔁 ยกพักร้อนที่เหลือไปปีถัดไปได้ (วัน) <span style="font-size:0.7rem;color:var(--text-muted)">(0 = ไม่ยก)</span><input class="input" type="number" min="0" max="60" id="lp-carry" value="${policy.annualCarryMax || 0}" style="width:80px"></label>
        <div style="font-size:0.72rem;color:var(--text-muted)">${escHtml(LAW_NOTE)}</div>
      </div>`,
      footer: `<button class="btn btn-secondary" id="lpc">ยกเลิก</button><button class="btn btn-primary" id="lps">💾 บันทึก</button>`,
    })
    el.querySelector('#lpc').addEventListener('click', close)
    el.querySelector('#lps').addEventListener('click', async () => {
      const data = {}
      rows.forEach(k => { data[k] = Math.max(LAW_MIN[k] || 0, Math.round(Number(el.querySelector('#lp-' + k).value) || 0)) })
      data.annualCarryMax = Math.min(60, Math.max(0, Math.round(Number(el.querySelector('#lp-carry').value) || 0)))
      try { await setDocData('settings', 'leave_policy', data); resetLeavePolicy(); showToast('✅ บันทึกสิทธิ์ลาแล้ว', 'success'); close(); await loadData() }
      catch { showToast('บันทึกไม่สำเร็จ (เฉพาะเจ้าของโปรแกรม)', 'error') }
    })
  }

  function renderCalendar() {
    const now = new Date()
    const year = now.getFullYear()
    const month = now.getMonth()
    const firstDay = new Date(year, month, 1).getDay()
    const daysInMonth = new Date(year, month + 1, 0).getDate()
    const monthNames = ['มกราคม','กุมภาพันธ์','มีนาคม','เมษายน','พฤษภาคม','มิถุนายน','กรกฎาคม','สิงหาคม','กันยายน','ตุลาคม','พฤศจิกายน','ธันวาคม']
    const approvedLeaves = leaves.filter(l => l.status === 'approved')

    function getLeaveOnDay(d) {
      const dateStr = `${year}-${String(month+1).padStart(2,'0')}-${String(d).padStart(2,'0')}`
      return approvedLeaves.filter(l => l.from <= dateStr && l.to >= dateStr)
    }

    return `
      <div class="card" style="padding:20px">
        <div style="font-weight:700;text-align:center;margin-bottom:16px">${monthNames[month]} ${year + 543}</div>
        <div style="display:grid;grid-template-columns:repeat(7,1fr);gap:4px">
          ${['อา','จ','อ','พ','พฤ','ศ','ส'].map(d => `<div style="text-align:center;font-size:0.72rem;font-weight:700;color:var(--text-muted);padding:4px">${d}</div>`).join('')}
          ${Array.from({ length: firstDay }, () => '<div></div>').join('')}
          ${Array.from({ length: daysInMonth }, (_, i) => {
            const day = i + 1
            const leavers = getLeaveOnDay(day)
            const isToday = day === now.getDate()
            return `<div style="min-height:50px;border:1px solid var(--border);border-radius:4px;padding:3px;background:${isToday?'var(--primary-dim)':'var(--surface)'}">
              <div style="font-size:0.72rem;font-weight:${isToday?'700':'400'};color:${isToday?'var(--primary)':'var(--text-muted)'}">${day}</div>
              ${leavers.map(l => `<div style="font-size:0.6rem;background:var(--${LEAVE_TYPES[l.type]?.badge||'secondary'}-dim);border-radius:2px;padding:1px 3px;margin-top:2px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${escHtml(l.staff.split(' ')[0])}</div>`).join('')}
            </div>`
          }).join('')}
        </div>
      </div>
    `
  }

  function bindTableEvents() {
    document.querySelectorAll('.approve-btn').forEach(btn => {
      btn.addEventListener('click', async () => {
        const l = leaves.find(x => x.id === btn.dataset.id)
        if (!l || !await okToDecide(l.staff)) return
        try {
          await updateDocData('leave_requests', l.id, { status: 'approved', approvedBy: myName() })
          notifyTeam(leaveNotice({ ...l, status: 'approved', approvedBy: myName() })).catch(() => {})
          showToast(`✅ อนุมัติการลา ${l.staff}`, 'success')
          await loadData()
        } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
      })
    })
    document.querySelectorAll('.lv-cert').forEach(b => b.addEventListener('click', async () => {
      const l = leaves.find(x => x.id === b.dataset.id); if (!l) return
      try { await updateDocData('leave_requests', l.id, { certOk: true, certBy: myName(), certAt: todayBangkok() }) } catch { return showToast('บันทึกไม่สำเร็จ', 'error') }
      l.certOk = true; showToast('จดแล้วว่าได้ใบรับรองแพทย์', 'success'); renderPage()
    }))
    document.getElementById('lv-clear')?.addEventListener('click', async () => {
      const list = clear()
      if (!await confirmDialog({ title: `อนุมัติการลา ${list.length} ใบ`, message: list.map(l => `${escHtml(l.staff)} · ${LEAVE_TYPES[l.type]?.label || 'ลา'} ${formatDate(l.from)}${l.to && l.to !== l.from ? ` ถึง ${formatDate(l.to)}` : ''}`).join('<br>'), confirmText: 'อนุมัติทั้งหมด' })) return
      const by = myName(), done = await Promise.all(list.map(l => updateDocData('leave_requests', l.id, { status: 'approved', approvedBy: by }).then(() => { notifyTeam(leaveNotice({ ...l, status: 'approved', approvedBy: by })).catch(() => {}); return true }, () => false)))
      const ok = done.filter(Boolean).length
      showToast(ok === list.length ? `อนุมัติแล้ว ${ok} ใบ` : `อนุมัติได้ ${ok} จาก ${list.length} ใบ ที่เหลือลองกดใหม่`, ok === list.length ? 'success' : 'warning')
      await loadData()
    })
    document.querySelectorAll('.lv-work').forEach(b => b.addEventListener('click', () => { const l = leaves.find(x => x.id === b.dataset.id); if (l) openLeaveWork(l, { data: work, staffList, leaves, onSaved: renderPage }) }))
    document.querySelectorAll('.reject-btn').forEach(btn => {
      btn.addEventListener('click', async () => {
        if (!await confirmDialog({ title:'ไม่อนุมัติ', message:'ยืนยันไม่อนุมัติการลา?', confirmText:'ไม่อนุมัติ', danger:true })) return
        const l = leaves.find(x => x.id === btn.dataset.id)
        if (!l) return
        try {
          await updateDocData('leave_requests', l.id, { status: 'rejected' })
          notifyTeam(leaveNotice({ ...l, status: 'rejected' })).catch(() => {})
          showToast('ไม่อนุมัติการลา', 'warning')
          if (container.__routerGen !== myGen) return
          await loadData()
        } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
      })
    })
  }

  await loadData()
}
