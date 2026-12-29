/**
 * Org Chart — แผนผังองค์กร
 * Route: /hr/orgchart
 */
import { openModal, confirmDialog } from '../../utils/modal.js'
import { listDocs, updateDocData } from '../../core/db.js'
import { getState, showToast } from '../../core/store.js'
import { companyScopeFilters } from '../../core/companyScope.js'
import { getVisibilityScope, scopeIncludesStaff, staffManagerIds } from '../../core/hierarchy.js'
import { ROLES } from './Staff.js'
import { escHtml as esc } from '../../utils/escape.js'
import { kpi } from '../../utils/kpiCard.js'

const DEPT_COLORS = {
  'ผู้บริหาร': '#8b5cf6',
  'ฝ่ายขาย': '#3b82f6',
  'ฝ่ายบริการ': '#f59e0b',
  'ฝ่ายการเงิน': '#10b981',
  'ฝ่าย HR': '#ec4899',
  'ฝ่าย IT': '#ef4444',
  'อื่นๆ': '#6b7280',
}
const ROLE_ICON = { owner: '👑', admin: '🛡', manager: '👔', sales: '🎯', service: '🔧', staff: '👤' }

// (v1.0.456) ผังองค์กรแบบ "ตามโครงสร้างบริษัทจริง" ตามภาพตัวอย่างที่เจ้าของระบบส่งมา — ต่างจาก Tree/List เดิม
// (ไล่ตาม staff.managerId ล้วนๆ) ตรงที่จัดกลุ่มตาม "ตำแหน่งงานจริง" (staff.position ตรงกับ getPositions()
// ใน src/data/masterData.js) เข้าโซนตามผังองค์กรจริงของกลุ่ม เอส.เค. ที่เจ้าของให้รายละเอียดไว้ก่อนหน้านี้ —
// แผนที่นี้ต้องตรงกับ 34 ตำแหน่งใน DEFAULTS.positions เป๊ะ ถ้าเพิ่มตำแหน่งใหม่ใน masterData.js ต้องเพิ่มที่นี่
// ด้วยไม่งั้นคนตำแหน่งใหม่จะตกไปกอง "อื่นๆ" ท้ายผัง
const COMPANY_SECTION_MAP = {
  'กรรมการผู้จัดการ/เจ้าของ': 'owner',
  'ผู้ช่วยเจ้าของกิจการ': 'assistant',
  'ผู้จัดการทีมขายหน้าร้าน': 'sales-floor', 'พนักงานขายหน้าร้าน': 'sales-floor',
  'ผู้จัดการฝ่ายขายออนไลน์': 'sales-online', 'ผู้จัดการทีมขายออนไลน์': 'sales-online', 'พนักงานขายออนไลน์': 'sales-online',
  'ผู้จัดการฝ่ายเซอร์วิส': 'service', 'ผู้จัดการ SA': 'service', 'เจ้าหน้าที่ลูกค้าสัมพันธ์': 'service',
  'เจ้าหน้าที่ BP และประกันภัย': 'service', 'หัวหน้าช่าง': 'service', 'ช่างเทคนิค': 'service',
  'เจ้าหน้าที่ธุรการ': 'admin', 'เจ้าหน้าที่สต็อกรถ': 'stock', 'เจ้าหน้าที่บัญชี': 'accounting',
  'หัวหน้าฝ่ายบัญชี': 'shared', 'เจ้าหน้าที่บุคคล (HR)': 'shared', 'ผู้จัดการฝ่ายบุคคล (HR)': 'shared',
  'เจ้าหน้าที่ PDI และแต่งรถ': 'shared', 'เจ้าหน้าที่ทะเบียนและประกันภัยรถใหม่': 'shared', 'เจ้าหน้าที่ตรวจสอบ': 'shared',
  'เจ้าหน้าที่การตลาด': 'shared', 'ผู้จัดการฝ่ายการตลาด': 'shared', 'นักออกแบบกราฟฟิก': 'shared',
}
const SERVICE_ROLE_LABEL = {
  'ผู้จัดการฝ่ายเซอร์วิส': 'ผู้จัดการฝ่ายเซอร์วิส', 'ผู้จัดการ SA': 'ผู้จัดการ SA',
  'เจ้าหน้าที่ลูกค้าสัมพันธ์': 'ลูกค้าสัมพันธ์ (SA)', 'เจ้าหน้าที่ BP และประกันภัย': 'BP และประกันภัย',
  'หัวหน้าช่าง': 'หัวหน้าช่าง', 'ช่างเทคนิค': 'ช่าง',
}
const BRAND_COLORS = ['#1e3a5f', '#0d9488', '#15803d', '#7c3aed', '#b45309', '#be123c']
function brandColor(i) { return BRAND_COLORS[i % BRAND_COLORS.length] }

