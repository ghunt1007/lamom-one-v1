import { carOf } from '../../utils/carLabel.js'
// Global Search (Ctrl+K) — ค้นหาทุกอย่างในระบบเหมือน LAMOM V8
// พิมพ์ครั้งเดียว → ค้นข้อมูลข้ามทุก collection + เมนู แล้วกด Enter เพื่อเปิด
import { listDocs, seedDemoData } from '../../core/db.js'
import { navigate } from '../../core/router.js'
import { formatCurrency } from '../../utils/format.js'
import { getState } from '../../core/store.js'
import { companyScopeFilters } from '../../core/companyScope.js'
import { getVisibilityScope, scopeIncludesRecord } from '../../core/hierarchy.js'
import { t as tr } from '../../i18n/index.js'
import { NAV } from '../../data/navMenu.js'
import { getModuleForPath, hasModuleAccess } from '../../core/permissions.js'
import { isProgramOwner } from '../../core/hierarchy.js'
import { detectLeadIntent, matchMenuPages } from '../../utils/searchIntent.js'
import { buildSimpleNav, readVisits } from '../../utils/navSimple.js'
import { escHtml } from '../../utils/escape.js'
import { prettyPhone } from '../../utils/callLink.js'
// (v1.0.354) t เป็นชื่อ parameter ของ SOURCES/tasks item ในไฟล์นี้อยู่แล้ว (เช่น t => t.title) เปลี่ยนชื่อ
// import เป็น tr กันชนกับ t local variable ในหลายจุดของไฟล์นี้

// แต่ละ collection: วิธีดึงข้อความค้นหา + แสดงผล + ปลายทางเมื่อคลิก (groupKey อ้าง i18n key แปลชื่อกลุ่ม)
const telDigits = v => String(v || '').replace(/[^\d+]/g, '').length >= 9 ? String(v).replace(/[^\d+]/g, '') : ''

const SOURCES = [
  // scoped: ดึงตามบริษัทที่มีสิทธิ์ (companyScopeFilters — index companyId+createdAt มีอยู่แล้วจากหน้า Customers/Bookings)
  // แล้วกรองตามสิทธิ์การมองเห็นของเซลส์ (owner = ชื่อผู้ดูแล) เหมือนหน้าลูกค้า/ใบจอง
  { col: 'bookings', icon: '📝', groupKey: 'grpBookings', route: b => '/crm/bookings?id=' + encodeURIComponent(b.id), scoped: true, owner: b => b.salesName,
    text: b => [b.bookingNo, b.custName, b.brand, b.model, b.variant, b.vin, b.phone, b.salesName].join(' '),
    title: b => (b.bookingNo || '') + ' · ' + (b.custName || ''),
    sub: b => carOf(b, true) + ' · ' + (b.status || '') + ' · ' + formatCurrency(b.price) + (b.phone ? ' · ' + prettyPhone(b.phone) : ''), tel: b => b.phone },
  { col: 'customers', icon: '👤', groupKey: 'grpCustomers', route: c => '/crm/customers?id=' + encodeURIComponent(c.id), scoped: true, owner: c => c.assignedTo,
    text: c => [c.firstName, c.lastName, c.phone, c.email, c.lineId, c.interestedModel].join(' '),
    title: c => [c.firstName, c.lastName].filter(Boolean).join(' '),
    sub: c => (c.phone ? prettyPhone(c.phone) : '') + (c.interestedModel ? ' · สนใจ ' + c.interestedModel : ''), tel: c => c.phone, callLog: true },
  { col: 'vehicles', icon: '🚗', groupKey: 'grpStock', route: v => '/dms/stock' + (v.vin ? '?q=' + encodeURIComponent(v.vin) : ''), // (v1.0.1053) เปิดหน้าสต็อกที่กรองคันนั้นไว้แล้ว
    text: v => [v.brand, v.model, v.variant, v.color, v.vin, v.status, v.location].join(' '),
    title: v => carOf(v, true),
    sub: v => (v.color || '') + ' · ' + (v.vin || '') + ' · ' + ({ available: 'พร้อมขาย', reserved: 'จองแล้ว', sold: 'ขายแล้ว', transit: 'อยู่ระหว่างขนส่ง', pdi: 'อยู่ใน PDI', demo: 'รถทดลองขับ' }[v.status] || v.status || '') },
  { col: 'staff', icon: '🧑‍💼', groupKey: 'grpStaff', route: '/hr/staff',
    text: s => [s.firstName, s.lastName, s.nickname, s.dept, s.role, s.phone, s.email].join(' '),
    title: s => [s.firstName, s.lastName].filter(Boolean).join(' ') + (s.nickname ? ' (' + s.nickname + ')' : ''),
    sub: s => (s.dept || '') + ' · ' + (s.role || '') },
  { col: 'job_cards', icon: '🔧', group: 'Job Card', route: '/service/jobs',
    text: j => [j.jobNo, j.custName, j.brand, j.model, j.plate, j.vin, j.desc, j.techName, j.status].join(' '),
    title: j => (j.jobNo || '') + ' · ' + (j.custName || ''),
    sub: j => carOf(j) + ' · ' + (j.plate || '') + ' · ' + (j.status || '') },
  { col: 'parts', icon: '⚙️', groupKey: 'grpParts', route: '/service/parts',
    text: p => [p.sku, p.name, p.brand, p.category, p.location].join(' '),
    title: p => (p.name || ''),
    sub: p => (p.sku || '') + ' · คงเหลือ ' + (p.qty || 0) + ' ' + (p.unit || '') },
  { col: 'insurance_policies', icon: '🛡️', groupKey: 'grpInsurance', route: '/insurance',
    text: p => [p.policyNo, p.custName, p.brand, p.model, p.plate, p.insurer, p.type].join(' '),
    title: p => (p.policyNo || '') + ' · ' + (p.custName || ''),
    sub: p => (p.insurer || '') + ' · ' + (p.type || '') + ' · ' + (p.status || '') },
  { col: 'tasks', icon: '✅', groupKey: 'grpTasks', route: '/tasks',
    text: t => [t.title, t.desc, t.priority, t.status].join(' '),
    title: t => (t.title || ''),
    sub: t => (t.status || '') + ' · ' + (t.priority || '') },
]
function srcGroup(src) { return src.groupKey ? tr(src.groupKey) : src.group }

