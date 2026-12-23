// (v1.0.2939) แจ้งฝ่าย/งานด่วน/แจ้งผู้จัดการ ด้วยชื่อลูกค้า จาก LAMI — ผลเหมือนกด 📣 แจ้งฝ่าย ในใบจอง
import { bookingsByName, sameBookingNo } from '../../workers/handoffAck.js'
import { DEPTS, commandRows, handoffMessage, handoffTarget, appendHandoffLog } from './commandCenter.js'
import { notifyTeam } from './teamNotify.js'
import { todayBangkok } from './format.js'
import { isCancelled } from './bookingStatus.js'
import { getState } from '../core/store.js'

const say = t => Object.assign(new Error(t), { say: true })
export async function sendNameHandoff(cmd, { me = '', db } = {}) {
  if (cmd.boss) {
    await notifyTeam({ type: 'handoff', title: `🙋 ${me || 'ทีมขาย'} แจ้งผู้จัดการ`, body: cmd.note, link: '/crm/customers', roles: ['owner', 'admin', 'manager'] })
    return `🙋 แจ้งผู้จัดการแล้ว: ${cmd.note}`
  }
  const { companyScopeFilters } = await import('../core/companyScope.js')
  const all = (await db.listDocs('bookings', companyScopeFilters(), 'bookingDate', 'desc', 5000)).filter(b => b && !b.deleted)
  const see = await (await import('./sellerView.js')).sellerView(), own = all.filter(b => see(b.salesName, b))
  const hits = cmd.bookingNo ? own.filter(b => sameBookingNo(b.bookingNo, cmd.bookingNo)) : bookingsByName(own, cmd.who, b => !isCancelled(b))
  if (!hits.length) throw say(`🔍 ไม่พบใบจองของ "${cmd.who || cmd.bookingNo}" ที่คุณดูแล — เรื่องที่ยังไม่มีใบจอง พิมพ์: แจ้งผู้จัดการ ${cmd.who || ''} ${cmd.note || ''}`)
  if (hits.length > 1) throw say([`🔍 "${cmd.who}" มี ${hits.length} ใบจอง — พิมพ์ใหม่ด้วยเลขใบจอง`, ...hits.slice(0, 5).map(b => `• ${b.bookingNo} · ${b.custName}${b.model ? ` · ${b.model}` : ''}`)].join('\n'))
  const b = hits[0]
  let row = commandRows(all, { today: todayBangkok() }).find(r => r.b.id === b.id)
  if (cmd.dept) row = { ...(row || {}), b, dept: cmd.dept, current: row?.dept === cmd.dept ? row.current : { label: 'เรื่องที่แจ้งมา' } }
  if (!row) return `✅ ${b.bookingNo} ${b.custName || ''} ครบทุกขั้นแล้ว ไม่มีฝ่ายที่ต้องแจ้ง`
  if (!cmd.plain) row = { ...row, b: { ...row.b, ccUrgent: true } }
  await notifyTeam({ type: 'handoff', ...handoffMessage(row, cmd.note || ''), ...handoffTarget(row.dept, b) })
  const u = getState('user'), at = new Date().toISOString(), note = cmd.note || ''
  await db.updateDocData('bookings', b.id, { ...(cmd.plain ? {} : { ccUrgent: true }), lastHandoff: { dept: row.dept, at, by: me, byUid: u?.uid || '', note }, handoffLog: appendHandoffLog(b.handoffLog, { t: 'send', dept: row.dept, at, by: me, note: cmd.plain ? note : `🔥 ${note}` }) })
  return `${cmd.plain ? '📣' : '🔥 ตั้งเป็นงานด่วน +'} แจ้งฝ่าย${DEPTS[row.dept]?.label || row.dept}แล้ว: ${b.bookingNo} ${b.custName || ''}`
}
