import { showToast, getState } from '../../core/store.js'
import { changeOwnPassword, changeOwnEmail, logout } from '../../core/auth.js'
import { listDocs } from '../../core/db.js'
import { timeAgo } from '../../utils/format.js'
import { navigate } from '../../core/router.js'
import { isProgramOwner } from '../../core/hierarchy.js'
import { canOpen } from '../../components/layout/MobileMenu.js'
import { escHtml } from '../../utils/escape.js'

const ROLES = {
  owner:   { label: 'เจ้าของ',      icon: '🏆' },
  admin:   { label: 'แอดมิน',       icon: '🔑' },
  manager: { label: 'ผู้จัดการ',    icon: '🎯' },
  finance: { label: 'การเงิน',      icon: '💰' },
  hr:      { label: 'HR',           icon: '👨‍💼' },
  sales:   { label: 'เซลส์',        icon: '💼' },
  service: { label: 'ช่าง/บริการ',  icon: '🔧' },
  staff:   { label: 'พนักงาน',      icon: '👤' },
}

const LINKS = [['/settings/notifications', '🔔', 'เลือกการแจ้งเตือน'], ['/hr/leave', '🏖', 'ขอลา ดูวันลาเหลือ'], ['/hr/expense', '🧾', 'เบิกเงิน'], ['/hr/attendance', '⏰', 'เวลาเข้างาน'], ['/crm/my-day', '☀️', 'งานของฉันวันนี้'], ['/settings/daily-report', '📨', 'รายงานส่งไลน์']]

// Action → คำอธิบายภาษาไทยสำหรับแสดงในกิจกรรมล่าสุด (ตรงกับ ACTION_TYPES ใน AuditLog.js)
const ACTIVITY_LABELS = {
  login:    '🔐 เข้าสู่ระบบ',
  logout:   '🚪 ออกจากระบบ',
  create:   '➕ สร้างข้อมูล',
  update:   '✏️ แก้ไขข้อมูล',
  delete:   '🗑 ลบข้อมูล',
  export:   '📥 Export ข้อมูล',
  view:     '👁 ดูข้อมูล',
  approve:  '✅ อนุมัติ',
  reject:   '❌ ปฏิเสธ',
}