// ดัชนีเมนู/หน้า สำหรับ jump ไปหน้าโดยตรง — [label(ไทย, ใช้ค้นหาเสมอ), route, icon, labelEn, labelZh]
const PAGES = [
  ['Dashboard ภาพรวม', '/', '📊', 'Dashboard Overview', '仪表盘总览'],
  ['ใบจองรถ', '/crm/bookings', '📝', 'Bookings', '订车'],
  ['ลูกค้า', '/crm/customers', '👤', 'Customers', '客户'],
  ['Lead', '/crm/leads', '🎯', 'Lead', '潜在客户'],
  ['Pipeline ขาย', '/crm/pipeline', '📈', 'Sales Pipeline', '销售流程'],
  ['ทดลองขับ', '/crm/testdrive', '🚗', 'Test Drive', '试驾'],
  ['สต็อกรถ', '/dms/stock', '🚙', 'Stock', '库存'],
  ['สั่งรถใหม่', '/dms/orders', '📦', 'New Vehicle Orders', '新车订购'],
  ['PDI ตรวจรถ', '/dms/pdi', '🔍', 'PDI Inspection', 'PDI检查'],
  ['Job Card บริการ', '/service/jobs', '🔧', 'Service Job Card', '服务工单'],
  ['อะไหล่', '/service/parts', '⚙️', 'Parts', '配件'],
  ['กำไร Margin', '/finance/margin', '💰', 'Margin', '利润率'],
  ['คอมมิชชั่น', '/finance/commission', '💵', 'Commission', '提成'],
  ['รายได้รายเซลส์', '/crm/sales-income', '💰', 'Sales Income', '销售收入'],
  ['งานของฉันวันนี้', '/crm/my-day', '☀️', 'My Day', '我的今日任务'],
  ['กฎคอมมิชชั่น', '/finance/commission-rules', '📐', 'Commission Rules', '提成规则'],
  ['งบประมาณ', '/finance/budget', '🧮', 'Budget', '预算'],
  ['เงินเดือน Payroll', '/finance/payroll', '🧾', 'Payroll', '工资单'],
  ['สลิปเงินเดือน', '/finance/payroll-detail', '🧾', 'Payslip', '工资单明细'],
  ['เป้า vs จริง', '/finance/target-actual', '🎯', 'Target vs Actual', '目标 vs 实际'],
  ['กำไรขาดทุน P&L', '/finance/pl', '📑', 'P&L', '损益表'],
  ['โปรโมชั่นส่งเสริมการขาย', '/marketing/promotions', '🎁', 'Promotions', '促销活动'],
  ['อีเว้นท์', '/marketing/events', '🎪', 'Events', '活动'],
  ['Action Plan ขาย', '/crm/action-plan', '🗂️', 'Sales Action Plan', '销售行动计划'],
  ['ศูนย์คาดการณ์ (พยากรณ์ยอดขาย)', '/analytics/forecast', '🔮', 'Forecast Hub', '销售预测'],
  ['พนักงาน', '/hr/staff', '🧑‍💼', 'Staff', '员工'],
  ['ตรวจรถก่อนส่งมอบ', '/service/inspection', '✅', 'Pre-Delivery Inspection', '交车前检查'],
  ['ใบส่งมอบรถ', '/dms/delivery', '🚚', 'Delivery Note', '交车单'],
  ['ประกันภัย', '/insurance', '🛡️', 'Insurance', '保险'],
  ['งาน Tasks', '/tasks', '✅', 'Tasks', '任务'],
  ['เอกสาร', '/documents', '📄', 'Documents', '文档'],
  ['ตั้งค่า', '/settings', '⚙️', 'Settings', '设置'],
  ['Master Data', '/settings/master-data', '🗃️', 'Master Data', '主数据'],
]
// ค้นหาเทียบกับ label ภาษาไทยเสมอ (source of truth) แต่แสดงผลตามภาษาที่เลือกไว้
function pageLabel(p) {
  const lang = getState('language') || 'th'
  return (lang === 'en' ? p[3] : lang === 'zh' ? p[4] : null) || p[0]
}

