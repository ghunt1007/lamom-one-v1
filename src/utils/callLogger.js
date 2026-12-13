// "โทรเสร็จแล้วบันทึกผลทันที" — กดปุ่ม 📞 โทร บนมือถือ แอปจะถูกพักไว้ระหว่างคุย พอกลับมาที่แอป
// ระบบถามผลการโทรด้วยปุ่มเดียว (สนใจ / ขอคิดก่อน / ไม่รับสาย / ไม่สนใจ) แล้วบันทึกลงไทม์ไลน์ลูกค้า + นัดครั้งถัดไปให้
import { createDoc } from '../core/db.js'
import { getState, showToast } from '../core/store.js'
import { myEffectiveCompanyId } from '../core/companyScope.js'
import { openModal } from './modal.js'
import { touchCustomerContact } from './customerContact.js'
import { offerNextFollowup } from './addFollowupModal.js'
import { escHtml } from './escape.js'
import { copyText } from './copyText.js'
import { getOrgInfo } from './print.js'

export const CALL_OUTCOMES = [
  { k: 'interested', label: '😊 คุยแล้ว สนใจ', contacted: true, next: '' },
  { k: 'thinking', label: '🤔 ขอคิดดูก่อน', contacted: true, next: '' },
  { k: 'noanswer', label: '📵 ไม่รับสาย', contacted: false, next: 'โทรใหม่พรุ่งนี้' },
  { k: 'notinterested', label: '🙅 ไม่สนใจ', contacted: true, next: 'ไม่สนใจ' },
]
const MIN_MS = 4000          // กลับมาเร็วกว่านี้ = ยังไม่ได้โทรจริง (กดผิด/ยกเลิก)
const MAX_MS = 2 * 3600e3    // ทิ้งไว้นานเกินนี้ไม่ถามแล้ว

// ข้อความที่บันทึกลงไทม์ไลน์ + ข้อความที่ใช้เดาวันนัดถัดไป
export function callLogText(outcomeKey, note = '') {
  const o = CALL_OUTCOMES.find(x => x.k === outcomeKey) || CALL_OUTCOMES[0]
  const n = String(note || '').trim()
  return { log: `${o.label.replace(/^\S+\s/, '')}${n ? ` — ${n}` : ''}`, nextHint: `${n} ${o.next}`.trim(), contacted: o.contacted }
}

// (v1.0.2201) ข้อความ LINE ส่งลูกค้าหลังวางสาย ตามผลการโทร (ไม่สนใจ = ไม่มีข้อความ)
// c = ลูกค้า · seller = ชื่อเซลส์ · shop = ชื่อร้าน — pure ทดสอบได้
export function afterCallMessage(k, c = {}, { seller = '', shop = '' } = {}) {
  const raw = String(c.firstName || c.name || c.customerName || '').replace(/^(?:คุณ|นาย|นางสาว|นาง|น\.ส\.)\s*/, '').trim().split(/\s+/)[0]
  const hi = `สวัสดีครับ${raw ? 'คุณ' + raw : ''}`
  const model = String(c.interestedModel || '').trim()
  const me = seller ? `ผม${seller}${shop ? ' จาก ' + shop : ''}` : (shop ? `จาก ${shop}` : '')
  const sign = seller ? `\n— ${seller}${shop ? ' · ' + shop : ''}` : ''
  if (k === 'interested') return `${hi} ขอบคุณที่สละเวลาคุยกันนะครับ 😊${model ? ` เรื่อง ${model}` : ''} ถ้าสะดวกมาดูรถตัวจริงหรือทดลองขับที่โชว์รูม บอกวันเวลาไว้ได้เลยครับ ผมจะเตรียมรถไว้ให้${sign}`
  if (k === 'thinking') return `${hi} ขอบคุณที่คุยกันนะครับ 😊 ไม่ต้องรีบตัดสินใจครับ ระหว่างนี้ถ้ามีคำถามเรื่องราคา ค่างวด หรือโปรโมชัน${model ? ` ของ ${model}` : ''} ทักมาได้ตลอดเลยครับ${sign}`
  if (k === 'noanswer') return `${hi}${me ? ` ${me}` : ''} โทรหา${model ? `เรื่อง ${model} ` : ''}เมื่อสักครู่ครับ 🙏 สะดวกให้โทรกลับช่วงไหน ตอบไว้ได้เลยครับ`
  return ''
}

export function shouldAsk(pending, now) {
  return !!pending && now - pending.at >= MIN_MS && now - pending.at <= MAX_MS
}

