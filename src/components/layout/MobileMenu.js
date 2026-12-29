// (v1.0.2146) หน้าตามือถือแยกจากคอม — เมนูเต็มจอแบบปุ่มใหญ่ + แผ่น "➕ สร้างใหม่"
// เดิมมือถือใช้แถบเมนูข้างแบบคอม (300+ รายการ ตัวเล็ก กดยาก) → มือถือเปิดแผ่นนี้แทน:
//   • ช่องค้นหาเมนู (พิมพ์ "จอง" "ไฟแนนซ์" ก็เจอ)
//   • งานหลักตามตำแหน่ง (ROLE_ESSENTIALS เดียวกับเมนูหลักบนคอม) เป็นปุ่มสี่เหลี่ยมใหญ่ 3 ช่องต่อแถว
//   • เมนูทั้งหมดพับเป็นกลุ่ม · ตั้งค่า (โหมดมืด/สว่าง ภาษา ปรับหน้าตา ออกจากระบบ) อยู่ล่างสุด
import { readRecentCustomers } from '../../utils/recentCustomers.js'
import { getState, setMode, setLanguage } from '../../core/store.js'
import { navigate } from '../../core/router.js'
import { NAV } from '../../data/navMenu.js'
import { getModuleForPath, hasModuleAccess } from '../../core/permissions.js'
import { buildSimpleNav, readVisits, SIMPLE_LABELS } from '../../utils/navSimple.js'
import { menuMatches } from '../../utils/menuSearch.js'
import { escHtml } from '../../utils/escape.js'
import { isStandalone, canPromptInstall, promptInstall, installHowTo } from '../../core/deviceMode.js'

// ปุ่ม ➕ ตรงกลางแถบล่าง — งานที่เซลส์ "สร้างใหม่" บ่อยสุด กดครั้งเดียวเปิดฟอร์มเลย
// go: path (เปิดหน้า) · prefill: sessionStorage key ที่หน้านั้นอ่านแล้วเปิดฟอร์มเปล่าทันที · action: ฟังก์ชันพิเศษ
export const QUICK_CREATE = [
  { icon: '🧲', label: 'ลีดใหม่', hint: 'ชื่อ + เบอร์ ก็พอ', action: 'lead', path: '/crm/customers' },
  // (v1.0.2243) ลูกค้าโทรเข้า — พิมพ์เบอร์: ลูกค้าเดิม = จดผลคุย / คนใหม่ = ลีดที่มา 'โทรเข้า'
  { icon: '📲', label: 'ลูกค้าโทรเข้า', hint: 'จดผลคุย/เพิ่มลีด', action: 'incoming', path: '/crm/customers' },
  { icon: '📄', label: 'ใบเสนอราคา', hint: 'ออกใบใหม่', path: '/crm/quotation', prefill: 'lamom_quote_prefill' },
  { icon: '📝', label: 'จองรถ', hint: 'ใบจองใหม่', path: '/crm/bookings?new=1' },
  { icon: '🏦', label: 'ยื่นไฟแนนซ์', hint: 'ใบสมัครใหม่', path: '/finance/application', prefill: 'lamom_finance_prefill' },
  { icon: '🚗', label: 'นัดทดลองขับ', hint: 'จองคิวรถ', path: '/crm/testdrive?new=1' },
  { icon: '📞', label: 'นัดติดตาม', hint: 'โทร/นัดลูกค้า', path: '/crm/followup?new=1' },
  // (v1.0.2720) ถ่ายรูป/เลือกไฟล์เอกสาร ให้ AI อ่านและเก็บเข้าแฟ้มเอง
  { icon: '📥', label: 'โยนเอกสาร', hint: 'ถ่ายรูป AI อ่านให้', path: '/ai/doc-reader' },
  { icon: '🧮', label: 'คำนวณค่างวด', hint: 'ดาวน์ · งวด · ดอก', path: '/finance/loan-calc' },
  { icon: '🤖', label: 'สั่ง LAMI', hint: 'พิมพ์/พูดสั่งงาน', path: '/ai/ask' },
]

const pathOnly = p => String(p || '').split('?')[0]

export function canOpen(path) {
  const u = getState('user') || {}
  return hasModuleAccess(getState('role') || u.role, getModuleForPath(pathOnly(path))?.key, u.extraGrants)
}

// ฟังก์ชันล้วน (ทดสอบได้): เลือกปุ่มสร้างใหม่ที่ผู้ใช้มีสิทธิ์
export function quickCreateFor(can = canOpen) {
  return QUICK_CREATE.filter(it => can(it.path))
}

// ฟังก์ชันล้วน: เมนูทั้งหมดที่มีสิทธิ์ (ไม่ซ้ำ path)
export function allowedNav(nav, can) {
  const seen = new Set()
  return nav.map(g => ({ ...g, items: g.items.filter(i => { const p = pathOnly(i.path); if (seen.has(p) || !can(i.path)) return false; seen.add(p); return true }) }))
    .filter(g => g.items.length)
}

