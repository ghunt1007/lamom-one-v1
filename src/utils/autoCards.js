// (v1.0.3380) มือถือ: ตารางรายการที่กว้างเกินจอ กลายเป็นการ์ดทีละแถวเอง ป้ายหน้าค่ามาจากหัวตาราง ไม่ต้องแก้ทีละหน้า
// ข้าม: ตารางที่ไม่ใช่รายการ (ไม่มี class "table" หรือ data-cards) · หัวซ้อนหรือรวมช่อง · ตารางที่กรอกในช่อง · data-no-cards
const PHONE = '(max-width: 640px), (max-height: 500px) and (pointer: coarse)'
const headOf = t => t.querySelectorAll(':scope > thead > tr')
const textOf = el => el.textContent.replace(/[▲▼]/g, '').replace(/\s+/g, ' ').trim()

export function canCard(t) {
  if (!t || t.classList.contains('tbl-cards') || t.dataset.noCards || !(t.classList.contains('table') || 'cards' in t.dataset)) return false
  const h = headOf(t)
  return h.length === 1 && h[0].children.length > 2 && ![...h[0].children].some(c => c.colSpan > 1) && !t.querySelector('tbody input, tbody select, tbody textarea, tbody [rowspan]')
}
/** ใส่ป้ายหน้าค่าให้แต่ละช่อง · ช่องแรกเป็นหัวการ์ด ปุ่มและป้ายสถานะ และชื่อที่มีสองบรรทัดไม่ต้องมีป้าย ช่องว่างซ่อน */
export function labelCards(t) {
  const names = [...(headOf(t)[0]?.children || [])].map(textOf)
  t.querySelectorAll(':scope > tbody > tr, :scope > tfoot > tr').forEach(tr => {
    let i = 0
    for (const td of tr.children) {
      const at = i, txt = textOf(td); i += td.colSpan || 1
      if (!at || td.colSpan > 1) continue
      if (!td.querySelector('button, a, img, canvas') && /^[-—–]?$/.test(txt)) td.classList.add('tc-none')
      else if (names[at] && !td.dataset.l && !(at === 1 && td.querySelector('div')) && !td.querySelector('button, .btn, .badge')) td.dataset.l = names[at]
    }
  })
}
export function autoCards(t) {
  if (t?.classList.contains('tc-auto')) return labelCards(t)
  if (!canCard(t) || !globalThis.matchMedia?.(PHONE).matches) return
  const box = t.closest('.table-wrap') || t.parentElement
  if (!box?.clientWidth || t.scrollWidth <= box.clientWidth + 8) return
  t.classList.add('tbl-cards', 'tc-auto'); labelCards(t)
  if (box.parentElement?.classList.contains('card') && box.parentElement.children.length === 1) box.parentElement.classList.add('tbl-cards-wrap')
}
