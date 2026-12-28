// (v1.0.3273) ดูว่าค่าที่ร้านต้องตั้งเอง ตั้งแล้วหรือยัง — ใช้กับหน้าสถานะระบบและ LAMI
import { listDocs, readDoc } from '../core/db.js'
import { companyScopeFilters } from '../core/companyScope.js'
import { normPrices } from './washPrices.js'
import { normTariff } from './chargeFlow.js'
import { shopRegFee } from './regFee.js'
import { normTiers } from './referralTiers.js'
import { hoursReady, normHours } from './workHours.js'
import { normClub } from './club.js'
import { floorRate, splitFloorPlanDocs } from '../pages/dms/FloorPlanFinance.js'

/** @returns {Promise<Record<string, boolean|null>>} true ตั้งแล้ว · false ยัง · null อ่านไม่ได้ */
export async function loadShopSetup() {
  const get = (p, ok) => p.then(d => !!ok(d)).catch(() => null)
  const cfg = (id, ok) => get(readDoc('service_settings', id), ok)
  const [labor, charging, club, wash, warranty, regfee, referral, kpi, hours, petty, floor, fx] = await Promise.all([
    cfg('labor', d => Number(d?.rate) > 0),
    cfg('charging', d => normTariff(d)),
    cfg('club', d => normClub(d).ready),
    cfg('wash', d => Object.keys(normPrices(d)).length),
    cfg('warranty_terms', d => Object.keys(d?.brands || {}).length),
    cfg('quote', d => shopRegFee(d) != null),
    cfg('referral', d => normTiers(d).length),
    cfg('kpi', d => Object.values(d || {}).some(v => Number(v) > 0)),
    cfg('workhours', d => hoursReady(normHours(d))),
    get(readDoc('finance_settings', 'petty_cash'), d => Number(d?.float) > 0),
    get(listDocs('floor_plan', companyScopeFilters(), 'drawDate', 'desc', 200), l => floorRate(splitFloorPlanDocs(l).cfg) != null),
    get(listDocs('exchange_rates', [], 'code', 'asc', 50), l => l.some(d => !d.deleted && d.updatedByName && Number(d.rate) > 0)),
  ])
  return { labor, charging, club, wash, warranty, regfee, referral, kpi, hours, petty, floor, fx }
}
