// (v1.0.3284) ขั้นตอนงานรับ-ส่งรถ ต่างกันตามประเภทงาน — เดิมทุกงานเดินครบทุกขั้น งานส่งรถคืนก็ต้องกด "รับรถแล้ว" ก่อน
export const PD_STATUS = {
  scheduled: { label: 'นัดแล้ว', color: 'secondary', icon: '📅' },
  enroute: { label: 'กำลังไปรับ', color: 'primary', icon: '🚗' },
  picked: { label: 'รับรถแล้ว', color: 'warning', icon: '🔑' },
  servicing: { label: 'อยู่ศูนย์บริการ', color: 'warning', icon: '🔧' },
  returning: { label: 'กำลังส่งคืน', color: 'primary', icon: '🔙' },
  completed: { label: 'จบงาน', color: 'success', icon: '🏁' },
}
export const PD_TYPE = {
  pickup: { label: 'รับรถเข้าศูนย์', icon: '📥', flow: ['scheduled', 'enroute', 'picked', 'completed'] },
  delivery: { label: 'ส่งรถคืนลูกค้า', icon: '📤', flow: ['scheduled', 'returning', 'completed'] },
  both: { label: 'รับและส่งคืน', icon: '🔄', flow: ['scheduled', 'enroute', 'picked', 'servicing', 'returning', 'completed'] },
}
export function nextStep(j) {
  const own = (PD_TYPE[j?.type] || PD_TYPE.both).flow, flow = own.includes(j?.status) ? own : PD_TYPE.both.flow
  return flow[flow.indexOf(j?.status) + 1] || null
}
/** ยอดที่ต้องทำก่อน: ค้างจากวันก่อน → วันนี้ → วันข้างหน้า → จบแล้ว */
export function sortJobs(rows, today, dayOf) {
  const g = j => j.status === 'completed' ? 3 : dayOf(j.scheduledAt) < today ? 0 : dayOf(j.scheduledAt) === today ? 1 : 2
  return [...rows].sort((a, b) => g(a) - g(b) || (g(a) === 3 ? -1 : 1) * String(a.scheduledAt || '').localeCompare(String(b.scheduledAt || '')))
}
