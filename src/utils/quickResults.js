// (v1.0.2800) ผลการติดต่อที่พบบ่อย — แตะแทนพิมพ์ ใช้ร่วมกันทุกหน้าที่บันทึกผลโทร (Follow-up / งานของฉัน / หน้าลูกค้า)
// ตัวเลข = ตั้งนัดถัดไปอีกกี่วัน (null = ไม่ตั้งให้)
import { escHtml } from './escape.js'
export const QUICK_RESULTS = [['📵 ไม่รับสาย', 1], ['🤔 ขอคิดดูก่อน', 3], ['🏢 นัดเข้าโชว์รูม', null], ['💬 ส่งรายละเอียดทาง LINE แล้ว', 2], ['✅ ลูกค้าพอใจ', null], ['🙅 ไม่สนใจแล้ว', null]]

/** ข้อความในช่องหลังแตะปุ่ม: ต่อท้ายของเดิม ไม่ซ้ำ */
export const addResult = (cur, t) => { const c = String(cur || '').trim(); return !c ? t : c.includes(t) ? c : `${c} · ${t}` }

export const quickResultsHtml = () => `<div class="fu-qr" role="group" aria-label="ผลที่พบบ่อย แตะเพื่อใส่">${QUICK_RESULTS.map(([t, d]) => `<button type="button" class="fx-pill fu-qr-b" data-t="${escHtml(t)}" data-d="${d ?? ''}">${t}</button>`).join('')}</div>`

/** ผูกปุ่มกับช่องพิมพ์ · onPick(จำนวนวัน|null) สำหรับหน้าที่มีช่องนัดถัดไป */
export function bindQuickResults(ta, onPick) {
  document.querySelectorAll('.fu-qr-b').forEach(b => b.addEventListener('click', () => {
    if (ta) { ta.value = addResult(ta.value, b.dataset.t); ta.focus() }
    onPick?.(b.dataset.d === '' ? null : +b.dataset.d)
  }))
}
