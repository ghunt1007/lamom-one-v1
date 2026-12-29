/**
 * ลูกค้าเก่าที่ควรดูแลก่อนหาย — /crm/churn
 * (v1.0.3299) เดิมคะแนน "เสี่ยงหาย" คิดจากจำนวนวันหลังซื้อรถหารสาม — ตอนนี้ดูจากเหตุการณ์จริง (utils/careSignals.js)
 */
import { formatDate, formatCurrency } from '../../utils/format.js'
import { showToast } from '../../core/store.js'
import { escHtml } from '../../utils/escape.js'
import { confirmDialog } from '../../utils/modal.js'
import { kpi } from '../../utils/kpiCard.js'
import { SIGNALS } from '../../utils/careSignals.js'
import { loadCare } from '../../utils/careLoad.js'
import { loadContactPrefs, splitByConsent, phoneKey } from '../../utils/marketingOptOut.js'
import { sendToCustomer, lineUidFor, viaSummary } from '../../utils/customerSend.js'
import { stripTitle } from '../../../workers/greetName.js'

// (v1.0.1281) เดิมข้อความบอกลูกค้าว่า "มีโปรพิเศษสำหรับคุณ ... เพื่อรับสิทธิ์" ทั้งที่ร้านอาจไม่มีโปรนั้น
export const retainSms = c => `LAMOM: สวัสดีคุณ${stripTitle(c.name)} ขอบคุณที่เป็นลูกค้าเราครับ หากสนใจรุ่นใหม่ ประเมินราคาเทิร์นรถ หรือนัดเช็คระยะ ติดต่อเซลส์${c.sales ? ' ' + c.sales + ' ' : ''}ได้เลยครับ`

