// (v1.0.3292) งานออฟฟิศที่มีกำหนดวัน (เอกสารราชการ บำรุงรักษา ช่างประกัน รถสำรอง ตรวจภายใน ฯลฯ)
// เดิมต้องเปิดดูทีละหน้าเอง เลยกำหนดแล้วไม่มีใครรู้ → รวมขึ้นปฏิทินงานที่เดียว
import { ymdBangkok, daysFromToday, todayBangkok } from './format.js'
import { contractDecide } from './contractDates.js'
import { onboardState } from './onboard.js'

const open = (...done) => r => !done.includes(r.status)
const on = (s, r) => ymdBangkok(typeof s.date === 'function' ? s.date(r) : r[s.date])
export const OFFICE_SOURCES = [
  { col: 'gov_docs', scoped: true, date: 'dueDate', live: open('เสร็จสิ้น'), title: r => `${r.type || 'เอกสาร'} ${r.customer || ''}`, owner: r => r.officer, nav: '/dms/gov-docs' },
  { col: 'action_plans', scoped: true, date: 'dueDate', live: open('done'), title: r => r.title || 'แผนงานขาย', sub: r => [r.custName, r.type], owner: r => r.salesName, nav: '/crm/action-plan' },
  { col: 'maintenance_equipment', date: 'nextService', live: r => r.status !== 'retired', title: r => `บำรุงรักษา ${r.name || 'อุปกรณ์'}`, owner: r => r.technician, nav: '/quality/maintenance' },
  { col: 'surveyor_appointments', date: 'date', time: 'time', live: open('done', 'cancelled'), title: r => `ช่างประกันตรวจรถ ${r.customer || ''}`, sub: r => [r.insurer, r.plate], owner: r => r.surveyor, nav: '/service/surveyor' },
  { col: 'loaner_loans', date: 'returnDate', live: r => r.status === 'active', title: r => `รับคืนรถสำรอง ${r.custName || ''}`, sub: r => [r.carModel, r.carPlate], nav: '/service/loaner' },
  { col: 'quality_audits', date: 'scheduledDate', live: open('completed', 'cancelled'), title: r => `ตรวจประเมิน ${r.name || ''}`, sub: r => [r.area], owner: r => r.auditor, nav: '/quality/audit-schedule' },
  { col: 'quality_incidents', date: 'dueDate', live: open('closed'), title: r => `แก้ไข ${r.title || 'เหตุการณ์'}`, owner: r => r.owner, nav: '/quality/incidents' },
  { col: 'onboarding_staff', scoped: true, sort: 'startDate', date: r => onboardState(r).next?.due, live: () => true, title: r => `พนักงานใหม่ ${r.name || ''}: ${onboardState(r).next?.task || ''}`, owner: r => r.buddy, nav: '/hr/onboarding' },
  { col: 'compliance_checklist', scoped: true, date: 'nextCheck', live: () => true, title: r => `ตรวจข้อกำหนด ${r.title || ''}`, owner: r => r.owner, nav: '/quality/compliance' },
  { col: 'compliance_events', scoped: true, date: 'dueDate', live: open('done'), title: r => r.title || 'ครบกำหนด', sub: r => [r.category], owner: r => r.responsible, nav: '/finance/compliance-calendar' },
  { col: 'gov_bids', date: 'deadline', live: r => ['watching', 'preparing'].includes(r.status), title: r => `ปิดรับประมูล ${r.project || ''}`, nav: '/b2b/gov-bidding' },
  { col: 'demo_fleet', sort: 'model', date: 'insuranceExp', live: () => true, title: r => `ประกันรถทดลองขับหมด ${r.model || ''}`, sub: r => [r.plate], nav: '/dms/demo-fleet' },
  { col: 'loaner_cars', sort: 'plate', date: r => [r.insuranceExp, r.taxExp].filter(Boolean).sort()[0], live: () => true, title: r => `${r.insuranceExp && (!r.taxExp || r.insuranceExp <= r.taxExp) ? 'ประกัน' : 'ภาษี'}รถสำรองหมด ${r.model || ''}`, sub: r => [r.plate], nav: '/service/loaner' },
  { col: 'assets', scoped: true, sort: 'purchaseDate', date: 'warrantyUntil', live: r => !r.disposeDate, title: r => `ประกันหมด ${r.name || 'สินทรัพย์'}`, sub: r => [r.location], nav: '/finance/assets' },
  { col: 'licenses', date: 'expiry', live: open('stopped'), title: r => `ใบอนุญาตหมดอายุ ${r.name || ''}`, sub: r => [r.issuer], nav: '/dms/licenses' },
  { col: 'contracts', sort: 'endDate', date: r => contractDecide(r, todayBangkok()), live: r => ['active', 'signed'].includes(r.status), title: r => `${Number(r.noticeDays) > 0 ? 'วันสุดท้ายที่แจ้งไม่ต่อสัญญา' : Number(r.renewMonths) > 0 ? 'สัญญาจะต่อเอง' : 'สัญญาหมด'} ${r.title || ''}`, sub: r => [r.party], owner: r => r.owner, nav: '/documents/contracts' },
  { col: 'insurance_claims', sort: 'reported', date: 'nextDate', live: open('completed', 'rejected'), title: r => `ตามเคลมประกัน ${r.customer || ''}`, sub: r => [r.insurer, r.plate], nav: '/insurance/claims' },
  // ประชุมที่ผ่านไปแล้วไม่นับว่าเลยกำหนด
  { col: 'meeting_minutes', date: 'date', time: 'time', once: true, live: open('completed'), title: r => `ประชุม ${r.title || ''}`, sub: r => [r.dept !== '-' && r.dept], nav: '/comms/meetings' },
  { col: 'team_meetings', scoped: true, date: 'date', time: 'time', once: true, live: r => !r.done, title: r => `ประชุม ${r.title || ''}`, nav: '/comms/meetings' },
  { col: 'pdpa_dsr_requests', scoped: true, date: 'deadline', live: open('done', 'completed', 'rejected'), title: r => `ตอบคำขอข้อมูลส่วนตัว ${r.customer || ''}`, nav: '/quality/pdpa' },
]