function norm(s) { return String(s || '').toLowerCase() }

/** รายการข้อมูล (ลูกค้า/ใบจอง ฯลฯ) ที่ชื่อมีคำค้นครบทั้งคำ ขึ้นก่อนเมนู — เมื่อไม่มีเมนูไหนตรงทั้งคำ */
export function reorderDataFirst(results, q) {
  const qn = norm(String(q || '').trim())
  if (qn.length < 2) return results
  const pages = results.filter(r => r.type === 'page')
  const data = results.filter(r => r.type === 'data')
  if (!pages.length || !data.length) return results
  if (pages.some(r => norm(r.title).includes(qn))) return results
  if (!data.some(r => norm(r.title).includes(qn))) return results
  const rest = results.filter(r => r.type !== 'page' && r.type !== 'data')
  results.splice(0, results.length, ...rest, ...data, ...pages)
  return results
}

// เมนูที่ผู้ใช้คนนี้มีสิทธิ์เปิด (กติกาเดียวกับแถบเมนูซ้าย)
function visibleMenu() {
  const u = getState('user') || {}
  const owner = isProgramOwner()
  return NAV.map(g => ({ ...g, items: g.items.filter(i => hasModuleAccess(u.role, getModuleForPath(i.path)?.key, u.extraGrants) && (!i.programOwnerOnly || owner)) }))
    .filter(g => g.items.length)
}
function navLabel(i) {
  const lang = getState('language') || 'th'
  return (lang === 'en' ? i.labelEn : lang === 'zh' ? i.labelZh : null) || i.label
}

let resultsCache = []
let activeIdx = 0

