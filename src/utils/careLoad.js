// (v1.0.3299) โหลดลูกค้าเก่าที่ควรดูแล — หน้าเว็บกับ LAMI ใช้ชุดเดียวกัน (เซลส์เห็นเฉพาะของตัวเอง)
import { getSoldData, listLive } from '../core/db.js'
import { companyScopeFilters } from '../core/companyScope.js'
import { mineRows } from './sellerView.js'
import { careSignals } from './careSignals.js'
import { formatDate, todayBangkok } from './format.js'

/** @returns {{ rows, noJobs }} · อ่านรายการขายไม่ได้ = throw */
export async function loadCare() {
  const f = companyScopeFilters(), g = (c, by, scoped = true) => listLive(c, scoped ? f : [], by, 'desc', 3000).catch(() => [])
  const [sold, jobs, reminders, r1, r2, complaints, csat, appts, logs, offers] = await Promise.all([
    mineRows(getSoldData(), 'salesName'), listLive('job_cards', f, 'createdAt', 'desc', 3000).catch(() => null), g('service_reminders', 'dueDate'),
    g('insurance_policies', 'expiryDate'), g('insurance_renewals', 'expiryDate'), g('complaints', 'createdAt'), g('csat', 'date', false), g('service_appointments', 'date'),
    g('comm_logs', 'createdAt'), g('winback_targets', 'lastVisit', false),
  ])
  return { noJobs: !jobs, rows: careSignals({ sold, jobs, reminders, policies: [...r1, ...r2], complaints, csat, appts, logs, offers }, todayBangkok(), formatDate) }
}
