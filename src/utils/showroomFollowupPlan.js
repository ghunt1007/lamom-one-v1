// (v1.0.1869) นัดโทรนัดใหม่เมื่อลูกค้าไม่มาตามนัดเข้าโชว์รูม (ฟังก์ชันล้วน ใช้ได้ทั้งแอปและ worker LINE)
import { todayBangkok } from './format.js'

export function buildNoShowFollowup(a, { customerId = '', today = todayBangkok() } = {}) {
  if (!a?.id || a.noshowFollowupAt) return null
  return {
    customerId, sourceAppointmentId: a.id,
    customerName: a.custName || 'ลูกค้า', phone: a.phone || '', vehicleModel: a.interestedIn || '',
    salesperson: a.salesperson || '', type: 'call', purpose: 'ลูกค้าไม่มาตามนัด — โทรนัดใหม่',
    note: `นัดเข้าโชว์รูม ${a.date || ''}${a.time ? ' ' + a.time : ''}${a.purpose ? ` (${a.purpose})` : ''} แต่ลูกค้าไม่มา — โทรถามสะดวกวันไหน`,
    dueDate: today, status: 'pending', result: '',
  }
}
