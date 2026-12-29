import { listLive, seedDemoData, getSalesData } from '../../core/db.js'
import { navigate } from '../../core/router.js'
import { formatCurrency } from '../../utils/format.js'
import { companyScopeFilters } from '../../core/companyScope.js'
import { escHtml } from '../../utils/escape.js'
import { carOf } from '../../utils/carLabel.js'

const QUICK_LINKS = [
  { icon:'📦', label:'สต็อกรถ', sub:'จัดการสินค้าคงคลัง', path:'/dms/stock', color:'primary' },
  { icon:'🛒', label:'สั่งรถใหม่', sub:'สั่งจากบริษัทแม่', path:'/dms/orders', color:'accent' },
  { icon:'✅', label:'PDI', sub:'ตรวจก่อนส่งมอบ', path:'/dms/pdi', color:'success' },
  { icon:'🔄', label:'รถเก่าแลกใหม่', sub:'ตีราคารถลูกค้า', path:'/dms/tradein', color:'warning' },
  { icon:'🚗', label:'ใบส่งมอบรถ', sub:'เอกสารวันรับรถ', path:'/dms/delivery', color:'primary' },
  { icon:'📦', label:'รับรถเข้าสต็อก', sub:'ตรวจรับรถที่มาถึง', path:'/dms/receiving', color:'success' },
  { icon:'💰', label:'ราคารถ', sub:'ราคาและโปรวันนี้', path:'/dms/pricelist', color:'warning' },
  { icon:'🚛', label:'โอนรถ', sub:'ย้ายรถระหว่างสาขา', path:'/dms/transfer', color:'accent' },
  { icon:'🤝', label:'ผู้ขายส่ง', sub:'สมุดผู้ขายและใบสั่งซื้อ', path:'/dms/suppliers', color:'primary' },
  { icon:'📦', label:'มูลค่าสต็อก', sub:'เงินที่จมอยู่ในรถ', path:'/dms/stockvalue', color:'success' },
  { icon:'⚖️', label:'เปรียบเทียบรถ', sub:'เทียบสเปกแต่ละรุ่น', path:'/dms/compare', color:'accent' },
  { icon:'⏳', label:'รถค้างสต็อก', sub:'คันที่จอดนานเกินไป', path:'/dms/aging', color:'danger' },
  { icon:'🎉', label:'ตารางส่งมอบ', sub:'วันไหนส่งคันไหน', path:'/dms/delivery-calendar', color:'primary' },
  { icon:'🔑', label:'กุญแจรถ', sub:'ใครถือกุญแจอยู่', path:'/dms/keys', color:'warning' },
  { icon:'🚗', label:'รถทดลองขับ', sub:'คิวและสภาพรถ', path:'/dms/demo-fleet', color:'accent' },
  { icon:'📊', label:'ตรวจนับสต็อก', sub:'นับรถจริงเทียบระบบ', path:'/dms/stock-audit', color:'success' },
]