export default async function ChurnPredictionPage(container) {
  const myGen = container.__routerGen
  let rows = [], filter = 'due', max = 40, failed = false, noJobs = false

  container.innerHTML = '<div class="page-content"><div class="empty-state"><div class="empty-icon">⏳</div><div class="empty-title">กำลังโหลด...</div></div></div>'
  try {
    ;({ rows, noJobs } = await loadCare())
  } catch { failed = true }
  if (container.__routerGen !== myGen) return

  const due = () => rows.filter(r => r.signals.length)
  const shown = () => filter === 'all' ? rows : filter === 'due' ? due() : rows.filter(r => r.signals.some(s => s.key === filter))

  function render() {
    const list = shown(), d = due(), calls = d.filter(r => r.call), msg = list.filter(r => r.signals.length && !r.call)
    container.innerHTML = `
      <div class="page-content animate-slide fx-page">
        <section class="fx-hero fx-compact"><div class="page-header">
          <div><div class="page-title">🤝 ลูกค้าเก่าที่ควรดูแล</div><div class="page-subtitle">คนที่มีเรื่องค้างหรือหายไป — เรียงคนที่ควรโทรก่อน</div></div>
          <div class="page-actions">${msg.length ? `<button class="btn btn-primary" id="care-send">💬 ส่งข้อความ ${msg.length} คน</button>` : ''}</div>
        </div></section>
        ${failed ? '<div class="empty-state"><div class="empty-icon">⚠️</div><div class="empty-title">อ่านข้อมูลลูกค้าไม่ได้ ลองรีเฟรชอีกครั้ง</div></div>' : !rows.length ? '<div class="empty-state"><div class="empty-icon">🚗</div><div class="empty-title">ยังไม่มีลูกค้าที่รับรถแล้ว</div></div>' : `
        <div class="kpi-grid" style="grid-template-columns:repeat(4,1fr);margin-bottom:16px">
          ${kpi('📞 ควรโทรก่อน', calls.length + ' คน', calls.length ? 'danger' : 'success')}
          ${kpi('👀 ควรติดต่อ', d.length + ' คน', d.length ? 'warning' : 'success')}
          ${kpi('💎 เคยซื้อรวม', formatCurrency(d.reduce((a, r) => a + r.clv, 0)), 'primary')}
          ${kpi('👥 ลูกค้าเก่าทั้งหมด', rows.length + ' คน', 'secondary')}
        </div>
        ${noJobs ? '<div class="card" style="padding:12px 16px;margin-bottom:12px;font-size:0.82rem;--tone:var(--warning)">อ่านใบงานศูนย์ไม่ได้ จึงยังบอกไม่ได้ว่าใครไม่ได้เข้าศูนย์นาน</div>' : ''}
        <div style="display:flex;gap:6px;margin-bottom:14px;flex-wrap:wrap">${[['due', `ควรติดต่อ ${d.length}`], ...Object.entries(SIGNALS).map(([k, s]) => [k, `${s.icon} ${s.label} ${rows.filter(r => r.signals.some(x => x.key === k)).length}`]).filter(([, l]) => !/ 0$/.test(l)), ['all', 'ทั้งหมด']].map(([k, l]) => `<button class="btn btn-sm ${filter === k ? 'btn-primary' : 'btn-secondary'} care-f" data-f="${k}" aria-pressed="${filter === k}">${l}</button>`).join('')}</div>
        ${list.length ? `<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(min(340px,100%),1fr));gap:10px">${list.slice(0, max).map(card).join('')}</div>${list.length > max ? `<button class="md-more" id="care-more">ดูอีก ${list.length - max} คน</button>` : ''}`
          : '<div class="empty-state" style="padding:40px 20px"><div class="empty-icon">👍</div><div class="empty-title">ไม่มีลูกค้าที่มีเรื่องค้าง</div></div>'}`}
      </div>`
    container.querySelectorAll('.care-f').forEach(b => b.addEventListener('click', () => { filter = b.dataset.f; max = 40; render() }))
    container.querySelector('#care-more')?.addEventListener('click', () => { max += 40; render() })
    container.querySelectorAll('.retain-btn').forEach(b => b.addEventListener('click', () => sendOne(rows[b.dataset.i])))
    container.querySelector('#care-send')?.addEventListener('click', () => sendMany(msg))
  }

  function card(r) {
    const tel = phoneKey(r.phone)
    return `<div class="card" style="padding:14px 16px;display:flex;flex-direction:column;gap:10px;${r.signals.length ? `--tone:var(--${r.call ? 'danger' : 'warning'})` : ''}">
      <div><div style="font-weight:700;font-size:0.92rem">${escHtml(r.name)}</div>
        <div style="font-size:0.75rem;color:var(--text-muted);margin-top:2px">${[r.lastModel && escHtml(r.lastModel), r.last && 'รับรถ ' + formatDate(r.last), r.seller && 'เซลส์ ' + escHtml(r.seller)].filter(Boolean).join(' · ')}</div></div>
      ${r.signals.length ? `<div style="display:flex;flex-direction:column;gap:4px;font-size:0.82rem">${r.signals.map(s => `<div>${SIGNALS[s.key].icon} ${escHtml(s.text)}</div>`).join('')}</div>` : '<div style="font-size:0.8rem;color:var(--text-muted)">ไม่มีเรื่องค้าง</div>'}
      ${r.talk ? `<div style="font-size:0.78rem;color:var(--text-muted);overflow-wrap:anywhere">💬 คุยล่าสุด ${formatDate(r.talk.at)} · ${escHtml(r.talk.note.slice(0, 90))}</div>` : ''}
      ${r.offer ? `<div style="font-size:0.78rem;color:var(--text-muted);overflow-wrap:anywhere">🎁 เคยเสนอ ${escHtml(r.offer)}</div>` : ''}
      <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:auto">
        ${tel ? `<a class="btn btn-sm bk-call ${r.call ? 'btn-primary' : 'btn-secondary'}" ${r.customerId ? `data-cid="${escHtml(r.customerId)}" data-cname="${escHtml(r.name)}"` : ''} href="tel:${escHtml(String(r.phone).replace(/[^\d+]/g, ''))}">📞 โทร</a>` : '<span style="font-size:0.76rem;color:var(--text-muted);align-self:center">ยังไม่มีเบอร์โทร</span>'}
        ${tel && !r.call ? `<button class="btn btn-sm btn-secondary retain-btn" data-i="${rows.indexOf(r)}">💬 ส่งข้อความ</button>` : ''}
        ${r.customerId ? `<a class="btn btn-sm btn-ghost" href="/crm/customers?id=${encodeURIComponent(r.customerId)}">เปิดประวัติ</a>` : ''}
      </div></div>`
  }

  async function sendOne(c) {
    const prefs = await loadContactPrefs()
    if (prefs.optedOut.has(phoneKey(c.phone))) { showToast(`🔕 ${c.name} ไม่ยินยอมรับข่าวสาร (PDPA) — ไม่ส่ง ควรโทรคุยแทน`, 'warning'); return }
    const ch = lineUidFor(c.phone, prefs) ? 'LINE' : 'SMS'
    if (!await confirmDialog({ title: `ส่ง ${ch} ถึง ${c.name}`, message: `ข้อความ: "${escHtml(retainSms(c))}" — ส่งแล้วเรียกคืนไม่ได้`, confirmText: `ส่ง ${ch}` })) return
    try { await sendToCustomer(c.phone, retainSms(c), prefs); showToast(`✅ ส่ง ${ch} ให้ ${c.name} แล้ว`, 'success') } catch { showToast(`⚠️ ส่ง ${ch} ให้ ${c.name} ไม่สำเร็จ`, 'error') }
  }

  // คนที่ร้องเรียนหรือให้คะแนนต่ำไม่อยู่ในรายชื่อส่งข้อความ — ต้องโทรเอง
  async function sendMany(list) {
    const seen = new Set(), phoned = list.filter(c => { const k = phoneKey(c.phone); return k && !seen.has(k) && seen.add(k) })
    const prefs = await loadContactPrefs(), { keep, skipped } = splitByConsent(phoned, prefs.optedOut)
    if (!keep.length) { showToast(skipped.length ? `มีเบอร์ ${skipped.length} คน แต่ไม่ยินยอมรับข่าวสาร — ไม่ส่ง` : 'ไม่มีใครมีเบอร์โทรในระบบ', 'warning'); return }
    if (!await confirmDialog({ title: `💬 ส่งข้อความถึงลูกค้าเก่า ${keep.length} คน`, message: `ส่งจริง ${keep.length} เบอร์ (${viaSummary(keep, prefs)})${skipped.length ? ` · ข้าม ${skipped.length} คนที่ไม่ยินยอมรับข่าวสาร` : ''}<br><br>ตัวอย่าง: "${escHtml(retainSms(keep[0]))}"<br><br>ส่งแล้วเรียกคืนไม่ได้`, confirmText: `ส่ง ${keep.length} คน` })) return
    let sent = 0
    for (const c of keep) { try { await sendToCustomer(c.phone, retainSms(c), prefs); sent++ } catch { /* นับเฉพาะที่ส่งได้ */ } }
    showToast(sent === keep.length ? `✅ ส่งแล้ว ${sent} คน` : `ส่งได้ ${sent} จาก ${keep.length} คน`, sent === keep.length ? 'success' : 'warning')
  }

  render()
}
