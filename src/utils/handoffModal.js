// (v1.0.1712) หน้าต่าง 📣 แจ้งฝ่าย — ใช้ร่วมกันระหว่างศูนย์บัญชาการและหน้ารายละเอียดใบจอง
// r = แถวจาก commandRows() หรือ { b, dept, current } · แจ้งเตือนถึงฝ่าย + เซลส์เจ้าของใบ แล้วจด lastHandoff ในใบจอง
import { updateDocData } from '../core/db.js'
import { showToast, getState } from '../core/store.js'
import { notifyTeam } from './teamNotify.js'
import { openModal } from './modal.js'
import { escHtml } from './escape.js'
import { DEPTS, handoffTarget, handoffMessage, lastHandoffFor, appendHandoffLog } from './commandCenter.js'

export const thaiWhen = iso => { const t = Date.parse(iso || ''); return isNaN(t) ? '' : new Date(t).toLocaleString('th-TH', { timeZone: 'Asia/Bangkok', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) }

export function openHandoffModal(r, { onDone } = {}) {
  if (!r) return
  const d = DEPTS[r.dept]
  const prev = lastHandoffFor(r)
  const { el } = openModal({
    title: `📣 แจ้งฝ่าย${escHtml(d.label)}`,
    size: 'sm',
    body: `<div style="font-size:0.84rem;line-height:1.6">
      <div><b>${escHtml(r.b.bookingNo || '-')}</b> · ${escHtml(r.b.custName || '-')} · ${escHtml(r.b.model || '')}</div>
      <div style="color:var(--text-muted)">ค้างที่: ${escHtml(r.current.label)}${r.current.note ? ' — ' + escHtml(r.current.note) : ''}</div>
      ${prev ? `<div style="color:var(--warning);margin-top:6px">⚠️ เคยแจ้งฝ่ายนี้แล้ว ${escHtml(thaiWhen(prev.at))}${prev.by ? ' โดย ' + escHtml(prev.by) : ''}</div>` : ''}
      <label class="input-label" style="margin-top:8px">ข้อความเพิ่มเติม (ไม่บังคับ)</label>
      <textarea id="cc-ho-note" class="input" rows="2" placeholder="เช่น ลูกค้าส่งเอกสารครบแล้ว ช่วยยื่นไฟแนนซ์ให้ด้วย"></textarea>
      <div style="font-size:0.74rem;color:var(--text-muted);margin-top:6px">ส่งแจ้งเตือนในแอปถึงฝ่าย${escHtml(d.label)} และเซลส์เจ้าของใบจอง</div></div>`,
    confirmText: '📣 ส่งแจ้งฝ่าย',
    onConfirm: async () => {
      const note = (el.querySelector('#cc-ho-note')?.value || '').trim().slice(0, 300)
      const msg = handoffMessage(r, note)
      const me = getState('user')
      const by = me?.displayName || me?.email?.split('@')[0] || ''
      try {
        await notifyTeam({ type: 'handoff', ...msg, ...handoffTarget(r.dept, r.b) })
        const lastHandoff = { dept: r.dept, at: new Date().toISOString(), by, byUid: me?.uid || '', note }
        // (v1.0.1722) เก็บประวัติทุกครั้ง (lastHandoff เก็บแค่ครั้งล่าสุด)
        const handoffLog = appendHandoffLog(r.b.handoffLog, { t: 'send', dept: r.dept, at: lastHandoff.at, by, note })
        await updateDocData('bookings', r.b.id, { lastHandoff, handoffLog })
        r.b.lastHandoff = lastHandoff
        r.b.handoffLog = handoffLog
        showToast(`📣 แจ้งฝ่าย${d.label}แล้ว`, 'success')
        onDone?.()
        return true
      } catch (e) { showToast('ส่งแจ้งไม่สำเร็จ: ' + (e?.message || e), 'error'); return false }
    },
  })
}

// (v1.0.1714) สถานะการแจ้งฝ่าย: แจ้งเมื่อไหร่ โดยใคร · รับเรื่องแล้วหรือยัง (ข้อความล้วน — ผู้เรียก escape เอง)
export function handoffStatusText(h) {
  if (!h) return ''
  return `📣 แจ้งแล้ว ${thaiWhen(h.at)}${h.by ? ' โดย ' + h.by : ''}` +
    (h.ackAt ? ` · ✋ รับเรื่องแล้ว${h.ackBy ? ' โดย ' + h.ackBy : ''} ${thaiWhen(h.ackAt)}${h.ackNote ? ' · 💬 ' + h.ackNote : ''}` : ' · ⏳ ยังไม่มีคนรับเรื่อง')
}

// ✋ รับเรื่องแล้ว — คนในฝ่ายกดยืนยันว่าเห็นงานแล้ว · แจ้งกลับถึงคนที่แจ้ง (ถ้ารู้ uid)
// (v1.0.1734) note = ตอบกลับถึงคนที่แจ้ง (ไม่บังคับ) เช่น "ขอสลิปเงินเดือนเพิ่ม"
export async function ackHandoff(b, note = '') {
  const h = b?.lastHandoff
  if (!h || h.ackAt) return false
  const me = getState('user')
  const ackBy = me?.displayName || me?.email?.split('@')[0] || ''
  note = String(note || '').trim().slice(0, 300)
  const lastHandoff = { ...h, ackAt: new Date().toISOString(), ackBy, ...(note ? { ackNote: note } : {}) }
  const handoffLog = appendHandoffLog(b.handoffLog, { t: 'ack', dept: h.dept, at: lastHandoff.ackAt, by: ackBy, ...(note ? { note } : {}) })
  await updateDocData('bookings', b.id, { lastHandoff, handoffLog })
  b.lastHandoff = lastHandoff
  b.handoffLog = handoffLog
  const d = DEPTS[h.dept] || { icon: '✋', label: h.dept }
  const first = String(b.custName || 'ลูกค้า').trim().split(/\s+/)[0]
  notifyTeam({ type: 'handoff', title: `✋ ฝ่าย${d.label}รับเรื่องแล้ว: ${b.bookingNo || ''} ${first}`.trim(), body: [ackBy ? 'โดย ' + ackBy : '', note ? '💬 ' + note : ''].filter(Boolean).join('\n'),
    link: '/crm/bookings?id=' + encodeURIComponent(b.id || ''), uids: h.byUid ? [h.byUid] : [], names: b.salesName ? [String(b.salesName).trim()] : [] }).catch(() => {})
  showToast(note ? '✋ รับเรื่องแล้ว — ส่งข้อความตอบกลับแล้ว' : '✋ บันทึกว่ารับเรื่องแล้ว', 'success')
  return true
}
