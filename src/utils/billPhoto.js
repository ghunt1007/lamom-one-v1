// (v1.0.3379) ปุ่มถ่ายหรือแนบใบเสร็จ ใช้ร่วมกันในใบเบิก เงินสดย่อย และอนุมัติค่าใช้จ่าย
import { uploadFile, STORAGE_ENABLED } from './storage.js'
import { shrinkImage } from './shrinkImage.js'
import { updateDocData } from '../core/db.js'
import { showToast } from '../core/store.js'
import { confirmDialog } from './modal.js'
import { escHtml } from './escape.js'
import { formatCurrency, formatDate } from './format.js'
import { hasBill, sameBill, fileHash } from './billBook.js'

const ACCEPT = 'image/*,application/pdf'
// ทุกฟอร์มบอกชื่อไฟล์ที่เลือกไว้บนปุ่ม
if (typeof document !== 'undefined') document.addEventListener('change', e => { const i = e.target; if (i?.matches?.('input[data-bill]')) document.getElementById(i.id + '-t').textContent = i.files?.[0] ? `✅ ${i.files[0].name}` : i.dataset.bill })
/** ช่องแนบในฟอร์ม · ยังไม่เปิดที่เก็บไฟล์ = ไม่โชว์ */
export const billField = (id, label = '📷 ถ่ายหรือแนบใบเสร็จ') => STORAGE_ENABLED ? `<div class="input-group" style="grid-column:1/-1"><label class="btn btn-secondary" style="cursor:pointer;justify-content:center"><span id="${id}-t">${label}</span><input type="file" data-bill="${label}" id="${id}" accept="${ACCEPT}" hidden></label></div>` : ''
export function bindBillField(root, id, onPick) {
  root.querySelector('#' + id)?.addEventListener('change', e => { const f = e.target.files?.[0]; if (f) onPick?.(f) })
}
/** เตือนถ้ารูปนี้เคยใช้เบิกแล้ว → { hash } หรือ null เมื่อผู้ใช้ไม่ทำต่อ */
export async function checkBill(file, all, id = '') {
  const hash = await fileHash(file).catch(() => ''), d = sameBill(hash, id, all)
  if (d && !await confirmDialog({ title: '⚠️ ใบเสร็จนี้ใช้ไปแล้ว', message: `รูปเดียวกันอยู่ใน${escHtml(d.from)}${d.who ? ` ของ ${escHtml(d.who)}` : ''} วันที่ ${formatDate(d.date)} ยอด ${formatCurrency(d.amt)}<br>ถ้าเป็นใบเดียวที่แยกหลายหมวด ทำต่อได้`, confirmText: 'แยกหมวด ทำต่อ', cancelText: 'กลับไปดู' })) return null
  return { hash }
}
/** อัปโหลด → ช่องที่ต้องบันทึก · เก็บไม่สำเร็จจะ throw */
export async function saveBill(file, hash) {
  const r = await uploadFile(await shrinkImage(file), 'expense-receipts')
  if (!r?.ok || r.demo || !/^https:\/\//.test(r.url || '')) throw new Error('upload')
  return { billUrl: r.url, billKey: r.key || '', billHash: hash || '', receipt: true }
}
/** ใบในฟอร์มใหม่ → {} ไม่ได้แนบ · null = หยุดก่อน · อื่นๆ = ช่องที่ต้องบันทึก */
export async function takeBill(root, id, all) {
  const f = root.querySelector('#' + id)?.files?.[0]
  if (!f) return {}
  const c = await checkBill(f, all)
  if (!c) return null
  try { return await saveBill(f, c.hash) } catch { showToast('แนบใบเสร็จไม่สำเร็จ ลองอีกครั้ง หรือปิดแล้วยื่นโดยไม่แนบ', 'error'); return null }
}
/** บนการ์ด: ดูใบเสร็จ หรือปุ่มแนบ */
export const billTag = (r, can = true) => hasBill(r) ? `<a href="${escHtml(r.billUrl)}" target="_blank" rel="noopener" class="btn btn-xs btn-secondary">🧾 ดูใบเสร็จ</a>`
  : can && STORAGE_ENABLED ? `<label class="btn btn-xs btn-ghost" style="cursor:pointer">📷 แนบใบเสร็จ<input type="file" class="bill-in" data-id="${escHtml(r.id)}" accept="${ACCEPT}" hidden></label>` : ''
export function bindBills(root, col, getAll, reload) {
  root.querySelectorAll('.bill-in').forEach(inp => inp.addEventListener('change', async () => {
    const f = inp.files?.[0]; if (!f) return
    const c = await checkBill(f, await getAll(), inp.dataset.id); if (!c) { inp.value = ''; return }
    try { await updateDocData(col, inp.dataset.id, await saveBill(f, c.hash)); showToast('🧾 แนบใบเสร็จแล้ว', 'success'); await reload?.() } catch { showToast('แนบใบเสร็จไม่สำเร็จ ลองอีกครั้ง', 'error') }
  }))
}
