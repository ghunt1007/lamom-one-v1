// (v1.0.3331) ลบแล้วเปลี่ยนใจได้: ข้อความ "ลบแล้ว" มีปุ่ม เลิกทำ 8 วินาที
// ใช้เฉพาะการลบที่ไม่มีผลต่อรายการอื่น (ลบใบจอง ลูกค้า ใบเสนอ ใช้หน้ารายการที่ลบ ซึ่งคืนของที่ผูกกันให้ด้วย)
import { updateDocData } from '../core/db.js'
import { showToast } from '../core/store.js'

export function deletedToast(col, id, reload, msg = 'ลบแล้ว') {
  const page = location.pathname
  showToast(msg, 'success', 8000, { label: 'เลิกทำ', async run() {
    try { await updateDocData(col, id, { deleted: false, deletedAt: null }) } catch { return showToast('นำกลับมาไม่สำเร็จ', 'error') }
    showToast('นำกลับมาแล้ว', 'success')
    if (location.pathname === page) await reload?.()
  } })
}
