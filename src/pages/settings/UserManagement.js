/**
 * User Management — สร้าง/จัดการบัญชีพนักงาน (เชื่อม Firebase Auth จริง)
 * Route: /settings/users-manage
 * กติกา: สร้าง user ได้เฉพาะ owner/admin/manager และสร้างได้เฉพาะระดับที่ "ต่ำกว่า" ตัวเองเท่านั้น
 */
import { formatDate, timeAgo } from '../../utils/format.js'
import { openModal, confirmDialog } from '../../utils/modal.js'
import { showToast, getState } from '../../core/store.js'
import { listLive, updateDocData, seedDemoData, backfillUserCompanyIds, hardDeleteDoc } from '../../core/db.js'
import { companyScopeFilters } from '../../core/companyScope.js'
import { createStaffAccount, sendStaffPasswordReset, updateCompanyMemberships } from '../../core/auth.js'
import { getPositions } from '../../data/masterData.js'
import { navigate } from '../../core/router.js'
import { isProgramOwner } from '../../core/hierarchy.js'
import { genPassword } from '../../utils/secureRandom.js'
import { escHtml as __escA } from '../../utils/escape.js'
import { escHtml as esc } from '../../utils/escape.js'
import { leftButActive } from '../../utils/leftActive.js'
import { kpi } from '../../utils/kpiCard.js'

const ROLES = {
  owner:   { label: 'เจ้าของ',      icon: '🏆', level: 100 },
  admin:   { label: 'แอดมิน',       icon: '🔑', level: 90 },
  manager: { label: 'ผู้จัดการ',    icon: '🎯', level: 70 },
  finance: { label: 'การเงิน',      icon: '💰', level: 60 },
  hr:      { label: 'HR',           icon: '👨‍💼', level: 60 },
  sales:   { label: 'เซลส์',        icon: '💼', level: 40 },
  service: { label: 'ช่าง/บริการ',  icon: '🔧', level: 40 },
  staff:   { label: 'พนักงาน',      icon: '👤', level: 20 },
}
const MIN_CREATE_LEVEL = 60

// สิทธิ์แบบจำกัดเวลา — เผื่อพนักงานชั่วคราว/ผู้รับเหมา/ผู้ตรวจสอบบัญชีที่ควรมีสิทธิ์แค่ช่วงเวลาหนึ่ง
// บังคับใช้จริงที่ Firestore Rules (accessExpiresAt) ไม่ใช่แค่ซ่อนปุ่มที่ UI
const EXPIRY_OPTIONS = [
  { days: null, label: 'ไม่จำกัดเวลา' },
  { days: 1,    label: '1 วัน' },
  { days: 7,    label: '7 วัน' },
  { days: 30,   label: '30 วัน' },
  { days: 90,   label: '90 วัน' },
  { days: 180,  label: '180 วัน' },
]

function computeExpiry(days) {
  const n = Number(days)
  return n > 0 ? new Date(Date.now() + n * 86400000) : null
}

// คืนค่า null ถ้าไม่มีวันหมดอายุ (ใช้งานได้ตลอด) — ไม่ใช่ null = { daysLeft, expired }
function expiryInfo(u) {
  if (!u.accessExpiresAt) return null
  const d = u.accessExpiresAt?.toDate ? u.accessExpiresAt.toDate() : new Date(u.accessExpiresAt)
  const daysLeft = Math.ceil((d.getTime() - Date.now()) / 86400000)
  return { daysLeft, expired: daysLeft < 0 }
}

function canCreate(myRole, targetRole) {
  const myLevel = ROLES[myRole]?.level || 0
  const targetLevel = ROLES[targetRole]?.level || 0
  return myLevel >= MIN_CREATE_LEVEL && myLevel > targetLevel
}

