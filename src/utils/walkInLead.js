// (v1.0.1926) ลูกค้าเดินเข้าโชว์รูม → เข้าระบบลูกค้าด้วย (เดิมบันทึกแค่ walk_ins ไม่มีใครตามต่อ)
// มีเบอร์ = เพิ่มเป็น Lead/Prospect (ที่มา walk-in) + นัดติดตามอัตโนมัติ · เบอร์ซ้ำกับลูกค้าเดิม = ผูกกับรายนั้นแทน
// ไม่มีเบอร์ = บันทึกแค่ walk-in (ไม่มีช่องทางติดตาม) · ผลการเยี่ยม "รับใบเสนอราคา" = เปิดฟอร์มใบเสนอให้ต่อ
import { buildQuickLead, findDuplicate, digitsOnly } from './quickLead.js'

export function walkInPlan(w = {}, customers = []) {
  const phoneOk = digitsOnly(w.phone).length >= 9
  const model = w.interestedIn && w.interestedIn !== 'ยังไม่แน่ใจ' ? w.interestedIn : ''
  const staff = w.staff && w.staff !== 'ยังไม่ระบุ' ? w.staff : ''
  const next = w.outcome === 'quotation' ? 'quote' : w.outcome === 'test_drive' ? 'td' : null
  if (!phoneOk) return { lead: null, dup: null, next }
  const lead = buildQuickLead({ name: w.name, contact: w.phone, model, source: 'walk-in', hot: w.interest === 'hot', note: w.notes || '' }, { assignedTo: staff })
  const dup = findDuplicate(lead, customers)
  return { lead: dup ? null : lead, dup, next }
}

// ข้อมูลตั้งต้นฟอร์มใบเสนอราคา (รูปแบบ lamom_quote_prefill)
export function walkInQuotePrefill(w = {}, customer = null, customerId = '') {
  const model = w.interestedIn && w.interestedIn !== 'ยังไม่แน่ใจ' ? w.interestedIn : ''
  return {
    customerId: customerId || customer?.id || '',
    customerName: customer ? [customer.firstName, customer.lastName].filter(Boolean).join(' ') : w.name || '',
    phone: customer?.phone || w.phone || '', email: customer?.email || '', lineId: customer?.lineId || '',
    interestedModel: model || customer?.interestedModel || '',
    salesperson: w.staff && w.staff !== 'ยังไม่ระบุ' ? w.staff : '',
  }
}
