// หน้าต่าง "➕ นัดติดตาม" ใช้ร่วมกันระหว่างหน้ารายละเอียดลูกค้า (Customers.js) และหน้างานของฉันวันนี้ (MyDay.js)
import { createDoc } from '../core/db.js'
import { myEffectiveCompanyId } from '../core/companyScope.js'
import { showToast } from '../core/store.js'
import { openModal } from './modal.js'
import { formatDate, todayBangkok } from './format.js'
import { addDays, buildManualFollowup, FOLLOWUP_PURPOSES } from './customerFollowups.js'
import { suggestNextDue } from './nextFollowup.js'
import { extractThaiTime } from '../../workers/thaiClock.js'
import { mentionsTestDrive, openTestDriveForm } from './testDriveForm.js'
import { escHtml } from './escape.js'
import { gcalLink } from './calLink.js'

// c = ลูกค้า (ต้องมี id) — me = ชื่อผู้กด (ใช้เป็นผู้ติดตามถ้าลูกค้ายังไม่มีผู้ดูแล) — onSaved(followup) หลังบันทึกสำเร็จ
// dueDate/type/note (ไม่บังคับ) = ค่าเริ่มต้นในฟอร์ม เช่น วัน/ช่องทางที่ AI ผู้ช่วยปิดการขายแนะนำ
export function openAddFollowup(c, { me = '', onSaved, dueDate: defDate = '', type: defType = '', note: defNote = '', time: defTime = '', quoteId = '' } = {}) {
  const name = [c.firstName, c.lastName].filter(Boolean).join(' ') || c.name || 'ลูกค้า'
  const defPurpose = c.stage === 'lead' || c.stage === 'pp' ? 'ติดตาม Lead ใหม่' : 'ทั่วไป'
  const phone = globalThis.document?.documentElement?.dataset?.device === 'mobile'
  let calPref = false
  try { calPref = localStorage.getItem('lamom_fu_cal') === '1' } catch { /* */ }
  openModal({
    title: `➕ นัดติดตาม ${escHtml(name)}`, size: 'sm',
    body: `
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:0 8px">
        <div class="input-group"><label class="input-label">วันที่นัด *</label><input class="input" type="date" id="wk-nf-date" value="${/^\d{4}-\d{2}-\d{2}$/.test(defDate) ? defDate : addDays(todayBangkok(), 1)}"></div>
        <div class="input-group"><label class="input-label">เวลา (ถ้ามี)</label><input class="input" type="time" id="wk-nf-time" step="900" value="${/^\d{2}:\d{2}$/.test(defTime) ? defTime : ''}"></div>
      </div>
      <div class="input-group"><label class="input-label">เรื่อง</label><select class="input" id="wk-nf-purpose">${FOLLOWUP_PURPOSES.map(p => `<option${p === defPurpose ? ' selected' : ''}>${p}</option>`).join('')}</select></div>
      <div class="input-group"><label class="input-label">ช่องทาง</label><select class="input" id="wk-nf-type">${[['call', '📞 โทร'], ['line', '💚 LINE'], ['visit', '🏠 นัดพบ']].map(([v, l]) => `<option value="${v}"${v === defType ? ' selected' : ''}>${l}</option>`).join('')}</select></div>
      <div class="input-group"><label class="input-label">หมายเหตุ</label><input class="input" id="wk-nf-note" placeholder="เช่น โทรหลังเที่ยง" value="${escHtml(defNote)}"></div>
      ${phone ? `<label style="display:flex;align-items:center;gap:8px;font-size:0.85rem;cursor:pointer"><input type="checkbox" id="wk-nf-cal"${calPref ? ' checked' : ''}> 📅 ลงปฏิทินมือถือด้วย (มือถือเตือนเองแม้ไม่ได้เปิดแอป)</label>` : ''}
    `,
    async onConfirm() {
      const dueDate = document.getElementById('wk-nf-date')?.value
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dueDate || '')) { showToast('❗ กรุณาเลือกวันที่', 'error'); return false }
      const f = buildManualFollowup(c, {
        dueDate, purpose: document.getElementById('wk-nf-purpose')?.value, type: document.getElementById('wk-nf-type')?.value,
        note: document.getElementById('wk-nf-note')?.value, me, time: document.getElementById('wk-nf-time')?.value || '',
      })
      // (v1.0.2182) เปิดปฏิทินก่อนบันทึก (ต้องอยู่ในจังหวะกดปุ่ม ไม่งั้นเบราว์เซอร์บล็อกหน้าต่างใหม่)
      const wantCal = !!document.getElementById('wk-nf-cal')?.checked
      if (phone) { try { localStorage.setItem('lamom_fu_cal', wantCal ? '1' : '0') } catch { /* */ } }
      if (wantCal) {
        const url = gcalLink({ title: `${f.type === 'line' ? '💚 LINE' : f.type === 'visit' ? '🏠 นัดพบ' : '📞 โทร'} ${name}`, date: dueDate, time: f.time || '', minutes: 15, details: [f.purpose, c.phone && 'โทร ' + c.phone, f.note].filter(Boolean).join('\n') })
        if (url) window.open(url, '_blank', 'noopener')
      }
      try {
        const doc = { ...f, ...(quoteId ? { sourceQuotationId: quoteId } : {}), companyId: c.companyId ?? myEffectiveCompanyId() }
        const id = await createDoc('followups', doc)
        showToast(`📅 นัดติดตามวันที่ ${formatDate(dueDate)}${f.time ? ` เวลา ${f.time} น.` : ''} แล้ว`, 'success'); onSaved?.({ ...doc, id })
      } catch { showToast('บันทึกไม่สำเร็จ', 'error'); return false }
    },
  })
}

