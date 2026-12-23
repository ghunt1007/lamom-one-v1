import { listDocs, updateDocData } from '../core/db.js'
import { companyScopeFilters } from '../core/companyScope.js'
import { CONTACT_COLS, contactChanged, contactDocPatch } from './contactSync.js'

/** หลังแก้เบอร์/ชื่อลูกค้า → จำนวนงานค้างที่แก้ตาม · ไม่ throw (ลูกค้าบันทึกไปแล้ว) */
export async function syncCustomerContact(customerId, before, after) {
  if (!customerId || !contactChanged(before, after)) return 0
  const counts = await Promise.all(Object.keys(CONTACT_COLS).map(async col => {
    let n = 0
    const rows = await listDocs(col, [...companyScopeFilters(), ['customerId', '==', customerId]], 'createdAt', 'desc', 200).catch(() => [])
    for (const d of rows) {
      const p = d.customerId === customerId ? contactDocPatch(col, d, before, after) : null
      if (p) try { await updateDocData(col, d.id, p); n++ } catch { /* ข้าม */ }
    }
    return n
  }))
  return counts.reduce((a, b) => a + b, 0)
}
