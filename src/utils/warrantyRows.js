import { bookingPlate, bookingPhone } from './bookingFields.js'
// (v1.0.1687) รวมประกันรถ: เอกสารจริง (vehicle_warranties) + คำนวณสดจากใบจองที่ส่งมอบแล้ว (รับประกันโรงงาน 3 ปี)
// ฟังก์ชันล้วน — ใช้ร่วมกันทั้งหน้า WarrantyManagement (เว็บ) และ LINE (worker)
export const EV_BRANDS = ['BYD', 'MG', 'Neta', 'ORA', 'AION', 'Tesla', 'Ora', 'DEEPAL']
export function addYears(d, y) { const dt = new Date(d); dt.setFullYear(dt.getFullYear() + y); return dt.toISOString().slice(0, 10) }

export function warrantyRows(stored = [], deliveredBookings = []) {
  const st = stored || []
  const virtual = (deliveredBookings || []).filter(b => b && b.status === 'ส่งมอบแล้ว' && !st.some(s => s.sourceBookingId === b.id)).map(b => {
    const startDate = String(b.actualDeliveryDate || b.deliveryDate || b.updatedAt?.toDate?.()?.toISOString() || '').slice(0, 10)
    const isEV = EV_BRANDS.some(br => (b.brand || '').includes(br))
    return {
      id: 'W-' + b.id, customerId: b.id, sourceBookingId: b.id,
      customerName: b.custName || 'ลูกค้า', phone: bookingPhone(b),
      vehiclePlate: bookingPlate(b), brand: b.brand || '', model: b.model || '',
      year: new Date(startDate || new Date()).getFullYear(), vin: b.vin || '',
      type: 'factory', startDate, endDate: startDate ? addYears(startDate, 3) : '',
      km: 100000, status: 'active', salesName: b.salesName || '',
      notes: 'รับประกันโรงงาน 3 ปี' + (isEV ? ' / แบตเตอรี่ 8 ปี' : ''),
      _source: 'booking',
    }
  })
  return [...st, ...virtual]
}
