/**
 * ตั้งค่า — รวมทุกหน้าตั้งค่าที่บัญชีนี้เปิดได้ ค้นหาได้ และบอกว่าร้านยังไม่ได้ตั้งอะไร
 * Route: /settings
 */
import { navigate } from '../../core/router.js'
import { getState } from '../../core/store.js'
import { logout } from '../../core/auth.js'
import { escHtml } from '../../utils/escape.js'
import { NAV } from '../../data/navMenu.js'
import { canOpen } from '../../components/layout/MobileMenu.js'
import { isProgramOwner } from '../../core/hierarchy.js'
import { menuMatches } from '../../utils/menuSearch.js'
import { isManagerRole } from '../../utils/managerRole.js'

const GROUPS = [
  ['🏢 ร้านและบริษัท', ['/settings/company', '/settings/org-companies', '/settings/branches', '/settings/master-data', '/settings/holidays', '/settings/whitelabel', '/settings/digital-signage', '/tv']],
  ['👥 คนและสิทธิ์', ['/settings/users-manage', '/settings/roles', '/settings/security', '/settings/audit']],
  ['🔔 แจ้งเตือนและการเชื่อมต่อ', ['/settings/notifications', '/settings/daily-report', '/integrations']],
  ['💾 ข้อมูลและระบบ', ['/settings/health', '/settings/backup', '/settings/data-retention', '/settings/company-data-cleanup', '/migration', '/migration/mapping', '/migration/export', '/settings/errors', '/settings/page-usage']],
  ['👤 ของฉันและวิธีใช้', ['/settings/my-account', '/help', '/settings/about']],
]
const EXTRA = [{ icon: '🔐', label: 'สิทธิ์ตามตำแหน่ง', path: '/settings/roles' }]

export function settingGroups(nav, can, owner) {
  const all = [...nav.flatMap(g => g.items), ...EXTRA], used = new Set(['/settings'])
  const pick = p => { const i = all.find(x => x.path === p); if (!i || used.has(p) || !can(p) || (i.programOwnerOnly && !owner)) return null; used.add(p); return i }
  const out = GROUPS.map(([t, ps]) => [t, ps.map(pick).filter(Boolean)])
  const rest = (nav.find(g => g.group === 'ระบบ')?.items || []).map(i => pick(i.path)).filter(Boolean)
  if (rest.length) out.push(['⚙️ อื่น ๆ', rest])
  return out.filter(g => g[1].length)
}

export default function SettingsPage(container) {
  const myGen = container.__routerGen, u = getState('user') || {}
  let q = ''
  const groups = settingGroups(NAV, canOpen, isProgramOwner())
  const tile = i => `<button type="button" class="card card-lift st-tile" data-nav="${i.path}" style="--c:var(--primary)"><span class="fx-chip">${i.icon}</span><span style="min-width:0"><b>${escHtml(i.label)}</b></span><span class="st-go" aria-hidden="true">›</span></button>`
  function list() {
    const l = groups.map(([t, items]) => [t, items.filter(i => !q || menuMatches(i, q))]).filter(g => g[1].length)
    container.querySelector('#st-l').innerHTML = l.map(([t, items]) => `<div style="font-weight:700;margin:18px 0 8px">${t}</div><div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(min(230px,100%),1fr));gap:10px">${items.map(tile).join('')}</div>`).join('') || '<div class="card empty-state" style="padding:28px;margin-top:14px"><div class="empty-title">ไม่เจอหน้าตั้งค่านี้</div></div>'
  }
  container.innerHTML = `<div class="page-content animate-slide fx-page">
    <section class="fx-hero fx-compact"><div class="page-header"><div><div class="page-title">⚙️ ตั้งค่า</div><div class="page-subtitle">${escHtml(u.displayName || u.email || '')}</div></div><div class="page-actions"><button class="btn btn-secondary" id="st-out">🚪 ออกจากระบบ</button><button class="btn btn-primary" id="st-look">🎨 ปรับหน้าตา</button></div></div></section>
    <div id="st-todo"></div>
    <input class="input" type="search" id="st-q" placeholder="🔍 หาหน้าตั้งค่า" aria-label="หาหน้าตั้งค่า">
    <div id="st-l"></div></div>`
  list()
  const at = (s, e, f) => container.querySelector(s).addEventListener(e, f)
  at('#st-q', 'input', e => { q = e.target.value.trim(); list() })
  at('#st-look', 'click', () => import('../../components/ThemeStudio.js').then(m => m.openThemeStudio()))
  // (v1.0.3316) เดิมปุ่มนี้แค่พาไปหน้าเข้าสู่ระบบ บัญชียังค้างอยู่ในเครื่อง เปิดใหม่ก็เข้าได้เลย
  at('#st-out', 'click', async () => { try { await logout() } catch { navigate('/login') } })
  container.querySelector('.page-content').addEventListener('click', e => { const n = e.target.closest('[data-nav]'); if (n) navigate(n.dataset.nav) })
  if (isManagerRole()) Promise.all([import('../../utils/shopAsk.js'), import('../../utils/shopSetupLoad.js')]).then(async ([{ shopSetup }, { loadShopSetup }]) => {
    const todo = shopSetup(await loadShopSetup()).filter(r => r.state === 'todo')
    const box = container.querySelector('#st-todo')
    if (container.__routerGen !== myGen || !box || !todo.length) return
    box.innerHTML = `<div class="card" style="padding:14px 16px;margin-bottom:14px;--tone:var(--warning)"><b>ร้านยังไม่ได้ตั้ง ${todo.length} อย่าง</b><div style="font-size:0.84rem;color:var(--text-muted);margin:2px 0 10px">ตั้งครบแล้วตัวเลขและคำตอบของ LAMI จะครบตาม</div><div style="display:flex;gap:7px;flex-wrap:wrap">${todo.map(r => `<button type="button" class="btn btn-sm btn-secondary" data-nav="${r.path}">${escHtml(r.what)}</button>`).join('')}</div></div>`
  }).catch(() => {})
}
