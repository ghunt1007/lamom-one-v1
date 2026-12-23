// (v1.0.1712) หน้าต่าง 📣 แจ้งฝ่าย — ใช้ร่วมกันระหว่างศูนย์บัญชาการและหน้ารายละเอียดใบจอง
// r = แถวจาก commandRows() หรือ { b, dept, current } · แจ้งเตือนถึงฝ่าย + เซลส์เจ้าของใบ แล้วจด lastHandoff ในใบจอง
import { updateDocData, readDoc } from '../core/db.js'
import { readFresh } from './freshEdit.js'
import { showToast, getState } from '../core/store.js'
import { notifyTeam } from './teamNotify.js'
import { openModal } from './modal.js'
import { escHtml } from './escape.js'
import { DEPTS, handoffTarget, handoffMessage, lastHandoffFor, appendHandoffLog, bookingMessage, HANDOFF_QUICK_NOTES, MSG_QUICK_NOTES } from './commandCenter.js'

// (v1.0.2767) เติมประวัติต่อจากของล่าสุด — สองฝ่ายส่งพร้อมกันไม่ทับกัน
export const freshHandoff = async b => { const live = await readFresh(() => readDoc('bookings', b.id)); return live ? { log: live.handoffLog, last: live.lastHandoff } : { log: b.handoffLog, last: b.lastHandoff } }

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
      ${(HANDOFF_QUICK_NOTES[r.dept] || []).length ? `<div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:6px">${HANDOFF_QUICK_NOTES[r.dept].map(n => `<button type="button" class="btn btn-ghost btn-xs cc-ho-quick" style="padding:2px 8px;font-size:0.74rem;border:1px solid var(--border);border-radius:999px;white-space:normal;text-align:left">${escHtml(n)}</button>`).join('')}</div>` : ''}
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
        const handoffLog = appendHandoffLog((await freshHandoff(r.b)).log, { t: 'send', dept: r.dept, at: lastHandoff.at, by, note })
        await updateDocData('bookings', r.b.id, { lastHandoff, handoffLog })
        r.b.lastHandoff = lastHandoff
        r.b.handoffLog = handoffLog
        showToast(`📣 แจ้งฝ่าย${d.label}แล้ว`, 'success')
        onDone?.()
        return true
      } catch (e) { showToast('ส่งแจ้งไม่สำเร็จ: ' + (e?.message || e), 'error'); return false }
    },
  })
  // แตะข้อความสำเร็จรูป → ใส่ในช่อง (ต่อท้ายถ้ามีข้อความอยู่แล้ว)
  el?.querySelectorAll('.cc-ho-quick').forEach(btn => btn.addEventListener('click', () => {
    const ta = el.querySelector('#cc-ho-note'); if (!ta) return
    const v = ta.value.trim(); const n = btn.textContent.trim()
    if (!v.includes(n)) ta.value = v ? v + ' · ' + n : n
    ta.focus()
  }))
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
  const { log, last } = await freshHandoff(b)
  if (last?.ackAt && last.at === h.at) { b.lastHandoff = last; b.handoffLog = log; showToast(`✋ ${last.ackBy || 'เพื่อนร่วมทีม'} รับเรื่องนี้ไปแล้ว`, 'info'); return true }
  const me = getState('user')
  const ackBy = me?.displayName || me?.email?.split('@')[0] || ''
  note = String(note || '').trim().slice(0, 300)
  const lastHandoff = { ...h, ackAt: new Date().toISOString(), ackBy, ...(note ? { ackNote: note } : {}) }
  const handoffLog = appendHandoffLog(log, { t: 'ack', dept: h.dept, at: lastHandoff.ackAt, by: ackBy, ...(note ? { note } : {}) })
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

// (v1.0.1751) 💬 ข้อความในใบจอง — ส่งถึงฝ่ายที่เกี่ยวข้อง + เซลส์ + คนที่แจ้งล่าสุด แล้วเก็บในประวัติประสานงาน
export function openBookingMessage(b, { dept = '', onDone } = {}) {
  if (!b) return
  const { el } = openModal({
    title: '💬 ข้อความในใบจองนี้', size: 'sm',
    body: `<div style="font-size:0.8rem;color:var(--text-muted);margin-bottom:6px"><b>${escHtml(b.bookingNo || '-')}</b> · ${escHtml(String(b.custName || '').trim().split(/\s+/)[0])} — ส่งถึง${dept || b.lastHandoff?.dept ? 'ฝ่าย' + escHtml(DEPTS[dept || b.lastHandoff?.dept]?.label || '') + ', ' : ''}เซลส์เจ้าของใบ และคนที่แจ้งล่าสุด (ในแอป + LINE)</div>
      <textarea class="input" id="bk-msg" rows="3" maxlength="300" placeholder="เช่น เอกสารครบแล้ว ส่งให้ไฟแนนซ์ได้เลย / ลูกค้าขอเลื่อนรับรถเป็นวันเสาร์"></textarea>
      <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px">${MSG_QUICK_NOTES.map(n => `<button type="button" class="btn btn-ghost btn-xs msg-quick" style="padding:2px 8px;font-size:0.74rem;border:1px solid var(--border);border-radius:999px">${escHtml(n)}</button>`).join('')}</div>`,
    confirmText: '💬 ส่ง',
    onConfirm: async () => {
      const note = (el.querySelector('#bk-msg')?.value || '').trim().slice(0, 300)
      if (!note) { showToast('พิมพ์ข้อความก่อน', 'warning'); return false }
      const me = getState('user')
      const by = me?.displayName || me?.email?.split('@')[0] || ''
      const m = bookingMessage(b, note, by, dept)
      try {
        await notifyTeam({ type: 'handoff', title: m.title, body: m.body, link: m.link, roles: m.roles, names: m.names, uids: m.uids })
        const handoffLog = appendHandoffLog((await freshHandoff(b)).log, { t: 'msg', dept: dept || b.lastHandoff?.dept || '', at: new Date().toISOString(), by, note })
        await updateDocData('bookings', b.id, { handoffLog })
        b.handoffLog = handoffLog
        showToast('💬 ส่งข้อความแล้ว', 'success')
        onDone?.()
        return true
      } catch (e) { showToast('ส่งไม่สำเร็จ: ' + (e?.message || e), 'error'); return false }
    },
  })
  setTimeout(() => el.querySelector('#bk-msg')?.focus(), 50)
  el?.querySelectorAll('.msg-quick').forEach(q => q.addEventListener('click', () => { const ta = el.querySelector('#bk-msg'); const v = ta.value.trim(), n = q.textContent.trim(); if (!v.includes(n)) ta.value = v ? v + ' · ' + n : n; ta.focus() }))
}
