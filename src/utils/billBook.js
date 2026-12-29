// (v1.0.3379) ใบเสร็จตัวจริงติดกับรายจ่าย: คนอนุมัติเปิดดูได้ รูปเดิมเบิกซ้ำแล้วรู้ และส่งให้สำนักงานบัญชีครบ · ฟังก์ชันล้วน
import { spendItems } from './moneyReview.js'

export const hasBill = r => /^https:\/\//.test(r?.billUrl || '')
/** รายจ่ายอื่นที่ใช้ใบเสร็จรูปเดียวกัน (ไม่ใช่ใบเดิม) */
export const sameBill = (hash, id, all = []) => hash ? all.find(x => x.bill === hash && x.id !== id) || null : null
/** รายจ่ายที่อนุมัติแล้วของเดือน พร้อมลิงก์ใบเสร็จ ใบที่ยังไม่มีรูปขึ้นก่อน */
export const billRows = (raw = {}, ym = '') => spendItems(raw).filter(x => x.date.startsWith(ym) && ['approved', 'paid'].includes(x.status)).sort((a, b) => !!a.url - !!b.url || a.date.localeCompare(b.date))
/** ลายนิ้วมือของไฟล์ รูปเดียวกันได้ค่าเดียวกัน */
export async function fileHash(file) {
  const b = await crypto.subtle.digest('SHA-256', await file.arrayBuffer())
  return [...new Uint8Array(b)].slice(0, 16).map(x => x.toString(16).padStart(2, '0')).join('')
}
