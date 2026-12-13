import { version as APP_VERSION } from '../../../package.json'
import { navigate } from '../../core/router.js'
import { getState, setState } from '../../core/store.js'
import { escHtml } from '../../utils/escape.js'

// (v1.0.532) เดิมรายการ Theme ตรงนี้ (default/blue/green/red/orange/teal) เป็นรายการปลอม — ไม่ตรงกับ
// data-theme ตัวไหนใน src/styles/themes.css เลยสักตัว (ธีมจริงมี 33 แบบ คนละชุดกับตรงนี้) และ handler เดิม
// เขียน localStorage key ผิดด้วย ('lamom-theme' ขีดกลาง ทั้งที่ตัวจริงที่ main.js อ่านตอนบูตคือ 'lamom_theme'
// ขีดล่าง) พูดง่ายๆคือปุ่มเลือก Theme ในหน้านี้กดไปก็ไม่มีอะไรเกิดขึ้นจริงมาตั้งแต่สร้าง ส่วนตัวเลือกธีมจริงที่
// ใช้งานได้จริงอยู่ที่ปุ่ม 🎨 บน Topbar (Topbar.js openThemePicker) — แทนที่จะซ้ำรายการ 33 ธีมอีกรอบที่นี่
// เปลี่ยนเป็นปุ่มลิงก์ไปเปิดตัวเลือกจริงแทน ลดจุดที่ต้องดูแลให้ตรงกันเหลือจุดเดียว

const NAV_ITEMS = [
  { icon:'🏢', label:'ข้อมูลบริษัท', sub:'ชื่อ ที่อยู่ เบอร์โชว์รูม โลโก้', path:'/settings/company', c:'var(--primary)' },
  { icon:'👥', label:'จัดการผู้ใช้', sub:'เพิ่มพนักงาน ตั้งบทบาท', path:'/settings/users-manage', c:'var(--accent)' },
  { icon:'🔐', label:'Role & Permissions', sub:'ใครเห็น/แก้เมนูไหนได้', path:'/settings/roles', c:'var(--warning)' },
]

export default function SettingsPage(container) {
  const user = getState('user')

  container.innerHTML = `
    <div class="page-content animate-slide fx-page">
      <section class="fx-hero fx-compact">
      <div class="page-header">
        <div>
          <div class="page-title">⚙️ ตั้งค่า</div>
          <div class="page-subtitle">การตั้งค่าระบบ LAMOM ONE</div>
        </div>
      </div>
      </section>

      <!-- Quick Nav -->
      <div class="st-nav" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(220px,100%),1fr));gap:10px;margin-bottom:24px">
        ${NAV_ITEMS.map(n => `
          <button type="button" class="card card-lift st-tile" data-nav="${n.path}" style="--c:${n.c}">
            <span class="fx-chip">${n.icon}</span>
            <span style="min-width:0"><b>${n.label}</b><small>${n.sub}</small></span>
            <span class="st-go" aria-hidden="true">›</span>
          </button>
        `).join('')}
      </div>

      <!-- Appearance -->
      <div class="card mb-4" style="padding:20px">
        <div class="dash-h" style="--c:var(--primary);margin-bottom:12px"><span class="fx-chip fx-chip-sm">🎨</span>หน้าตา</div>
        <div style="font-size:0.85rem;color:var(--text-muted);margin-bottom:10px">ชุดหน้าตาสำเร็จรูป 1 คลิก · สีธีม + เลือกสีเอง · โหมด มืด/สว่าง/ตามเครื่อง · สไตล์การ์ด · ตัวอักษร · ระยะห่าง</div>
        <button class="btn btn-primary btn-sm" id="open-theme-picker-btn">🎨 ปรับหน้าตาโปรแกรม</button>
      </div>

      <!-- Profile -->
      <div class="card mb-4" style="padding:20px">
        <div class="dash-h" style="--c:var(--accent);margin-bottom:12px"><span class="fx-chip fx-chip-sm">👤</span>โปรไฟล์ของฉัน</div>
        <div style="display:flex;align-items:center;gap:16px;margin-bottom:14px">
          <div class="avatar" style="width:56px;height:56px;font-size:1.2rem;background:var(--primary-dim);color:var(--primary)">
            ${(user?.displayName||user?.email||'U').slice(0,2).toUpperCase()}
          </div>
          <div>
            <div style="font-weight:700">${escHtml(user?.displayName || user?.email) || 'ผู้ใช้'}</div>
            <div style="font-size:0.82rem;color:var(--text-muted)">${escHtml(user?.email)}</div>
            <div style="font-size:0.78rem;color:var(--accent);margin-top:2px">${user?.role || 'Staff'}</div>
          </div>
        </div>
        <button class="btn btn-secondary btn-sm" id="logout-btn">🚪 ออกจากระบบ</button>
      </div>

      <!-- System Info -->
      <div class="card" style="padding:20px">
        <div class="dash-h" style="--c:var(--text-muted);margin-bottom:12px"><span class="fx-chip fx-chip-sm">ℹ️</span>ข้อมูลระบบ</div>
        <div style="display:flex;flex-direction:column;gap:6px;font-size:0.82rem">
          <div style="display:flex;justify-content:space-between"><span style="color:var(--text-muted)">ระบบ</span><span>LAMOM ONE V1</span></div>
          <div style="display:flex;justify-content:space-between"><span style="color:var(--text-muted)">Tech Stack</span><span>Vite + ES6 + Firebase</span></div>
          <div style="display:flex;justify-content:space-between"><span style="color:var(--text-muted)">เจ้าของ</span><span style="color:var(--primary)">ทวีศักดิ์ สุขสมบัติเสถียร</span></div>
          <div style="display:flex;justify-content:space-between"><span style="color:var(--text-muted)">พัฒนาโดย</span><span>LAMI AI + Claude</span></div>
          <div style="display:flex;justify-content:space-between"><span style="color:var(--text-muted)">Version</span><span style="color:var(--success)">v${APP_VERSION}</span></div>
        </div>
      </div>
    </div>
  `

  container.addEventListener('click', e => {
    const nav = e.target.closest('[data-nav]')
    if (nav) navigate(nav.dataset.nav)
  })

  document.getElementById('logout-btn')?.addEventListener('click', () => {
    import('../../core/auth.js').catch(() => {})
    setState('user', null)
    navigate('/login')
  })

  document.getElementById('open-theme-picker-btn')?.addEventListener('click', () => {
    import('../../components/ThemeStudio.js').then(m => m.openThemeStudio())
  })
}