// หลังบันทึกผลการติดต่อ — ถ้ายังเป็น Lead/Prospect และไม่มีนัดค้างอื่น เปิดหน้านัดครั้งถัดไปให้เลย
// พร้อมวันที่เดาจากผลที่พิมพ์ (เช่น "นัดเสาร์นี้" → วันเสาร์) ลูกค้าจะไม่หลุดจากการติดตาม
// quoteId (v1.0.2798) = นัดที่เพิ่งปิดเป็นนัดตามใบเสนอใบไหน → นัดถัดไปผูกใบเดิม (ลูกค้าตอบใบเสนอแล้วนัดปิดเอง)
export function offerNextFollowup(c, result, { me = '', hasPending = false, onSaved, quoteId = '' } = {}) {
  if (!c || c.isLost) return
  const s = suggestNextDue(result, todayBangkok())
  // ลูกค้าตกลงลองขับ → เปิดฟอร์มนัดทดลองขับที่เติมชื่อ/รุ่น/วันเวลาให้เลย (หลังลองขับเสร็จ ระบบนัดโทรตามให้เองอยู่แล้ว)
  if (!s.skip && mentionsTestDrive(result) && !['booking', 'delivered'].includes(c.stage)) { setTimeout(() => openTestDriveForm(c, { hint: result }), 300); return }
  if (!['lead', 'pp'].includes(c.stage) || hasPending) return
  if (s.skip) { showToast('💡 ถ้าลูกค้าไม่ไปต่อแล้ว กด "มาร์คเสียดีล" ในหน้าลูกค้า ระบบจะได้ไม่เตือนอีก', 'info'); return }
  // (v1.0.2002) ผลที่พิมพ์มีเวลา ("โทรใหม่พรุ่งนี้บ่าย 2") → เติมเวลาให้ด้วย
  setTimeout(() => openAddFollowup(c, { me, onSaved, quoteId, dueDate: s.dueDate, note: s.why, time: extractThaiTime(String(result || '').replace(/(\D)(\d{1,2})\s*โมง/, '$1 $2 โมง').replace(/บ่าย/, ' บ่าย'))?.time || '' }), 300)
}
