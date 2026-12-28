// (v1.0.3309) โหลดเฉพาะข้อมูลที่เป้าใช้จริง แล้วเติมผลจริงให้
import { getSalesData, listLive } from '../core/db.js'
import { companyScopeFilters } from '../core/companyScope.js'
import { isAuto, withActual } from './teamTarget.js'
import { todayBangkok } from './format.js'

export async function fillActuals(targets, have = {}) {
  const need = new Set(targets.filter(isAuto).map(t => t.metric)), f = companyScopeFilters(), safe = p => p.catch(() => [])
  const [sales, jobs, customers, voices] = await Promise.all([
    need.has('units') || need.has('revenue') ? have.sales || safe(getSalesData()) : [],
    need.has('service') ? safe(listLive('job_cards', f, 'createdAt', 'desc', 5000)) : [],
    need.has('leads') ? safe(listLive('customers', f, 'createdAt', 'desc', 5000)) : [],
    need.has('csat') ? safe(import('./voiceLoad.js').then(m => m.listVoices())) : [],
  ])
  return withActual(targets, { sales, jobs, customers, voices }, todayBangkok())
}
