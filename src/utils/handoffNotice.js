import { getState } from '../core/store.js'
// (v1.0.1746–1747) แจ้งเตือน "งานถึงฝ่าย…" / "ยังไม่มีคนรับเรื่อง" ที่ชี้ไปใบจองเดียว → id ใบจอง (ให้กด ✋ รับเรื่องจากแจ้งเตือนได้) · ไม่ใช่ = ''
export const ackBookingId = n => {
  if (n?.type !== 'handoff' || !/งานถึงฝ่าย|ยังไม่มีคนรับเรื่อง/.test(String(n.title || ''))) return ''
  const m = String(n.link || '').match(/^\/crm\/bookings\?id=([^&]+)/)
  return m ? decodeURIComponent(m[1]) : ''
}

// ✋ รับเรื่องจากปุ่มในแจ้งเตือน — อ่านใบจองล่าสุดก่อน (รับไปแล้ว/ไม่มีเรื่อง = บอก) · คืนข้อความปุ่มใหม่ หรือ '' ถ้าไม่สำเร็จ
export async function ackFromNotice(bookingId) {
  const [{ readDoc }, { ackHandoff }, { showToast }] = await Promise.all([import('../core/db.js'), import('./handoffModal.js'), import('../core/store.js')])
  const b = await readDoc('bookings', bookingId)
  if (!b?.lastHandoff) { showToast('ใบจองนี้ไม่มีเรื่องให้รับแล้ว', 'info'); return '—' }
  if (b.lastHandoff.ackAt) { showToast('✋ มีคนรับเรื่องไปแล้ว' + (b.lastHandoff.ackBy ? ' (' + b.lastHandoff.ackBy + ')' : ''), 'info'); return '✋ รับแล้ว' }
  return (await ackHandoff({ ...b, id: bookingId })) ? '✋ รับแล้ว' : ''
}

// (v1.0.1813) ✅ อนุมัติ/❌ ไม่อนุมัติ จากแจ้งเตือนคำขอ (apprRef = "collection/id") — คนที่มีสิทธิ์ตามฝ่ายเท่านั้น
const DECIDER_ROLES = ['manager', 'owner', 'admin', 'hr', 'finance']
export function apprRefFor(n, role) {
  if (role === undefined) role = getState('role') || getState('user')?.role || ''
  if (role && !DECIDER_ROLES.includes(role)) return null
  const m = String(n?.apprRef || '').match(/^([a-z_]+)\/([A-Za-z0-9_-]+)$/)
  if (!m) return null
  return { col: m[1], id: m[2], role }
}
export async function decideFromNotice(col, id, ok) {
  const [{ readDoc, updateDocData }, ap, { notifyTeam }, { showToast, getState }, { myName }] = await Promise.all([import('../core/db.js'), import('./approvals.js'), import('./teamNotify.js'), import('../core/store.js'), import('./myName.js')])
  const src = ap.sourceByCol(col)
  if (!src) return ''
  const role = getState('role') || getState('user')?.role || ''
  if (!ap.canDecide(role, src.key)) { showToast('⛔ ไม่มีสิทธิ์อนุมัติเรื่องนี้', 'error'); return '' }
  const d = await readDoc(col, id)
  if (!d || d.deleted) { showToast('ไม่พบคำขอนี้แล้ว', 'info'); return '—' }
  if (d.status === 'cancelled') { showToast('คนยื่นยกเลิกคำขอนี้แล้ว', 'info'); return '🚫 ยกเลิกแล้ว' }
  if (d.status !== 'pending') { showToast('คำขอนี้ตัดสินไปแล้ว', 'info'); return d.status === 'approved' ? '✅ อนุมัติแล้ว' : d.status === 'rejected' ? '❌ ไม่อนุมัติแล้ว' : '—' }
  const by = String(myName() || '').trim() || 'ผู้จัดการ'
  const item = ap.approvalItems({ [src.key]: [{ ...d, id }] })[0]
  if (item?.who && item.who === by) { showToast('⛔ อนุมัติคำขอของตัวเองไม่ได้', 'error'); return '' }
  // (v1.0.2753) คำขอให้บันทึกแทน: เขียนข้อมูลจริงก่อน · ปลายทางเปลี่ยนไปแล้ว = ปิดคำขอโดยไม่เขียนทับ
  if (src.key === 'mgr' && ok) {
    try {
      const out = await (await import('./askManager.js')).performRequest({ ...d, id })
      if (!out.done) { await updateDocData(col, id, { status: 'cancelled', approvedBy: by }); showToast(out.line, 'info'); return '— ไม่ได้เขียนทับ' }
    } catch { showToast('บันทึกไม่สำเร็จ ลองใหม่อีกครั้ง', 'error'); return '' }
  }
  try { await updateDocData(col, id, ap.decisionFields(src.key, ok, by)) } catch { showToast('บันทึกไม่สำเร็จ', 'error'); return '' }
  const msg = ap.approvalDecisionNotice(src.key, { ...d, id }, ok, by)
  if (msg) notifyTeam(msg).catch(() => {})
  showToast(ok ? '✅ อนุมัติแล้ว — แจ้งคนยื่นให้แล้ว' : '❌ ไม่อนุมัติ — แจ้งคนยื่นให้แล้ว', ok ? 'success' : 'warning')
  return ok ? '✅ อนุมัติแล้ว' : '❌ ไม่อนุมัติแล้ว'
}