/** กำหนดวันอยู่ช่วงไหน: เลยกำหนด · ใกล้ถึง · ยังไม่ถึง (คิดจากวันนี้ทุกครั้ง ไม่ใช้สถานะที่บันทึกค้างไว้) */
export function dueState(date, soon = 7) {
  const d = ymdBangkok(date)
  if (!d) return 'none'
  const n = daysFromToday(d)
  return n < 0 ? 'overdue' : n <= soon ? 'soon' : 'ok'
}
export const dueText = date => { const d = ymdBangkok(date), n = d ? daysFromToday(d) : 0; return !d ? 'ยังไม่กำหนดวัน' : n < 0 ? `เลยมา ${-n} วัน` : n === 0 ? 'วันนี้' : `อีก ${n} วัน` }

/** lists = { [col]: rows } → รายการสำหรับปฏิทิน (ยังไม่เสร็จเท่านั้น) */
export function officeItems(lists = {}) {
  return OFFICE_SOURCES.flatMap(s => (lists[s.col] || []).filter(r => r && !r.deleted && s.live(r) && on(s, r)).map(r => ({
    key: `of:${s.col}:${r.id}`, kind: 'office', date: on(s, r), time: /^\d{2}:\d{2}$/.test(r[s.time] || '') ? r[s.time] : '', title: s.title(r).trim(), sub: (s.sub?.(r) || []).filter(Boolean).join(' · '),
    owner: [s.owner?.(r)].find(x => x && x !== '-' && x !== '—') || '', phone: r.phone || '', done: false, canOverdue: !s.once, nav: s.nav, rec: r, col: s.col,
  })))
}

export async function loadOffice() {
  const [{ listLive }, { companyScopeFilters }] = await Promise.all([import('../core/db.js'), import('../core/companyScope.js')])
  const got = await Promise.all(OFFICE_SOURCES.map(s => listLive(s.col, s.scoped ? companyScopeFilters() : [], s.sort || s.date, 'desc', 500).catch(() => [])))
  return Object.fromEntries(OFFICE_SOURCES.map((s, i) => [s.col, got[i]]))
}