export default function MyAccountPage(container) {
  const myGen = container.__routerGen
  const me = getState('user') || {}
  const role = ROLES[me.role] || { label: me.role || '—', icon:'👤' }
  const myName = me.displayName || me.email || me.uid || ''

  let activeTab = 'profile'
  let activityLogs = null // null = ยังไม่โหลด, [] = โหลดแล้วไม่มีข้อมูล

  function renderPage() {
    container.innerHTML = `
      <div class="page-content animate-slide fx-page">
        <section class="fx-hero fx-compact">
        <div class="page-header">
          <div style="display:flex;align-items:center;gap:14px">
            <div style="width:52px;height:52px;border-radius:50%;background:var(--primary);display:flex;align-items:center;justify-content:center;font-size:1.5rem;font-weight:900;color:white;flex-shrink:0">
              ${(me.displayName||'U').charAt(0)}
            </div>
            <div>
              <div class="page-title" style="margin:0">${escHtml(me.displayName) || '—'}</div>
              <span class="badge badge-primary" style="font-size:0.65rem">${role.icon} ${role.label}</span>
            </div>
          </div>
        </div>
        </section>

        <!-- Tabs -->
        <div style="display:flex;gap:6px;margin-bottom:14px;border-bottom:1px solid var(--border);padding-bottom:8px">
          ${[['profile','👤 โปรไฟล์'],['security','🔑 ความปลอดภัย'],...(isProgramOwner() ? [['activity','📋 กิจกรรม']] : [])].map(([k,l]) =>
            `<button class="btn btn-sm ma-tab ${activeTab===k?'btn-primary':'btn-secondary'}" data-tab="${k}">${l}</button>`
          ).join('')}
        </div>

        <div id="ma-body" style="max-width:860px"></div>
      </div>
    `

    container.querySelectorAll('.ma-tab').forEach(b => b.addEventListener('click', () => {
      activeTab = b.dataset.tab; renderPage()
    }))

    const body = document.getElementById('ma-body')
    if (activeTab === 'profile') renderProfile(body)
    else if (activeTab === 'security') renderSecurity(body)
    else renderActivity(body)
  }

  function renderProfile(el) {
    el.innerHTML = `
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(300px,100%),1fr));gap:14px;align-items:start">
        <div class="card" style="padding:16px">
          ${row('👤 ชื่อ', escHtml(me.displayName) || '—')}
          ${row('📧 อีเมลที่ใช้เข้าระบบ', escHtml(me.email) || '—')}
          ${row('🏷 ตำแหน่ง', `${role.icon} ${role.label}`)}
          <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:14px"><button class="btn btn-sm btn-secondary" id="ma-sec">🔑 เปลี่ยนรหัสหรืออีเมล</button><button class="btn btn-sm btn-secondary" id="ma-look">🎨 ปรับหน้าตา</button><button class="btn btn-sm btn-ghost" id="ma-out" style="color:var(--danger)">🚪 ออกจากระบบ</button></div>
        </div>
        <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(min(200px,100%),1fr));gap:10px">${LINKS.filter(l => canOpen(l[0])).map(([p, i, t]) => `<button type="button" class="card card-lift st-tile" data-go="${p}" style="--c:var(--primary)"><span class="fx-chip">${i}</span><span style="min-width:0"><b>${t}</b></span><span class="st-go" aria-hidden="true">›</span></button>`).join('')}</div>
      </div>`
    el.querySelectorAll('[data-go]').forEach(b => b.addEventListener('click', () => navigate(b.dataset.go)))
    el.querySelector('#ma-sec').addEventListener('click', () => { activeTab = 'security'; renderPage() })
    el.querySelector('#ma-look').addEventListener('click', () => import('../../components/ThemeStudio.js').then(m => m.openThemeStudio()))
    el.querySelector('#ma-out').addEventListener('click', async () => { try { await logout() } catch { navigate('/login') } })
  }

  function renderSecurity(el) {
    el.innerHTML = `
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(300px,100%),1fr));gap:14px;align-items:start">
        <div class="card" style="padding:18px">
          <div style="font-size:0.8rem;font-weight:700;color:var(--text-muted);margin-bottom:14px">🔑 เปลี่ยนรหัสผ่าน</div>
          <div style="display:flex;flex-direction:column;gap:12px">
            <div class="input-group"><label class="input-label">รหัสผ่านปัจจุบัน *</label><input class="input" type="password" id="cp-old"></div>
            <div class="input-group"><label class="input-label">รหัสผ่านใหม่ (≥ 8 ตัว) *</label><input class="input" type="password" id="cp-new1"></div>
            <div class="input-group"><label class="input-label">ยืนยันรหัสผ่านใหม่ *</label><input class="input" type="password" id="cp-new2"></div>
            <div id="pw-strength" style="font-size:0.72rem"></div>
            <span class="input-error" id="cp-error"></span>
            <button class="btn btn-primary" id="cp-btn">🔑 เปลี่ยนรหัสผ่าน</button>
          </div>
          <p style="font-size:0.68rem;color:var(--text-muted);margin-top:10px">💡 ลืมรหัสปัจจุบัน? ออกจากระบบแล้วกด "ลืมรหัสผ่าน?" หน้า Login เพื่อรับอีเมลตั้งรหัสใหม่</p>
        </div>
        <div class="card" style="padding:18px">
          <div style="font-size:0.8rem;font-weight:700;color:var(--text-muted);margin-bottom:14px">📧 เปลี่ยนอีเมล login</div>
          <div style="display:flex;flex-direction:column;gap:12px">
            <div style="font-size:0.74rem;color:var(--text-muted);overflow-wrap:anywhere">อีเมลตอนนี้: <strong style="color:var(--text)">${escHtml(me.email) || '—'}</strong></div>
            <div class="input-group"><label class="input-label">อีเมลใหม่ *</label><input class="input" type="email" id="ce-new" autocomplete="email" placeholder="name@example.com"></div>
            <div class="input-group"><label class="input-label">รหัสผ่านปัจจุบัน *</label><input class="input" type="password" id="ce-pw" autocomplete="current-password"></div>
            <span class="input-error" id="ce-error"></span>
            <button class="btn btn-primary" id="ce-btn">📧 ส่งลิงก์ยืนยันไปที่อีเมลใหม่</button>
            <div id="ce-done" style="display:none;font-size:0.76rem;line-height:1.7;padding:10px 12px;border-radius:8px;background:var(--success-bg, rgba(34,197,94,0.12));overflow-wrap:anywhere"></div>
          </div>
          <p style="font-size:0.68rem;color:var(--text-muted);margin-top:10px;line-height:1.7">💡 อีเมลจะเปลี่ยนหลังกดลิงก์ในอีเมลใหม่ จากนั้นล็อกอินด้วยอีเมลใหม่ได้เลย สิทธิ์ ข้อมูลลูกค้า และงานทั้งหมดอยู่ครบเหมือนเดิม</p>
        </div>
      </div>
    `

    document.getElementById('cp-new1')?.addEventListener('input', e => {
      const v = e.target.value
      const el = document.getElementById('pw-strength')
      if (!el) return
      if (!v) { el.textContent = ''; return }
      const score = (v.length>=8?1:0)+((/[0-9]/).test(v)?1:0)+((/[A-Z]/).test(v)?1:0)+((/[^A-Za-z0-9]/).test(v)?1:0)
      const levels = ['','ต่ำมาก ❌','พอใช้ ⚠️','ดี ✅','แข็งแกร่ง 🔒']
      const colors = ['','var(--danger)','var(--warning)','var(--success)','var(--success)']
      el.innerHTML = `ความแข็งแกร่ง: <strong style="color:${colors[score]}">${levels[score]||''}</strong>`
    })

    document.getElementById('cp-btn')?.addEventListener('click', async () => {
      const oldPw = document.getElementById('cp-old')?.value || ''
      const p1 = document.getElementById('cp-new1')?.value || ''
      const p2 = document.getElementById('cp-new2')?.value || ''
      const err = document.getElementById('cp-error')
      const btn = document.getElementById('cp-btn')
      if (err) err.textContent = ''
      if (!oldPw) { if (err) err.textContent = 'กรอกรหัสผ่านปัจจุบัน'; return }
      if (p1.length < 8) { if (err) err.textContent = 'รหัสผ่านใหม่อย่างน้อย 8 ตัว'; return }
      if (p1 !== p2) { if (err) err.textContent = 'รหัสผ่านใหม่ไม่ตรงกัน'; return }
      if (btn) { btn.disabled = true; btn.textContent = '⏳ กำลังเปลี่ยน...' }
      const r = await changeOwnPassword(oldPw, p1)
      if (btn) { btn.disabled = false; btn.textContent = '🔑 เปลี่ยนรหัสผ่าน' }
      if (!r.ok) { if (err) err.textContent = r.error; return }
      showToast('🔑 เปลี่ยนรหัสผ่านสำเร็จ', 'success')
      ;['cp-old','cp-new1','cp-new2'].forEach(id => { const el = document.getElementById(id); if (el) el.value = '' })
    })

    wireEmailChange()
  }

  function wireEmailChange() {
    document.getElementById('ce-btn')?.addEventListener('click', async () => {
      const newEmail = (document.getElementById('ce-new')?.value || '').trim()
      const pw = document.getElementById('ce-pw')?.value || ''
      const err = document.getElementById('ce-error')
      const btn = document.getElementById('ce-btn')
      if (err) err.textContent = ''
      if (!newEmail) { if (err) err.textContent = 'กรอกอีเมลใหม่'; return }
      if (!pw) { if (err) err.textContent = 'กรอกรหัสผ่านปัจจุบัน'; return }
      if (btn) { btn.disabled = true; btn.textContent = '⏳ กำลังส่ง...' }
      const r = await changeOwnEmail(pw, newEmail)
      if (btn) { btn.disabled = false; btn.textContent = '📧 ส่งลิงก์ยืนยันไปที่อีเมลใหม่' }
      if (!r.ok) { if (err) err.textContent = r.error; return }
      const pwEl = document.getElementById('ce-pw'); if (pwEl) pwEl.value = ''
      const done = document.getElementById('ce-done')
      if (done) {
        done.style.display = 'block'
        done.innerHTML = `✅ ส่งลิงก์ยืนยันไปที่ <strong>${escHtml(r.email)}</strong> แล้ว<br>1. เปิดอีเมลนั้น แล้วกดลิงก์ยืนยัน (ถ้าไม่เห็น ดูในโฟลเดอร์ Spam)<br>2. ระบบจะให้ล็อกอินใหม่ → ใช้อีเมลใหม่กับรหัสผ่านเดิม`
      }
      showToast('📧 ส่งลิงก์ยืนยันไปที่อีเมลใหม่แล้ว', 'success', 6000)
    })
  }

  function renderActivity(el) {
    if (activityLogs === null) {
      el.innerHTML = `<div class="card" style="padding:14px;max-width:600px"><div class="empty-state"><div class="empty-icon">⏳</div><div class="empty-title">กำลังโหลด...</div></div></div>`
      listDocs('audit_log', [], 'ts', 'desc', 200).then(logs => {
        activityLogs = logs.filter(l => l.user === myName)
        if (container.__routerGen !== myGen || activeTab !== 'activity') return
        renderPage()
      }).catch(() => {
        activityLogs = []
        if (container.__routerGen !== myGen || activeTab !== 'activity') return
        renderPage()
      })
      return
    }

    el.innerHTML = `
      <div class="card" style="padding:14px;max-width:600px">
        <div style="font-size:0.8rem;font-weight:700;color:var(--text-muted);margin-bottom:12px">📋 กิจกรรมล่าสุด</div>
        <div style="display:flex;flex-direction:column;gap:1px">
          ${activityLogs.map(a => `
            <div style="display:flex;justify-content:space-between;align-items:center;padding:9px 4px;border-bottom:1px solid var(--border-subtle)">
              <div>
                <div style="font-size:0.81rem;font-weight:600">${ACTIVITY_LABELS[a.action] || (a.action || '•')}</div>
                <div style="font-size:0.69rem;color:var(--text-muted)">${escHtml(a.module || '-')}${a.detail ? ' · ' + escHtml(a.detail) : ''}</div>
              </div>
              <div style="font-size:0.69rem;color:var(--text-muted);text-align:right;white-space:nowrap">${a.ts ? timeAgo(a.ts) : '-'}</div>
            </div>
          `).join('')}
          ${!activityLogs.length ? `<div style="text-align:center;padding:24px;color:var(--text-muted);font-size:0.8rem">ยังไม่มีกิจกรรม</div>` : ''}
        </div>
      </div>
    `
  }

  renderPage()
}

function row(l, v) {
  return `<div style="display:flex;justify-content:space-between;font-size:0.79rem;padding:6px 0;border-bottom:1px solid var(--border-subtle)">
    <span style="color:var(--text-muted)">${l}</span><span style="font-weight:600">${v}</span>
  </div>`
}
