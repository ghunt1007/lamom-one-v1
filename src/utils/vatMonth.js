// (v1.0.3364) ใบกำกับภาษีซื้อที่มาถึงช้า: เลือกว่าใช้สิทธิ์ในงวดไหน · ไฟล์ล้วน ห้าม import ฐานข้อมูล
// ใช้ในเดือนหลังจากวันที่ในใบได้ ไม่เกิน 6 เดือนนับจากเดือนถัดไป และต้องเขียนบนใบว่าเป็นภาษีซื้อของเดือนไหน (rd.go.th/3417.html)
import { monFull } from './monthShort.js'

const YM = /^\d{4}-(0[1-9]|1[0-2])$/
export const addYm = (ym, k) => { const t = +ym.slice(0, 4) * 12 + +ym.slice(5, 7) - 1 + k; return `${Math.floor(t / 12)}-${String(t % 12 + 1).padStart(2, '0')}` }
/** งวดที่ปิดแล้ว: กดยื่นไว้ในหน้าภาษี หรือเลยวันยื่นออนไลน์ (วันที่ 23 ของเดือนถัดไป) */
export const vatClosed = (ym, today, filed = []) => filed.includes(ym) || today > `${addYm(ym, 1)}-23`
/** งวด ภ.พ.30 ที่กดยื่นไว้ จากรายการของหน้าภาษี (แถวใหม่ทับแถวเก่า) */
export function filedVatMonths(docs = []) {
  const last = {}
  for (const d of docs) { const m = /^auto-pp30-(\d{4}-\d{2})$/.exec(d?.baseId || ''); if (m && !d.deleted && (!last[m[1]] || String(d.createdAt || '') >= String(last[m[1]].createdAt || ''))) last[m[1]] = d }
  return Object.keys(last).filter(ym => ['filed', 'late'].includes(last[ym].status))
}
/** งวดที่ควรใช้สิทธิ์: เดือนในใบถ้ายังไม่ปิด ไม่งั้นงวดถัดไปที่ยังเปิดอยู่ · '' = เกิน 6 เดือนแล้ว */
export function vatMonthFor(billDate, today, filed = []) {
  const at = String(billDate || '').slice(0, 7)
  if (!YM.test(at)) return ''
  for (let k = 0; k <= 6; k++) if (!vatClosed(addYm(at, k), today, filed)) return addYm(at, k)
  return ''
}
/** เลือกงวดเองผิดตรงไหน ('' = ใช้ได้) */
export function vatMonthBad(billDate, ym) {
  const at = String(billDate || '').slice(0, 7)
  if (!YM.test(at) || !YM.test(ym || '')) return ''
  return ym < at ? 'เดือนที่ใช้สิทธิ์ต้องไม่ก่อนเดือนในใบกำกับ' : ym > addYm(at, 6) ? `ใบกำกับเดือน${monFull(at)} ใช้สิทธิ์ได้ถึงเดือน${monFull(addYm(at, 6))}` : ''
}
export const vatStamp = ym => `ถือเป็นภาษีซื้อในเดือนภาษี ${monFull(ym)}`
