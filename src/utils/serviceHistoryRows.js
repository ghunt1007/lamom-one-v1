/**
 * (v1.0.3263) หน้าประวัติการซ่อม = งานจริงจาก Job Card + รายการเก่าที่เคยบันทึกแยกไว้หน้านี้
 * เดิมหน้านี้อ่านแต่ service_history_records งานที่ช่างเปิดใน Job Card จึงไม่เคยขึ้นในประวัติ
 */
import { ymdBangkok } from './format.js'
import { repairText } from './repairNotes.js'
const num = v => Number(v) || 0
const ST = { waiting: 'pending', open: 'pending', checkin: 'in_progress', diagnosing: 'in_progress', inprogress: 'in_progress', qc: 'in_progress', completed: 'done', closed: 'done', ready: 'done' }

export function jobToHistory(j) {
  const parts = Array.isArray(j.parts) ? j.parts : [], partsCost = parts.reduce((a, p) => a + num(p.price) * (num(p.qty) || 1), 0)
  return {
    id: j.id, _job: true, no: j.jobNo || j.id, customerId: j.customerId || '', customerName: j.custName || '', phone: j.phone || '', brand: j.brand || '', model: j.model || '',
    plate: j.plate || '', vin: j.vin || '', mileage: num(j.mileage), type: j.type || '', technicianName: j.techName || '',
    date: ymdBangkok(j.scheduledDate || j.createdAt) || '', completedDate: ymdBangkok(j.doneAt) || null, status: ST[j.status] || j.status || 'pending',
    laborCost: num(j.labor), partsCost, totalCost: num(j.labor) + partsCost, services: String(j.desc || '').split('\n').map(s => s.trim()).filter(Boolean), notes: [j.notes, repairText(j)].filter(Boolean).join('\n'),
  }
}

export const serviceHistory = (records = [], jobs = []) => [...(records || []).filter(r => r && !r.deleted).map(r => ({ ...r, no: r.id, services: r.services || [], totalCost: num(r.totalCost), customerName: r.customerName || '', plate: r.plate || '', model: r.model || '' })), ...(jobs || []).filter(j => j && !j.deleted).map(jobToHistory)]
