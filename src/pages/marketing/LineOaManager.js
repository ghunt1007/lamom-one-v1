/**
 * LINE OA ของร้าน
 * Route: /marketing/line-oa
 * (v1.0.3284) เดิมหน้านี้ตั้งเวลาส่งและตั้งคำตอบอัตโนมัติได้ แต่ไม่มีส่วนไหนของระบบเอาไปส่งจริง
 * ตอนนี้เป็นหน้ารวม: ตัวเลขจริงจาก LINE · ข้อความที่ส่งจริง · ทางไปหน้าส่งกลุ่มและ AI ตอบแชตที่ทำงานจริง · ของเก่าที่ค้างย้ายไปใช้ต่อได้
 */
import { deletedToast } from '../../utils/undoDelete.js'
import { formatDateTime } from '../../utils/format.js'
import { confirmDialog } from '../../utils/modal.js'
import { showToast } from '../../core/store.js'
import { navigate } from '../../core/router.js'
import { listLive, createDoc, softDelete } from '../../core/db.js'
import { getLineOaInsight } from '../../utils/comms.js'
import { escHtml } from '../../utils/escape.js'
import { kpi } from '../../utils/kpiCard.js'
import { copyText } from '../../utils/copyText.js'

const num = (v, plus) => v == null ? '—' : (plus && v > 0 ? '+' : '') + Number(v).toLocaleString()