// (v1.0.326) เดิมทั้งแผนผังเป็นคน 13 คนที่แต่งขึ้นตายตัว (ORG_DATA) ไม่เกี่ยวกับพนักงานจริงเลย — ดึงจำนวน
// พนักงานจริงมาโชว์แค่ badge "พนักงานจริง N คน" แต่ไม่ได้ใช้สร้างแผนผังจริง แก้ให้สร้างแผนผังจากพนักงานจริง
// ทั้งหมด โดยใช้ field ใหม่ managerId (เพิ่มไว้ที่ฟอร์มพนักงานใน Staff.js — เลือก "หัวหน้างาน" ได้) จับคู่
// สายบังคับบัญชาจริง คนที่ยังไม่ได้ตั้งหัวหน้างานไว้ (หรือ managerId ไม่ตรงกับใครในระบบ) จะถือเป็นระดับบนสุด
export default async function OrgChartPage(container) {
  const myGen = container.__routerGen
  let selectedDept = 'all'
  let selectedCompany = 'all' // 'all' = สายบังคับบัญชาหลัก (staff.managerId) — ไม่แยกตามบริษัท
  let viewMode = 'company'
  let staff = []
  let companiesList = []
  // uid → users doc — เชื่อมกับ staff.uid (v1.0.430) เพื่ออ่าน companyMemberships[].managerId ต่อบริษัท
  // อ่าน collection users ทั้งหมดได้แค่ owner/admin/manager ตาม Firestore Rules — พลาดได้ (เช่นบัญชี sales/
  // service ทั่วไปเปิดหน้านี้) ไม่กระทบมุมมองหลัก แค่จะไม่มีตัวเลือกแยกตามบริษัทให้เลือกเท่านั้น
  let usersByUid = {}

  try {
    const docs = await listDocs('staff', companyScopeFilters(), 'firstName', 'asc', 500)
    if (container.__routerGen !== myGen) return
    staff = docs.filter(s => !s.deleted && s.status !== 'inactive') // (v1.0.3086) ผังองค์กรไม่ต้องมีคนที่ออกแล้ว
  } catch {}
  try { companiesList = await listDocs('org_companies', [], 'name', 'asc', 100) } catch {}

  // (v1.0.468) "ลากวางตั้งค่าเชื่อมโยงได้" ตามที่ขอ — ให้สิทธิ์เปลี่ยนหัวหน้างานจริงผ่านการลากวางเฉพาะ role ที่
  // แก้ไข staff.managerId ได้อยู่แล้วตาม Firestore Rules (isHR() = owner/admin/manager/hr) กันไม่ให้เซลส์/ช่าง
  // ทั่วไปที่เปิดหน้านี้มาดูทีมตัวเองไปลากเปลี่ยนโครงสร้างองค์กรคนอื่นได้โดยไม่ตั้งใจ
  const myRole = getState('role') || getState('user')?.role || 'staff'
  const canReorg = ['owner', 'admin', 'manager', 'hr'].includes(myRole)
  try {
    const users = await listDocs('users', [], 'createdAt', 'desc', 500)
    usersByUid = Object.fromEntries(users.map(u => [u.id, u]))
  } catch {}

  // (v1.0.465) "ระดับสิทธิ์ผู้ใช้งานเห็นเฉพาะผู้ใต้บังคับบัญชาลงไปเท่านั้น...อิงจากผังองค์กร" — companyScopeFilters()
  // ด้านบนกรองแค่ระดับบริษัท ต้องกรองซ้ำอีกชั้นตามสายบังคับบัญชาจริง เจ้าของโปรแกรม/แอดมิน/เจ้าของบริษัทไม่ถูก
  // กรองชั้นนี้ (ดู getVisibilityScope()) — และตัดตัวเลือกบริษัทในดรอปดาวน์ให้เหลือเฉพาะที่ตัวเองมีสิทธิ์เห็นด้วย
  try {
    const scope = await getVisibilityScope()
    staff = staff.filter(s => scopeIncludesStaff(scope, s))
    if (!scope.unrestricted && scope.companyIds?.length) {
      companiesList = companiesList.filter(c => scope.companyIds.includes(c.id))
    }
  } catch {}

  // (v1.0.431) พนักงาน 1 คนทำงานหลายบริษัทได้ และมีหัวหน้าต่างกันในแต่ละบริษัท (companyMemberships[].managerId
  // ที่เพิ่มไว้ v1.0.430) — เดิมแผนผังใช้ staff.managerId เดียวตายตัวทั้งระบบเสมอ ไม่แยกตามบริษัทเลย ตอนนี้ถ้า
  // เลือกบริษัทใดบริษัทหนึ่ง จะกรองเฉพาะพนักงานที่สังกัดบริษัทนั้นจริง (ผ่าน companyMemberships หรือ staff.
  // companyId เดิม) แล้วต่อสายบังคับบัญชาตาม managerId เฉพาะของบริษัทนั้นก่อน — ถ้าคนนั้นไม่มีบัญชีเชื่อม/ไม่มี
  // ข้อมูลหัวหน้าเฉพาะบริษัท จะ fallback ไปใช้ staff.managerId เดิมแทน (ไม่ตัดข้อมูลที่มีอยู่แล้วทิ้ง)
  function membershipFor(s, companyId) {
    const u = s.uid ? usersByUid[s.uid] : null
    return u?.companyMemberships?.find(m => m.companyId === companyId) || null
  }

  // (v1.0.463) พนักงาน 1 คนสังกัดได้หลายบริษัทแล้ว (companyIds array) — เก็บ fallback ให้ companyId เดี่ยวเดิม
  // ยังอ่านได้ปกติสำหรับข้อมูลก่อนหน้านี้ที่ยังไม่ถูกแก้ผ่านฟอร์มใหม่
  function staffCompanyIds(s) {
    return s?.companyIds?.length ? s.companyIds : (s?.companyId ? [s.companyId] : [])
  }
  function staffInCompany(s, companyId) {
    if (staffCompanyIds(s).includes(companyId)) return true
    return !!membershipFor(s, companyId)
  }

  function buildTree() {
    const pool = selectedCompany === 'all' ? staff : staff.filter(s => staffInCompany(s, selectedCompany))
    const byId = {}
    pool.forEach(s => { byId[s.id] = { ...s, children: [] } })
    const roots = []
    Object.values(byId).forEach(node => {
      let managerId = node.managerId
      if (selectedCompany !== 'all') {
        const membership = membershipFor(node, selectedCompany)
        if (membership?.managerId) {
          // managerId ใน companyMemberships อ้างเป็น uid ของหัวหน้า ต้องแปลงเป็น staff doc id ก่อน (Org Chart
          // ต่อสายด้วย staff doc id เสมอ) — หาไม่เจอ (หัวหน้ายังไม่มี/ยังไม่เชื่อม staff doc) ถือเป็น root
          const managerStaff = pool.find(s => s.uid === membership.managerId)
          managerId = managerStaff ? managerStaff.id : null
        }
      }
      if (managerId && byId[managerId] && managerId !== node.id) byId[managerId].children.push(node)
      else roots.push(node)
    })
    return roots
  }

  function renderPage() {
    const pool = selectedCompany === 'all' ? staff : staff.filter(s => staffInCompany(s, selectedCompany))
    const roots = buildTree()
    const depts = [...new Set(pool.map(s => s.dept).filter(Boolean))]
    const managerIds = new Set(pool.map(s => s.managerId).filter(Boolean))

    container.innerHTML = `
      <div class="page-content animate-slide fx-page">
        <section class="fx-hero fx-compact">
        <div class="page-header">
          <div>
            <div class="page-title">🏛 ผังองค์กร</div>
            <div class="page-subtitle">แผนผังองค์กร — จากข้อมูลพนักงานจริง ${staff.length} คน</div>
          </div>
          <div class="page-actions">
            <div style="display:flex;gap:6px">
              <button class="btn btn-xs ${viewMode==='company'?'btn-primary':'btn-secondary'}" id="view-company">🏢 บริษัท</button>
              <button class="btn btn-xs ${viewMode==='tree'?'btn-primary':'btn-secondary'}" id="view-tree">🌳 แผนผัง</button>
              <button class="btn btn-xs ${viewMode==='list'?'btn-primary':'btn-secondary'}" id="view-list">📋 รายการ</button>
              <button class="btn btn-xs ${viewMode==='drag'?'btn-primary':'btn-secondary'}" id="view-drag">🕸️ ลากวาง</button>
            </div>
          </div>
        </div>
        </section>

        ${!staff.length ? `<div class="empty-state"><div class="empty-icon">🏛</div><div class="empty-title">ยังไม่มีข้อมูลพนักงาน</div></div>` : viewMode === 'company' ? `
        <div style="overflow-x:auto">${renderCompanyView(staff, companiesList)}</div>
        ` : viewMode === 'drag' ? `
        <div style="overflow:auto;max-height:70vh;border:1px solid var(--border);border-radius:var(--radius-md)">${renderDragView(roots)}</div>
        ` : `
        <div class="kpi-grid" style="grid-template-columns:repeat(4,1fr);margin-bottom:16px">
          ${kpi('👥 พนักงานทั้งหมด', pool.length + ' คน', 'primary')}
          ${kpi('🏢 แผนกทั้งหมด', depts.length, 'secondary')}
          ${kpi('👔 มีผู้ใต้บังคับบัญชา', managerIds.size + ' คน', 'warning')}
          ${kpi('🌱 ระดับบนสุด', roots.length + ' คน', 'success')}
        </div>

        ${companiesList.length ? `
        <!-- Company filter — สายบังคับบัญชาต่อบริษัท (v1.0.431) -->
        <div style="display:flex;gap:4px;margin-bottom:8px;flex-wrap:wrap;align-items:center">
          <span style="font-size:0.7rem;color:var(--text-muted);margin-right:4px">🏢 บริษัท:</span>
          <button class="btn btn-xs ${selectedCompany==='all'?'btn-primary':'btn-secondary'} company-btn" data-c="all">สายบังคับบัญชาหลัก</button>
          ${companiesList.map(c => `<button class="btn btn-xs ${selectedCompany===c.id?'btn-primary':'btn-secondary'} company-btn" data-c="${c.id}">${esc(c.name)}</button>`).join('')}
        </div>
        ` : ''}

        <!-- Dept filter -->
        <div style="display:flex;gap:4px;margin-bottom:16px;flex-wrap:wrap">
          <button class="btn btn-xs ${selectedDept==='all'?'btn-primary':'btn-secondary'} dept-btn" data-d="all">ทั้งหมด</button>
          ${depts.map(d => `<button class="btn btn-xs ${selectedDept===d?'btn-primary':'btn-secondary'} dept-btn" data-d="${esc(d)}" style="color:${DEPT_COLORS[d]||'inherit'}">${esc(d)}</button>`).join('')}
        </div>

        <div style="overflow-x:auto">${viewMode === 'tree' ? renderTreeRoots(roots) : renderList(pool, depts)}</div>
        `}
      </div>
    `

    document.getElementById('view-company')?.addEventListener('click', () => { viewMode = 'company'; renderPage() })
    document.getElementById('view-tree')?.addEventListener('click', () => { viewMode = 'tree'; renderPage() })
    document.getElementById('view-list')?.addEventListener('click', () => { viewMode = 'list'; renderPage() })
    document.getElementById('view-drag')?.addEventListener('click', () => { viewMode = 'drag'; renderPage() })
    container.querySelectorAll('.company-btn').forEach(b => b.addEventListener('click', () => { selectedCompany = b.dataset.c; renderPage() }))
    container.querySelectorAll('.dept-btn').forEach(b => b.addEventListener('click', () => { selectedDept = b.dataset.d; renderPage() }))
    container.querySelectorAll('.co-box').forEach(el => el.addEventListener('click', () => {
      const ids = (el.dataset.ids || '').split(',').filter(Boolean)
      if (ids.length) openGroupDetail(el.dataset.label || '', staff.filter(s => ids.includes(s.id)))
    }))
    container.querySelectorAll('.node-card').forEach(el => el.addEventListener('click', () => {
      const s = staff.find(x => x.id === el.dataset.id); if (s) openNodeDetail(s)
    }))
    if (viewMode === 'drag') initDragView()
  }

  // (v1.0.456) ผังองค์กรตามโครงสร้างบริษัทจริง — ดูคอมเมนต์ที่ COMPANY_SECTION_MAP ด้านบน จัดกลุ่มพนักงานจริง
  // ตาม staff.position เข้าโซนต่างๆ แล้ววาดเป็นบล็อกตามภาพผังองค์กรจริงที่เจ้าของระบบส่งมา — กล่องที่ยังไม่มี
  // คนจริงในตำแหน่งนั้นแสดง "ยังไม่มีข้อมูล" ไม่ใช่ปั้นชื่อปลอมมาเติม กดกล่องเพื่อดูรายชื่อคนจริงในกล่องนั้น
  function nameOf(s) { return `${s.firstName || ''} ${s.lastName || ''}`.trim() || '—' }
  function inSection(list, sec) { return list.filter(s => COMPANY_SECTION_MAP[s.position] === sec) }
  let placed = new Set() // คนที่มีกล่องแล้ว ที่เหลือบอกไว้ใต้ผัง
  function box(label, icon, people, opts = {}) {
    people.forEach(s => placed.add(s.id))
    const ids = people.map(s => s.id).join(',')
    const color = opts.color || 'var(--primary)'
    return `
      <div class="card co-box" data-ids="${ids}" data-label="${esc(label)}" style="padding:10px 12px;cursor:${people.length?'pointer':'default'};border-top:3px solid ${color};min-width:${opts.minWidth||'128px'};text-align:center;opacity:${people.length?'1':'0.55'}">
        <div style="font-size:1.2rem">${icon}</div>
        <div style="font-weight:700;font-size:0.72rem;margin-top:4px;line-height:1.3">${esc(label)}</div>
        <div style="font-size:0.68rem;color:color-mix(in srgb, ${color} 55%, var(--text));margin-top:2px">${people.length ? people.length + ' คน' : 'ยังไม่มีข้อมูล'}</div>
        ${opts.note ? `<div style="font-size:0.6rem;color:var(--text-muted);margin-top:2px">${esc(opts.note)}</div>` : ''}
      </div>
    `
  }
  function renderCompanyView(allStaff, companies) {
    const pool = allStaff
    // (v1.0.3395) มีบริษัทเดียว คนที่ยังไม่ระบุบริษัทนับเป็นของบริษัทนั้น · เดิมหายไปจากผังเงียบ ๆ
    const inCo = (s, c) => staffCompanyIds(s).includes(c.id) || s.companyId === c.id || (companies.length === 1 && !staffCompanyIds(s).length && !s.companyId), fill = companies.length > 1 ? '1fr' : 'repeat(auto-fit,minmax(110px,1fr))'
    const owners = inSection(pool, 'owner')
    const assistants = inSection(pool, 'assistant')
    const onlineMgr = inSection(pool, 'sales-online').filter(s => s.position === 'ผู้จัดการฝ่ายขายออนไลน์')
    const onlineTeamMgr = inSection(pool, 'sales-online').filter(s => s.position === 'ผู้จัดการทีมขายออนไลน์')
    const onlineStaff = inSection(pool, 'sales-online').filter(s => s.position === 'พนักงานขายออนไลน์')
    const sharedPositions = [
      ['เจ้าหน้าที่บุคคล (HR) / ผู้จัดการฝ่ายบุคคล (HR)', '👥', s => ['เจ้าหน้าที่บุคคล (HR)', 'ผู้จัดการฝ่ายบุคคล (HR)'].includes(s.position)],
      ['PDI และแต่งรถ', '🚙', s => s.position === 'เจ้าหน้าที่ PDI และแต่งรถ'],
      ['ทะเบียนและประกันภัยรถใหม่', '🛡️', s => s.position === 'เจ้าหน้าที่ทะเบียนและประกันภัยรถใหม่'],
      ['ตรวจสอบ', '🔍', s => s.position === 'เจ้าหน้าที่ตรวจสอบ'],
      ['หัวหน้าฝ่ายบัญชี', '🧮', s => s.position === 'หัวหน้าฝ่ายบัญชี'],
      ['การตลาด', '📣', s => ['เจ้าหน้าที่การตลาด', 'ผู้จัดการฝ่ายการตลาด'].includes(s.position)],
      ['กราฟฟิก', '🎨', s => s.position === 'นักออกแบบกราฟฟิก'],
    ]

    placed = new Set([...owners, ...assistants].map(s => s.id))
    const chart = `
    <div style="min-width:${companies.length > 1 ? companies.length * 300 : 0}px">
      <div style="text-align:center;margin-bottom:14px">
        <div style="font-size:1.1rem;font-weight:800">แผนผังองค์กร${companies.length ? ' — ' + esc(companies[0]?.name?.split(' ').slice(0,2).join(' ') || '') + ' และเครือ' : ''}</div>
        <div style="font-size:0.72rem;color:var(--text-muted)">จากข้อมูลพนักงานจริง — กล่องที่ยังไม่มีคนจริงจะแสดง "ยังไม่มีข้อมูล"</div>
      </div>

      <!-- แถวเจ้าของ -->
      <div style="display:flex;justify-content:center;gap:10px;margin-bottom:6px;flex-wrap:wrap">
        ${owners.length ? owners.map(o => `
          <div class="card co-box" data-ids="${o.id}" data-label="${esc(nameOf(o))}" style="padding:10px 16px;cursor:pointer;background:#1e293b;color:white;text-align:center;min-width:140px">
            <div style="font-size:1.3rem">👑</div>
            <div style="font-weight:700;font-size:0.78rem;margin-top:4px">${esc(nameOf(o))}</div>
            <div style="font-size:0.65rem;opacity:0.8">เจ้าของบริษัท</div>
          </div>`).join('') : box('เจ้าของบริษัท', '👑', [])}
        ${assistants.length ? assistants.map(a => `
          <div class="card co-box" data-ids="${a.id}" data-label="${esc(nameOf(a))}" style="padding:10px 16px;cursor:pointer;text-align:center;min-width:130px;border:1px dashed var(--border)">
            <div style="font-size:1.1rem">🧑‍💼</div>
            <div style="font-weight:700;font-size:0.72rem;margin-top:4px">${esc(nameOf(a))}</div>
            <div style="font-size:0.62rem;color:var(--text-muted)">ผู้ช่วยเจ้าของกิจการ</div>
          </div>`).join('') : box('ผู้ช่วยเจ้าของกิจการ', '🧑‍💼', [])}
      </div>
      <div style="display:flex;justify-content:center"><div style="width:2px;height:16px;background:var(--border)"></div></div>

      <!-- แถวบริษัท/แบรนด์ -->
      <div style="display:grid;grid-template-columns:repeat(${Math.max(companies.length,1)},1fr);gap:12px;margin-bottom:16px">
        ${companies.length ? companies.map((c, i) => `
          <div class="card" style="padding:10px 14px;text-align:center;border-top:4px solid ${brandColor(i)}">
            <div style="font-weight:800;font-size:0.85rem;color:color-mix(in srgb, ${brandColor(i)} 55%, var(--text))">${esc(c.brand || c.name)}</div>
            <div style="font-size:0.68rem;color:var(--text-muted);margin-top:2px">${esc(c.name)}</div>
          </div>`).join('') : `<div class="card" style="padding:14px;text-align:center;color:var(--text-muted);font-size:0.78rem">ยังไม่มีข้อมูลบริษัท — เพิ่มได้ที่ Settings &gt; บริษัทในเครือ</div>`}
      </div>

      <!-- ฝ่ายขาย + ฝ่ายเซอร์วิส -->
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(${companies.length > 1 ? 420 : 280}px,100%),1fr));gap:14px;margin-bottom:16px">
        <div class="card" style="padding:0;overflow:hidden">
          <div style="padding:8px 12px;background:#6366f1;color:white;font-weight:700;font-size:0.8rem">🎯 ฝ่ายขาย</div>
          <div style="padding:12px">
            <div style="font-size:0.68rem;color:var(--text-muted);margin-bottom:6px">หน้าร้าน (แยกแต่ละยี่ห้อ)</div>
            <div style="display:grid;grid-template-columns:repeat(${Math.max(companies.length,1)},1fr);gap:8px;margin-bottom:12px">
              ${(companies.length ? companies : [null]).map((c, i) => {
                const floorStaff = c ? pool.filter(s => COMPANY_SECTION_MAP[s.position] === 'sales-floor' && inCo(s, c)) : []
                return `<div style="text-align:center">
                  ${c ? `<div style="font-size:0.65rem;font-weight:700;color:color-mix(in srgb, ${brandColor(i)} 55%, var(--text));margin-bottom:4px">${esc(c.brand||c.name)}</div>` : ''}
                  ${box('ผู้จัดการทีม+ลูกทีม', '👔', floorStaff, { minWidth: '100%', color: brandColor(i) })}
                </div>`
              }).join('')}
            </div>
            <div style="font-size:0.68rem;color:var(--text-muted);margin-bottom:6px">ออนไลน์ (ทุกยี่ห้อ)</div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:center">
              ${box('ผู้จัดการฝ่ายขายออนไลน์', '👔', onlineMgr, { color: '#6366f1' })}
              ${box('ผู้จัดการทีมขายออนไลน์', '🧑‍💼', onlineTeamMgr, { color: '#6366f1' })}
              ${box('พนักงานขายออนไลน์', '👤', onlineStaff, { color: '#6366f1' })}
            </div>
          </div>
        </div>
        <div class="card" style="padding:0;overflow:hidden">
          <div style="padding:8px 12px;background:#d97706;color:white;font-weight:700;font-size:0.8rem">🔧 ฝ่ายเซอร์วิส (แยกแต่ละยี่ห้อ)</div>
          <div style="padding:12px;display:grid;grid-template-columns:repeat(${Math.max(companies.length,1)},1fr);gap:8px">
            ${(companies.length ? companies : [null]).map((c, i) => {
              const svcStaff = c ? pool.filter(s => COMPANY_SECTION_MAP[s.position] === 'service' && inCo(s, c)) : []
              return `<div style="text-align:center">
                ${c ? `<div style="font-size:0.65rem;font-weight:700;color:color-mix(in srgb, ${brandColor(i)} 55%, var(--text));margin-bottom:4px">${esc(c.brand||c.name)}</div>` : ''}
                <div style="display:grid;grid-template-columns:${fill};gap:6px">${Object.keys(SERVICE_ROLE_LABEL).map(pos => box(SERVICE_ROLE_LABEL[pos], '🔧', svcStaff.filter(s => s.position === pos), { minWidth: '100%', color: brandColor(i) })).join('')}</div>
              </div>`
            }).join('')}
          </div>
        </div>
      </div>

      <!-- ธุรการ/สต๊อค/บัญชี แยกตามบริษัท -->
      <div style="display:grid;grid-template-columns:repeat(${Math.max(companies.length,1)},1fr);gap:12px;margin-bottom:16px">
        ${(companies.length ? companies : [null]).map((c, i) => `
          <div class="card" style="padding:0;overflow:hidden">
            <div style="padding:6px 10px;background:${brandColor(i)};color:white;font-weight:700;font-size:0.75rem;text-align:center">${c ? esc(c.brand||c.name) : 'ยังไม่มีบริษัท'}</div>
            <div style="padding:8px;display:grid;grid-template-columns:${fill};gap:6px">
              ${box('ฝ่ายธุรการ', '📋', c ? pool.filter(s => COMPANY_SECTION_MAP[s.position]==='admin' && inCo(s, c)) : [], { minWidth: '100%', color: brandColor(i) })}
              ${box('ฝ่ายสต๊อค', '📦', c ? pool.filter(s => COMPANY_SECTION_MAP[s.position]==='stock' && inCo(s, c)) : [], { minWidth: '100%', color: brandColor(i) })}
              ${box('ฝ่ายบัญชี', '💰', c ? pool.filter(s => COMPANY_SECTION_MAP[s.position]==='accounting' && inCo(s, c)) : [], { minWidth: '100%', color: brandColor(i) })}
            </div>
          </div>`).join('')}
      </div>

      <!-- ฝ่ายสนับสนุน ดูแลทุกบริษัท -->
      <div class="card" style="padding:0;overflow:hidden">
        <div style="padding:8px 12px;background:var(--secondary);color:white;font-weight:700;font-size:0.8rem;text-align:center">🤝 ฝ่ายสนับสนุน (ดูแลทุกบริษัท)</div>
        <div style="padding:12px;display:flex;gap:8px;flex-wrap:wrap;justify-content:center">
          ${sharedPositions.map(([label, icon, match]) => box(label, icon, pool.filter(match), { color: 'var(--secondary)' })).join('')}
        </div>
      </div>

      <div style="font-size:0.62rem;color:var(--text-muted);text-align:center;margin-top:10px">
        * โครงสร้างองค์กรอาจมีการปรับเปลี่ยนตามความเหมาะสม · ทุกฝ่ายทำงานร่วมกันเพื่อให้บรรลุเป้าหมายขององค์กร
      </div>
    </div>
    `
    const left = pool.filter(s => !placed.has(s.id))
    return chart + (!left.length ? '' : `<div class="card" style="padding:12px 14px;margin-top:14px;--tone:var(--warning)"><b>👤 ยังไม่มีที่ในผัง ${left.length} คน</b><div style="font-size:0.78rem;color:var(--text-muted);margin:2px 0 8px">เลือกตำแหน่งในหน้าพนักงานให้ตรงกับรายการ แล้วจะขึ้นในกล่องให้เอง</div><div style="display:flex;flex-wrap:wrap;gap:6px">${left.map(s => `<button class="btn btn-sm btn-secondary co-box" data-ids="${s.id}" data-label="${esc(nameOf(s))}">${esc(nameOf(s))}${s.position ? ` · ${esc(s.position)}` : ''}</button>`).join('')}</div></div>`)
  }

  function openGroupDetail(label, people) {
    openModal({
      title: `👥 ${esc(label)} (${people.length} คน)`,
      size: 'sm',
      body: people.map(s => `
        <div style="display:flex;align-items:center;gap:10px;padding:8px 0;border-bottom:1px solid var(--border)">
          <div style="font-size:1.3rem">${ROLE_ICON[s.role] || '👤'}</div>
          <div style="flex:1">
            <div style="font-weight:600;font-size:0.85rem">${esc(nameOf(s))}</div>
            <div style="font-size:0.72rem;color:var(--text-muted)">${esc(s.position || s.dept || '-')}</div>
          </div>
        </div>
      `).join(''),
    })
  }

  // (v1.0.464) มุมมอง "🕸️ ลากวาง" ตามที่ขอ ("ฝังบริษัททำเป็นแผนผังเชื่อมโยงแบบลากวางได้มีเส้นกำกับชัดเจน") —
  // จัดตำแหน่งกล่องอัตโนมัติแบบ tree layout ก่อน (ลูกอยู่แถวล่าง พ่อแม่อยู่กึ่งกลางลูกๆของตัวเอง) แล้ววาดเส้น
  // SVG เชื่อมพ่อลูกตามสายบังคับบัญชาจริง (staff.managerId) ลากกล่องจัดตำแหน่งเองได้ บันทึกตำแหน่งลง
  // localStorage อัตโนมัติ (เฉพาะเบราว์เซอร์นี้ — เป็นแค่ค่าจัดวางที่ผู้ใช้ปรับเอง ไม่ใช่ข้อมูลธุรกิจ จึงไม่จำเป็น
  // ต้องเก็บที่ Firestore) กดกล่องเฉยๆ (ไม่ลาก) เปิดรายละเอียดพนักงานคนนั้นเหมือนมุมมองอื่น
  const DRAG_STORAGE_KEY = 'lamom_orgchart_drag_positions'
  const DRAG_NODE_W = 150, DRAG_NODE_H = 64, DRAG_COL_GAP = 20, DRAG_ROW_GAP = 60
  function loadDragPositions() {
    try { return JSON.parse(localStorage.getItem(DRAG_STORAGE_KEY) || '{}') } catch { return {} }
  }
  function saveDragPosition(id, x, y) {
    const pos = loadDragPositions()
    pos[id] = { x, y }
    try { localStorage.setItem(DRAG_STORAGE_KEY, JSON.stringify(pos)) } catch {}
  }
  function clearDragPositions() {
    try { localStorage.removeItem(DRAG_STORAGE_KEY) } catch {}
  }
  function computeDragLayout(roots) {
    const saved = loadDragPositions()
    const nodes = []
    const edges = []
    let nextCol = 0
    function visit(node, depth, parentId) {
      let colX
      if (!node.children.length) {
        colX = nextCol; nextCol++
      } else {
        node.children.forEach(c => visit(c, depth + 1, node.id))
        const childXs = nodes.filter(n => n.parentId === node.id).map(n => n.colX)
        colX = childXs.length ? (Math.min(...childXs) + Math.max(...childXs)) / 2 : nextCol++
      }
      nodes.push({ id: node.id, s: node, depth, colX, parentId })
      if (parentId) edges.push({ from: parentId, to: node.id })
    }
    roots.forEach(r => visit(r, 0, null))
    nodes.forEach(n => {
      const defaultX = n.colX * (DRAG_NODE_W + DRAG_COL_GAP) + 20
      const defaultY = n.depth * (DRAG_NODE_H + DRAG_ROW_GAP) + 20
      const sv = saved[n.id]
      n.x = (typeof sv?.x === 'number') ? sv.x : defaultX
      n.y = (typeof sv?.y === 'number') ? sv.y : defaultY
    })
    // (v1.0.476) หัวหน้างานคนที่ 2 ขึ้นไป (staffManagerIds() ตัวถัดจากตัวแรก) — เดิมผังใช้แค่หัวหน้าคนแรก
    // จัดตำแหน่ง/วาดเส้นทึบ (edges ด้านบน) เท่านั้น ไม่กระทบ layout เดิม แค่เพิ่มเส้นประแยกต่างหากสำหรับ
    // หัวหน้ารองที่เหลือ (ถ้ามีในผังเดียวกัน) ไม่ทำ layout ใหม่แบบ DAG เต็มรูปแบบ (นอกขอบเขตตอนนี้)
    const nodeIds = new Set(nodes.map(n => n.id))
    const extraEdges = []
    nodes.forEach(n => {
      staffManagerIds(n.s).slice(1).forEach(mid => {
        if (nodeIds.has(mid) && mid !== n.id) extraEdges.push({ from: mid, to: n.id })
      })
    })
    return { nodes, edges, extraEdges }
  }
  function renderDragView(roots) {
    if (!roots.length) return `<div class="empty-state"><div class="empty-icon">🕸️</div><div class="empty-title">ยังไม่มีข้อมูลพนักงาน</div></div>`
    const { nodes, edges, extraEdges } = computeDragLayout(roots)
    const maxX = Math.max(400, ...nodes.map(n => n.x + DRAG_NODE_W + 40))
    const maxY = Math.max(300, ...nodes.map(n => n.y + DRAG_NODE_H + 40))
    const canReorgDrop = canReorg && selectedCompany === 'all'
    const reorgHint = canReorgDrop
      ? ' · 🔗 ลากไปวางทับกล่องอื่นเพื่อเปลี่ยนหัวหน้างานจริง (บันทึกลงระบบทันที)'
      : (canReorg ? ' · 🔒 เปลี่ยนหัวหน้างานได้เฉพาะมุมมอง "สายบังคับบัญชาหลัก" เท่านั้น' : '')
    const extraHint = extraEdges.length ? ' · ┄┄ เส้นประ = หัวหน้างานรอง (คนที่ 2 ขึ้นไป)' : ''
    return `
      <div style="margin-bottom:8px;padding:8px 12px;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px">
        <div style="font-size:0.74rem;color:var(--text-muted)">🖱️ ลากกล่องเพื่อจัดตำแหน่งเอง — บันทึกอัตโนมัติ (เฉพาะเบราว์เซอร์นี้)${reorgHint}${extraHint} · กดเฉยๆเพื่อดูรายละเอียด</div>
        <button class="btn btn-xs btn-secondary" id="drag-reset-btn">🔄 จัดเรียงใหม่</button>
      </div>
      <div id="drag-canvas" style="position:relative;width:${maxX}px;height:${maxY}px;background:var(--surface-2)">
        <svg id="drag-lines" width="${maxX}" height="${maxY}" style="position:absolute;top:0;left:0;pointer-events:none">
          ${edges.map(e => `<line data-from="${esc(e.from)}" data-to="${esc(e.to)}" x1="0" y1="0" x2="0" y2="0" stroke="var(--primary)" stroke-width="2" opacity="0.55"/>`).join('')}
          ${extraEdges.map(e => `<line data-from="${esc(e.from)}" data-to="${esc(e.to)}" x1="0" y1="0" x2="0" y2="0" stroke="var(--warning)" stroke-width="1.5" stroke-dasharray="5,4" opacity="0.55"/>`).join('')}
        </svg>
        ${nodes.map(n => {
          const s = n.s
          return `<div class="chart-node" data-id="${esc(s.id)}" style="position:absolute;left:${n.x}px;top:${n.y}px;width:${DRAG_NODE_W}px;min-height:${DRAG_NODE_H}px;cursor:grab;touch-action:none;user-select:none;z-index:1">
            <div class="card" style="padding:8px 10px;text-align:center;border-top:3px solid var(--primary);background:var(--surface)">
              <div style="font-size:1rem">${ROLE_ICON[s.role] || '👤'}</div>
              <div style="font-weight:700;font-size:0.74rem;margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(nameOf(s))}</div>
              <div style="font-size:0.62rem;color:var(--text-muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(s.position || s.dept || '-')}</div>
            </div>
          </div>`
        }).join('')}
      </div>
    `
  }
  // (v1.0.468) เดินขึ้นสาย managerId จริงจาก targetId — ถ้าเจอ nodeId ระหว่างทาง แปลว่า targetId เป็น
  // ผู้ใต้บังคับบัญชา (ทางตรง/ทางอ้อม) ของ nodeId อยู่แล้ว ห้ามลากตั้งให้ targetId เป็นหัวหน้าของ nodeId
  // เพราะจะเกิดสายบังคับบัญชาวนกลับ (nodeId → targetId → ... → nodeId)
  function isDescendantOf(targetId, nodeId) {
    let cur = staff.find(s => s.id === targetId)
    const visited = new Set()
    while (cur && cur.managerId && !visited.has(cur.id)) {
      visited.add(cur.id)
      if (cur.managerId === nodeId) return true
      cur = staff.find(s => s.id === cur.managerId)
    }
    return false
  }
  function clearDragPosition(id) {
    const pos = loadDragPositions()
    delete pos[id]
    try { localStorage.setItem(DRAG_STORAGE_KEY, JSON.stringify(pos)) } catch {}
  }
  async function handleReparentDrop(node, targetId, origLeft, origTop, updateLines) {
    const nodeId = node.dataset.id
    const revert = () => { node.style.left = origLeft + 'px'; node.style.top = origTop + 'px'; updateLines() }
    if (nodeId === targetId) return revert()
    if (isDescendantOf(targetId, nodeId)) {
      showToast('ตั้งเป็นหัวหน้าไม่ได้ — จะเกิดสายบังคับบัญชาวนกลับ (คนๆนี้เป็นผู้ใต้บังคับบัญชาอยู่แล้ว)', 'error')
      return revert()
    }
    const person = staff.find(s => s.id === nodeId)
    const target = staff.find(s => s.id === targetId)
    if (!person || !target) return revert()
    const ok = await confirmDialog({
      title: '🔗 เปลี่ยนหัวหน้างาน',
      message: `ตั้งให้ "${esc(nameOf(target))}" เป็นหัวหน้างานของ "${esc(nameOf(person))}" ใช่หรือไม่? การเปลี่ยนแปลงนี้จะบันทึกลงระบบทันที`,
      confirmText: 'ยืนยัน',
    })
    if (!ok) return revert()
    try {
      await updateDocData('staff', nodeId, { managerId: targetId })
      person.managerId = targetId
      clearDragPosition(nodeId)
      showToast(`ตั้ง "${nameOf(target)}" เป็นหัวหน้างานของ "${nameOf(person)}" แล้ว`, 'success')
      renderPage()
    } catch {
      showToast('บันทึกไม่สำเร็จ ลองใหม่อีกครั้ง', 'error')
      revert()
    }
  }
  function initDragView() {
    const canvas = document.getElementById('drag-canvas')
    if (!canvas) return
    const canReorgDrop = canReorg && selectedCompany === 'all'
    function updateLines() {
      canvas.querySelectorAll('#drag-lines line').forEach(line => {
        const fromEl = canvas.querySelector(`.chart-node[data-id="${line.dataset.from}"]`)
        const toEl = canvas.querySelector(`.chart-node[data-id="${line.dataset.to}"]`)
        if (!fromEl || !toEl) return
        line.setAttribute('x1', fromEl.offsetLeft + fromEl.offsetWidth / 2)
        line.setAttribute('y1', fromEl.offsetTop + fromEl.offsetHeight)
        line.setAttribute('x2', toEl.offsetLeft + toEl.offsetWidth / 2)
        line.setAttribute('y2', toEl.offsetTop)
      })
    }
    updateLines()
    canvas.querySelectorAll('.chart-node').forEach(node => {
      let dragging = false, moved = false, startX = 0, startY = 0, origLeft = 0, origTop = 0
      let dropTargetEl = null
      function clearDropHighlight() {
        if (dropTargetEl) { dropTargetEl.style.outline = ''; dropTargetEl.style.outlineOffset = '' }
        dropTargetEl = null
      }
      function updateDropTarget(left, top) {
        const cx = left + node.offsetWidth / 2
        const cy = top + node.offsetHeight / 2
        let found = null
        canvas.querySelectorAll('.chart-node').forEach(el => {
          if (el === node) return
          const l = el.offsetLeft, t = el.offsetTop, w = el.offsetWidth, h = el.offsetHeight
          if (cx >= l && cx <= l + w && cy >= t && cy <= t + h) found = el
        })
        if (found !== dropTargetEl) {
          clearDropHighlight()
          if (found) { found.style.outline = '3px solid var(--success)'; found.style.outlineOffset = '2px'; dropTargetEl = found }
        }
      }
      node.addEventListener('pointerdown', e => {
        dragging = true; moved = false
        startX = e.clientX; startY = e.clientY
        origLeft = node.offsetLeft; origTop = node.offsetTop
        node.style.cursor = 'grabbing'
        node.style.zIndex = 2
        try { node.setPointerCapture(e.pointerId) } catch {}
      })
      node.addEventListener('pointermove', e => {
        if (!dragging) return
        const dx = e.clientX - startX, dy = e.clientY - startY
        if (Math.abs(dx) > 3 || Math.abs(dy) > 3) moved = true
        if (!moved) return
        const newLeft = Math.max(0, origLeft + dx)
        const newTop = Math.max(0, origTop + dy)
        node.style.left = newLeft + 'px'
        node.style.top = newTop + 'px'
        updateLines()
        if (canReorgDrop) updateDropTarget(newLeft, newTop)
      })
      node.addEventListener('pointerup', () => {
        dragging = false
        node.style.cursor = 'grab'
        node.style.zIndex = 1
        const targetId = dropTargetEl?.dataset.id
        clearDropHighlight()
        if (moved && targetId) {
          handleReparentDrop(node, targetId, origLeft, origTop, updateLines)
        } else if (moved) {
          saveDragPosition(node.dataset.id, node.offsetLeft, node.offsetTop)
        } else {
          const s = staff.find(x => x.id === node.dataset.id)
          if (s) openNodeDetail(s)
        }
      })
    })
    document.getElementById('drag-reset-btn')?.addEventListener('click', () => {
      clearDragPositions()
      renderPage()
    })
  }

  function renderTreeRoots(roots) {
    const html = roots.map(r => renderTree(r)).filter(Boolean).join('')
    return html || `<div class="empty-state"><div class="empty-icon">🏢</div><div class="empty-title">ไม่พบพนักงานในแผนกที่เลือก</div></div>`
  }

  function hasInDept(node, dept) {
    if (node.dept === dept) return true
    return node.children.some(c => hasInDept(c, dept))
  }

  function renderTree(node) {
    if (selectedDept !== 'all' && !hasInDept(node, selectedDept)) return ''
    const color = DEPT_COLORS[node.dept] || 'var(--text-muted)'
    const name = `${node.firstName || ''} ${node.lastName || ''}`.trim() || '—'
    return `
      <div style="display:flex;flex-direction:column;align-items:center">
        <div class="node-card card" data-id="${node.id}" style="padding:12px 16px;text-align:center;cursor:pointer;min-width:140px;max-width:160px;border-top:3px solid ${color}">
          <div style="font-size:1.6rem">${ROLE_ICON[node.role] || '👤'}</div>
          <div style="font-weight:700;font-size:0.8rem;margin-top:4px">${esc(name)}</div>
          <div style="font-size:0.7rem;color:${color}">${esc(ROLES[node.role] || node.role || '-')}</div>
          <div style="font-size:0.65rem;color:var(--text-muted);margin-top:2px">${esc(node.dept || '-')}</div>
        </div>
        ${node.children.length ? `
          <div style="width:2px;height:20px;background:var(--border)"></div>
          <div style="display:flex;gap:16px;align-items:flex-start;position:relative">
            <div style="position:absolute;top:0;left:50%;transform:translateX(-50%);height:1px;background:var(--border);width:calc(100% - 80px)"></div>
            ${node.children.map(child => renderTree(child)).join('')}
          </div>
        ` : ''}
      </div>
    `
  }

  function renderList(allStaff, depts) {
    const filtered = selectedDept === 'all' ? allStaff : allStaff.filter(s => s.dept === selectedDept)
    const grouped = {}
    filtered.forEach(s => { const d = s.dept || 'ไม่ระบุแผนก'; (grouped[d] = grouped[d] || []).push(s) })
    return `
      <div style="display:flex;flex-direction:column;gap:14px">
        ${Object.entries(grouped).map(([dept, list]) => `
          <div class="card" style="padding:0;overflow:hidden">
            <div style="padding:10px 14px;background:${DEPT_COLORS[dept]||'var(--primary)'};color:white;font-weight:700;font-size:0.85rem">${esc(dept)} (${list.length} คน)</div>
            <div>
              ${list.map(s => {
                const name = `${s.firstName || ''} ${s.lastName || ''}`.trim() || '—'
                const manager = staff.find(m => m.id === s.managerId)
                return `
                <div class="node-card" data-id="${s.id}" style="padding:10px 14px;border-bottom:1px solid var(--border);cursor:pointer;display:flex;align-items:center;gap:12px">
                  <div style="font-size:1.4rem">${ROLE_ICON[s.role] || '👤'}</div>
                  <div style="flex:1">
                    <div style="font-weight:600;font-size:0.85rem">${esc(name)}</div>
                    <div style="font-size:0.75rem;color:var(--text-muted)">${esc(ROLES[s.role] || s.role || '-')}${manager ? ' · รายงานต่อ ' + esc(`${manager.firstName||''} ${manager.lastName||''}`.trim()) : ''}</div>
                  </div>
                </div>`
              }).join('')}
            </div>
          </div>
        `).join('')}
      </div>
    `
  }

  function openNodeDetail(s) {
    const color = DEPT_COLORS[s.dept] || 'var(--primary)'
    const name = `${s.firstName || ''} ${s.lastName || ''}`.trim() || '—'
    const manager = staff.find(m => m.id === s.managerId)
    const reports = staff.filter(x => x.managerId === s.id)
    openModal({
      title: `${ROLE_ICON[s.role] || '👤'} ${esc(name)}`,
      size: 'sm',
      body: `
        <div style="text-align:center;margin-bottom:14px">
          <div style="font-size:3rem">${ROLE_ICON[s.role] || '👤'}</div>
          <div style="font-size:1.1rem;font-weight:800;margin-top:6px">${esc(name)}</div>
          <div style="font-size:0.85rem;color:${color}">${esc(ROLES[s.role] || s.role || '-')}</div>
          <div style="font-size:0.78rem;color:var(--text-muted)">${esc(s.dept || '-')}</div>
        </div>
        ${row('หัวหน้างาน', manager ? esc(`${manager.firstName||''} ${manager.lastName||''}`.trim()) : '-')}
        ${row('ผู้ใต้บังคับบัญชา', reports.length + ' คน')}
        ${row('แผนก', esc(s.dept || '-'))}
      `
    })
  }

  renderPage()
}

function row(l, v) { return `<div style="display:flex;justify-content:space-between;padding:6px 0;border-bottom:1px solid var(--border);font-size:0.83rem"><span style="color:var(--text-muted)">${l}</span><span>${v}</span></div>` }