export default async function DmsDashboard(container) {
  const myGen = container.__routerGen
  seedDemoData()

  container.innerHTML = `
    <div class="page-content animate-slide fx-page">
      <section class="fx-hero fx-compact">
      <div class="page-header">
        <div>
          <div class="page-title">🚗 ภาพรวมโชว์รูม</div>
          <div class="page-subtitle">ภาพรวมโชว์รูมและสต็อกรถ</div>
        </div>
        <div class="page-actions">
          <button class="btn btn-primary btn-sm" data-nav="/dms/receiving">+ รับรถเข้าสต็อก</button>
        </div>
      </div>
      </section>

      <!-- KPI skeleton -->
      <div class="kpi-grid" id="dms-kpis" style="margin-bottom:20px">
        ${[...Array(5)].map(() => `<div class="skeleton" style="height:88px;border-radius:var(--radius-lg)"></div>`).join('')}
      </div>

      <!-- Alerts -->
      <div id="dms-alerts" style="display:flex;flex-direction:column;gap:7px;margin-bottom:20px">
        ${[...Array(2)].map(() => `<div class="skeleton" style="height:36px;border-radius:var(--radius-sm)"></div>`).join('')}
      </div>

      <!-- Quick links -->
      <div style="font-size:0.75rem;font-weight:700;color:var(--text-muted);margin-bottom:10px;text-transform:uppercase;letter-spacing:0.05em">เมนูหลัก โชว์รูม</div>
      <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(165px,1fr));gap:12px;margin-bottom:24px">
        ${QUICK_LINKS.map(q => `
          <div class="card card-lift" data-nav="${q.path}" style="padding:15px 16px;cursor:pointer;border-top:3px solid var(--${q.color})">
            <div style="font-size:1.6rem;margin-bottom:6px">${q.icon}</div>
            <div style="font-weight:700;font-size:0.86rem">${q.label}</div>
            <div style="font-size:0.71rem;color:var(--text-muted)">${q.sub}</div>
          </div>
        `).join('')}
      </div>

      <!-- Recent stock -->
      <div class="card">
        <div style="padding:12px 16px;border-bottom:1px solid var(--border);display:flex;justify-content:space-between;align-items:center">
          <div style="font-weight:600;font-size:0.88rem">📦 สต็อกล่าสุด</div>
          <button class="btn btn-ghost btn-sm" data-nav="/dms/stock">ดูทั้งหมด →</button>
        </div>
        <div id="dms-recent-stock" style="padding:10px 16px">
          ${[...Array(3)].map(() => `<div class="skeleton" style="height:30px;border-radius:4px;margin-bottom:6px"></div>`).join('')}
        </div>
      </div>
    </div>
  `

  container.addEventListener('click', e => {
    const nav = e.target.closest('[data-nav]')
    if (nav) navigate(nav.dataset.nav)
  })

  if (container.__routerGen !== myGen) return

  let stock = [], orders = [], pdis = [], sales = [], tradeIns = []
  try {
    ;[stock, orders, pdis, sales, tradeIns] = await Promise.all([
      listLive('vehicles', companyScopeFilters(), 'arrivedAt', 'desc', 500).catch(() => []),
      listLive('vehicle_orders', companyScopeFilters(), 'createdAt', 'desc', 100).catch(() => []),
      listLive('pdi', companyScopeFilters(), 'startDate', 'desc', 100).catch(() => []),
      getSalesData().catch(() => []),
      listLive('trade_ins', [], 'date', 'desc', 200).catch(() => []),
    ])
    // softDelete() ไม่ลบเอกสารจริง แค่ตั้ง deleted:true — กรองออกกันรถที่ลบไปแล้วปนในสถิติสต็อก
    stock = stock.filter(x => !x.deleted)
  } catch {}

  if (container.__routerGen !== myGen) return

  const available = stock.filter(v => v.status === 'available').length
  const activeOrders = orders.filter(o => !['cancelled', 'arrived'].includes(o.status)).length
  const pendingPdi = pdis.filter(p => ['pending', 'inprogress'].includes(p.status)).length
  const salesValue = sales.filter(b => b.delivered).reduce((s, b) => s + (b.salePrice || 0), 0)

  const kpiEl = document.getElementById('dms-kpis')
  if (kpiEl) kpiEl.innerHTML = `
    ${kCard('📦', 'พร้อมขาย', available, 'success', '/dms/stock')}
    ${kCard('📝', 'ใบจอง', sales.length, 'warning', '/crm/bookings')}
    ${kCard('💰', 'ยอดขาย', formatCurrency(salesValue), 'accent', '/crm/bookings')}
    ${kCard('🛒', 'คำสั่งซื้อ', activeOrders, 'primary', '/dms/orders')}
    ${kCard('🔧', 'รอ PDI', pendingPdi, 'danger', '/dms/pdi')}
  `

  // (v1.0.337) เดิม DEMO_ALERTS 3 ข้อความปลอมตายตัว ไม่เคยตรวจข้อมูลจริงเลย (ต่างจาก CrmDashboard.js ที่มี
  // ระบบแจ้งเตือนจากข้อมูลจริงแล้ว) แก้ให้ตรวจจริงจากข้อมูลที่โหลดมาอยู่แล้วในหน้านี้ — วิธีเดียวกับ
  // renderAlerts() ใน CrmDashboard.js
  const alertsEl = document.getElementById('dms-alerts')
  if (alertsEl) {
    const daysSince = d => Math.floor((Date.now() - new Date(d).getTime()) / 86400000)
    const aging = stock.filter(v => v.status !== 'sold' && v.arrivedAt && daysSince(v.arrivedAt) >= 180)
    const pendingAppraisal = tradeIns.filter(t => t.status === 'appraisal')
    const alerts = []
    if (aging.length) alerts.push({ type: 'danger', icon: '🔴', nav: '/dms/aging', msg: `รถ ${aging.length} คันอยู่นาน > 6 เดือน (Vehicle Aging) ควรทำโปร` })
    if (pendingPdi) alerts.push({ type: 'warning', icon: '⚠️', nav: '/dms/pdi', msg: `PDI รอดำเนินการ ${pendingPdi} คัน ก่อนส่งมอบลูกค้า` })
    if (pendingAppraisal.length) alerts.push({ type: 'success', icon: '✅', nav: '/dms/tradein', msg: `Trade-In รอประเมินราคา ${pendingAppraisal.length} คัน` })
    alertsEl.innerHTML = alerts.length
      ? alerts.map(a => `<div data-nav="${a.nav}" style="padding:9px 13px;background:var(--surface-2);--tone:var(--${a.type});border-radius:var(--radius-sm);font-size:0.8rem;cursor:pointer">${a.icon} ${a.msg}</div>`).join('')
      : `<div style="padding:9px 13px;background:var(--surface-2);--tone:var(--success);border-radius:var(--radius-sm);font-size:0.8rem">✅ ไม่มีเรื่องด่วนตอนนี้</div>`
  }

  const recentEl = document.getElementById('dms-recent-stock')
  if (recentEl) {
    const recent = stock.slice(0, 6)
    if (!recent.length) {
      recentEl.innerHTML = `<div style="color:var(--text-muted);font-size:0.82rem;padding:10px 0">ยังไม่มีข้อมูลสต็อก</div>`
      return
    }
    const STOCK_STATUS_TH = { available: 'พร้อมขาย', reserved: 'ติดจอง', sold: 'ขายแล้ว', pdi: 'รอ PDI', transit: 'กำลังส่ง', demo: 'รถทดลองขับ' } // (v1.0.2338)
    const STATUS_COLOR = { available:'success', reserved:'warning', sold:'primary', pdi:'accent', transit:'warning', demo:'primary' }
    recentEl.innerHTML = recent.map(v => `
      <div style="display:flex;align-items:center;gap:10px;padding:7px 0;border-bottom:1px solid var(--border);cursor:pointer" data-nav="/dms/stock">
        <span style="font-size:1rem">🚗</span>
        <div style="flex:1;min-width:0">
          <span style="font-weight:600;font-size:0.85rem">${escHtml(carOf(v))}</span>
          <span style="font-size:0.75rem;color:var(--text-muted);margin-left:6px">${escHtml(v.color || '')}</span>
        </div>
        <span class="badge badge-${STATUS_COLOR[v.status] || 'primary'}" style="font-size:0.68rem">${escHtml(STOCK_STATUS_TH[v.status] || v.status)}</span>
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