export function openGlobalSearch() {
  const existing = document.getElementById('gsearch-overlay')
  if (existing) { existing.querySelector('#gsearch-input')?.focus(); return }

  seedDemoData()
  let visScopePromise = null // สิทธิ์การมองเห็นของผู้ใช้ — โหลดครั้งเดียวต่อการเปิดหน้าค้นหา
  // (v1.0.920) ข้อมูลทุกหมวดดึงครั้งเดียวต่อการเปิดหน้าค้นหา (เดิมดึงใหม่ทุกตัวอักษรที่พิมพ์ = อ่านฐานข้อมูลหลายพันแถวต่อการกด 1 ครั้ง ช้าและเปลือง)
  let fetchedPromise = null
  let searchSeq = 0 // ผลของการพิมพ์ก่อนหน้าที่มาช้า ห้ามทับผลล่าสุด

  const div = document.createElement('div')
  div.id = 'gsearch-overlay'
  div.className = 'modal-overlay'
  div.style.cssText = 'align-items:flex-start;padding-top:8vh'
  div.innerHTML =
    '<div class="modal" style="max-width:640px;width:92%;overflow:hidden">' +
      '<div style="padding:12px 16px;display:flex;align-items:center;gap:10px;border-bottom:1px solid var(--border)">' +
        '<span style="font-size:1.1rem">🔍</span>' +
        // font-size ต้องเป็น 16px จริง (ไม่ใช่ rem — root html font-size ของระบบนี้คือ 15px) กัน iOS Safari
        // ซูมทั้งหน้าจออัตโนมัติทันทีที่แตะช่องพิมพ์ (ดู pattern เดียวกับที่แก้ไปแล้วทั่วระบบใน v1.0.423)
        '<input type="text" id="gsearch-input" placeholder="' + escAttr(tr('searchAllPlaceholder')) + '" ' +
          'style="border:none;background:transparent;font-size:16px;flex:1;outline:none;color:var(--text);font-family:var(--font-main)" autocomplete="off">' +
        '<span class="topbar-search-kbd" style="cursor:pointer" id="gsearch-esc">Esc</span>' +
        '<button type="button" class="gsearch-x" id="gsearch-x" aria-label="ปิดการค้นหา">✕</button>' +
      '</div>' +
      '<div id="gsearch-results" style="max-height:62vh;overflow:auto;padding:6px"></div>' +
      '<div class="gsearch-hints" style="padding:6px 14px;border-top:1px solid var(--border);font-size:0.7rem;color:var(--text-muted);display:flex;gap:14px">' +
        '<span>' + tr('moveHint') + '</span><span>' + tr('openHint') + '</span><span>' + tr('closeHint') + '</span>' +
      '</div>' +
    '</div>'

  div.addEventListener('click', e => { if (e.target === div) close() })
  document.body.appendChild(div)

  const input = div.querySelector('#gsearch-input')
  const resBox = div.querySelector('#gsearch-results')
  div.querySelector('#gsearch-esc').addEventListener('click', close)
  div.querySelector('#gsearch-x')?.addEventListener('click', close)

  function close() { div.remove() }

  let timer = null
  input.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(() => doSearch(input.value), 120) })
  input.addEventListener('keydown', e => {
    if (e.key === 'Escape') { e.preventDefault(); close() }
    if (e.key === 'ArrowDown') { e.preventDefault(); move(1) }
    if (e.key === 'ArrowUp') { e.preventDefault(); move(-1) }
    if (e.key === 'Enter') { e.preventDefault(); openActive() }
  })

  async function doSearch(qRaw) {
    const q = norm(qRaw).trim()
    if (!q) { searchSeq++; renderEmpty(); return }

    const terms = q.split(/\s+/)
    // เบอร์โทร: พิมพ์ "081-234" หรือ "081 234 5678" ก็เจอ 0812345678 (ตัดขีด/เว้นวรรคออกก่อนเทียบ)
    const isPhoneTerm = term => /^[\d\-+().]{3,}$/.test(term)
    const matchAll = txt => {
      const t = norm(txt), squeezed = t.replace(/[\s\-().]/g, '')
      return terms.every(term => t.includes(term) || (isPhoneTerm(term) && squeezed.includes(term.replace(/\D/g, ''))))
    }

    const results = []

    // หน้า/เมนู — ค้นจากเมนูทั้งหมดของแอป (เมนูเดียวกับแถบซ้าย มีคำไทยช่วยค้น เช่น "ทดลองขับ" เจอ Test Drive)
    // + ชื่อเรียกไทยเพิ่มเติมใน PAGES · ไม่ซ้ำหน้าเดิม
    const seenRoutes = new Set()
    const menu = visibleMenu()
    const allowed = new Set(menu.flatMap(g => g.items.map(i => i.path)))
    matchMenuPages(menu, qRaw, 8).forEach(i => { seenRoutes.add(i.path); results.push({ type: 'page', icon: i.icon, group: tr('grpMenu'), title: navLabel(i), sub: i.group, route: i.path }) })
    PAGES.forEach(p => {
      const [label, route, icon] = p
      if (seenRoutes.has(route) || (allowed.size && !allowed.has(route) && route !== '/hr/staff')) return
      if (matchAll(label)) { seenRoutes.add(route); results.push({ type: 'page', icon, group: tr('grpMenu'), title: pageLabel(p), sub: '', route }) }
    })

    // ข้อมูลในแต่ละ collection — ดึงขนานกันทุก collection พร้อมกัน
    // softDelete() ไม่ได้ลบเอกสารจริง แค่ตั้ง deleted:true — ถ้าไม่กรองออก ลูกค้า/ใบจอง/พนักงาน/รถที่ "ลบ"
    // ไปแล้วจะยังค้นเจอและกดเปิดได้จาก Global Search (Ctrl+K) ทั่วทั้งแอปต่อไปเรื่อยๆ
    const seq = ++searchSeq
    if (!fetchedPromise) {
      if (!visScopePromise) visScopePromise = getVisibilityScope().catch(() => ({ names: new Set(), uids: new Set() }))
      fetchedPromise = visScopePromise.then(visScope => Promise.all(
        SOURCES.map(src => listDocs(src.col, src.scoped ? companyScopeFilters() : [], 'createdAt', 'desc', 500)
          .then(rows => rows.filter(r => !r.deleted && (!src.owner || scopeIncludesRecord(visScope, src.owner(r), r))))
          .catch(() => []))
      ))
    }
    const fetched = await fetchedPromise
    if (seq !== searchSeq || !div.isConnected) return
    SOURCES.forEach((src, i) => {
      fetched[i].forEach(r => {
        if (matchAll(src.text(r))) {
          results.push({ type: 'data', icon: src.icon, group: srcGroup(src), title: src.title(r) || tr('noName'), sub: src.sub(r), route: typeof src.route === 'function' ? src.route(r) : src.route, tel: telDigits(src.tel?.(r)), rec: src.callLog ? r : null })
        }
      })
    })

    // (v1.0.2372) พิมพ์ชื่อลูกค้าเต็มๆ แต่เมนูที่ติดมาด้วยตรงแค่บางคำ (เช่น "ลูกค้าทดสอบ" → เมนู "หลักสูตร & ทดสอบ")
    // → เอารายชื่อที่ตรงทั้งคำขึ้นก่อนเมนู คนพิมพ์ชื่อคนก็อยากเห็นคนก่อน
    reorderDataFirst(results, qRaw)

    // พิมพ์ "ชื่อ + เบอร์" หรือ "เพิ่มลีด ..." = เพิ่มลูกค้าใหม่ได้ทันที (ถ้าเบอร์นี้ยังไม่มีในระบบ)
    const custIdx = SOURCES.findIndex(s => s.col === 'customers')
    const knownPhones = new Set((fetched[custIdx] || []).map(c => String(c.phone || '').replace(/\D/g, '')).filter(Boolean))
    const lead = detectLeadIntent(qRaw, d => knownPhones.has(d))
    // พิมพ์ "จองใหม่" / "เปิดจอง" / "ออกใบจอง" = เปิดฟอร์มจองทีละขั้นได้เลย ไม่ต้องไปหน้าใบจองแล้วหาปุ่มเอง
    if (/^(?:\+|➕)?\s*(?:จองใหม่|เปิดจอง|ออกใบจอง|ทำใบจอง|เพิ่มใบจอง|new booking)/i.test(qRaw.trim())) results.unshift({ type: 'page', icon: '➕', group: 'คำสั่ง', title: 'จองใหม่ (ทีละขั้น)', sub: 'เปิดฟอร์มจอง 4 ขั้นทันที', route: '/crm/bookings?new=1' })
    if (/^(?:\+|➕)?\s*(?:นัดลองขับ|นัดทดลองขับ|ลองขับใหม่|test ?drive)/i.test(qRaw.trim())) results.unshift({ type: 'page', icon: '🚙', group: 'คำสั่ง', title: 'นัดทดลองขับใหม่', sub: 'เปิดฟอร์มนัดลองขับทันที', route: '/crm/testdrive?new=1' })
    if (/^(?:\+|➕)?\s*(?:นัดติดตาม|เพิ่มนัดติดตาม|ตามลูกค้า|follow ?up)/i.test(qRaw.trim())) results.unshift({ type: 'page', icon: '📞', group: 'คำสั่ง', title: 'นัดติดตามลูกค้าใหม่', sub: 'เปิดฟอร์ม Follow-up ทันที', route: '/crm/followup?new=1' })
    // (v1.0.1031) พิมพ์สั่งงาน เช่น "นัดสมชายพรุ่งนี้ 10 โมง" / "มานี hot" → Enter = ทำเลย
    try {
      const { parseLamiCommand, commandHref } = await import('../../utils/lamiCommands.js')
      const { todayBangkok } = await import('../../utils/format.js')
      parseLamiCommand(qRaw, fetched[custIdx] || [], todayBangkok()).filter(c => c.kind !== 'lead' && !c.story).reverse().forEach(cmd => results.unshift({
        type: 'cmd', cmd, href: commandHref(cmd), icon: '🪄', group: 'คำสั่ง', title: cmd.label.replace(/^\S+\s/, ''), sub: (cmd.desc ? cmd.desc + ' · ' : '') + (cmd.kind === 'tel' ? 'กด Enter เพื่อโทร' : cmd.kind === 'td' ? 'กด Enter เปิดฟอร์มนัดลองขับ' : cmd.kind === 'book' ? 'กด Enter เปิดฟอร์มจอง' : cmd.kind === 'open' ? 'กด Enter เปิดหน้าลูกค้า' : cmd.kind === 'stage' ? 'กด Enter เปิดใบจองแล้วเปลี่ยนสถานะ' : 'กด Enter เพื่อบันทึกทันที'),
      }))
    } catch { /* ไม่มีคำสั่ง ค้นหาตามปกติ */ }
    // (v1.0.1047) พิมพ์ถามหารายชื่อในช่องค้นหาได้เลย: "ลูกค้า hot มีใครบ้าง" / "ใครรอไฟแนนซ์" / "ใครยังไม่นัดส่งมอบ" → Enter = โทร/เปิด
    try {
      const card = await import('../../utils/lamiCommandCard.js')
      const { commandHref } = await import('../../utils/lamiCommands.js')
      const cp = Promise.resolve(fetched[custIdx] || [])
      const lst = await card.loadBookingListCommands(qRaw, cp) || await card.loadListCommands(qRaw, cp)
      if (lst) [...lst.cmds].reverse().forEach(cmd => results.unshift({
        type: 'cmd', cmd, href: commandHref(cmd), icon: cmd.kind === 'bk' ? '📝' : '👥', group: lst.intro.split(' · ')[0].replace(/^\S+\s/, ''), title: cmd.label.replace(/^\S+\s/, ''),
        sub: cmd.desc + ' · ' + (cmd.kind === 'tel' ? 'กด Enter เพื่อโทร' : cmd.kind === 'bk' ? 'กด Enter เปิดใบจอง' : 'กด Enter เปิดหน้าลูกค้า'),
      }))
    } catch { /* ไม่ใช่คำถามหารายชื่อ */ }
    // (v1.0.1052) พิมพ์ "วันนี้มีอะไรบ้าง" / "ยอดเดือนนี้เป็นไง" ในช่องค้นหา → เห็นคำตอบเป็นบรรทัดๆ ตรงนี้เลย · Enter = เปิด LAMI พร้อมปุ่มถามต่อ
    try {
      const card = await import('../../utils/lamiCommandCard.js')
      const qb = (await import('../../utils/queryNormalize.js')).normalizeQuery(qRaw) // (v1.0.1519) "booking today" → ตอบทันทีเหมือน LAMI
      const br = await card.loadBookingOpen(qb, Promise.resolve(fetched[custIdx] || [])).catch(() => null) || await card.loadShareLinkAnswer(qb, { create: false }).catch(() => null) || await card.loadHolidayAnswer(qb).catch(() => null) || await card.loadOfficeAnswer(qb).catch(() => null) || await card.loadRivalAnswer(qb, Promise.resolve(fetched[custIdx] || [])).catch(() => null) || await card.loadRivalPromoAnswer(qb).catch(() => null) || await card.loadQuoteViewsAnswer(qb).catch(() => null) || await card.loadCallStatsAnswer(qb, Promise.resolve(fetched[custIdx] || [])).catch(() => null) || await card.loadTodayBrief(qb, Promise.resolve(fetched[custIdx] || [])) || await card.loadAheadBrief(qb, Promise.resolve(fetched[custIdx] || [])) || await card.loadMonthBrief(qb) || await card.loadIncomeBrief(qb) || await card.loadTeamBrief(qb) || await card.loadQuoteAnswer(qb) || await card.loadOpsAnswer(qb) || await card.loadCarPick(qb) || await card.loadStockAnswer(qb) || await card.loadFinDocsAnswer(qb, Promise.resolve(fetched[custIdx] || [])).catch(() => null) || await card.loadPayAnswer(qb, Promise.resolve(fetched[custIdx] || [])) || await card.loadPromoAnswer(qb) || await card.loadModelAnswer(qb)
      if (br) {
        const lines = br.text.split('\n').filter(Boolean)
        lines.slice(1).reverse().forEach(l => { const m = l.match(/^(\S+)\s+(.*)$/) || [0, '•', l]; results.unshift({ type: 'brief', q: qRaw.trim(), icon: /^\d/.test(m[1]) ? '•' : m[1], group: 'LAMI ตอบ', title: /^\d/.test(m[1]) ? l : m[2], sub: '' }) })
        results.unshift({ type: 'brief', q: qRaw.trim(), icon: '🤖', group: 'LAMI ตอบ', title: lines[0].replace(/^\S+\s/, ''), sub: 'กด Enter เปิด LAMI พร้อมปุ่มถามต่อ' })
      }
    } catch { /* ไม่ใช่คำถามสรุป */ }
    if (seq !== searchSeq || !div.isConnected) return
    if (lead) results.unshift({ type: 'lead', icon: '➕', group: 'คำสั่ง', title: 'เพิ่มเป็นลูกค้าใหม่: ' + lead.text, sub: 'เปิดฟอร์ม Lead แล้วกรอกชื่อ เบอร์ รุ่น จากที่พิมพ์ให้เลย', lead: lead.text, leadName: lead.name })

    resultsCache = results.slice(0, 60)
    // พิมพ์เป็นคำถามได้เลย — แถวสุดท้ายส่งคำถามไปให้ LAMI ตอบจากข้อมูลจริง (ถ้าไม่เจออะไรเลยจะเป็นแถวแรก)
    if (qRaw.trim().length >= 2) resultsCache.push({ type: 'ai', icon: '🤖', group: 'ถาม AI', title: 'ถาม LAMI: ' + qRaw.trim(), sub: 'ให้ AI ตอบจากข้อมูลในระบบ', route: '/ai/ask?q=' + encodeURIComponent(qRaw.trim()) })
    activeIdx = 0
    renderResults(qRaw)
  }

  function renderEmpty() {
    // ยังไม่พิมพ์: หน้าที่ใช้บ่อย + เมนูหลัก (ชุดเดียวกับเมนูซ้ายแบบเรียบง่าย) และคำแนะนำว่าพิมพ์อะไรได้บ้าง
    const items = buildSimpleNav(visibleMenu(), readVisits()).flatMap(g => g.items).slice(0, 10)
    resultsCache = items.map(i => ({ type: 'page', icon: i.icon, title: navLabel(i), sub: i.group || '', route: i.path }))
    resBox.innerHTML =
      '<div style="padding:4px"><div style="font-size:0.72rem;color:var(--text-muted);padding:6px 10px 8px;line-height:1.6">💡 พิมพ์ชื่อ/เบอร์ลูกค้า เลขจอง รุ่นรถ ชื่อเมนู · 🪄 สั่งงานได้ เช่น "นัดสมชายพรุ่งนี้ 10 โมง" หรือ "มานี hot" · พิมพ์ "ชื่อ + เบอร์" เพื่อเพิ่มลูกค้าใหม่ · พิมพ์ "จองใหม่" / "นัดลองขับ" / "นัดติดตาม" เพื่อเปิดฟอร์มทันที · หรือพิมพ์คำถามให้ LAMI ตอบ</div>' +
      '<div style="font-size:0.7rem;color:var(--text-muted);padding:6px 10px;font-weight:700;text-transform:uppercase;letter-spacing:.05em">' + tr('goToPage') + '</div>' +
      resultsCache.map((r, i) => rowHtml(r, i)).join('') +
      '</div>'
    activeIdx = 0
    bindRows()
  }

  function renderResults(q) {
    if (!resultsCache.length) {
      resBox.innerHTML = '<div style="padding:40px;text-align:center;color:var(--text-muted)"><div style="font-size:2rem">🔍</div><div style="margin-top:8px">' + escAttr(tr('noResultsFor')) + ' "' + escAttr(q) + '"</div></div>'
      return
    }
    // จัดกลุ่มตาม group
    const groups = {}
    resultsCache.forEach((r, i) => { (groups[r.group] = groups[r.group] || []).push({ r, i }) })
    resBox.innerHTML = Object.keys(groups).map(g =>
      '<div style="font-size:0.7rem;color:var(--text-muted);padding:8px 10px 4px;font-weight:700;text-transform:uppercase;letter-spacing:.05em">' + g + ' (' + groups[g].length + ')</div>' +
      groups[g].map(({ r, i }) => rowHtml(r, i)).join('')
    ).join('')
    bindRows()
  }

  function rowHtml(r, i) {
    return '<div class="gsearch-row" data-idx="' + i + '" style="display:flex;align-items:center;gap:10px;padding:8px 10px;border-radius:8px;cursor:pointer">' +
      '<span style="font-size:1.1rem;width:22px;text-align:center;flex-shrink:0">' + r.icon + '</span>' +
      '<div style="flex:1;min-width:0">' +
        '<div style="font-size:0.875rem;font-weight:600;' + (r.type === 'brief' ? 'white-space:normal;line-height:1.45' : 'white-space:nowrap;overflow:hidden;text-overflow:ellipsis') + '">' + escHtml(r.title) + '</div>' +
        '<div style="font-size:0.72rem;color:var(--text-muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis">' + escHtml(r.sub || '') + '</div>' +
      '</div>' +
      // โทรหาลูกค้าได้จากผลค้นหาเลย (มือถือ) ไม่ต้องเปิดหน้าลูกค้าก่อน
      (r.tel ? '<a class="btn btn-secondary btn-sm gsearch-tel" href="tel:' + r.tel + '" data-idx="' + i + '" title="โทร" style="flex-shrink:0">📞</a>' : '') +
      '</div>'
  }

  function bindRows() {
    resBox.querySelectorAll('.gsearch-row').forEach(row => {
      const idx = Number(row.dataset.idx)
      // (v1.0.1047) mousemove ไม่ใช่ mouseenter: เมาส์ที่วางนิ่งอยู่ตรงรายการไม่แย่งแถวที่ Enter จะเปิด เมื่อผลค้นหาโหลดมาใหม่
      row.addEventListener('mousemove', () => { if (activeIdx !== idx) { activeIdx = idx; highlight() } })
      row.addEventListener('click', e => { if (e.target.closest('.gsearch-tel')) return; activeIdx = idx; openActive() })
      row.querySelector('.gsearch-tel')?.addEventListener('click', () => {
        const rec = resultsCache[idx]?.rec
        if (rec) import('../../utils/callLogger.js').then(m => m.armCallLog(rec)).catch(() => {})
      })
    })
    highlight()
  }

  function highlight() {
    resBox.querySelectorAll('.gsearch-row').forEach(row => {
      const on = Number(row.dataset.idx) === activeIdx
      row.style.background = on ? 'color-mix(in srgb, var(--primary) 14%, transparent)' : 'transparent'
      row.style.boxShadow = on ? 'inset 3px 0 0 var(--primary)' : ''
      if (on) row.scrollIntoView({ block: 'nearest' })
    })
  }

  function move(d) {
    if (!resultsCache.length) return
    activeIdx = (activeIdx + d + resultsCache.length) % resultsCache.length
    highlight()
  }

  function openActive() {
    const r = resultsCache[activeIdx]
    if (!r) return
    close()
    if (r.type === 'cmd') {
      const c = r.cmd
      if (c.kind === 'tel') { location.href = 'tel:' + c.phone; return }
      if (r.href) {
        // (v1.0.2100) ใบเสนอราคา / ยื่นไฟแนนซ์ → ฝากข้อมูลลูกค้าให้ฟอร์มก่อนเปิด (เดิมจาก Ctrl K ฟอร์มว่าง)
        if (c.kind === 'quote' || c.kind === 'finapply') {
          Promise.all([import('../../utils/lamiCommands.js'), import('../../data/vehicleDatabase.js')]).then(([lc, vd]) => {
            try { sessionStorage.setItem(c.kind === 'quote' ? 'lamom_quote_prefill' : 'lamom_finance_prefill', JSON.stringify(c.kind === 'quote' ? lc.quotePrefill(c) : lc.finApplyPrefill(c, vd.getVehicles()))) } catch { /* เปิดฟอร์มเปล่า */ }
          }).catch(() => {}).finally(() => navigate(r.href))
          return
        }
        navigate(r.href); return
      }
      if (c.kind === 'td') { import('../../utils/testDriveForm.js').then(m => m.openTestDriveForm(c.customer, { hint: c.hint || '' })); return }
      Promise.all([import('../../utils/lamiCommandCard.js'), import('../../core/store.js')])
        .then(([m, st]) => m.executeCommand(c).then(msg => st.showToast(msg, 'success')).catch(() => st.showToast('บันทึกไม่สำเร็จ ลองใหม่อีกครั้ง', 'error')))
      return
    }
    if (r.type === 'brief') { import('../../utils/lamiPanel.js').then(m => { m.closeLamiPanel(); m.openLamiPanel({ navigate })?.ask(r.q) }); return }
    if (r.type === 'lead') { import('../../utils/quickLead.js').then(m => m.openQuickLead({ pasteText: r.lead, name: r.leadName })); return }
    navigate(r.route)
  }

  renderEmpty()
  setTimeout(() => input.focus(), 50)
}

function escAttr(s) { return escHtml(s) }
