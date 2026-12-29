// (v1.0.3319) แก้ราคารุ่นรถจากหน้าไหนก็บันทึกทางเดียวกัน: ฐานข้อมูลรุ่น + จดประวัติราคา + (ถ้าเลือก) ราคารถพร้อมขายในสต็อก
import { createDoc, updateDocData } from '../core/db.js'
import { saveOverride } from '../data/vehicleDatabase.js'
import { priceChange } from './priceLog.js'
import { priceFields } from './priceBook.js'
import { carLabel } from './carLabel.js'
import { myName } from './myName.js'
import { todayBangkok } from './format.js'

/** จดประวัติเมื่อราคาเปลี่ยนจริง */
export async function logCarPrice(v, price, reason = '') {
  const log = priceChange({ basePrice: v.price }, { id: v.id, brand: v.brand, model: carLabel(v.brand, v.model, v.variant), basePrice: price }, { by: myName(), today: todayBangkok(), reason })
  if (log) await createDoc('price_history', { ...log, model: carLabel(v.brand, v.model, v.variant) }).catch(() => {})
}

/** @returns จำนวนรถในสต็อกที่ปรับราคาตาม */
export async function saveCarPrice(v, { price, rival = 0, reason = '', cars = [] }) {
  await saveOverride(v.id, priceFields(v, { price, rival }), myName())
  await logCarPrice(v, price, reason)
  let n = 0
  for (const c of cars) { try { await updateDocData('vehicles', c.id, { price }); n++ } catch { /* นับเฉพาะคันที่บันทึกได้ */ } }
  return n
}
