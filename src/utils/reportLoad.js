// (v1.0.3320) โหลดข้อมูลให้รายงานตามเรื่อง ใช้ร่วมกันทั้งหน้าสร้างรายงานเองและ LAMI (เซลส์เห็นเฉพาะของตัวเอง)
import { getSoldData, listLive } from '../core/db.js'
import { companyScopeFilters } from '../core/companyScope.js'
import { getVisibilityScope } from '../core/hierarchy.js'
import { mineRows } from './sellerView.js'
import { todayBangkok } from './format.js'
import { subjectRows } from './reportMaker.js'
import { needsBoss, reportText, reportPath } from './reportAsk.js'

export async function loadSubject(subject) {
  const f = companyScopeFilters(), all = (col, key) => { const l = listLive(col, f, 'createdAt', 'desc', 10000); return key ? mineRows(l, key) : l }
  return subjectRows(subject, {
    sold: subject === 'sold' ? await mineRows(getSoldData(), 'salesName') : [], bookings: subject === 'booking' || subject === 'lead' ? await all('bookings', 'salesName') : [],
    customers: subject === 'lead' ? await all('customers', 'assignedTo') : [], jobs: subject === 'service' ? await all('job_cards') : [],
  })
}

export async function reportAnswer(m) {
  if (needsBoss(m)) {
    const v = await getVisibilityScope().catch(() => null)
    if (!v || !(v.unrestricted || v.companyOnly)) return { text: '🔒 กำไรและค่าคอมของร้านดูได้เฉพาะผู้จัดการและเจ้าของ', next: [] }
  }
  return { text: reportText(await loadSubject(m.subject), m, todayBangkok()), next: [], go: { path: reportPath(m), label: '📊 เปิดเป็นกราฟ' } }
}
