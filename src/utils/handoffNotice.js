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