// ฟังก์ชันล้วน: ค้นหาเมนู (สูงสุด 30 รายการ)
export function searchMenu(nav, q) {
  const s = String(q || '').trim()
  if (!s) return []
  const out = []
  nav.forEach(g => g.items.forEach(i => { if (out.length < 30 && menuMatches(i.label, i.path, s)) out.push({ ...i, group: g.group }) }))
  return out
}

function closeSheet(id) {
  const el = document.getElementById(id)
  if (!el) return
  el.classList.remove('open')
  setTimeout(() => el.remove(), 180)
  document.documentElement.classList.remove('mm-lock')
}

function openSheet(id, html) {
  document.getElementById(id)?.remove()
  const el = document.createElement('div')
  el.id = id
  el.className = 'mm-overlay'
  el.innerHTML = html
  document.body.appendChild(el)
  document.documentElement.classList.add('mm-lock')
  requestAnimationFrame(() => el.classList.add('open'))
  el.addEventListener('click', e => { if (e.target === el) closeSheet(id) })
  el.querySelector('.mm-close')?.addEventListener('click', () => closeSheet(id))
  return el
}

const tile = (i, label) => `<button type="button" class="mm-tile" data-go="${escHtml(i.path)}"><span class="mm-tile-ic">${i.icon || '•'}</span><span class="mm-tile-tx">${escHtml(label || i.label)}</span></button>`

export function openQuickCreate() {
  const items = quickCreateFor()
  const recent = readRecentCustomers().slice(0, 6)
  const el = openSheet('mm-create', `
    <div class="mm-sheet mm-sheet-sm" role="dialog" aria-label="สร้างใหม่">
      <div class="mm-grab"></div>
      <div class="mm-head"><div class="mm-title"><span class="mt-plus" aria-hidden="true">+</span> สร้างใหม่</div><button type="button" class="mm-close" aria-label="ปิด">✕</button></div>
      <div class="mm-create-grid">
        ${items.map((it, i) => `<button type="button" class="mm-create" data-i="${i}"><span class="mm-create-ic">${it.icon}</span><span class="mm-create-tx"><b>${it.label}</b><small>${it.hint}</small></span></button>`).join('')}
      </div>
      ${recent.length ? `<div class="mm-recent"><div class="mm-sec-t">👥 ลูกค้าที่เปิดล่าสุด</div><div class="mm-recent-l">${recent.map(r => `<button type="button" class="mm-rc" data-id="${escHtml(r.id)}">${escHtml(r.name)}</button>`).join('')}</div></div>` : ''}
    </div>`)
  el.querySelectorAll('.mm-rc').forEach(b => b.addEventListener('click', () => { closeSheet('mm-create'); navigate('/crm/customers?id=' + encodeURIComponent(b.dataset.id)) }))
  el.querySelectorAll('.mm-create').forEach(b => b.addEventListener('click', () => {
    const it = items[+b.dataset.i]
    closeSheet('mm-create')
    if (it.action === 'lead') { import('../../utils/quickLead.js').then(m => m.openQuickLead()); return }
    if (it.action === 'incoming') { import('../../utils/quickLead.js').then(m => m.openQuickLead({ source: 'phone' })); return }
    if (it.prefill) { try { sessionStorage.setItem(it.prefill, '{}') } catch { /* เปิดหน้าเฉยๆ */ } }
    navigate(it.path)
  }))
}

