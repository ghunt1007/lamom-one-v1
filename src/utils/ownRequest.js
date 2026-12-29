// (v1.0.3348) คนยื่นอนุมัติคำขอตัวเองไม่ได้ ใช้กฎเดียวกันทุกหน้า · เจ้าของร้านไม่มีใครอยู่เหนือ จึงถามยืนยันแล้วจดชื่อไว้
import { getState, showToast } from '../core/store.js'
import { myName } from './myName.js'
import { escHtml } from './escape.js'

const same = (a, b) => !!a && String(a).trim() === String(b || '').trim()
export const TOP_ROLES = ['owner', 'admin']
export const isOwnRequest = (who, uid, me = { name: myName(''), uid: getState('user')?.uid }) => uid && me.uid ? same(uid, me.uid) || same(who, me.name) : same(who, me.name)

/** คนนี้เห็นปุ่มอนุมัติของคำขอนี้ไหม */
export const canDecideFor = (roles, who) => { const r = getState('role') || getState('user')?.role || ''; return roles.includes(r) && (TOP_ROLES.includes(r) || !isOwnRequest(who)) }

/** บรรทัดบอกว่าใครอนุมัติ */
export const deciderLine = r => r?.approvedBy && ['approved', 'paid', 'rejected'].includes(r.status) ? `<div style="font-size:0.7rem;color:var(--text-muted);overflow-wrap:anywhere">${r.status === 'rejected' ? 'ไม่อนุมัติโดย' : 'อนุมัติโดย'} ${escHtml(r.approvedBy)}</div>` : ''

/** true = อนุมัติต่อได้ */
export async function okToDecide(who, uid) {
  if (!isOwnRequest(who, uid)) return true
  if (!TOP_ROLES.includes(getState('role') || getState('user')?.role || '')) { showToast('⛔ อนุมัติคำขอของตัวเองไม่ได้ ให้คนอื่นที่มีสิทธิ์กดแทน', 'error'); return false }
  const { confirmDialog } = await import('./modal.js')
  return confirmDialog({ title: 'คำขอของคุณเอง', message: 'รายการนี้คุณเป็นคนยื่นเอง ถ้าอนุมัติ ระบบจะจดชื่อคุณเป็นคนอนุมัติด้วย', confirmText: 'อนุมัติ' })
}
