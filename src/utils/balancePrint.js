import { printDocument, docHeader, docFooter, getOrgInfo, esc } from './print.js'
import { formatDate, todayBangkok } from './format.js'
import { letterHtml } from './balanceLetters.js'
import { showToast } from '../core/store.js'

/** พิมพ์หนังสือยืนยันยอดทุกราย รายละหน้า · ยอดเป็นของวันที่พิมพ์ จึงควรพิมพ์วันสิ้นงวด */
export function printLetters(list, side) {
  if (!list.length) return showToast('ไม่มียอดค้าง', 'info')
  const date = todayBangkok(), shop = getOrgInfo().name
  printDocument(list.map(l => `<div class="doc" style="page-break-after:always">${docHeader('หนังสือยืนยันยอดคงเหลือ', '', formatDate(date))}${letterHtml(l, { side, date, shop, esc })}${docFooter()}</div>`).join(''), { title: 'หนังสือยืนยันยอด' })
  showToast(`🖨 ${list.length} ราย ยอด ณ ${formatDate(date)}`, 'success')
}
