import { addMonthsYmd } from '../../utils/nextService.js'
import { listLive, seedDemoData, updateDocData, readDoc } from '../../core/db.js'
import { payrollDue, payDueText } from '../../utils/payDue.js'
import { staffGaps } from '../../utils/staffGaps.js'
import { contractsDue, contractDueText } from '../../utils/contractDue.js'
import { staffDocsDue } from '../../utils/staffDocsDue.js'
import { staffDates, staffDateText } from '../../utils/staffDates.js'
import { leaveBalance, staffName, traditionalByDept, traditionalCount, TRADITIONAL_MIN } from '../../utils/leavePolicy.js'
import { loadLeavePolicy } from '../../utils/leaveForm.js'
import { ssoRegList } from '../../utils/ssoReg.js'
import { probationList } from '../../utils/probation.js'
import { showToast } from '../../core/store.js'
import { companyScopeFilters } from '../../core/companyScope.js'
import { navigate } from '../../core/router.js'
import { formatCurrency, todayBangkok, ymdBangkok } from '../../utils/format.js'
import { getState } from '../../core/store.js'
import { escHtml } from '../../utils/escape.js'

const SALARY_VIEW_ROLES = ['owner', 'admin', 'manager', 'hr']

const QUICK_LINKS = [
  { icon:'👥', label:'พนักงาน', sub:'ข้อมูลพนักงานทั้งหมด', path:'/hr/staff', color:'primary' },
  { icon:'🏖', label:'ลาพนักงาน', sub:'อนุมัติ & ประวัติ', path:'/hr/leave', color:'warning' },
  { icon:'🕐', label:'Attendance', sub:'เวลาเข้า-ออก', path:'/hr/attendance', color:'accent' },
  { icon:'💳', label:'Payroll', sub:'เงินเดือนและโบนัส', path:'/finance/payroll', color:'success' },
  { icon:'🎯', label:'KPI', sub:'เป้าหมายพนักงาน', path:'/hr/kpi', color:'primary' },
  { icon:'👔', label:'Recruitment', sub:'สมัครงาน & สัมภาษณ์', path:'/hr/recruitment', color:'accent' },
  { icon:'📊', label:'Performance', sub:'ประเมินผลงาน', path:'/hr/performance', color:'warning' },
  { icon:'⏱', label:'Overtime', sub:'OT พนักงาน', path:'/hr/overtime', color:'danger' },
  { icon:'💸', label:'Expense Claims', sub:'เบิกค่าใช้จ่าย', path:'/hr/expense', color:'success' },
  { icon:'🎓', label:'Training', sub:'หลักสูตรและอบรม', path:'/training', color:'primary' },
  { icon:'📆', label:'Shift & Schedule', sub:'ตารางกะ', path:'/hr/shift', color:'accent' },
  { icon:'🏢', label:'Org Chart', sub:'โครงสร้างองค์กร', path:'/hr/orgchart', color:'primary' },
  { icon:'📝', label:'Performance Review', sub:'รีวิวประจำปี', path:'/hr/performance-review', color:'warning' },
  { icon:'🎉', label:'Onboarding', sub:'พนักงานใหม่', path:'/hr/onboarding', color:'success' },
  { icon:'💼', label:'Salary Scale', sub:'โครงสร้างเงินเดือน', path:'/hr/salary-scale', color:'accent' },
  { icon:'🧩', label:'Skill Matrix', sub:'ทักษะพนักงาน', path:'/hr/skills', color:'primary' },
]