let pending = null
let listening = false
// (v1.0.2194) แบบทั่วไป: กดโทรแล้วกลับมาที่แอป (คุยจริง ≥ 4 วิ) → เรียก fn เช่น เปิดฟอร์มบันทึกผลนัดติดตาม
let after = null
export function armAfterCall(fn) {
  if (typeof fn !== 'function') return
  after = { fn, at: Date.now() }
  if (!listening) { document.addEventListener('visibilitychange', onVisible); listening = true }
}
function onVisible() {
  if (document.visibilityState !== 'visible') return
  if (after) {
    const a = after
    if (shouldAsk(a, Date.now())) { after = null; a.fn() } else if (Date.now() - a.at > MAX_MS) after = null
  }
  if (!pending) return
  const p = pending
  if (!shouldAsk(p, Date.now())) { if (Date.now() - p.at > MAX_MS) pending = null; return }
  pending = null
  askOutcome(p)
}

// เรียกตอนกดปุ่มโทร — customer = เอกสารลูกค้า (ต้องมี id) — hasPending() = ลูกค้ามีนัดค้างอื่นอยู่แล้วหรือไม่
export function armCallLog(customer, { hasPending = () => false, onSaved } = {}) {
  if (!customer?.id) return
  pending = { customer, hasPending, onSaved, at: Date.now() }
  if (!listening) { document.addEventListener('visibilitychange', onVisible); listening = true }
}

function askOutcome({ customer: c, hasPending, onSaved }) {
  const name = [c.firstName, c.lastName].filter(Boolean).join(' ') || c.name || c.customerName || 'ลูกค้า'
  let choice = ''
  const { el, close } = openModal({
    title: `📞 โทรหา ${escHtml(name)} เป็นยังไงบ้าง?`, size: 'sm',
    body: `<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px" data-keep>
        ${CALL_OUTCOMES.map(o => `<button type="button" class="btn btn-secondary cl-o" data-k="${o.k}" style="padding:12px 8px">${o.label}</button>`).join('')}
      </div>
      <button type="button" class="btn btn-ghost btn-sm" id="cl-msg" style="display:none;width:100%;margin-top:8px">💬 คัดลอกข้อความส่ง LINE ลูกค้า</button>
      <textarea class="input" id="cl-note" data-mic rows="2" style="margin-top:10px;width:100%;font-size:16px" placeholder="รายละเอียดเพิ่ม (ไม่บังคับ) เช่น นัดทดลองขับเสาร์นี้"></textarea>`,
    footer: `<button class="btn btn-secondary" id="cl-skip">ข้าม</button><button class="btn btn-primary" id="cl-save" disabled>💾 บันทึก</button>`,
  })
  el.querySelectorAll('.cl-o').forEach(b => b.addEventListener('click', () => {
    choice = b.dataset.k
    el.querySelectorAll('.cl-o').forEach(x => { x.className = `btn ${x.dataset.k === choice ? 'btn-primary' : 'btn-secondary'} cl-o` })
    el.querySelector('#cl-save').disabled = false
    const mb = el.querySelector('#cl-msg'); if (mb) mb.style.display = afterCallMessage(choice, c) ? '' : 'none'
  }))
  el.querySelector('#cl-msg')?.addEventListener('click', () => {
    const me = getState('user') || {}
    const seller = /@/.test(me.displayName || '') ? '' : String(me.displayName || '').trim().split(/\s+/)[0]
    let shop = ''; try { shop = getOrgInfo().name || '' } catch { shop = '' }
    const t = afterCallMessage(choice, c, { seller, shop })
    if (t) copyText(t, '📋 คัดลอกแล้ว — วางใน LINE ส่งลูกค้าได้เลย')
  })
  el.querySelector('#cl-skip').addEventListener('click', close)
  el.querySelector('#cl-save').addEventListener('click', async () => {
    if (!choice) return
    const t = callLogText(choice, el.querySelector('#cl-note').value)
    const me = getState('user') || {}
    el.querySelector('#cl-save').disabled = true
    try {
      await createDoc('comm_logs', { customerId: c.id, type: 'call', note: t.log, createdBy: me.displayName || me.email || me.uid || '', companyId: c.companyId ?? myEffectiveCompanyId() })
      if (t.contacted) { await touchCustomerContact(c.id); c.lastContactAt = new Date().toISOString() }
      close(); showToast('✅ บันทึกผลการโทรแล้ว', 'success')
      onSaved?.(t)
      offerNextFollowup(c, t.nextHint, { me: me.displayName || '', hasPending: hasPending(), onSaved })
    } catch { showToast('บันทึกไม่สำเร็จ', 'error'); el.querySelector('#cl-save').disabled = false }
  })
}
