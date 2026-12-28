import { bookingPlate, bookingPhone } from './bookingFields.js'
// (v1.0.1687) รวมประกันรถ: เอกสารจริง (vehicle_warranties) + คำนวณสดจากใบจองที่ส่งมอบแล้ว (รับประกันโรงงาน 3 ปี)
// ฟังก์ชันล้วน — ใช้ร่วมกันทั้งหน้า WarrantyManagement (เว็บ) และ LINE (worker)
export function addYears(d, y) { const dt = new Date(d); dt.setFullYear(dt.getFullYear() + y); return dt.toISOString().slice(0, 10) }

/** (v1.0.3262) เงื่อนไขรับประกันตัวรถต่อยี่ห้อ ตั้งเองที่หน้ารับประกัน → service_settings/warranty_terms { brands: [{ brand, years, km }] }
 *  เดิมใส่ "3 ปี / 100,000 กม." ให้ทุกยี่ห้อ ซึ่งไม่ตรงกับของจริง · ยังไม่ตั้ง = ไม่บอกวันหมด (status 'unset') */
export const brandKey = b => String(b || '').trim().toUpperCase()
export const termOf = (terms, brand) => { const t = (terms?.brands || []).find(x => brandKey(x.brand) === brandKey(brand)); return Number(t?.years) > 0 ? t : null }

export function warrantyRows(stored = [], deliveredBookings = [], terms = null) {
  const st = stored || []
  const virtual = (deliveredBookings || []).filter(b => b && b.status === 'ส่งมอบแล้ว' && !st.some(s => s.sourceBookingId === b.id)).map(b => {
    const startDate = String(b.actualDeliveryDate || b.deliveryDate || b.updatedAt?.toDate?.()?.toISOString() || '').slice(0, 10)
    const t = termOf(terms, b.brand)
    return {
      id: 'W-' + b.id, customerId: b.id, sourceBookingId: b.id,
      customerName: b.custName || 'ลูกค้า', phone: bookingPhone(b),
      vehiclePlate: bookingPlate(b), brand: b.brand || '', model: b.model || '',
      year: new Date(startDate || new Date()).getFullYear(), vin: b.vin || '',
      type: 'factory', startDate, endDate: startDate && t ? addYears(startDate, Number(t.years)) : '',
      km: Number(t?.km) || null, status: t ? 'active' : 'unset', salesName: b.salesName || '',
      notes: t ? `รับประกันโรงงาน ${t.years} ปี${Number(t.km) ? ` / ${Number(t.km).toLocaleString('en-US')} กม.` : ''}` : 'ยังไม่ตั้งเงื่อนไขรับประกันของยี่ห้อนี้',
      _source: 'booking',
    }
  })
  return [...st, ...virtual]
}