export default async function HrDashboard(container) {
  const myGen = container.__routerGen
  seedDemoData()

  container.innerHTML = `
    <div class="page-content animate-slide fx-page">
      <section class="fx-hero fx-compact">
      <div class="page-header">
        <div>
          <div class="page-title">👤 ภาพรวมพนักงาน (HR)</div>
          <div class="page-subtitle">บริหารทรัพยากรบุคคล</div>
        </div>
        <div class="page-actions">
          <button class="btn btn-primary btn-sm" data-nav="/hr/recruitment">+ รับสมัครงาน</button>
        </div>
      </div>
      </section>

      <!-- KPI skeleton -->
      <div class="kpi-grid" id="hr-kpis" style="margin-bottom:20px">
        ${[...Array(4)].map(() => `<div class="skeleton" style="height:88px;border-radius:var(--radius-lg)"></div>`).join('')}
      </div>

      <!-- (v1.0.3068) ถาม LAMI เรื่อง HR ในแตะเดียว -->
      <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin:-8px 0 14px">
        <span style="font-size:0.75rem;color:var(--text-muted)">💬 ถาม LAMI:</span>
        ${['งาน HR ที่ต้องทำ', 'ใครลาวันนี้', 'ใครยังเหลือพักร้อน', 'ใครใกล้ครบทดลองงาน', 'ใครต้องแจ้งประกันสังคม', 'ใครลาออกเดือนนี้', 'ใครค้างเงินกู้', 'ใครโดนใบเตือนบ้าง', 'ใครใกล้ครบปีทำงาน', 'พนักงานวันเกิดเดือนนี้'].map(q => `<button type="button" class="btn btn-xs btn-secondary hr-ask" data-q="${escHtml(q)}">${escHtml(q)}</button>`).join('')}
      </div>

      <!-- Alerts -->
      <div id="hr-sso"></div>
      <div id="hr-alerts" style="display:flex;flex-direction:column;gap:7px;margin-bottom:20px">
        ${[...Array(2)].map(() => `<div class="skeleton" style="height:36px;border-radius:var(--radius-sm)"></div>`).join('')}
      </div>

      <!-- Quick links -->
      <div style="font-size:0.75rem;font-weight:700;color:var(--text-muted);margin-bottom:10px;text-transform:uppercase;letter-spacing:0.05em">เมนูหลัก HR</div>
      <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(165px,1fr));gap:12px">
        ${QUICK_LINKS.map(q => `
          <div class="card card-lift" data-nav="${q.path}" style="padding:15px 16px;cursor:pointer;border-top:3px solid var(--${q.color})">
            <div style="font-size:1.6rem;margin-bottom:6px">${q.icon}</div>
            <div style="font-weight:700;font-size:0.86rem">${q.label}</div>
            <div style="font-size:0.71rem;color:var(--text-muted)">${q.sub}</div>
          </div>
        `).join('')}
      </div>
    </div>
  `

  container.addEventListener('click', e => {
    const nav = e.target.closest('[data-nav]')
    if (nav) navigate(nav.dataset.nav)
    const q = e.target.closest('.hr-ask')
    if (q) import('../../utils/lamiPanel.js').then(m => { m.closeLamiPanel(); m.openLamiPanel({ navigate })?.ask(q.dataset.q) }).catch(() => {})
  })

  if (container.__routerGen !== myGen) return

  let staff = [], leaves = [], payrollRecs = [], offboard = [], payCfg = null, gapInfo = null, staffDocs = [], piiMap = {}
  const thisMonth = todayBangkok().slice(0, 7)
  const lastMonth = (([y, m]) => m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`)(thisMonth.split('-').map(Number))
  try {
    // (v1.0.3041) โหลดพร้อมกันทั้งหมด (เดิมรอทีละอย่าง)
    let pii = null
    ;[staff, leaves, payrollRecs, payCfg, staffDocs, pii, offboard] = await Promise.all([
      listLive('staff', companyScopeFilters(), 'startDate', 'asc', 500).catch(() => []),
      listLive('leave_requests', companyScopeFilters(), 'createdAt', 'desc', 200).catch(() => []),
      listLive('payroll_records', [['month', 'in', [lastMonth, thisMonth]]], 'createdAt', 'asc', 1000).catch(() => []),
      readDoc('settings', 'payroll').catch(() => null),
      listLive('staff_documents', companyScopeFilters(), 'uploaded', 'desc', 300).catch(() => []),
      listLive('staff_pii', companyScopeFilters(), 'updatedAt', 'desc', 500).catch(() => null), // null = ไม่มีสิทธิ์อ่าน
      listLive('offboarding_staff', companyScopeFilters(), 'lastDay', 'desc', 200).catch(() => []),
    ])
    if (pii) {
      const pm = piiMap = Object.fromEntries(pii.map(d => [d.id, d]))
      gapInfo = staffGaps(staff.filter(x => !x.deleted).map(x => ({ ...x, nationalId: pm[x.id]?.nationalId, bankAccount: pm[x.id]?.bankAccount })), true)
    } else gapInfo = staffGaps(staff.filter(x => !x.deleted), false)
    // softDelete() ไม่ลบเอกสารจริง แค่ตั้ง deleted:true — กรองออกกันพนักงานที่ลบไปแล้วปนในสถิติ HR
    staff = staff.filter(x => !x.deleted)
  } catch {}

  if (container.__routerGen !== myGen) return

  // (v1.0.340) เดิม DEMO_ALERTS 3 ข้อความปลอมตายตัว (มีชื่อพนักงานสมมติปนอยู่ด้วย) ไม่เคยตรวจข้อมูลจริงเลย
  // แก้ให้ตรวจจริงจากข้อมูลที่โหลดมาแล้ว/เพิ่มโหลด leave_requests, payroll_records จริง — วิธีเดียวกับ
  // renderAlerts() ใน CrmDashboard.js
  const alertsEl = document.getElementById('hr-alerts')
  if (alertsEl) {
    const pendingLeaves = leaves.filter(l => l.status === 'pending')
    const now = new Date()
    const in7Days = new Date(); in7Days.setDate(in7Days.getDate() + 7)
    const endingProbation = staff.filter(s => {
      if (s.status !== 'probation' || !s.startDate) return false
      const endDate = new Date(addMonthsYmd(ymdBangkok(s.startDate), 3))
      return endDate >= now && endDate <= in7Days
    })
    const activeStaffCount = staff.filter(s => s.status !== 'inactive').length
    const activeIds = new Set(staff.filter(s => s.status !== 'inactive').map(s => s.id))
    const paidThisMonth = new Set(payrollRecs.filter(r => r.status === 'paid' && r.month === thisMonth && activeIds.has(r.staffId)).map(r => r.staffId)).size // (v1.0.3008) นับคนไม่ซ้ำ เฉพาะพนักงานที่ยังทำงาน
    const alerts = []
    if (pendingLeaves.length) {
      const names = escHtml(pendingLeaves.slice(0, 3).map(l => l.staff).join(', '))
      alerts.push({ type: 'warning', icon: '⚠️', nav: '/hr/leave', msg: `รออนุมัติใบลา ${pendingLeaves.length} ใบ — ${names}${pendingLeaves.length > 3 ? ` และอีก ${pendingLeaves.length - 3} คน` : ''}` })
    }
    if (endingProbation.length) alerts.push({ type: 'primary', icon: 'ℹ️', nav: '/hr/staff', msg: `พนักงานทดลองงาน ${endingProbation.length} คน ครบ 3 เดือนภายใน 7 วันนี้` })
    // (v1.0.3015) ทดลองงานใกล้ครบ 120 วัน (เลิกจ้างหลังจากนี้ต้องจ่ายค่าชดเชย 30 วัน + ต้องบอกล่วงหน้า 1 รอบจ่าย)
    const dmy = d => `${d.slice(8, 10)}/${d.slice(5, 7)}/${+d.slice(0, 4) + 543}`
    probationList(staff, todayBangkok()).forEach(x => alerts.push(x.passed120
      ? { type: 'warning', icon: '⏳', nav: '/hr/staff', msg: `${escHtml(x.name)} ทำงานครบ 120 วันแล้ว (${dmy(x.day120)}) แต่ยังเป็น "ทดลองงาน" — บรรจุ/อัปเดตสถานะ · ถ้าเลิกจ้างตอนนี้ต้องจ่ายค่าชดเชย 30 วัน` }
      : { type: x.leftDecide < 0 ? 'danger' : 'warning', icon: '⏳', nav: '/hr/staff', msg: `${escHtml(x.name)} ทดลองงานครบ 120 วัน ${dmy(x.day120)} (อีก ${x.left120} วัน) — ${x.leftDecide < 0 ? 'เลยเวลาบอกล่วงหน้า 1 รอบจ่ายแล้ว' : `ควรตัดสินใจภายใน ${dmy(x.decideBy)}`} · ไม่ผ่านต้องแจ้งก่อนครบ 120 วัน ไม่งั้นต้องจ่ายค่าชดเชย` }))
    // (v1.0.3025) ใกล้/เลยวันจ่ายเงินเดือน แต่ยังไม่กดจ่ายครบ
    const due = payrollDue({ staff, records: payrollRecs, today: todayBangkok(), payDay: payCfg?.payDay || 'last' })
    if (due) alerts.unshift({ type: due.daysLeft < 0 ? 'danger' : 'warning', icon: '💰', nav: '/finance/payroll', msg: escHtml(payDueText(due).replace(/^💰 /, '')) + (due.unpaid.length <= 4 ? ` — ${escHtml(due.unpaid.join(', '))}` : '') })
    // (v1.0.3035) เอกสารพนักงานหมดอายุ/ใกล้หมด (30 วัน) — ใบอนุญาตทำงาน ใบขับขี่ สัญญา ฯลฯ
    { const r = staffDocsDue(staffDocs, staff, todayBangkok(), 30)
      if (r.expired.length || r.soon.length) alerts.push({ type: r.expired.length ? 'danger' : 'warning', icon: '📁', nav: '/hr/documents', msg: `เอกสารพนักงาน${r.expired.length ? ` หมดอายุแล้ว ${r.expired.length} ฉบับ` : ''}${r.expired.length && r.soon.length ? ' ·' : ''}${r.soon.length ? ` ใกล้หมดใน 30 วัน ${r.soon.length} ฉบับ` : ''} — ${escHtml(r.labels.slice(0, 3).join(', '))}` }) }
    // (v1.0.3027) ข้อมูลพนักงานไม่ครบ (staff_pii อ่านได้เฉพาะ HR/การเงิน/ผู้จัดการ — อ่านไม่ได้ = ตรวจแค่วันเริ่มงาน)
    if (gapInfo?.list.length) alerts.push({ type: 'warning', icon: '🪪', nav: '/hr/staff', msg: `ข้อมูลพนักงานไม่ครบ ${gapInfo.list.length} คน — ${Object.entries(gapInfo.counts).map(([k, n]) => `ไม่มี${k} ${n}`).join(' · ')} (ใช้ยื่นภาษี/ประกันสังคม/โอนเงินเดือน) · กรอกทีเดียวทุกคนได้ที่ 📥 กรอกจาก Excel ในหน้าพนักงาน` })
    // (v1.0.3039) ธันวาคม: ใครยังเหลือพักร้อนปีนี้ (ใช้ก่อน 31/12 หรือยกไปตามนโยบาย)
    if (todayBangkok().slice(5, 7) === '12') {
      try {
        const policy = await loadLeavePolicy(), y = +todayBangkok().slice(0, 4)
        const left = staff.filter(x => x.status !== 'inactive').map(x => ({ n: staffName(x), b: leaveBalance({ name: staffName(x), leaves, year: y, policy, startDate: x.startDate || '' }).annual })).filter(r => r.n && r.b.total && r.b.left > 0)
        if (left.length) alerts.push({ type: 'primary', icon: '🏖', nav: '/hr/leave', msg: `พักร้อนปี ${y + 543} ยังเหลือ ${left.length} คน รวม ${left.reduce((a, r) => a + r.b.left, 0)} วัน — ${escHtml(left.slice(0, 3).map(r => `${r.n} ${r.b.left}`).join(', '))}${left.length > 3 ? ' …' : ''} · ใช้ก่อน 31/12${Number(policy?.annualCarryMax) ? ` หรือยกไปได้คนละ ${policy.annualCarryMax} วัน` : ''}` })
      } catch {}
    }
    // (v1.0.3070) พ.ย.–ธ.ค.: วันหยุดตามประเพณีปีหน้ายังไม่ครบ 13 วัน (ม.29 ต้องประกาศให้ลูกจ้างรู้ล่วงหน้า)
    if (+todayBangkok().slice(5, 7) >= 11) {
      try {
        const ny = +todayBangkok().slice(0, 4) + 1
        const hols = (await listLive('holidays', [], 'date', 'asc', 500).catch(() => [])).filter(h => !h.deleted)
        const depts = [...new Set(staff.filter(x => x.status !== 'inactive').map(x => String(x.dept || '').trim()).filter(Boolean))]
        const rows = depts.length ? traditionalByDept(hols, ny, depts) : [{ dept: 'ทุกฝ่าย', n: traditionalCount(hols, ny, '') }]
        const short = rows.filter(r => r.n < TRADITIONAL_MIN)
        if (short.length) alerts.push({ type: 'warning', icon: '📅', nav: '/settings/holidays', msg: `วันหยุดตามประเพณีปี ${ny + 543} ยังไม่ครบ ${TRADITIONAL_MIN} วัน — ${escHtml(short.slice(0, 4).map(r => `${r.dept} ${r.n} วัน`).join(', '))}${short.length > 4 ? ` และอีก ${short.length - 4} ฝ่าย` : ''} · ควรประกาศให้พนักงานรู้ก่อนขึ้นปีใหม่` })
      } catch {}
    }
    // (v1.0.3084) สัญญาจ้างมีกำหนดเวลาใกล้หมด (30 วัน) / หมดแล้วแต่ยังทำงาน
    contractsDue(staff, todayBangkok(), 30).slice(0, 4).forEach(x => alerts.push({ type: x.left < 0 ? 'danger' : 'warning', icon: '📝', nav: '/hr/staff', msg: escHtml(contractDueText(x)) }))
    // (v1.0.3037) วันเกิด/ครบรอบทำงาน 7 วันข้างหน้า (วันเกิดเห็นเฉพาะคนที่มีสิทธิ์ดู PII)
    staffDates(staff.map(x => ({ ...x, birthDate: piiMap[x.id]?.birthDate })), todayBangkok(), 7).slice(0, 4).forEach(x => alerts.push({ type: 'primary', icon: '', nav: '/hr/staff', msg: escHtml(staffDateText(x)) }))
    if (activeStaffCount > 0 && paidThisMonth >= activeStaffCount) alerts.push({ type: 'success', icon: '✅', nav: '/finance/payroll', msg: 'จ่ายเงินเดือนเดือนนี้เสร็จแล้ว' })
    alertsEl.innerHTML = alerts.length
      ? alerts.map(a => `<div data-nav="${a.nav}" style="padding:9px 13px;background:var(--surface-2);--tone:var(--${a.type});border-radius:var(--radius-sm);font-size:0.8rem;cursor:pointer">${a.icon} ${a.msg}</div>`).join('')
      : `<div style="padding:9px 13px;background:var(--surface-2);--tone:var(--success);border-radius:var(--radius-sm);font-size:0.8rem">✅ ไม่มีเรื่องด่วนตอนนี้</div>`
  }

  // (v1.0.3011) แจ้งเข้า (สปส.1-03 ภายใน 30 วัน) / แจ้งออก (สปส.6-09 ภายในวันที่ 15 เดือนถัดไป) ที่ยังไม่ได้ทำ
  const ssoEl = document.getElementById('hr-sso')
  const paintSso = () => {
    if (!ssoEl) return
    const list = ssoRegList({ staff, offboard, today: todayBangkok() })
    if (!list.length) { ssoEl.innerHTML = ''; return }
    const dmy = d => `${d.slice(8, 10)}/${d.slice(5, 7)}/${+d.slice(0, 4) + 543}`
    ssoEl.innerHTML = `<div class="card" style="padding:12px 14px;margin-bottom:12px;border:1px solid color-mix(in srgb,var(--warning) 45%,transparent)">
      <div style="font-weight:700;margin-bottom:2px">🛡 แจ้งประกันสังคม ${list.length} คน</div>
      <div style="font-size:0.74rem;color:var(--text-muted);margin-bottom:6px">คนเข้าใหม่ยื่น สปส.1-03 ภายใน 30 วันนับจากวันเริ่มงาน · คนออกยื่น สปส.6-09 ภายในวันที่ 15 ของเดือนถัดไป (e-service ประกันสังคม) · แจ้งช้ามีโทษปรับ</div>
      ${list.map(x => `<div style="display:flex;gap:8px;align-items:center;justify-content:space-between;flex-wrap:wrap;padding:6px 0;border-top:1px solid var(--border);font-size:0.84rem">
        <span><span class="badge badge-${x.kind === 'in' ? 'primary' : 'secondary'}" style="font-size:0.66rem">${x.kind === 'in' ? 'แจ้งเข้า' : 'แจ้งออก'}</span> <b>${escHtml(x.name)}</b> <span style="color:var(--text-muted);font-size:0.75rem">${x.kind === 'in' ? 'เริ่มงาน' : 'วันสุดท้าย'} ${dmy(x.date)}</span></span>
        <span style="display:flex;gap:6px;align-items:center"><span style="font-size:0.78rem;font-weight:700;color:var(--${x.daysLeft < 0 ? 'danger' : x.daysLeft <= 3 ? 'warning' : 'text-muted'})">${x.daysLeft < 0 ? `เลย ${-x.daysLeft} วัน` : x.daysLeft === 0 ? 'วันนี้' : `ภายใน ${dmy(x.due)}`}</span><button class="btn btn-success btn-xs hr-sso-done" data-k="${x.kind}" data-id="${escHtml(x.id)}">✓ แจ้งแล้ว</button></span>
      </div>`).join('')}
    </div>`
    ssoEl.querySelectorAll('.hr-sso-done').forEach(b => b.addEventListener('click', async () => {
      b.disabled = true
      const col = b.dataset.k === 'in' ? 'staff' : 'offboarding_staff'
      const field = b.dataset.k === 'in' ? 'ssoInAt' : 'ssoOutAt'
      try {
        await updateDocData(col, b.dataset.id, { [field]: todayBangkok() })
        const arr = b.dataset.k === 'in' ? staff : offboard
        const it = arr.find(x => x.id === b.dataset.id); if (it) it[field] = todayBangkok()
        showToast('✅ บันทึกว่าแจ้งประกันสังคมแล้ว', 'success'); paintSso()
      } catch { b.disabled = false; showToast('บันทึกไม่สำเร็จ (ต้องเป็น HR)', 'error') }
    }))
  }
  paintSso()

  // (v1.0.3008) พนักงานที่นำเข้า/สร้างก่อนมีช่องสถานะ (ไม่มี status) นับเป็นพนักงานประจำ — เดิมนับเป็น 0
  const active = staff.filter(s => !s.status || s.status === 'active').length
  const probation = staff.filter(s => s.status === 'probation').length
  const depts = new Set(staff.map(s => s.dept).filter(Boolean)).size
  // เดิมแสดงยอดเงินเดือนรวมให้ทุกคนเห็นไม่ว่าตำแหน่งอะไร — จำกัดเฉพาะผู้บริหาร/ผู้จัดการ/HR เหมือนหน้า
  // Staff/Payroll ที่แก้ไปแล้ว
  const myRole = getState('role') || getState('user')?.role || 'staff'
  // (v1.0.520) extraGrants — ผู้ได้สิทธิ์เสริม 'hr' ต้องเห็นเงินเดือนได้ด้วย (isHR() รับรู้ extraGrants แล้ว)
  const canViewSalary = SALARY_VIEW_ROLES.includes(myRole) || (getState('user')?.extraGrants || []).includes('hr')
  let salaryCard = ''
  if (canViewSalary) {
    // เงินเดือนย้ายไปเก็บที่ staff_salaries แยกต่างหากแล้ว (v1.0.303) — เอกสารเก่าที่ยังไม่ได้ย้ายข้อมูลออก
    // จะ fallback ไปใช้ค่าเดิมที่ฝังใน staff doc ต่อไป
    let salaryMap = {}
    try { salaryMap = Object.fromEntries((await listLive('staff_salaries', [], 'updatedAt', 'desc', 500)).map(d => [d.id, d.salary])) } catch {}
    const salaryTotal = staff.filter(s => s.status !== 'inactive').reduce((t, s) => t + (salaryMap[s.id] != null ? salaryMap[s.id] : (s.salary || 0)), 0)
    salaryCard = kCard('💰', 'เงินเดือนรวม', formatCurrency(salaryTotal), 'accent', '/finance/payroll')
  }

  const kpiEl = document.getElementById('hr-kpis')
  if (kpiEl) kpiEl.innerHTML = `
    ${kCard('✅', 'พนักงานประจำ', `${active} คน`, 'success', '/hr/staff')}
    ${kCard('⏳', 'ทดลองงาน', `${probation} คน`, 'warning', '/hr/staff')}
    ${salaryCard}
    ${kCard('🏢', 'จำนวนแผนก', `${depts || '—'} แผนก`, 'primary', '/hr/orgchart')}
  `
}

function kCard(icon, label, value, color, nav) {
  return `
    <div class="card card-lift" data-nav="${nav}" style="padding:16px 18px;cursor:pointer;--tone:var(--${color})">
      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:6px">
        <span style="font-size:1.3rem">${icon}</span>
        <span style="font-size:${value.length > 10 ? '0.85rem' : '1.4rem'};font-weight:800;color:var(--${color})">${value}</span>
      </div>
      <div style="font-size:0.78rem;color:var(--text-muted)">${label}</div>
    </div>
  `
}
