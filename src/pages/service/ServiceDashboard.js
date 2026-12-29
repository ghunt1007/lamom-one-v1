import { closedIn, serviceRevenue } from '../../utils/serviceRev.js'
import { rightStats } from '../../utils/serviceRights.js'
import { serviceKpi, trend } from '../../utils/serviceKpi.js'
import { listDocs, seedDemoData } from '../../core/db.js'
import { navigate } from '../../core/router.js'
import { formatCurrency, todayBangkok } from '../../utils/format.js'
import { companyScopeFilters } from '../../core/companyScope.js'
import { escHtml } from '../../utils/escape.js'
import { carOf } from '../../utils/carLabel.js'

const QUICK_LINKS = [
  { icon:'🗂️', label:'ใบงานซ่อม', sub:'เปิดงานและตามงานทุกคัน', path:'/service/jobs', color:'primary' },
  { icon:'🔩', label:'คลังอะไหล่', sub:'สต็อกและสั่งซื้อ', path:'/service/parts', color:'accent' },
  { icon:'📅', label:'นัดหมาย', sub:'ลูกค้านัดเข้าศูนย์', path:'/service/appointment', color:'success' },
  { icon:'📦', label:'สั่งซื้ออะไหล่', sub:'ใบสั่งซื้อและรับของ', path:'/service/parts-order', color:'warning' },
  { icon:'🛡', label:'การรับประกัน', sub:'ปีรับประกันและงานเคลม', path:'/service/warranty', color:'primary' },
  { icon:'🕒', label:'ประวัติซ่อม', sub:'ดูย้อนหลังรายคัน', path:'/service/history', color:'accent' },
  { icon:'⚡', label:'ตรวจรถไฟฟ้า', sub:'ผลตรวจระบบไฟฟ้า', path:'/service/ev-diagnostic', color:'success' },
  { icon:'👨‍🔧', label:'ตารางช่าง', sub:'ใครเข้างานวันไหน', path:'/service/technicians', color:'warning' },
  { icon:'🅿️', label:'ช่องซ่อม', sub:'ว่างหรือใช้อยู่', path:'/service/bay', color:'danger' },
  { icon:'📋', label:'เรียกคืนรถ', sub:'ประกาศจากผู้ผลิต', path:'/service/recall', color:'primary' },
  { icon:'💰', label:'ใบประเมินราคา', sub:'เสนอราคางานซ่อม', path:'/service/estimate', color:'accent' },
  { icon:'🎯', label:'KPI ช่าง', sub:'ผลงานช่างรายคน', path:'/service/tech-kpi', color:'success' },
  { icon:'🚗', label:'รถรับรอง', sub:'รถให้ลูกค้ายืม', path:'/service/loaner', color:'warning' },
  { icon:'🚿', label:'คิวล้างรถ', sub:'คิววันนี้', path:'/service/wash', color:'primary' },
  { icon:'🔔', label:'เตือนเช็กระยะ', sub:'คันที่ใกล้ครบกำหนด', path:'/service/reminders', color:'accent' },
  { icon:'🔋', label:'แบตเตอรี่รถไฟฟ้า', sub:'ตรวจสุขภาพแบต', path:'/service/ev-battery', color:'success' },
]

const STATUS_COLORS = {
  waiting: 'primary', checkin: 'accent', diagnosing: 'primary',
  inprogress: 'warning', waiting_parts: 'danger', qc: 'success',
  done: 'success', delivered: 'primary',
}

