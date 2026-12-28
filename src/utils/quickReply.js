// (v1.0.3286) หยิบข้อความสำเร็จรูปไปใส่ช่องตอบแชตได้เลย (เดิมต้องเปิดอีกหน้าแล้วคัดลอกมาวาง)
import { openModal } from './modal.js'
import { escHtml } from './escape.js'
import { listLive, updateDocData } from '../core/db.js'
import { navigate } from '../core/router.js'

/** ใส่ชื่อลูกค้าให้ช่อง [ชื่อ] · ช่องอื่นเหลือไว้ให้คนเติมก่อนส่ง */
export const fillName = (text, name) => (name ? String(text || '').replace(/\[(ชื่อ|ชื่อลูกค้า)\]|\{\{?(ชื่อ|name)\}\}?/g, name) : String(text || ''))

export async function openQuickReply({ name = '', onPick }) {
  let rows = [], q = ''
  const { el, close } = openModal({ title: '📋 ข้อความสำเร็จรูป', size: 'md', body: '<input class="input" id="qr-q" type="search" placeholder="🔍 ค้นหา" style="margin-bottom:10px"><div id="qr-list" style="display:grid;gap:8px;max-height:55vh;overflow:auto">กำลังโหลด...</div>', footer: '<button class="btn btn-secondary" id="qr-manage">จัดการข้อความ</button>' })
  const list = el.querySelector('#qr-list')
  const paint = () => {
    const hit = rows.filter(t => !q || `${t.title} ${t.text}`.toLowerCase().includes(q))
    list.innerHTML = hit.map(t => `<button type="button" class="card" data-id="${escHtml(t.id)}" style="text-align:left;padding:12px;cursor:pointer;color:inherit;font:inherit"><b>${escHtml(t.title)}</b><div style="font-size:0.82rem;color:var(--text-muted);margin-top:4px;white-space:pre-line;overflow-wrap:anywhere">${escHtml(fillName(t.text, name))}</div></button>`).join('') || `<div style="padding:20px;text-align:center;color:var(--text-muted)">${rows.length ? 'ไม่พบข้อความ' : 'ยังไม่มีข้อความสำเร็จรูป กดจัดการข้อความเพื่อเพิ่ม'}</div>`
  }
  el.querySelector('#qr-q').addEventListener('input', e => { q = e.target.value.trim().toLowerCase(); paint() })
  el.querySelector('#qr-manage').addEventListener('click', () => { close(); navigate('/comms/templates') })
  list.addEventListener('click', e => {
    const t = rows.find(x => x.id === e.target.closest('[data-id]')?.dataset.id); if (!t) return
    updateDocData('chat_templates', t.id, { usage: (Number(t.usage) || 0) + 1 }).catch(() => {})
    close(); onPick(fillName(t.text, name))
  })
  rows = await listLive('chat_templates', [], 'usage', 'desc', 200).catch(() => [])
  paint()
}
