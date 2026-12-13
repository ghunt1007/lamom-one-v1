import { listDocs, seedDemoData, getSalesData } from '../../core/db.js'
import { navigate } from '../../core/router.js'
import { formatCurrency, formatDate, toDate, todayBangkok } from '../../utils/format.js'
import { crmSalesAlerts } from '../../utils/crmSalesAlerts.js'
import { companyScopeFilters } from '../../core/companyScope.js'
import { getVisibilityScope, scopeIncludesRecord } from '../../core/hierarchy.js'

const QUICK_LINKS = [
  { icon:'👥', label:'ลูกค้า / Lead', sub:'ลูกค้าทั้งหมด รวม Lead/Prospect', path:'/crm/customers', color:'primary' },
  { icon:'📋', label:'Pipeline ดีล', sub:'ดีลทุกคนเรียงตามขั้นการขาย', path:'/crm/pipeline', color:'success' },
  { icon:'📝', label:'จองรถ', sub:'ใบจองและสัญญา', path:'/crm/bookings', color:'warning' },
  { icon:'🗂️', label:'แผนงานขาย', sub:'แผนการขายรายวัน', path:'/crm/action-plan', color:'primary' },
  { icon:'✅', label:'เตรียมส่งมอบ / ตรวจรถ', sub:'เช็กลิสต์ก่อนส่งรถให้ลูกค้า', path:'/crm/predelivery', color:'success' },
  { icon:'🚗', label:'ทดลองขับ', sub:'นัดหมายและบันทึกผล', path:'/crm/testdrive', color:'accent' },
  { icon:'📞', label:'ติดตาม & นัดหมาย', sub:'นัดโทร/ทักลูกค้า', path:'/crm/followup', color:'warning' },
  { icon:'🚶', label:'ลูกค้าเดินเข้าโชว์รูม', sub:'บันทึกคนเข้าหน้าร้าน', path:'/crm/walkin', color:'primary' },
  { icon:'📄', label:'ใบเสนอราคา', sub:'ทำและส่งใบเสนอราคา', path:'/crm/quotation', color:'accent' },
  { icon:'📢', label:'ร้องเรียน', sub:'ติดตามข้อร้องเรียน', path:'/crm/complaints', color:'danger' },
  { icon:'💬', label:'ความเห็นลูกค้า', sub:'รีวิวและ NPS', path:'/crm/feedback', color:'success' },
  { icon:'👑', label:'สมาชิก & แนะนำเพื่อน', sub:'คะแนนสะสม', path:'/crm/loyalty', color:'warning' },
  { icon:'📉', label:'ดีลที่หลุด', sub:'ดูสาเหตุที่เสียลูกค้า', path:'/crm/lostdeals', color:'danger' },
  { icon:'🏪', label:'นัดเข้าโชว์รูม', sub:'นัดลูกค้าเข้ามาดูรถ', path:'/crm/showroom', color:'primary' },
  { icon:'🌐', label:'พอร์ทัลลูกค้า', sub:'ลูกค้าดูสถานะรถเอง', path:'/crm/portal', color:'accent' },
]

