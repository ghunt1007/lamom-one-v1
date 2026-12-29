// (v1.0.3331) งานซ่อมที่ลูกค้ายังไม่ทำ (แนวคิด declined jobs ของโปรแกรมอู่) → เข้าคิวโทรในหน้าเตือนเช็กระยะเมื่อถึงวัน
// type 'declined' ใช้ภายในเท่านั้น: ระบบไม่ส่ง LINE เตือนอัตโนมัติหาลูกค้า และไม่นับเป็นรอบเช็กระยะ
import { createDoc } from '../core/db.js'
import { showToast } from '../core/store.js'
import { myEffectiveCompanyId } from '../core/companyScope.js'
import { openModal } from './modal.js'
import { escHtml } from './escape.js'
import { addDaysBangkok, formatDate, formatCurrency } from './format.js'

/** สรุปรายการที่ตรวจไม่ผ่าน: "น้ำมันเบรก (ดำแล้ว), ยาง" */
export const failedWork = items => Object.values(items || {}).flat().filter(i => i?.status === 'fail')
  .map(i => `${String(i.text || '').split(' — ')[0].trim()}${i.note ? ` (${String(i.note).trim()})` : ''}`).join(', ')

/** v = { customer, phone, plate, model, work, amount, src } · after(id, dueDate) ผูกกลับต้นทาง */
export function openDeclined(v, after) {
  openModal({
    title: '⏰ ลูกค้ายังไม่ทำ ตามอีกเมื่อไหร่', size: 'sm', confirmText: 'บันทึก',
    body: `<div style="display:grid;gap:12px"><div style="overflow-wrap:anywhere"><b>${escHtml(v.customer || 'ลูกค้า')}</b> ${escHtml(v.plate || '')}${v.amount ? ` ${formatCurrency(v.amount)}` : ''}</div>
      <div class="input-group" style="margin:0"><label class="input-label" for="dw-work">งานที่ยังไม่ทำ *</label><input class="input" id="dw-work" value="${escHtml(v.work || '')}"></div>
      <div class="input-group" style="margin:0"><label class="input-label" for="dw-phone">เบอร์โทร *</label><input class="input" id="dw-phone" type="tel" value="${escHtml(v.phone || '')}"></div>
      <div class="input-group" style="margin:0"><label class="input-label" for="dw-when">โทรถามอีกครั้ง</label><select class="input" id="dw-when">${[[3, 'อีก 3 วัน'], [14, 'อีก 2 สัปดาห์'], [30, 'อีก 1 เดือน'], [90, 'อีก 3 เดือน']].map(([d, l]) => `<option value="${d}" ${d === 14 ? 'selected' : ''}>${l} (${formatDate(addDaysBangkok(d))})</option>`).join('')}</select></div></div>`,
    async onConfirm() {
      const g = id => document.getElementById(id).value.trim(), work = g('dw-work'), phone = g('dw-phone'), dueDate = addDaysBangkok(Number(g('dw-when')))
      if (!work) { showToast('❗ ใส่งานที่ยังไม่ทำ', 'error'); return false }
      if (phone.replace(/\D/g, '').length < 9) { showToast('❗ ใส่เบอร์โทร จะได้โทรตามได้', 'error'); return false }
      try {
        const id = await createDoc('service_reminders', { customer: v.customer || 'ลูกค้า', phone, plate: v.plate || '', model: v.model || '', type: 'declined', detail: `${work}${v.amount ? ` ราว ${formatCurrency(v.amount)}` : ''}`, dueDate, contacted: false, booked: false, contactCount: 0, src: v.src || '', companyId: myEffectiveCompanyId() })
        await after?.(id, dueDate)
      } catch { showToast('บันทึกไม่สำเร็จ', 'error'); return false }
      showToast(`⏰ จะขึ้นคิวโทรวันที่ ${formatDate(dueDate)}`, 'success')
    },
  })
}
