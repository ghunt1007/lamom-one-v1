// (v1.0.1831) แผนนัดติดตาม Lead (ฟังก์ชันล้วน ใช้ได้ทั้งแอปและ worker LINE) — แอปเรียกผ่าน leadFollowups.js
import { todayBangkok } from './format.js'

export const LEAD_FOLLOWUP_PURPOSE = 'ติดตาม Lead ใหม่'

export const LEAD_FOLLOWUP_PLAN = [
  { days: 1, type: 'call', note: 'ครั้งที่ 1: โทรแนะนำตัว ถามความต้องการ งบ และรุ่นที่สนใจ' },
  { days: 3, type: 'line', note: 'ครั้งที่ 2: ส่งรูป สเปก และโปรโมชันรุ่นที่สนใจทาง LINE' },
  { days: 7, type: 'call', note: 'ครั้งที่ 3: ชวนทดลองขับ หรือนัดเข้าโชว์รูม' },
]

export function addDaysTo(dateStr, n) {
  const [y, m, d] = dateStr.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10)
}

// เฉพาะลูกค้าที่ยังอยู่ขั้น Lead/Prospect และยังไม่เสียดีล
export function buildLeadFollowups(customer, customerId, today = todayBangkok()) {
  if (!customer || !['lead', 'pp'].includes(customer.stage) || customer.isLost) return []
  const customerName = [customer.firstName, customer.lastName].filter(Boolean).join(' ') || 'ลูกค้า'
  return LEAD_FOLLOWUP_PLAN.map(p => ({
    customerId: customerId || '', customerName,
    phone: customer.phone || '', vehicleModel: customer.interestedModel || '',
    salesperson: customer.assignedTo || '', type: p.type,
    purpose: LEAD_FOLLOWUP_PURPOSE, note: p.note,
    dueDate: addDaysTo(today, p.days), status: 'pending', result: '',
    autoLead: true,
  }))
}

