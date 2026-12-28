/**
 * อารมณ์ลูกค้า — ลูกค้าที่บันทึกหรือรีวิวบอกว่าไม่พอใจ กังวล หรือรอนาน จะได้โทรหาก่อน
 * Route: /marketing/sentiment
 */
import { mineRows } from '../../utils/sellerView.js'
import { listLive } from '../../core/db.js'
import { fullName, formatDate, ymdBangkok, addDaysBangkok } from '../../utils/format.js'
import { companyScopeFilters } from '../../core/companyScope.js'
import { navigate } from '../../core/router.js'
import { escHtml } from '../../utils/escape.js'
import { kpi } from '../../utils/kpiCard.js'
import { callLink } from '../../utils/callLink.js'
import { listVoices } from '../../utils/voiceLoad.js'
import { isManagerRole } from '../../utils/managerRole.js'
import { moodRows, worried } from '../../utils/moodWords.js'

const FROM = { call: 'โทรศัพท์', line: 'LINE', chat: 'LINE', email: 'อีเมล', visit: 'มาโชว์รูม', internal: 'บันทึกภายใน' }

export default async function SentimentPage(container) {
  const myGen = container.__routerGen
  let days = 90, tab = 'worried', notes = []
  container.innerHTML = '<div class="page-content"><div class="empty-state"><div class="empty-icon">⏳</div><div class="empty-title">กำลังโหลด...</div></div></div>'

  const f = companyScopeFilters(), soft = p => p.catch(() => [])
  const [customers, logs, memo, voices] = await Promise.all([soft(mineRows(listLive('customers', f, 'createdAt', 'desc', 3000), 'assignedTo')), soft(listLive('comm_logs', f, 'createdAt', 'desc', 2000)), soft(listLive('customer_notes', [], 'time', 'desc', 1000)), soft(listVoices())])
  if (container.__routerGen !== myGen) return
  const byId = new Map(customers.map(c => [c.id, c])), p9 = p => String(p || '').replace(/\D/g, '').slice(-9), byPhone = new Map(customers.filter(c => p9(c.phone).length === 9).map(c => [p9(c.phone), c]))
  const of = (c, x) => ({ ...x, customerId: c?.id || '', customer: c ? fullName(c) : x.customer, phone: c?.phone || x.phone || '' })
  // บันทึกของลูกค้าที่บัญชีนี้ไม่ได้ดูแล ไม่แสดง · รีวิวที่จับคู่ลูกค้าไม่ได้ เห็นเฉพาะผู้จัดการ
  notes = [
    ...logs.filter(l => l.note && byId.has(l.customerId)).map(l => of(byId.get(l.customerId), { id: 'l' + l.id, text: l.note, date: ymdBangkok(l.createdAt), by: l.createdBy, from: FROM[l.type] || 'บันทึก' })),
    ...memo.filter(n => n.text && byId.has(n.customerId)).map(n => of(byId.get(n.customerId), { id: 'n' + n.id, text: n.text, date: ymdBangkok(n.time), by: n.staff, from: FROM[n.type] || 'บันทึก' })),
    ...voices.filter(v => v.comment).map(v => ({ v, c: byId.get(v.customerId) || byPhone.get(p9(v.phone)) })).filter(x => x.c || isManagerRole()).map(({ v, c }) => of(c, { id: 'v' + v.id, text: v.comment, date: v.date, score: v.score, customer: v.customerName, phone: v.phone, by: '', from: v.channel })),
  ]

  function render() {
    const rows = moodRows(notes, addDaysBangkok(-days)), bad = worried(rows), good = rows.filter(r => r.mood === 'good'), topics = {}
    bad.forEach(r => r.topics.forEach(t => { topics[t] = (topics[t] || 0) + 1 }))
    const list = tab === 'worried' ? bad : tab === 'good' ? good : rows.filter(r => r.mood === 'bad')
    const T = [['worried', '📞 ควรโทรหา', bad.length], ['bad', '😟 ด้านลบทั้งหมด', rows.filter(r => r.mood === 'bad').length], ['good', '😊 คำชม', good.length]]
    container.innerHTML = `
      <div class="page-content animate-slide fx-page">
        <section class="fx-hero fx-compact"><div class="page-header">
          <div><div class="page-title">😊 อารมณ์ลูกค้า</div><div class="page-subtitle">อ่านจากคำในบันทึกการคุย รีวิว และแบบสำรวจ</div></div>
          <div class="page-actions"><select class="input" id="mo-days" aria-label="ช่วงเวลา" style="width:auto">${[30, 90, 180].map(d => `<option value="${d}" ${d === days ? 'selected' : ''}>${d} วันล่าสุด</option>`).join('')}</select></div>
        </div></section>
        <div class="kpi-grid" style="grid-template-columns:repeat(4,1fr);margin-bottom:16px">
          ${kpi('📞 ควรโทรหา', bad.length + ' คน', bad.length ? 'danger' : 'success')}
          ${kpi('💬 เรื่องที่เจอบ่อย', Object.entries(topics).sort((a, b) => b[1] - a[1])[0]?.[0] || '—', 'warning')}
          ${kpi('😊 คำชม', good.length + ' ครั้ง', 'success')}
          ${kpi('📝 บันทึกที่อ่าน', rows.length + ' รายการ', 'primary')}
        </div>
        ${Object.keys(topics).length > 1 ? `<div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:12px">${Object.entries(topics).sort((a, b) => b[1] - a[1]).map(([t, n]) => `<span class="badge badge-warning">${t} ${n}</span>`).join('')}</div>` : ''}
        <div class="chip-scroll" style="display:flex;gap:6px;overflow-x:auto;margin-bottom:12px">${T.map(([k, l, n]) => `<button class="btn btn-sm ${tab === k ? 'btn-primary' : 'btn-secondary'} mo-tab" data-t="${k}" style="flex:none">${l} ${n}</button>`).join('')}</div>
        <div style="display:grid;gap:9px">${list.slice(0, 100).map(r => `<div class="card" style="padding:13px 15px;--tone:var(--${r.mood === 'bad' ? 'danger' : 'success'})">
          <div style="display:flex;flex-wrap:wrap;gap:6px 10px;align-items:center;justify-content:space-between"><b style="min-width:0;overflow-wrap:anywhere">${escHtml(r.customer || 'ลูกค้า')}</b><span style="font-size:0.75rem;color:var(--text-muted)">${formatDate(r.date)} · ${escHtml(r.from)}${r.score ? ` ${r.score}★` : ''}</span></div>
          <div style="font-size:0.86rem;margin:6px 0;overflow-wrap:anywhere">${escHtml(r.text)}</div>
          <div style="display:flex;flex-wrap:wrap;gap:6px;align-items:center;font-size:0.76rem;color:var(--text-muted)">${r.topics.map(t => `<span class="badge badge-danger" style="font-size:0.68rem">${t}</span>`).join('')}${r.words.length ? `<span>คำที่เจอ: ${escHtml(r.words.join(', '))}</span>` : ''}${r.by ? `<span>บันทึกโดย ${escHtml(r.by)}</span>` : ''}
            <span style="display:flex;gap:6px;margin-left:auto">${r.phone ? callLink(r.phone, r.customer, { cid: r.customerId }) : ''}${r.customerId ? `<button class="btn btn-xs btn-secondary mo-open" data-c="${escHtml(r.customerId)}">เปิดแฟ้มลูกค้า</button>` : ''}</span></div></div>`).join('') || `<div class="empty-state"><div class="empty-icon">${tab === 'good' ? '💬' : '👍'}</div><div class="empty-title">${tab === 'good' ? 'ยังไม่มีคำชมในช่วงนี้' : 'ไม่มีลูกค้าที่บันทึกบอกว่าไม่พอใจ'}</div><div class="empty-desc">${rows.length ? '' : 'ยังไม่มีบันทึกการคุยในช่วงนี้ จดหลังคุยกับลูกค้าแล้วหน้านี้จะอ่านให้'}</div></div>`}
          ${list.length > 100 ? `<div style="font-size:0.8rem;color:var(--text-muted);text-align:center">แสดง 100 จาก ${list.length} รายการ</div>` : ''}</div>
      </div>`
    container.querySelector('#mo-days').addEventListener('change', e => { days = +e.target.value; render() })
    container.querySelectorAll('.mo-tab').forEach(b => b.addEventListener('click', () => { tab = b.dataset.t; render() }))
    container.querySelectorAll('.mo-open').forEach(b => b.addEventListener('click', () => navigate('/crm/customers?id=' + encodeURIComponent(b.dataset.c))))
  }
  render()
}