export default async function CrmDashboard(container) {
  const myGen = container.__routerGen
  seedDemoData()

  container.innerHTML = `
    <div class="page-content animate-slide fx-page">
      <!-- (v1.0.2270) หน้าตาใหม่: hero + ตัวเลขใหญ่อยู่ในกรอบเดียว (สไตล์ใน futura.css) -->
      <section class="fx-hero">
      <div class="page-header">
        <div class="fx-hero-text">
          <div class="fx-kicker"><span class="page-title">👥 ภาพรวมการขาย</span><span class="fx-date">${formatDate(todayBangkok())}</span></div>
          <h1 class="fx-hero-greet">ลูกค้า ดีล และยอดขาย <em style="white-space:nowrap">ในจอเดียว</em></h1>
        </div>
        <div class="page-actions">
          <button class="btn btn-secondary btn-sm" data-nav="/crm/programs">🎯 โปร ดอกเบี้ย & เงินพิเศษ</button>
          <button class="btn btn-primary btn-sm" data-nav="/crm/customers">+ ลูกค้าใหม่</button>
        </div>
      </div>

      <!-- KPI skeleton -->
      <div class="fx-kgrid" id="crm-kpis">
        ${[...Array(5)].map(() => `<div class="skeleton" style="height:96px;border-radius:18px"></div>`).join('')}
      </div>
      </section>

      <!-- Alerts: สแกนจากข้อมูลจริง (ลูกค้า/ใบจอง) — ดูรูปแบบเดียวกับ Intelligence Center ใน Dashboard.js -->
      <div id="crm-alerts" style="display:flex;flex-direction:column;gap:7px;margin-bottom:20px">
        <div class="skeleton" style="height:38px;border-radius:var(--radius-sm)"></div>
        <div class="skeleton" style="height:38px;border-radius:var(--radius-sm)"></div>
      </div>

      <!-- Quick links -->
      <h2 class="crm-quick fx-h2">🧭 เมนูหลักงานขาย</h2>
      <div class="crm-quick" style="display:grid;grid-template-columns:repeat(auto-fill,minmax(165px,1fr));gap:12px">
        ${QUICK_LINKS.map(q => `
          <div class="card card-lift fx-tile" data-nav="${q.path}" style="padding:15px 16px;cursor:pointer;--tone:var(--${q.color})">
            <div class="fx-tile-i">${q.icon}</div>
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
  })

  if (container.__routerGen !== myGen) return

  let customers = [], sales = [], salesAlerts = []
  try {
    let visScope = null, quotes = [], drives = [], negs = [], finApps = null
    ;[customers, sales, visScope, quotes, drives, negs, finApps] = await Promise.all([
      listDocs('customers', companyScopeFilters(), 'createdAt', 'desc', 1000).catch(() => []),
      getSalesData().catch(() => []),
      getVisibilityScope().catch(() => null),
      // (v1.0.1932) งานขายที่ค้าง: ใบเสนอ/ทดลองขับ/ส่วนลด
      listDocs('quotations', companyScopeFilters(), 'createdDate', 'desc', 1500).catch(() => []),
      listDocs('test_drives', companyScopeFilters(), 'date', 'desc', 500).catch(() => []),
      listDocs('price_negotiations', companyScopeFilters(), 'date', 'desc', 300).catch(() => []),
      listDocs('finance_applications', companyScopeFilters(), 'submittedDate', 'desc', 1000).catch(() => null),
    ])
    // เซลส์เห็นตัวเลขของตัวเอง/ลูกทีม (เดิมเห็นจำนวนลูกค้าและยอดขายรวมของทั้งบริษัท)
    customers = customers.filter(c => !c.deleted && scopeIncludesRecord(visScope, c.assignedTo, c))
    sales = sales.filter(s => scopeIncludesRecord(visScope, s.salesName, s))
    salesAlerts = crmSalesAlerts({
      quotes: (quotes || []).filter(q => scopeIncludesRecord(visScope, q.salesperson, q)),
      drives: (drives || []).filter(t => scopeIncludesRecord(visScope, t.staff, t)),
      negs: (negs || []).filter(n => scopeIncludesRecord(visScope, n.sales, n)),
      customers, today: todayBangkok(),
      finApps: finApps ? finApps.filter(a => a && scopeIncludesRecord(visScope, a.salesperson, a)) : null,
    })
  } catch {}

  if (container.__routerGen !== myGen) return

  const hot = customers.filter(c => c.temperature === 'hot' && !c.isLost).length
  const activePipeline = customers.filter(c => ['lead', 'pp'].includes(c.stage) && !c.isLost).length
  const bookingValue = sales.reduce((s, b) => s + (b.salePrice || 0), 0)

  const kpiEl = document.getElementById('crm-kpis')
  if (kpiEl) kpiEl.innerHTML = `
    ${kCard('👥', 'ลูกค้าทั้งหมด', customers.length, 'primary', '/crm/customers')}
    ${kCard('🔥', 'ลูกค้า Hot', hot, 'danger', '/crm/customers')}
    ${kCard('🧲', 'Lead ที่กำลังคุย', activePipeline, 'accent', '/crm/customers')}
    ${kCard('📝', 'ใบจอง', sales.length, 'warning', '/crm/bookings')}
    ${kCard('💰', 'ยอดขายรวม', formatCurrency(bookingValue), 'success', '/crm/bookings')}
  `

  renderAlerts(customers, sales, salesAlerts)
}