export default async function UserManagementPage(container) {
  const myGen = container.__routerGen
  seedDemoData()

  const me = getState('user') || {}
  const myRole = me.role || 'staff'
  const myLevel = ROLES[myRole]?.level || 0
  const canCreateUsers = myLevel >= MIN_CREATE_LEVEL

  let users = []
  let companiesList = []
  let staffList = []
  let loading = true, q = '', qt = 0

  async function loadData() {
    loading = true
    try { users = await listLive('users', [], 'createdAt', 'desc', 200) } catch (e) { users = [] }
    try { companiesList = await listLive('org_companies', [], 'name', 'asc', 100) } catch (e) { companiesList = [] }
    // (v1.0.451) เดิมหน้านี้ไม่รู้จักข้อมูลพนักงาน (HR) เลย — บัญชี login กับข้อมูลพนักงานดูเป็นคนละระบบ
    // แยกขาดจากกัน ทั้งที่จริงเชื่อมกันผ่าน staff.uid (v1.0.430) ตามที่ขอ "บัญชีผู้ใช้ต้องสัมพันธ์กับข้อมูล
    // พนักงาน" — โหลดมาเพื่อโชว์สถานะการเชื่อมโยงให้เห็นชัดเจนตรงนี้เลย ไม่ต้องเดา/สลับหน้าไปเช็คเอง
    try { staffList = (await listLive('staff', companyScopeFilters(), 'createdAt', 'desc', 500)).filter(s => !s.deleted) } catch (e) { staffList = [] }
    loading = false
    if (container.__routerGen === myGen) render()
  }

  function render() {
    if (loading) {
      container.innerHTML = `<div class="page-content"><div class="empty-state"><div class="empty-icon">⏳</div><div class="empty-title">กำลังโหลด...</div></div></div>`
      return
    }
    // (v1.0.3317) แบ่งเป็นรอกำหนดสิทธิ์ · ใช้งาน · เข้าไม่ได้ ค้นหาได้ และการ์ดอ่านง่ายบนมือถือ
    const nameOf = u => u.displayName || u.email || 'ไม่มีชื่อ', left = leftButActive(staffList, users)
    const state = u => u.role === 'pending' ? 'new' : u.active === false ? 'off' : expiryInfo(u)?.expired ? 'exp' : 'on'
    const hit = users.filter(u => !q || [nameOf(u), u.email, ROLES[u.role]?.label].join(' ').toLowerCase().includes(q))
    const lists = [['⏳ รอกำหนดสิทธิ์', hit.filter(u => state(u) === 'new')], ['✅ ใช้งานได้', hit.filter(u => state(u) === 'on').sort((x, y) => (ROLES[y.role]?.level || 0) - (ROLES[x.role]?.level || 0) || nameOf(x).localeCompare(nameOf(y), 'th'))], ['⛔ เข้าระบบไม่ได้', hit.filter(u => ['off', 'exp'].includes(state(u)))]]
    const card = u => {
      const st = state(u), r = ROLES[u.role] || {}, exp = expiryInfo(u), mine = canCreate(myRole, u.role), n = esc(nameOf(u)), staff = staffList.find(x => x.uid === u.id)
      const firms = (u.companyMemberships || []).map(m => companiesList.find(c => c.id === m.companyId)?.name).filter(Boolean)
      return `<div class="card" style="padding:14px 16px;--tone:var(--${{ new: 'warning', on: 'success', off: 'danger', exp: 'danger' }[st]})">
        <div style="display:flex;justify-content:space-between;gap:10px"><b style="min-width:0;overflow-wrap:anywhere">${n}${u.id === me.uid ? ' <span style="font-weight:400;color:var(--text-muted)">(คุณ)</span>' : ''}</b><span style="flex:none;font-size:0.84rem">${st === 'new' ? 'สมัครใหม่' : `${r.icon || ''} ${esc(r.label || u.role || '')}`}</span></div>
        <div style="font-size:0.82rem;color:var(--text-muted);overflow-wrap:anywhere;margin-top:2px">${esc(u.email || '')}${firms.length ? ` · ${esc(firms.join(', '))}` : ''}</div>
        <div style="font-size:0.82rem;margin-top:5px">${st === 'off' ? '<span style="color:var(--danger)">ระงับอยู่</span>' : st === 'exp' ? '<span style="color:var(--danger)">สิทธิ์หมดอายุแล้ว</span>' : exp ? `<span style="color:var(--warning)">สิทธิ์เหลือ ${exp.daysLeft} วัน</span>` : ''}${st !== 'new' && !staff ? `${exp || st === 'off' ? ' · ' : ''}<button type="button" class="btn btn-ghost btn-xs staff-link-btn" style="color:var(--warning);padding-left:0">ยังไม่ผูกกับทะเบียนพนักงาน</button>` : ''}</div>
        ${mine ? `<div style="display:flex;gap:7px;flex-wrap:wrap;margin-top:10px"><button class="btn btn-sm btn-primary setrole-btn" data-uid="${u.id}" data-name="${n}">✏️ ${st === 'new' ? 'กำหนดสิทธิ์' : 'แก้ไข'}</button>
          ${st === 'off' ? `<button class="btn btn-sm btn-success toggle-btn" data-uid="${u.id}" data-active="false">✅ เปิดใช้</button>` : ''}${st === 'exp' ? `<button class="btn btn-sm btn-secondary renew-btn" data-uid="${u.id}" data-name="${n}">🔄 ต่ออายุ</button>` : ''}
          <button class="btn btn-sm btn-secondary um-more" data-uid="${u.id}">เพิ่มเติม</button></div>` : u.id === me.uid ? '' : '<div style="font-size:0.8rem;color:var(--text-muted);margin-top:8px">🔒 ตำแหน่งเท่ากับหรือสูงกว่าคุณ</div>'}
      </div>`
    }
    container.innerHTML = `<div class="page-content animate-slide fx-page">
      <section class="fx-hero fx-compact"><div class="page-header"><div><div class="page-title">👥 ผู้ใช้ระบบ</div><div class="page-subtitle">ใครเข้าระบบได้ ทำอะไรได้บ้าง</div></div><div class="page-actions"><button class="btn btn-secondary" id="goto-staff-btn">🪪 ทะเบียนพนักงาน</button>${canCreateUsers ? '<button class="btn btn-primary" id="add-user-btn">+ สร้างบัญชี</button>' : ''}</div></div></section>
      ${left.length ? `<div class="card" style="padding:12px 16px;margin-bottom:12px;--tone:var(--danger);display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap"><span style="flex:1 1 240px"><b>ลาออกแล้วแต่ยังเข้าระบบได้ ${left.length} คน</b> ${esc(left.slice(0, 4).map(x => x.name).join(', '))}${left.length > 4 ? ` และอีก ${left.length - 4} คน` : ''}</span><button class="btn btn-danger btn-sm" id="left-active-off">⛔ ระงับทั้งหมด</button></div>` : ''}
      <div class="kpi-grid" style="grid-template-columns:repeat(3,1fr);margin-bottom:14px">${kpi('✅ ใช้งานได้', users.filter(u => state(u) === 'on').length, 'success')}${kpi('⏳ รอกำหนดสิทธิ์', users.filter(u => state(u) === 'new').length, users.some(u => state(u) === 'new') ? 'warning' : 'secondary')}${kpi('⛔ เข้าไม่ได้', users.filter(u => ['off', 'exp'].includes(state(u))).length, 'secondary')}</div>
      ${users.length > 6 || q ? `<input class="input" type="search" id="um-q" value="${__escA(q)}" placeholder="🔍 ชื่อ อีเมล หรือตำแหน่ง" aria-label="ค้นหาผู้ใช้">` : ''}
      ${lists.map(([t, l]) => l.length ? `<div style="font-weight:700;margin:16px 0 8px">${t} <span style="font-weight:400;color:var(--text-muted)">${l.length}</span></div><div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(min(320px,100%),1fr));gap:10px">${l.map(card).join('')}</div>` : '').join('')}
      ${!hit.length ? `<div class="card empty-state" style="padding:30px;margin-top:14px"><div class="empty-title">${q ? 'ไม่เจอผู้ใช้ที่ค้นหา' : 'ยังโหลดรายชื่อไม่ได้ หรือยังไม่มีผู้ใช้'}</div></div>` : ''}
      <div style="font-size:0.82rem;color:var(--text-muted);margin-top:16px">${canCreateUsers ? 'สร้างและแก้ได้เฉพาะบัญชีที่ตำแหน่งต่ำกว่าคุณ บัญชีที่ถูกระงับจะหลุดจากระบบทันที' : 'ผู้จัดการขึ้นไปเป็นคนสร้างและแก้บัญชี'}</div>
      ${['owner', 'admin'].includes(myRole) ? '<button class="btn btn-ghost btn-sm" id="backfill-companyids-btn" style="margin-top:6px">🔧 เติมบริษัทให้บัญชีเก่า</button>' : ''}
    </div>`
    const sq = document.getElementById('um-q')
    sq?.addEventListener('input', () => { q = sq.value.trim().toLowerCase(); clearTimeout(qt); qt = setTimeout(() => { render(); const i = document.getElementById('um-q'); i?.focus(); i?.setSelectionRange(i.value.length, i.value.length) }, 250) })
    container.querySelectorAll('.um-more').forEach(b => b.addEventListener('click', () => {
      const u = users.find(x => x.id === b.dataset.uid), st = state(u), n = esc(nameOf(u))
      const { el, close } = openModal({ title: n, size: 'sm', footer: '', body: `<div style="display:flex;flex-direction:column;gap:8px">
        <button class="btn btn-secondary resetpw-btn" data-uid="${u.id}" data-email="${esc(u.email)}">🔑 ส่งอีเมลตั้งรหัสใหม่</button>
        ${st !== 'new' ? `<button class="btn btn-secondary renew-btn" data-uid="${u.id}" data-name="${n}">🔄 ${u.accessExpiresAt ? 'ต่ออายุสิทธิ์' : 'ตั้งวันหมดอายุสิทธิ์'}</button>` : ''}
        ${st === 'on' ? `<button class="btn btn-danger toggle-btn" data-uid="${u.id}" data-active="true">⛔ ระงับบัญชี</button>` : ''}
        ${isProgramOwner() && u.id !== me.uid ? `<button class="btn btn-ghost delete-user-btn" data-uid="${u.id}" data-name="${n}" style="color:var(--danger)">🗑 ลบบัญชีถาวร</button>` : ''}</div>` })
      bindRow(el, close)
    }))

    document.getElementById('add-user-btn')?.addEventListener('click', openCreateForm)
    document.getElementById('goto-staff-btn')?.addEventListener('click', () => navigate('/hr/staff'))
    document.getElementById('backfill-companyids-btn')?.addEventListener('click', async (e) => {
      const btn = e.currentTarget
      btn.disabled = true; btn.innerHTML = '<span class="spinner spinner-sm"></span> กำลังเติม...'
      try {
        const result = await backfillUserCompanyIds()
        showToast(`✅ เติม companyIds สำเร็จ ${result.migrated} คน (ข้าม ${result.skipped} คนที่มีอยู่แล้ว)${result.errors.length ? ` — พลาด ${result.errors.length} คน` : ''}`, result.errors.length ? 'warning' : 'success', 8000)
        await loadData()
      } catch {
        showToast('เติมข้อมูลไม่สำเร็จ', 'error')
      } finally {
        btn.disabled = false; btn.innerHTML = '🔧 เติม companyIds บัญชีเก่า'
      }
    })
    bindRow(container)
    container.querySelectorAll('.staff-link-btn').forEach(b => b.addEventListener('click', () => navigate('/hr/staff')))
    // (v1.0.3079) ระงับบัญชีพนักงานที่พ้นสภาพแล้วทีเดียว
    document.getElementById('left-active-off')?.addEventListener('click', async e => {
      const L = leftButActive(staffList, users)
      if (!L.length || !await confirmDialog({ title: 'ระงับบัญชี', message: `ระงับบัญชีเข้าระบบของ <b>${L.length}</b> คนที่พ้นสภาพแล้ว?<br>${L.map(x => esc(x.name)).join('<br>')}`, confirmText: '⛔ ระงับ', danger: true })) return
      e.currentTarget.disabled = true
      let ok = 0
      for (const x of L) { try { await updateDocData('users', x.uid, { active: false }); ok++ } catch {} }
      showToast(ok === L.length ? `⛔ ระงับแล้ว ${ok} บัญชี หลุดจากระบบทันที` : `ระงับได้ ${ok}/${L.length} บัญชี (บางบัญชีไม่มีสิทธิ์แก้)`, ok === L.length ? 'success' : 'warning')
      await loadData()
    })
  }

  function bindRow(scope, close = () => {}) {
    scope.querySelectorAll('.setrole-btn').forEach(b => b.addEventListener('click', () => openAssignRoleForm(b.dataset.uid, b.dataset.name)))
    scope.querySelectorAll('.renew-btn').forEach(b => b.addEventListener('click', () => { close(); openRenewForm(b.dataset.uid, b.dataset.name) }))
    scope.querySelectorAll('.resetpw-btn').forEach(b => b.addEventListener('click', () => { close(); confirmResetPw(b.dataset.email) }))
    scope.querySelectorAll('.toggle-btn').forEach(b => b.addEventListener('click', async () => {
      close()
      const nowActive = b.dataset.active !== 'true'
      try {
        await updateDocData('users', b.dataset.uid, { active: nowActive })
        showToast(nowActive ? '✅ เปิดใช้งานบัญชีแล้ว' : '⛔ ระงับแล้ว บัญชีนี้หลุดจากระบบทันที', nowActive ? 'success' : 'warning')
        await loadData()
      } catch (e) { showToast('บันทึกไม่สำเร็จ: ' + (e?.message || 'เกิดข้อผิดพลาดไม่ทราบสาเหตุ'), 'error', 8000) }
    }))
    scope.querySelectorAll('.delete-user-btn').forEach(b => b.addEventListener('click', async () => {
      close()
      const uid = b.dataset.uid, name = b.dataset.name
      const ok = await confirmDialog({
        title: '🗑️ ลบบัญชีผู้ใช้',
        message: `ลบบัญชีของ "${name}" ถาวร — ผู้ใช้จะเข้าระบบไม่ได้อีกต่อไปทันที (ข้อมูลพนักงาน/HR ที่เชื่อมกันไว้ ถ้ามี จะไม่ถูกลบ แค่หลุดการเชื่อมโยงกับบัญชี login เท่านั้น) การลบนี้ย้อนกลับไม่ได้ ต้องการดำเนินการหรือไม่?`,
        confirmText: 'ลบถาวร', danger: true,
      })
      if (!ok) return
      try {
        await hardDeleteDoc('users', uid)
        showToast(`✅ ลบบัญชี ${name} แล้ว`, 'success')
        await loadData()
      } catch (e) { showToast('ลบไม่สำเร็จ: ' + (e?.message || 'เกิดข้อผิดพลาดไม่ทราบสาเหตุ'), 'error', 8000) }
    }))
  }

  function openCreateForm() {
    const creatable = Object.entries(ROLES).filter(([k]) => canCreate(myRole, k))
    const suggested = genPassword()
    openModal({
      title: '+ สร้างบัญชีพนักงานใหม่',
      size: 'md',
      body: `<div style="display:grid;grid-template-columns:1fr 1fr;gap:12px">
        <div class="input-group"><label class="input-label">ชื่อ-นามสกุล *</label><input class="input" id="nu-name"></div>
        <div class="input-group"><label class="input-label">อีเมล (ใช้ login) *</label><input class="input" type="email" id="nu-email" placeholder="name@lamom.one"></div>
        <div class="input-group" style="grid-column:1/-1"><label class="input-label">ระดับสิทธิ์ * <span style="font-size:0.65rem;color:var(--text-muted)">(ต่ำกว่าคุณเท่านั้น)</span></label>
          <select class="input" id="nu-role">${creatable.map(([k,v])=>`<option value="${__escA(k)}">${v.icon} ${v.label}</option>`).join('')}</select>
        </div>
        <div class="input-group" style="grid-column:1/-1"><label class="input-label">ระยะเวลาสิทธิ์ <span style="font-size:0.65rem;color:var(--text-muted)">(เผื่อพนักงานชั่วคราว/ผู้รับเหมา — เลือก "ไม่จำกัดเวลา" สำหรับพนักงานประจำ)</span></label>
          <select class="input" id="nu-expiry">${EXPIRY_OPTIONS.map(o=>`<option value="${o.days??''}">${o.label}</option>`).join('')}</select>
        </div>
        <div class="input-group"><label class="input-label">บริษัท <span style="font-size:0.65rem;color:var(--text-muted)">(ถ้าดูแลหลายบริษัท เพิ่มทีหลังได้จากหน้า "กำหนดสิทธิ์")</span></label>
          <select class="input" id="nu-company"><option value="">— ไม่ระบุ —</option>${companiesList.map(c=>`<option value="${__escA(c.id)}">${esc(c.name)}</option>`).join('')}</select>
        </div>
        <div class="input-group"><label class="input-label">แผนก</label>
          <input class="input" id="nu-department" placeholder="เช่น ขาย, บัญชี, HR"></div>
        <div class="input-group" style="grid-column:1/-1"><label class="input-label">ตำแหน่ง <span style="font-size:0.65rem;color:var(--text-muted)">(เลือกจากรายชื่อมาตรฐาน หรือพิมพ์เองได้ — แก้รายชื่อมาตรฐานได้ที่ Settings > Master Data)</span></label>
          <input class="input" id="nu-position" list="position-options" placeholder="เช่น เซลส์">
          <datalist id="position-options">${getPositions().map(p => `<option value="${esc(p)}">`).join('')}</datalist>
        </div>
        <div class="input-group" style="grid-column:1/-1"><label class="input-label">รหัสผ่านชั่วคราว *</label>
          <div style="display:flex;gap:6px">
            <input class="input" id="nu-password" value="${__escA(suggested)}" style="flex:1;font-family:monospace">
            <button type="button" class="btn btn-secondary" id="nu-gen">🎲 สุ่มใหม่</button>
          </div>
          <span style="font-size:0.65rem;color:var(--warning)">⚠️ ส่งรหัสนี้ให้ผู้ใช้ทางช่องทางปลอดภัย — แนะนำให้ผู้ใช้กด "ลืมรหัสผ่าน" เพื่อตั้งรหัสเองทันทีที่ login ครั้งแรก</span>
        </div>
      </div>`,
      confirmText: '✅ สร้างบัญชี',
      async onConfirm() {
        const name = document.getElementById('nu-name')?.value?.trim()
        const email = document.getElementById('nu-email')?.value?.trim()
        const role = document.getElementById('nu-role')?.value
        const expiryDays = document.getElementById('nu-expiry')?.value
        const password = document.getElementById('nu-password')?.value
        const companyId = document.getElementById('nu-company')?.value || null
        const department = document.getElementById('nu-department')?.value?.trim() || ''
        const position = document.getElementById('nu-position')?.value?.trim() || ''
        if (!name || !email || !password) { showToast('❗ กรอกข้อมูลให้ครบ', 'error'); return false }
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { showToast('❗ รูปแบบอีเมลไม่ถูกต้อง', 'error'); return false }
        if (password.length < 8) { showToast('❗ รหัสผ่านอย่างน้อย 8 ตัว', 'error'); return false }
        if (!canCreate(myRole, role)) { showToast('❗ คุณไม่มีสิทธิ์สร้างระดับนี้', 'error'); return false }
        try {
          const result = await createStaffAccount({ name, email, password, role, accessExpiresAt: computeExpiry(expiryDays), companyId, department, position })
          if (!result.ok) { showToast('❗ ' + result.error, 'error'); return false }
          showToast(`✅ สร้าง ${name} (${ROLES[role]?.label ?? '-'}) แล้ว`, 'success')
          await loadData()
        } catch (e) { showToast('บันทึกไม่สำเร็จ: ' + (e?.message || 'เกิดข้อผิดพลาดไม่ทราบสาเหตุ'), 'error', 8000) }
      }
    })
    setTimeout(() => {
      document.getElementById('nu-gen')?.addEventListener('click', () => {
        const el = document.getElementById('nu-password'); if (el) el.value = genPassword()
      })
    }, 100)
  }

  const KEEP_EXPIRY = '__keep__'

  function openAssignRoleForm(uid, name) {
    const creatable = Object.entries(ROLES).filter(([k]) => canCreate(myRole, k))
    const u = users.find(x => x.id === uid) || {}
    const isPendingUser = u.role === 'pending'
    const currentMemberships = u.companyMemberships || []
    const currentCompanyIds = currentMemberships.map(m => m.companyId)
    const currentDept = currentMemberships[0]?.department || ''
    const currentPos = currentMemberships[0]?.position || ''
    openModal({
      title: `✏️ แก้ไขบัญชี — ${esc(name)}`,
      size: 'sm',
      body: `<div class="input-group">
        <label class="input-label">ชื่อ-นามสกุล (แสดงในระบบ)</label>
        <input class="input" id="ar-name" value="${esc(u.displayName || '')}">
      </div>
      <div class="input-group" style="margin-top:8px">
        <label class="input-label">อีเมล (ใช้ login)</label>
        <input class="input" value="${esc(u.email || '')}" disabled style="opacity:0.6">
        <span style="font-size:0.62rem;color:var(--text-muted)">🔒 แก้อีเมลจากหน้านี้ไม่ได้ (ข้อจำกัดของ Firebase Auth — เปลี่ยนได้เฉพาะเจ้าของบัญชีเองตอน login) ถ้าอีเมลผิดจริง ต้องลบบัญชีนี้แล้วสร้างใหม่</span>
      </div>
      <div class="input-group" style="margin-top:10px">
        <label class="input-label">ระดับสิทธิ์ *</label>
        <select class="input" id="ar-role">${creatable.map(([k,v])=>`<option value="${__escA(k)}" ${u.role===k?'selected':''}>${v.icon} ${v.label}</option>`).join('')}</select>
      </div>
      <div class="input-group" style="margin-top:10px">
        <label class="input-label">ระยะเวลาสิทธิ์ <span style="font-size:0.65rem;color:var(--text-muted)">(เผื่อพนักงานชั่วคราว/ผู้รับเหมา)</span></label>
        <select class="input" id="ar-expiry">
          <option value="${__escA(KEEP_EXPIRY)}" selected>— คงเดิมไม่เปลี่ยนแปลง —</option>
          ${EXPIRY_OPTIONS.map(o=>`<option value="${o.days??''}">${o.label}</option>`).join('')}
        </select>
        <p style="font-size:0.68rem;color:var(--text-muted);margin-top:6px">${isPendingUser ? 'อนุมัติแล้วผู้ใช้จะเข้าใช้งานระบบได้ทันทีตามสิทธิ์ที่เลือก' : 'ค่าเริ่มต้น "คงเดิม" จะไม่แตะวันหมดอายุที่ตั้งไว้อยู่แล้ว — เลือกเปลี่ยนเฉพาะตอนต้องการแก้จริงๆ'}</p>
      </div>
      ${companiesList.length ? `
      <div class="input-group" style="margin-top:10px">
        <label class="input-label">บริษัทที่ดูแล + หัวหน้างานต่อบริษัท <span style="font-size:0.65rem;color:var(--text-muted)">(1 คนทำงานหลายบริษัทได้ และมีหัวหน้าต่างกันในแต่ละบริษัทได้ — เผื่อพนักงาน shared-service เช่น HR/บัญชี)</span></label>
        <div style="display:flex;flex-direction:column;gap:6px;max-height:220px;overflow-y:auto;border:1px solid var(--border);border-radius:var(--radius-sm);padding:8px">
          ${companiesList.map(c => {
            const membership = currentMemberships.find(m => m.companyId === c.id)
            return `<div style="display:flex;align-items:center;gap:8px;padding:4px 0;border-bottom:1px solid var(--border)">
              <label style="display:flex;align-items:center;gap:6px;font-size:0.8rem;flex:1"><input type="checkbox" class="ar-company-cb" value="${__escA(c.id)}" ${membership?'checked':''}> ${esc(c.name)}</label>
              <select class="input ar-company-manager" data-company="${c.id}" style="width:150px;font-size:0.7rem">
                <option value="">— ไม่มีหัวหน้า —</option>
                ${users.filter(u => u.id !== uid).map(x => `<option value="${__escA(x.id)}" ${membership?.managerId===x.id?'selected':''}>${esc(x.displayName||x.email)}</option>`).join('')}
              </select>
            </div>`
          }).join('')}
        </div>
      </div>
      <div class="input-group" style="margin-top:10px;display:grid;grid-template-columns:1fr 1fr;gap:8px">
        <div><label class="input-label">แผนก</label><input class="input" id="ar-department" value="${esc(currentDept)}" placeholder="เช่น ขาย, บัญชี, HR"></div>
        <div><label class="input-label">ตำแหน่ง</label><input class="input" id="ar-position" list="ar-position-options" value="${esc(currentPos)}" placeholder="เช่น เซลส์"><datalist id="ar-position-options">${getPositions().map(p => `<option value="${esc(p)}">`).join('')}</datalist></div>
      </div>
      ${(u.role !== 'owner' && u.role !== 'admin') ? `
      <div class="input-group" style="margin-top:10px">
        <label style="display:flex;align-items:center;gap:6px;font-size:0.8rem">
          <input type="checkbox" id="ar-groupwide" ${u.groupWide ? 'checked' : ''}>
          เห็นข้อมูลทุกบริษัท (Group-wide)
        </label>
        <span style="font-size:0.65rem;color:var(--text-muted)">สำหรับ HR/การตลาด/PDI/ตรวจสอบ/หัวหน้าฝ่ายบัญชีที่ต้องดูแลทุกบริษัทจริงตามผังองค์กร — ปกติแล้วพนักงานเห็นแค่ข้อมูลบริษัทที่สังกัดเท่านั้น</span>
      </div>` : ''}` : ''}`,
      confirmText: isPendingUser ? '✅ อนุมัติสิทธิ์' : '✅ บันทึก',
      async onConfirm() {
        const role = document.getElementById('ar-role')?.value
        const expiryDays = document.getElementById('ar-expiry')?.value
        const newName = document.getElementById('ar-name')?.value?.trim()
        if (!newName) { showToast('❗ กรุณาใส่ชื่อ-นามสกุล', 'error'); return false }
        if (!canCreate(myRole, role)) { showToast('❗ คุณไม่มีสิทธิ์กำหนดระดับนี้', 'error'); return false }
        try {
          // (v1.0.451) ค่าเริ่มต้น "คงเดิม" ไม่ส่ง accessExpiresAt ไปใน payload เลย (ไม่ใช่ส่งเป็น null) —
          // updateDocData ใช้ Firestore updateDoc() ที่แก้เฉพาะ field ที่ระบุมาเท่านั้น ไม่แตะ field ที่ไม่ได้
          // ระบุ เดิมถ้าไม่ทำแบบนี้ เปิดหน้านี้มาแก้แค่ชื่อคนที่มีวันหมดอายุจำกัดอยู่แล้ว จะไปรีเซ็ตวันหมดอายุ
          // เป็น "ไม่จำกัดเวลา" โดยไม่ตั้งใจทุกครั้ง (ค่า default เดิมของ dropdown คือช่องแรกซึ่งคือไม่จำกัดเวลา)
          const payload = { role, active: true, displayName: newName }
          if (expiryDays !== KEEP_EXPIRY) payload.accessExpiresAt = computeExpiry(expiryDays)
          if (role !== 'owner' && role !== 'admin') payload.groupWide = document.getElementById('ar-groupwide')?.checked === true
          await updateDocData('users', uid, payload)
          if (companiesList.length) {
            const department = document.getElementById('ar-department')?.value?.trim() || ''
            const position = document.getElementById('ar-position')?.value?.trim() || ''
            const checkedIds = [...document.querySelectorAll('.ar-company-cb:checked')].map(cb => cb.value)
            const companyMemberships = checkedIds.map(companyId => ({
              companyId, role, department, position,
              managerId: document.querySelector(`.ar-company-manager[data-company="${companyId}"]`)?.value || null,
            }))
            // (v1.0.444) บั๊กจริงที่พบ — updateCompanyMemberships() ไม่เคย throw เอง (internal try/catch คืนค่า
            // {ok:false,error} แทน) แต่โค้ดเดิมไม่เคยเช็คผลลัพธ์เลย ถ้าล้มเหลว (เช่น permission-denied) หน้าจอ
            // จะยังขึ้น "✅ กำหนดสิทธิ์แล้ว" ทั้งที่บริษัท/แผนก/ตำแหน่ง/หัวหน้างานที่เพิ่งตั้งไม่ได้ถูกบันทึกจริง
            // เลย — ผู้ใช้เห็นว่า "สำเร็จ" ตลอดแม้ตั้งค่าไม่ได้จริงตามที่รายงาน
            const cmResult = await updateCompanyMemberships(uid, companyMemberships)
            if (!cmResult.ok) { showToast('❗ กำหนดสิทธิ์ระดับสำเร็จ แต่บันทึกบริษัท/แผนก/ตำแหน่งไม่สำเร็จ: ' + cmResult.error, 'error', 8000); await loadData(); return }
          }
          showToast(isPendingUser ? `✅ กำหนดสิทธิ์ ${ROLES[role]?.label ?? '-'} ให้ ${newName} แล้ว` : `✅ บันทึกข้อมูลบัญชี ${newName} แล้ว`, 'success')
          await loadData()
        } catch (e) { showToast('บันทึกไม่สำเร็จ: ' + (e?.message || 'เกิดข้อผิดพลาดไม่ทราบสาเหตุ'), 'error', 8000) }
      }
    })
  }

  function openRenewForm(uid, name) {
    openModal({
      title: `🔄 ต่ออายุสิทธิ์ — ${esc(name)}`,
      size: 'sm',
      body: `<div class="input-group">
        <label class="input-label">ระยะเวลาสิทธิ์ใหม่ *</label>
        <select class="input" id="rn-expiry">${EXPIRY_OPTIONS.map(o=>`<option value="${o.days??''}">${o.label}</option>`).join('')}</select>
        <p style="font-size:0.68rem;color:var(--text-muted);margin-top:6px">นับเวลาใหม่จากตอนนี้ (ไม่ใช่ต่อจากวันหมดอายุเดิม) — เลือก "ไม่จำกัดเวลา" เพื่อยกเลิกวันหมดอายุถาวร</p>
      </div>`,
      confirmText: '✅ บันทึก',
      async onConfirm() {
        const expiryDays = document.getElementById('rn-expiry')?.value
        try {
          await updateDocData('users', uid, { accessExpiresAt: computeExpiry(expiryDays) })
          showToast(expiryDays ? `✅ ต่ออายุสิทธิ์ ${name} แล้ว` : `✅ ยกเลิกวันหมดอายุของ ${name} แล้ว (ใช้งานได้ตลอด)`, 'success')
          await loadData()
        } catch (e) { showToast('บันทึกไม่สำเร็จ: ' + (e?.message || 'เกิดข้อผิดพลาดไม่ทราบสาเหตุ'), 'error', 8000) }
      }
    })
  }

  async function confirmResetPw(email) {
    const r = await sendStaffPasswordReset(email)
    if (r.ok) showToast('📧 ส่งอีเมลลิงก์ตั้งรหัสผ่านใหม่ไปที่ ' + email + ' แล้ว', 'success')
    else showToast('❗ ' + r.error, 'error')
  }

  await loadData()
}

