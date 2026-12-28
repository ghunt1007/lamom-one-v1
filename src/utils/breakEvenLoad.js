// (v1.0.3272) โหลดตัวเลขจริงของจุดคุ้มทุน — หน้าจุดคุ้มทุนกับ LAMI ใช้ชุดเดียวกัน
import { getSoldData, listDocs, listLive } from '../core/db.js'
import { companyScopeFilters } from '../core/companyScope.js'
import { monthBangkok } from './format.js'
import { breakEvenFacts } from './breakEven.js'

export async function loadBreakEvenFacts() {
  const months = [-3, -2, -1].map(i => monthBangkok(i)), scope = companyScopeFilters()
  const [sold, claims, petty, pay, jobs] = await Promise.all([
    getSoldData().catch(() => []), listLive('expense_claims', scope, 'date', 'desc', 2000).catch(() => []), listDocs('petty_cash', scope, 'time', 'desc', 2000).catch(() => []),
    listDocs('payroll_records', [['month', '>=', months[0]], ['month', '<=', months[2]]], 'month', 'asc', 2000).catch(() => []), listDocs('job_cards', scope, 'createdAt', 'desc', 2000).catch(() => []),
  ])
  return breakEvenFacts({ sold, claims, petty, pay, jobs, months, ym: monthBangkok() })
}
