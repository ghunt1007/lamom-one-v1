// (v1.0.2902) 🔗 บันทึกเอกสารงานอื่นๆ (docLinks.js) เข้าหน้าที่ใช้จริง — ฝั่งเว็บ
import { listLive, createDoc, softDelete, updateDocData } from '../../core/db.js'
import { getState } from '../../core/store.js'
import { companyScopeFilters, myEffectiveCompanyId } from '../../core/companyScope.js'
import { todayBangkok } from '../../utils/format.js'
import { myName } from '../../utils/myName.js'
import { escHtml as esc } from '../../utils/escape.js'
import { notifyTeam } from '../../utils/teamNotify.js'
import { isDenied } from '../../utils/docHandoff.js'
import { getVehicles } from '../../data/vehicleDatabase.js'
import { DOC_LINKS, linkCols, linkNeeds, linkPlan, linkDoneLines, linkMore, linkPage, linkNotices, linkSellerNotices, linkAllowed } from '../../utils/docLinks.js'

export const canSaveLink = category => { const u = getState('user') || {}; return linkAllowed(category, getState('role') || u.role || '', u.extraGrants) }

// หน้าที่แยกข้อมูลตามบริษัท (firestore.rules: canSeeCompanyDoc) ต้องส่งตัวกรองบริษัทไปด้วย
const SCOPED = ['finance_applications', 'purchase_orders', 'recall_campaigns', 'service_appointments', 'shift_schedules', 'bank_transactions', 'leave_requests', 'recruitment_applicants', 'vehicle_orders', 'complaints', 'pdi', 'stock_audits', 'vehicle_warranties', 'vehicles', 'price_negotiations', 'trade_ins', 'commission_rules', 'test_drives', 'appointments']

/** โหลดของเดิมมาเทียบ (กันซ้ำ) + พนักงาน/ตำแหน่ง/ใบจองที่ต้องใช้ */
export async function linkContext(r, { bookings = async () => [] } = {}) {
  const need = linkNeeds(r), existing = {}
  const soft = e => { if (isDenied(e)) return []; throw e }
  await Promise.all(linkCols(r).map(async col => { existing[col] = await listLive(col, SCOPED.includes(col) ? companyScopeFilters() : [], 'createdAt', 'desc', 2000).catch(soft) }))
  const [staff, jobs, bks, vehicles, customers] = await Promise.all([
    need.staff ? listLive('staff', companyScopeFilters(), 'firstName', 'asc', 1000).catch(() => []) : [],
    need.jobs ? listLive('recruitment_jobs', companyScopeFilters(), 'openDate', 'desc', 200).catch(() => []) : [],
    need.bookings ? bookings().catch(() => []) : [],
    need.vehicles ? listLive('vehicles', companyScopeFilters(), 'createdAt', 'desc', 3000).catch(() => []) : [],
    need.customers ? listLive('customers', companyScopeFilters(), 'createdAt', 'desc', 3000).catch(() => []) : [],
  ])
  return { today: todayBangkok(), now: new Date().toISOString(), by: myName('') || '', byUid: getState('user')?.uid || '', existing, staff, jobs, bookings: bks, vehicles, customers, catalog: need.catalog ? getVehicles() : [] }
}

/** → saved.links = [{ col, id }] (ยกเลิกได้ทั้งชุด) + งานในปฏิทินรวมกับ saved.taskIds */
export async function saveLinks(r, saved, { bookings, histId = '', miss } = {}) {
  const ctx = await linkContext(r, { bookings })
  const plan = linkPlan(r, ctx), companyId = myEffectiveCompanyId() ?? null, d = DOC_LINKS[r.category]
  saved.links = []
  let failed = 0
  for (const x of plan.items) {
    try {
      const id = await createDoc(x.col, { ...x.data, companyId, aiDocId: histId || null })
      saved.links.push({ col: x.col, id }); x.id = id
      for (const k of x.kids) { try { saved.links.push({ col: k.col, id: await createDoc(k.col, { ...k.data, [k.fk]: id, companyId }) }) } catch (e) { miss?.(e, `${d.label}: ${k.data.owner || ''}`) } }
    } catch (e) { failed++; if (failed === 1) miss?.(e, d.label) }
  }
  for (const u of plan.updates) { try { await updateDocData(u.col, u.id, u.col === 'bookings' ? { ...u.patch, __fromSheet: true } : u.patch); saved.links.push({ col: u.col, id: u.id, before: u.before }) } catch (e) { miss?.(e, d.label) } }
  const one = plan.updates.length === 1 && plan.updates[0].col === 'bookings' && ['booking_change', 'gift_form'].includes(r.category) ? plan.updates[0].id : ''
  const page = linkPage(r) + (one ? `?id=${encodeURIComponent(one)}` : '')
  saved.lines.push(...linkDoneLines(r, plan, { failed }).map((l, i) => esc(l) + (i === 0 && page ? ` <a data-go="${esc(page)}">เปิดดู</a>` : '')), ...linkMore(r, ctx).map(esc))
  if (saved.links.length) {
    const ids = []
    for (const t of plan.tasks) { try { ids.push(await createDoc('tasks', { ...t, department: '', originDept: '', createdAt: ctx.now, companyId })) } catch (e) { miss?.(e, 'ลงปฏิทินงาน') } }
    if (ids.length) { saved.taskIds = [...(saved.taskIds || []), ...ids]; saved.lines.push(`📌 ลงปฏิทินงานให้แล้ว ${ids.length} งาน <a data-go="/calendar">เปิดปฏิทิน</a>`) }
    const told = new Set()
    for (const n of linkSellerNotices(r, plan, ctx)) { if (n.names[0] === ctx.by) continue; try { await notifyTeam({ type: 'stock', ...n }); told.add(n.names[0]) } catch { /* ข้าม */ } }
    if (told.size) saved.lines.push(`🔔 บอกเซลส์แล้ว: ${esc([...told].join(', '))}`)
    for (const n of linkNotices(r, plan, ctx)) { try { await notifyTeam(n) } catch { /* แจ้งเตือนพลาดได้ ข้อมูลบันทึกแล้ว */ } }
  }
  return plan
}

/** ยกเลิก: คืนจำนวนที่ลบไม่ได้ (บางหน้าให้ผู้จัดการลบเท่านั้น) */
export async function undoLinks(list) {
  let left = 0
  for (const x of list || []) if (x?.col && x.id) { try { await (x.before ? updateDocData(x.col, x.id, x.before) : softDelete(x.col, x.id)) } catch { left++ } }
  return left
}
export const undoLinksText = n => n ? ` · ⚠️ ลบไม่ได้ ${n} รายการ (หน้านั้นให้ผู้จัดการลบ)` : ''

// (v1.0.2937) จำว่า "ชื่อในเอกสาร" คือพนักงานคนไหน (เครื่องนี้) — ตารางเวรเดือนหน้าไม่ต้องเลือกซ้ำ
const NAMES = 'lamom.docStaffNames'
export const staffNames = () => { try { return JSON.parse(localStorage.getItem(NAMES)) || {} } catch { return {} } }
export function rememberStaff(from, to) { try { localStorage.setItem(NAMES, JSON.stringify(Object.fromEntries([...Object.entries(staffNames()).filter(([k]) => k !== from), [from, to]].slice(-200)))) } catch { /* เต็ม = ไม่จำ */ } }
