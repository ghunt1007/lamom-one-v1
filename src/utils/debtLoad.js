// (v1.0.3283) โหลดลูกหนี้ทั้งสองชุดรวมกัน — ทุกหน้าที่ใช้ยอดหนี้ต้องผ่านที่นี่ ตัวเลขจะได้ตรงกัน
import { listLive } from '../core/db.js'
import { companyScopeFilters } from '../core/companyScope.js'
import { todayBangkok } from './format.js'
import { debtRows } from './debtRows.js'

export async function loadDebts() {
  const f = companyScopeFilters()
  // debt_settlements อ่านได้เฉพาะบัญชี/ผู้บริหาร คนอื่นได้ชุด debts อย่างเดียว
  const [a, b] = await Promise.all([listLive('debts', f, 'dueDate', 'asc', 3000), listLive('debt_settlements', f, 'oldest', 'asc', 3000).catch(() => [])])
  return debtRows([...a, ...b], todayBangkok())
}