export default async function ServiceDashboard(container) {
  const myGen = container.__routerGen
  seedDemoData()

  container.innerHTML = `
    <div class="page-content animate-slide fx-page">
      <section class="fx-hero fx-compact">
      <div class="page-header">
        <div>
          <div class="page-title">🔧 ภาพรวมงานบริการ</div>
          <div class="page-subtitle">ภาพรวมงานซ่อม อะไหล่ และนัดหมาย</div>
        </div>
        <div class="page-actions">
          <button class="btn btn-primary btn-sm" data-nav="/service/jobs">+ เปิด Job Card</button>
        </div>
      </div>
      </section>

      <!-- KPI skeleton -->
      <div class="kpi-grid" id="svc-kpis" style="margin-bottom:20px">
        ${[...Array(4)].map(() => `<div class="skeleton" style="height:88px;border-radius:var(--radius-lg)"></div>`).join('')}
      </div>

      <div id="svc-kpi2"></div>

      <!-- Alerts -->
      <div id="svc-alerts" style="display:flex;flex-direction:column;gap:7px;margin-bottom:20px">
        ${[...Array(2)].map(() => `<div class="skeleton" style="height:36px;border-radius:var(--radius-sm)"></div>`).join('')}
      </div>

      <!-- Quick links -->
      <div style="font-size:0.75rem;font-weight:700;color:var(--text-muted);margin-bottom:10px;text-transform:uppercase;letter-spacing:0.05em">เมนูหลัก Service</div>
      <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(165px,1fr));gap:12px;margin-bottom:24px">
        ${QUICK_LINKS.map(q => `
          <div class="card card-lift" data-nav="${q.path}" style="padding:15px 16px;cursor:pointer;border-top:3px solid var(--${q.color})">
            <div style="font-size:1.6rem;margin-bottom:6px">${q.icon}</div>
            <div style="font-weight:700;font-size:0.86rem">${q.label}</div>
            <div style="font-size:0.71rem;color:var(--text-muted)">${q.sub}</div>
          </div>
        `).join('')}
      </div>

      <!-- Active jobs -->
      <div class="card">
        <div style="padding:12px 16px;border-bottom:1px solid var(--border);display:flex;justify-content:space-between;align-items:center">
          <div style="font-weight:600;font-size:0.88rem">🔧 งานที่กำลังซ่อม</div>
          <button class="btn btn-ghost btn-sm" data-nav="/service/jobs">ดูทั้งหมด →</button>
        </div>
        <div id="svc-active-jobs" style="padding:10px 16px">
          ${[...Array(3)].map(() => `<div class="skeleton" style="height:32px;border-radius:4px;margin-bottom:6px"></div>`).join('')}
        </div>
      </div>
    </div>
  `

  container.addEventListener('click', e => {
    const nav = e.target.closest('[data-nav]')
    if (nav) navigate(nav.dataset.nav)
  })

  if (container.__routerGen !== myGen) return

  let jobs = [], parts = [], appts = [], est = null, rights = []
  try {
    ;[jobs, parts, appts, est, rights] = await Promise.all([
      listDocs('job_cards', companyScopeFilters(), 'createdAt', 'desc', 2000).catch(() => []),
      listDocs('parts', companyScopeFilters(), 'name', 'asc', 1000).catch(() => []),
      listDocs('service_appointments', companyScopeFilters(), 'date', 'desc', 300).catch(() => []),
      listDocs('repair_estimates', [], 'createdAt', 'desc', 1000).catch(() => null),
      listDocs('service_rights', [], 'createdAt', 'desc', 2000).catch(() => []),
    ])
    // softDelete() ไม่ลบเอกสารจริง แค่ตั้ง deleted:true — กรองออกกันงานซ่อมที่ลบไปแล้วปนในสถิติ
    jobs = jobs.filter(x => !x.deleted)
  } catch {}

  if (container.__routerGen !== myGen) return

  const active = jobs.filter(j => !['done', 'delivered'].includes(j.status))
  const done = closedIn(jobs, todayBangkok().slice(0, 7)) // (v1.0.3282) เดิมรวมทุกงานตั้งแต่เริ่มใช้ โดยไม่บอกช่วงเวลา
  const revenue = serviceRevenue(done)
  // เดิม "lowParts || 3" — ถ้าอะไหล่ใกล้หมดจริง 0 รายการ (ค่าจริงคือ 0 ซึ่งเป็นค่า falsy) จะโชว์เลข 3
  // ปลอมแทนทันที ทำให้เข้าใจผิดว่ามีปัญหาทั้งที่ไม่มี แก้ให้ใช้ค่าจริงตรงๆ
  const lowParts = parts.filter(p => (p.qty || 0) <= (p.minQty || 0)).length

  const kpiEl = document.getElementById('svc-kpis')
  if (kpiEl) kpiEl.innerHTML = `
    ${kCard('🔧', 'งานที่กำลังทำ', active.length, 'warning', '/service/jobs')}
    ${kCard('✅', 'เสร็จเดือนนี้', done.length, 'success', '/service/jobs')}
    ${kCard('💰', 'รายได้เดือนนี้ (ค่าแรง + อะไหล่)', formatCurrency(revenue), 'accent', '/service/jobs')}
    ${kCard('⚠️', 'อะไหล่ใกล้หมด', lowParts, lowParts > 0 ? 'danger' : 'success', '/service/parts')}
  `

  // (v1.0.3360) เทียบกับเดือนก่อนช่วงวันเดียวกัน
  const box = document.getElementById('svc-kpi2'), { now, prev } = serviceKpi(jobs, est, todayBangkok())
  if (box && (now.n || prev.n || now.est)) {
    const row = (label, v, t, sub = '') => `<div style="display:flex;justify-content:space-between;gap:12px;padding:9px 0;border-top:1px solid var(--border);font-size:0.85rem"><span style="min-width:0">${label}${sub ? `<br><small style="color:var(--text-muted)">${sub}</small>` : ''}</span><span style="text-align:right;white-space:nowrap"><b>${v}</b>${t ? `<br><small style="color:var(--${t.good ? 'success' : 'danger'})">${t.text}</small>` : ''}</span></div>`
    box.innerHTML = `<div class="card" style="padding:14px 16px;margin-bottom:20px"><b>📈 เดือนนี้เทียบเดือนก่อนช่วงวันเดียวกัน</b><div style="margin-top:8px">
      ${row('งานที่ซ่อมเสร็จ', now.n + ' งาน', trend(now.n, prev.n), `เดือนก่อน ${prev.n} งาน`)}
      ${row('รายได้เฉลี่ยต่องาน', now.bill == null ? '-' : formatCurrency(now.bill), trend(now.bill, prev.bill), `ค่าแรง ${formatCurrency(now.labor)} · อะไหล่ ${formatCurrency(now.parts)}`)}
      ${row('รถอยู่ที่ศูนย์เฉลี่ย', now.days == null ? '-' : now.days < 1 ? 'ไม่ถึงวัน' : now.days + ' วัน', trend(now.days, prev.days, false), 'นับจากวันเปิดงานถึงวันซ่อมเสร็จ')}
      ${now.est ? row('ใบประเมินที่ลูกค้าให้ซ่อม', now.win + '%', trend(now.win, prev.win), `ออก ${now.est} ใบ${now.open ? ` · ยังไม่ได้ซ่อม ${formatCurrency(now.open)}` : ''}`) : ''}
    </div></div>`
  }

  // (v1.0.338) เดิม DEMO_ALERTS 3 ข้อความปลอมตายตัว ไม่เคยตรวจข้อมูลจริงเลย (ต่างจาก CrmDashboard.js ที่มี
  // ระบบแจ้งเตือนจากข้อมูลจริงแล้ว) แก้ให้ตรวจจริงจากข้อมูลที่โหลดมาอยู่แล้ว/เพิ่มโหลด service_appointments จริง
  const alertsEl = document.getElementById('svc-alerts')
  if (alertsEl) {
    const today = todayBangkok()
    const todayAppts = appts.filter(a => (a.date || '').slice(0, 10) === today && !['cancelled', 'noshow'].includes(a.status))
    const notCheckedIn = todayAppts.filter(a => a.status === 'scheduled')
    const qcReady = jobs.filter(j => j.status === 'qc')
    const alerts = []
    if (lowParts > 0) alerts.push({ type: 'danger', icon: '🔴', nav: '/service/parts', msg: `อะไหล่ใกล้หมด ${lowParts} รายการ — ควรสั่งซื้อทันที` })
    if (todayAppts.length) alerts.push({ type: 'warning', icon: '⚠️', nav: '/service/appointment', msg: `นัดหมาย Service วันนี้ ${todayAppts.length} คัน — ยังไม่เช็คอิน ${notCheckedIn.length} คัน` })
    if (qcReady.length) alerts.push({ type: 'success', icon: '✅', nav: '/service/jobs', msg: `งาน QC ผ่านพร้อมส่งคืนลูกค้า ${qcReady.length} คัน` })
    // (v1.0.1274) ซ่อมเสร็จแล้วแต่ลูกค้ายังไม่มารับ — นับวันจากการแก้ไขล่าสุดของใบงาน
    const waitPick = jobs.filter(j => j.status === 'done')
    if (waitPick.length) {
      const ms = j => { const v = j.updatedAt; const t = v?.toDate ? v.toDate().getTime() : Date.parse(v || ''); return Number.isFinite(t) ? t : 0 }
      const oldest = Math.max(0, ...waitPick.map(j => ms(j) ? Math.floor((Date.now() - ms(j)) / 864e5) : 0))
      const told = waitPick.filter(j => j.lineReadySent).length
      alerts.push({ type: oldest >= 2 ? 'warning' : 'primary', icon: '🚗', nav: '/service/jobs', msg: `ซ่อมเสร็จรอลูกค้ามารับ ${waitPick.length} คัน${oldest >= 1 ? ` (นานสุด ${oldest} วัน)` : ''}${told ? ` · แจ้ง LINE แล้ว ${told}` : ''} — รับแล้วกด "ส่งคืนแล้ว"` })
    }
    const ending = rightStats(rights, today).soon.length
    if (ending) alerts.push({ type: 'primary', icon: '🎫', nav: '/service/packages?view=rights', msg: `ลูกค้า ${ending} รายมีสิทธิ์บริการที่จะหมดอายุใน 60 วัน โทรชวนเข้ามาใช้` })
    alertsEl.innerHTML = alerts.length
      ? alerts.map(a => `<div data-nav="${a.nav}" style="padding:9px 13px;background:var(--surface-2);--tone:var(--${a.type});border-radius:var(--radius-sm);font-size:0.8rem;cursor:pointer">${a.icon} ${a.msg}</div>`).join('')
      : `<div style="padding:9px 13px;background:var(--surface-2);--tone:var(--success);border-radius:var(--radius-sm);font-size:0.8rem">✅ ไม่มีเรื่องด่วนตอนนี้</div>`
  }

  const activeEl = document.getElementById('svc-active-jobs')
  if (activeEl) {
    if (!active.length) {
      activeEl.innerHTML = `<div style="color:var(--success);font-size:0.85rem;padding:8px">✅ ไม่มีงานค้างอยู่</div>`
      return
    }
    const JOB_STATUS_LABEL = {
      waiting: '⏳ รอรับรถ', checkin: '🔑 รับรถแล้ว', diagnosing: '🔍 วินิจฉัย',
      inprogress: '🔧 กำลังซ่อม', waiting_parts: '📦 รออะไหล่', qc: '✅ QC',
      // (v1.0.2338) สถานะจากข้อมูลนำเข้า (คำอังกฤษ) — แสดงไทยแทนคำดิบ
      in_progress: '🔧 กำลังซ่อม', 'in-progress': '🔧 กำลังซ่อม', pending: '⏳ รอรับรถ', open: '⏳ รอรับรถ',
    }
    activeEl.innerHTML = active.slice(0, 6).map(j => `
      <div style="display:flex;align-items:center;gap:10px;padding:7px 0;border-bottom:1px solid var(--border);cursor:pointer" data-nav="/service/jobs">
        <div style="font-size:1rem">🔧</div>
        <div style="flex:1;min-width:0">
          <span style="font-weight:600;font-size:0.85rem">${escHtml(j.custName)}</span>
          <span style="font-size:0.75rem;color:var(--text-muted);margin-left:6px">${escHtml(carOf(j))}</span>
        </div>
        <span class="badge badge-${STATUS_COLORS[j.status] || 'primary'}" style="font-size:0.68rem;white-space:nowrap">${JOB_STATUS_LABEL[j.status] || escHtml(j.status)}</span>
      </div>
    `).join('')
  }
}

function kCard(icon, label, value, color, nav) {
  const isLong = typeof value === 'string' && value.length > 10
  return `
    <div class="card card-lift" data-nav="${nav}" style="padding:16px 18px;cursor:pointer;--tone:var(--${color})">
      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:6px">
        <span style="font-size:1.3rem">${icon}</span>
        <span style="font-size:${isLong ? '0.85rem' : '1.6rem'};font-weight:800;color:var(--${color})">${value}</span>
      </div>
      <div style="font-size:0.78rem;color:var(--text-muted)">${label}</div>
    </div>
  `
}