export default async function LineOaManagerPage(container) {
  const myGen = container.__routerGen
  let insight = null, waiting = true, sent = [], oldMsgs = [], oldRules = []

  async function load() {
    const [b, m, r] = await Promise.all([listLive('broadcasts', [], 'sentAt', 'desc', 300).catch(() => []), listLive('line_oa_broadcasts', [], 'time', 'desc', 200).catch(() => []), listLive('line_oa_auto_replies', [], 'keyword', 'asc', 200).catch(() => [])])
    sent = b.filter(x => x.channel === 'line'); oldMsgs = m.filter(x => x.message && x.status !== 'sent'); oldRules = r
    if (container.__routerGen === myGen) render()
  }

  function render() {
    const done = sent.filter(b => b.status === 'sent'), next = sent.filter(b => b.status === 'scheduled').sort((a, b) => String(a.scheduledAt).localeCompare(String(b.scheduledAt)))
    const note = waiting ? 'กำลังดึงตัวเลขจาก LINE…' : !insight ? 'ดึงตัวเลขจาก LINE ไม่ได้ในตอนนี้' : insight.configured === false ? 'ยังไม่ได้เชื่อม LINE OA' : insight.followers == null ? 'LINE ยังไม่สรุปตัวเลขของเมื่อวาน ปกติช้า 1-3 วัน' : ''
    const go = (href, icon, title, text) => `<a class="card" href="${href}" style="padding:14px;display:grid;grid-template-columns:auto minmax(0,1fr);gap:12px;align-items:center;color:inherit;text-decoration:none"><span style="font-size:1.6rem">${icon}</span><span><b>${title}</b><br><span style="font-size:0.78rem;color:var(--text-muted)">${text}</span></span></a>`
    const item = (title, meta, body, btns = '') => `<div class="card" style="padding:12px 14px"><div style="font-weight:700;overflow-wrap:anywhere">${escHtml(title || 'ไม่มีชื่อ')}</div><div style="font-size:0.75rem;color:var(--text-muted)">${meta}</div><div style="font-size:0.82rem;margin-top:6px;white-space:pre-wrap;overflow-wrap:anywhere;display:-webkit-box;-webkit-line-clamp:4;-webkit-box-orient:vertical;overflow:hidden">${escHtml(body || '')}</div>${btns ? `<div style="display:flex;gap:6px;margin-top:10px;flex-wrap:wrap">${btns}</div>` : ''}</div>`
    const grid = html => `<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(min(320px,100%),1fr));gap:10px;margin-bottom:18px">${html}</div>`
    const head = t => `<h2 style="font-size:0.95rem;font-weight:700;margin:4px 0 10px">${t}</h2>`
    container.innerHTML = `
      <div class="page-content animate-slide fx-page">
        <section class="fx-hero fx-compact"><div class="page-header">
          <div><div class="page-title">💚 LINE OA</div><div class="page-subtitle">${note || 'ตัวเลขจาก LINE ณ เมื่อวาน'}</div></div>
          <div class="page-actions"><button class="btn btn-primary" id="lo-new">📢 ส่งข้อความ</button></div>
        </div></section>
        <div class="kpi-grid" style="grid-template-columns:repeat(auto-fit,minmax(140px,1fr));margin-bottom:16px">
          ${kpi('ผู้ติดตาม', num(insight?.followers), 'success')}
          ${kpi('เพิ่มเดือนนี้', num(insight?.monthlyGrowth, true), 'primary')}
          ${kpi('บล็อก', num(insight?.blocks), 'warning')}
          ${kpi('ส่งกลุ่มแล้ว', done.length + ' ครั้ง', 'primary')}
        </div>
        ${grid(go('/comms/broadcast', '📢', 'ส่งกลุ่มและตั้งเวลา', 'เลือกกลุ่มลูกค้า ถึงเวลาระบบส่งให้เอง') + go('/marketing/channels?tab=auto', '🤖', 'AI ตอบแชตลูกค้า', 'เปิดปิด เวลาทำการ และข้อมูลร้านที่ให้ AI ใช้ตอบ') + go('/marketing/channels?tab=inbox', '💬', 'แชตรวม', 'อ่านและตอบลูกค้าทุกช่องทาง'))}
        ${oldMsgs.length ? head(`⚠️ ข้อความที่เคยตั้งไว้ในหน้านี้ แต่ไม่เคยถูกส่ง (${oldMsgs.length})`) + grid(oldMsgs.map(m => item(m.name, m.time ? `ตั้งไว้ ${formatDateTime(m.time)}` : '', m.message, `<button class="btn btn-sm btn-primary" data-move="${escHtml(m.id)}">ย้ายไปหน้าส่งกลุ่ม</button><button class="btn btn-sm btn-ghost" data-del="${escHtml(m.id)}">ลบ</button>`)).join('')) : ''}
        ${oldRules.length ? head(`⚠️ คำตอบที่เคยตั้งไว้ แต่ยังไม่เคยตอบลูกค้าจริง (${oldRules.length})`) + `<div class="card" style="padding:14px;margin-bottom:18px"><div style="font-size:0.84rem;margin-bottom:10px">คัดลอกทั้งหมดไปวางในช่อง "ข้อมูลโชว์รูมที่ให้ AI ใช้ตอบ" แล้ว AI จะตอบตามนี้</div>${oldRules.map(r => `<div style="font-size:0.82rem;padding:6px 0;border-top:1px solid var(--border);overflow-wrap:anywhere"><b>${escHtml(r.keyword || '')}</b> ${escHtml(r.reply || '')}</div>`).join('')}<div style="display:flex;gap:6px;margin-top:10px;flex-wrap:wrap"><button class="btn btn-sm btn-primary" id="lo-copy">📋 คัดลอกแล้วไปหน้า AI</button></div></div>` : ''}
        ${next.length ? head('⏰ รอส่ง') + grid(next.map(b => item(b.title, `${formatDateTime(b.scheduledAt)}${b.autoSend ? ' ระบบส่งเอง' : ' ต้องกดส่งเอง'}`, b.message)).join('')) : ''}
        ${head('ส่งล่าสุด')}${done.length ? grid(done.slice(0, 6).map(b => item(b.title, `${formatDateTime(b.sentAt)}${b.recipients ? ` · ${Number(b.recipients).toLocaleString()} คน` : ''}`, b.message)).join('')) : '<div class="empty-state" style="padding:24px"><div class="empty-icon">💚</div><div class="empty-title">ยังไม่เคยส่งข้อความกลุ่มทาง LINE</div></div>'}
      </div>`
    container.querySelector('#lo-new').addEventListener('click', () => navigate('/comms/broadcast'))
    container.querySelector('#lo-copy')?.addEventListener('click', async () => { await copyText(oldRules.map(r => `ถ้าลูกค้าถามเรื่อง ${r.keyword}: ${r.reply}`).join('\n'), '📋 คัดลอกแล้ว วางในช่องข้อมูลโชว์รูมได้เลย'); navigate('/marketing/channels?tab=auto') })
    container.querySelectorAll('[data-move]').forEach(b => b.addEventListener('click', async () => {
      const m = oldMsgs.find(x => x.id === b.dataset.move)
      b.disabled = true
      try {
        await createDoc('broadcasts', { title: m.name || 'ข้อความจาก LINE OA', channel: 'line', status: 'draft', target: 'all', subject: '', recipients: null, sent: null, failed: null, delivered: null, opened: null, clicked: null, sentAt: null, scheduledAt: null, message: m.message })
        await softDelete('line_oa_broadcasts', m.id)
      } catch { showToast('ย้ายไม่สำเร็จ', 'error'); b.disabled = false; return }
      showToast('ย้ายเป็นฉบับร่างแล้ว ยังไม่ได้ส่งถึงลูกค้า', 'success'); navigate('/comms/broadcast')
    }))
    container.querySelectorAll('[data-del]').forEach(b => b.addEventListener('click', async () => {
      if (!await confirmDialog({ title: 'ลบข้อความนี้', message: 'ข้อความนี้ยังไม่เคยถูกส่ง ลบออกเลยไหม', confirmText: 'ลบ', danger: true })) return
      try { await softDelete('line_oa_broadcasts', b.dataset.del); deletedToast('line_oa_broadcasts', b.dataset.del, load); await load() } catch { showToast('ลบไม่สำเร็จ', 'error') }
    }))
  }

  getLineOaInsight().catch(() => null).then(r => { insight = r; waiting = false; if (container.__routerGen === myGen && container.querySelector('#lo-new')) render() })
  await load()
}