export function openMobileMenu() {
  const u = getState('user') || {}
  const role = getState('role') || u.role || ''
  const nav = allowedNav(NAV, canOpen)
  const simple = buildSimpleNav(nav, readVisits(), { role, maxFrequent: 6 })
  const mode = document.documentElement.getAttribute('data-mode') === 'light' ? 'light' : 'dark'
  const lang = getState('language') || 'th'
  const name = u.displayName || u.email || ''
  const installed = isStandalone()
  const el = openSheet('mm-menu', `
    <div class="mm-sheet" role="dialog" aria-label="เมนู">
      <div class="mm-head">
        <div class="mm-who"><span class="mm-avatar">${escHtml(initialOf(name))}</span><span class="mm-who-tx"><b>${escHtml(name)}</b><small>${escHtml(roleName(role))}</small></span></div>
        <button type="button" class="mm-close" aria-label="ปิด">✕</button>
      </div>
      <div class="mm-search"><input type="search" class="input mm-q" placeholder="🔍 ค้นหาเมนู เช่น จอง ไฟแนนซ์ ค่าคอม" autocomplete="off"></div>
      <div class="mm-results" hidden></div>
      <div class="mm-body">
        ${simple.map(g => `<div class="mm-sec"><div class="mm-sec-t">${escHtml(g.group)}</div><div class="mm-grid">${g.items.map(i => tile(i, SIMPLE_LABELS[i.path] || i.label)).join('')}</div></div>`).join('')}
        <div class="mm-sec"><div class="mm-sec-t">📂 เมนูทั้งหมด</div>
          ${nav.map(g => `<details class="mm-grp"><summary>${escHtml(g.group)} <span class="mm-n">${g.items.length}</span></summary><div class="mm-list">${g.items.map(i => `<button type="button" class="mm-row" data-go="${escHtml(i.path)}"><span>${i.icon || '•'}</span><span>${escHtml(i.label)}</span></button>`).join('')}</div></details>`).join('')}
        </div>
        <div class="mm-sec"><div class="mm-sec-t">⚙️ ตั้งค่าหน้าจอ</div>
          <div class="mm-set">
            <button type="button" class="mm-set-btn" data-set="mode">${mode === 'light' ? '🌙 โหมดมืด' : '☀️ โหมดสว่าง'}</button>
            <button type="button" class="mm-set-btn" data-set="look">🎨 ปรับหน้าตา / ขนาดตัวอักษร</button>
            ${installed ? '' : '<button type="button" class="mm-set-btn mm-install" data-set="install">📲 ติดตั้งเป็นแอปบนหน้าจอมือถือ</button>'}
            <button type="button" class="mm-set-btn${lang === 'th' ? ' on' : ''}" data-lang="th">🇹🇭 ไทย</button>
            <button type="button" class="mm-set-btn${lang === 'en' ? ' on' : ''}" data-lang="en">🇬🇧 English</button>
            <button type="button" class="mm-set-btn mm-out" data-set="logout">🚪 ออกจากระบบ</button>
          </div>
        </div>
      </div>
    </div>`)
  const go = p => { closeSheet('mm-menu'); navigate(p) }
  el.addEventListener('click', e => {
    const b = e.target.closest('[data-go]')
    if (b) { go(b.dataset.go); return }
    const s = e.target.closest('[data-set]')
    if (s?.dataset.set === 'mode') { setMode(mode === 'light' ? 'dark' : 'light'); closeSheet('mm-menu') }
    if (s?.dataset.set === 'look') { closeSheet('mm-menu'); import('../ThemeStudio.js').then(m => m.openThemeStudio()) }
    if (s?.dataset.set === 'install') {
      closeSheet('mm-menu')
      if (canPromptInstall()) promptInstall()
      else openSheet('mm-install', `<div class="mm-sheet mm-sheet-sm" role="dialog"><div class="mm-grab"></div><div class="mm-head"><div class="mm-title">📲 ติดตั้ง LAMOM ONE บนหน้าจอ</div><button type="button" class="mm-close" aria-label="ปิด">✕</button></div><ol class="mm-howto">${installHowTo(navigator.userAgent).map(x => `<li>${escHtml(x)}</li>`).join('')}</ol><div class="mm-howto-n">ติดตั้งแล้วเปิดจากไอคอนบนหน้าจอ เต็มจอเหมือนแอปทั่วไป ไม่มีแถบเบราว์เซอร์</div></div>`)
    }
    if (s?.dataset.set === 'logout') { closeSheet('mm-menu'); import('../../core/auth.js').then(m => m.logout()).catch(() => navigate('/login')) }
    const l = e.target.closest('[data-lang]')
    if (l) { setLanguage(l.dataset.lang); closeSheet('mm-menu') }
  })
  const q = el.querySelector('.mm-q'), res = el.querySelector('.mm-results'), body = el.querySelector('.mm-body')
  q.addEventListener('input', () => {
    const hits = searchMenu(nav, q.value)
    const on = !!q.value.trim()
    res.hidden = !on; body.hidden = on
    res.innerHTML = hits.length
      ? hits.map(i => `<button type="button" class="mm-row" data-go="${escHtml(i.path)}"><span>${i.icon || '•'}</span><span>${escHtml(i.label)}<small> · ${escHtml(i.group)}</small></span></button>`).join('')
      : '<div class="mm-empty">ไม่พบเมนูนี้ ลองคำอื่น หรือถาม LAMI ที่ปุ่ม 🤖</div>'
  })
}

const ROLE_TH = { owner: 'เจ้าของ', manager: 'ผู้จัดการ', sales: 'เซลส์', admin: 'ธุรการ', finance: 'การเงิน', service: 'ศูนย์บริการ', marketing: 'การตลาด', hr: 'บุคคล' }
const roleName = r => ROLE_TH[r] || r || ''
// ตัวอักษรแรกของชื่อ (ข้ามสระหน้า เ แ โ ใ ไ ของภาษาไทย → "เจ้าของ" ได้ "จ")
export const initialOf = name => (String(name || '').trim().replace(/^[\u0E40-\u0E44]+/, '').charAt(0) || '?').toUpperCase()
