// โหลดข้อมูลสำหรับ moneyBook · ชุดไหนไม่มีสิทธิ์อ่าน บอกชื่อไว้ใน missing แทนที่จะเงียบ
import { getSalesData, listLive, listDocs } from '../core/db.js'
import { listInsurance } from './insuranceLoad.js'
import { companyScopeFilters } from '../core/companyScope.js'
import { loadPartnerPays } from './partnerPays.js'

const SETS = {
  sales: ['ใบจอง', () => getSalesData()],
  cancelled: ['ใบที่ถอนจอง', f => listLive('bookings', [...f, ['status', '==', 'ถอนจอง']], 'createdAt', 'desc', 3000)],
  payments: ['จุดรับเงิน', f => listLive('cashier_payments', f, 'time', 'desc', 5000)],
  drops: ['นำเงินสดฝาก', f => listLive('cash_deposits', f, 'savedAt', 'desc', 1000)],
  deposits: ['มัดจำ', f => listLive('deposits', f, 'date', 'desc', 1000)],
  loans: ['เงินกู้พนักงาน', f => listLive('staff_loans', f, 'date', 'desc', 1000)],
  refunds: ['คำขอคืนเงิน', f => listLive('refund_requests', f, 'date', 'desc', 2000)],
  taxes: ['ปฏิทินภาษี', f => listLive('compliance_events', f, 'dueDate', 'desc', 1000)],
  jobs: ['งานซ่อม', f => listLive('job_cards', f, 'createdAt', 'desc', 3000)],
  shop: ['ขายของแต่ง', f => listLive('accessory_sales', f, 'createdAt', 'desc', 3000)],
  claims: ['ใบเบิก', f => listLive('expense_claims', f, 'date', 'desc', 2000)],
  petty: ['เงินสดย่อย', f => listLive('petty_cash', f, 'time', 'desc', 2000)],
  partners: ['ค่าแนะนำพาร์ทเนอร์', f => loadPartnerPays(f)], // (v1.0.3414) + เงินที่จ่ายฟรีแลนซ์
  approvals: ['อนุมัติค่าใช้จ่าย', f => listLive('expense_approvals', f, 'submitDate', 'desc', 1000)],
  bills: ['ค่าน้ำค่าไฟ', f => listLive('energy_readings', f, 'createdAt', 'desc', 500)],
  consign: ['รถฝากขาย', f => listLive('consignments', f, 'start', 'desc', 1000)],
  used: ['รถมือสอง', () => listLive('used_cars', [], 'date', 'desc', 2000)],
  policies: ['ค่าคอมประกัน', () => listInsurance({ withOld: true })],
  programs: ['เงินคืนแคมเปญ', () => listLive('sales_programs', [], 'dateFrom', 'desc', 1000)],
  warranty: ['เคลมรับประกัน', () => listLive('warranty_claims', [], 'submitted', 'desc', 3000)],
  assets: ['สินทรัพย์', f => listLive('assets', f, 'purchaseDate', 'desc', 1000)],
  payroll: ['เงินเดือน', () => listDocs('payroll_records', [], 'month', 'desc', 3000)],
  manual: ['รายการที่กรอกเอง', f => listLive('cash_flow', f, 'date', 'desc', 2000)],
}

export async function loadMoney(keys = Object.keys(SETS)) {
  const out = { missing: [] }, f = companyScopeFilters()
  await Promise.all(keys.map(async k => { try { out[k] = await SETS[k][1](f) } catch { out[k] = []; out.missing.push(SETS[k][0]) } }))
  return out
}