// ── Alerts: สแกนเรื่องค้าง/ด่วนจากข้อมูลจริง (customers + sales) — CRM-scoped version ของ
// Intelligence Center ใน Dashboard.js — กดแล้วพาไปหน้านั้น ──
function renderAlerts(customers, sales, salesAlerts = []) {
  const el = document.getElementById('crm-alerts')
  if (!el) return
  const now = Date.now()
  // d มักเป็น Firestore serverTimestamp() object (c.createdAt) — new Date(d) ตรงๆ ได้ Invalid Date เงียบๆ
  // (NaN) เทียบกับตัวเลขได้ false เสมอ ทำให้แจ้งเตือน Lead ค้างไม่เคยขึ้นเลย ใช้ toDate() แทน
  const daysSince = d => { const dt = toDate(d); return dt ? Math.floor((now - dt.getTime()) / 86400000) : -Infinity }
  const alerts = []

  // Lead ใหม่ยังไม่ได้ติดตาม (ยังไม่มีเบอร์/LINE และยังไม่เคยกด "ติดต่อแล้ว") เกิน 3 วัน
  const staleLeads = customers.filter(c => c.stage === 'lead' && !c.isLost && !c.lastContactAt && c.createdAt && daysSince(c.createdAt) >= 3)
  if (staleLeads.length) alerts.push({ type: 'danger', icon: '🧲', nav: '/crm/customers', msg: `Lead ใหม่ยังไม่ติดตามเกิน 3 วัน: ${staleLeads.length} ราย` })

  // ลูกค้า Hot ที่ยังไม่ได้ติดต่อต่อเนื่องเกิน 3 วัน
  const staleHot = customers.filter(c => c.temperature === 'hot' && !c.isLost && c.stage !== 'delivered' && c.stageChangedAt && daysSince(c.stageChangedAt) >= 3)
  if (staleHot.length) alerts.push({ type: 'warning', icon: '🔥', nav: '/crm/customers', msg: `ลูกค้า Hot ยังไม่ได้ติดตามเกิน 3 วัน: ${staleHot.length} ราย` })

  // ใบจองค้างสถานะ (ยังไม่ส่งมอบ/ไม่ถอน) เกิน 14 วัน
  const stuckBookings = sales.filter(s => !s.delivered && s.status !== 'ถอนจอง' && s.date && daysSince(s.date) >= 14)
  if (stuckBookings.length) alerts.push({ type: 'warning', icon: '⏳', nav: '/crm/bookings', msg: `ใบจองค้างสถานะเกิน 14 วัน: ${stuckBookings.length} รายการ` })

  alerts.push(...salesAlerts)
  el.innerHTML = alerts.length
    ? alerts.map(a => `
      <div data-nav="${a.nav}" style="display:flex;align-items:center;gap:8px;padding:9px 13px;background:var(--surface-2);--tone:var(--${a.type});border-radius:var(--radius-sm);font-size:0.8rem;cursor:pointer">
        <span style="min-width:0">${a.icon} ${a.msg}</span><span aria-hidden="true" style="margin-left:auto;flex:none;color:var(--text-muted);font-size:1rem">›</span>
      </div>`).join('')
    : `<div style="padding:9px 13px;background:var(--surface-2);--tone:var(--success);border-radius:var(--radius-sm);font-size:0.8rem">✅ ไม่มีเรื่องด่วนตอนนี้</div>`
}

function kCard(icon, label, value, color, nav) {
  // (v1.0.1297) ยอดเงิน ฿1,700,000 (10 ตัว) ใหญ่ 1.6rem ล้นการ์ดที่จอ 768px — ย่อเมื่อยาวเกิน 7 ตัว และให้ตัวเลขขึ้นบรรทัดใหม่ใต้ไอคอนเมื่อไม่พอ (ไม่ตัดตัวเลข)
  const isLong = typeof value === 'string' && value.length > 7
  // (v1.0.2270) การ์ดกระจกตัวเลขใหญ่ (futura.css) — กดได้ทั้งใบ
  return `<button type="button" class="fx-stat fx-stat-btn" data-nav="${nav}" style="--c:var(--${color})">
      <span class="fx-stat-l"><span class="fx-stat-i" aria-hidden="true">${icon}</span>${label}</span>
      <span class="fx-stat-v${isLong ? ' fx-long' : ''}">${value}</span>
    </button>`
}
