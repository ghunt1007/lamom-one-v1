// (v1.0.3375) อ่านรายได้อื่นและค่าที่ร้านตั้งไว้ ใช้ร่วมกันทุกหน้าที่คิดภาษีมูลค่าเพิ่ม
import { listAllDocs, listLive, readDoc } from '../core/db.js'
import { companyScopeFilters } from '../core/companyScope.js'
import { listInsurance } from './insuranceLoad.js'
import { moreIncome, moreVat, VAT_KINDS } from './vatMore.js'

/** → { cfg, income, rows, missing: ['งานซ่อม'] } · sales = แถวขายที่อ่านไว้แล้ว */
export async function loadVatMore(sales = []) {
  const missing = [], f = companyScopeFilters(), get = (p, name) => p.catch(() => { missing.push(name); return [] })
  const [set, jobs, shop, used, policies] = await Promise.all([get(readDoc('finance_settings', 'vat'), 'ค่าที่ตั้งไว้'), get(listAllDocs('job_cards', f, 'createdAt', 'desc'), VAT_KINDS.service[0]),
    get(listLive('accessory_sales', f, 'createdAt', 'desc', 3000), VAT_KINDS.shop[0]), get(listLive('used_cars', [], 'date', 'desc', 2000), VAT_KINDS.used[0]), get(listInsurance({ withOld: true }), VAT_KINDS.comm[0])])
  const cfg = set?.modes || {}, income = moreIncome({ jobs, shop, used, sales, policies })
  return { cfg, income, rows: moreVat(income, cfg), missing, used }
}
