// ฟอร์มสิทธิ์บริการของลูกค้า ใช้ทั้งหน้าแพ็กเกจและหน้าลูกค้า
import { formatDate, todayBangkok } from './format.js'
import { escHtml as esc } from './escape.js'
import { showToast } from '../core/store.js'
import { updateDocData } from '../core/db.js'
import { RIGHT_FROM, usedOf } from './serviceRights.js'

// (v1.0.3360) สิทธิ์ที่ลูกค้าถืออยู่ แถมมากับรถหรือซื้อหลายครั้ง
export const RIGHT_FORM = {
  icon: '🎫', addText: 'เพิ่มสิทธิ์ให้ลูกค้า', editText: 'แก้สิทธิ์', col: 'service_rights', scoped: true, nameOf: r => `${r.name} ของ ${r.customer || r.plate}`,
  extra: { used: [] }, defaults: () => ({ from: 'gift', startAt: todayBangkok() }),
  fields: [
    { key: 'name', label: 'สิทธิ์อะไร', required: true, wide: true, suggest: ['เช็กระยะฟรี', 'ล้างรถฟรี', 'ค่าแรงฟรี'] }, { key: 'customer', label: 'ชื่อลูกค้า', required: true }, { key: 'phone', label: 'เบอร์โทร', type: 'tel' }, { key: 'plate', label: 'ทะเบียนรถ' },
    { key: 'total', label: 'ใช้ได้กี่ครั้ง', type: 'number', required: true }, { key: 'expires', label: 'ใช้ได้ถึงวันที่ (ว่างไว้ = ไม่หมดอายุ)', type: 'date' }, { key: 'from', label: 'ที่มา', type: 'select', options: RIGHT_FROM, required: true },
  ],
  check: (row, r) => !row.phone && !row.plate ? 'ใส่เบอร์โทรหรือทะเบียนรถ ใบงานซ่อมจะได้รู้ว่าคันไหนมีสิทธิ์' : !Number.isInteger(row.total) ? 'จำนวนครั้งต้องเป็นเลขเต็ม' : r && row.total < usedOf(r).length ? `ใช้ไปแล้ว ${usedOf(r).length} ครั้ง` : '',
  detail: r => usedOf(r).length ? `<div style="margin-bottom:14px;font-size:0.83rem"><b>ใช้ไปแล้ว</b>${usedOf(r).map(u => `<div>${formatDate(u.at)}${u.jobNo ? ' ใบงาน ' + esc(u.jobNo) : ''}${u.by ? ' โดย ' + esc(u.by) : ''}</div>`).join('')}</div>` : '',
  actions: (r, reload) => usedOf(r).length ? [{ label: '↩️ เอาครั้งล่าสุดออก', run: async () => { try { await updateDocData('service_rights', r.id, { used: usedOf(r).slice(0, -1) }); showToast('คืนสิทธิ์แล้ว 1 ครั้ง', 'success'); await reload?.() } catch { showToast('บันทึกไม่สำเร็จ', 'error') } } }] : [],
}
