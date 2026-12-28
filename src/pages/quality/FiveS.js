/**
 * ตรวจ 5ส — คะแนนแต่ละพื้นที่ จุดที่ต้องแก้ และผลย้อนหลัง
 * Route: /quality/5s
 */
import { formatDate, todayBangkok, addDaysBangkok } from '../../utils/format.js'
import { openModal } from '../../utils/modal.js'
import { showToast, getState } from '../../core/store.js'
import { listLive, updateDocData } from '../../core/db.js'
import { escHtml } from '../../utils/escape.js'
import { kpi } from '../../utils/kpiCard.js'
import { openRecord } from '../../utils/recordForm.js'
import { FIVE_S, fiveSRows, fiveSAvg } from '../../utils/fiveS.js'

const tone = n => n == null ? 'text-muted' : n >= 4 ? 'success' : n >= 3 ? 'warning' : 'danger'

export default async function FiveSPage(container) {
  const myGen = container.__routerGen, today = todayBangkok()
  let areas = []
  const load = async () => { try { areas = await listLive('five_s_areas', [], 'name', 'asc', 500) } catch { showToast('โหลดข้อมูลไม่สำเร็จ', 'error') } if (container.__routerGen === myGen) render() }
  const FORM = { icon: '🧹', addText: 'เพิ่มพื้นที่', editText: 'แก้ไขพื้นที่', col: 'five_s_areas', nameOf: a => a.name, fields: [{ key: 'name', label: 'ชื่อพื้นที่', required: true }, { key: 'owner', label: 'ผู้รับผิดชอบ' }], toSave: (r, old) => old ? r : { ...r, scores: {}, lastAudit: '' } }

  function audit(a) {
    const scores = {}
    const { el, close } = openModal({
      title: `📋 ตรวจ ${escHtml(a.name)}`, size: 'md',
      body: `<div style="display:grid;gap:13px">${FIVE_S.map(([k, l, i, d]) => `<div role="radiogroup" aria-label="${l}"><div style="font-size:0.88rem;font-weight:700">${i} ${l}</div><div style="font-size:0.77rem;color:var(--text-muted);margin-bottom:5px">${d}${a.last?.scores?.[k] ? ` · ครั้งก่อนได้ ${a.last.scores[k]}` : ''}</div><div style="display:flex;gap:6px">${[1, 2, 3, 4, 5].map(n => `<button type="button" role="radio" aria-checked="false" class="btn btn-sm btn-secondary fs-n" data-s="${k}" data-n="${n}" style="flex:1">${n}</button>`).join('')}</div></div>`).join('')}
        <div class="input-group" style="margin:0"><label class="input-label" for="fs-note">จุดที่ต้องแก้</label><textarea class="input" id="fs-note" rows="2"></textarea></div></div>`,
      footer: '<button class="btn btn-secondary" id="fs-x">ยกเลิก</button><button class="btn btn-primary" id="fs-ok">💾 บันทึกผลตรวจ</button>',
    })
    el.querySelectorAll('.fs-n').forEach(b => b.addEventListener('click', () => { scores[b.dataset.s] = +b.dataset.n; el.querySelectorAll(`.fs-n[data-s="${b.dataset.s}"]`).forEach(x => { const on = x === b; x.classList.toggle('btn-primary', on); x.classList.toggle('btn-secondary', !on); x.setAttribute('aria-checked', on) }) }))
    el.querySelector('#fs-x').addEventListener('click', close)
    el.querySelector('#fs-ok').addEventListener('click', async e => {
      const miss = FIVE_S.filter(([k]) => !scores[k]).map(x => x[1]), btn = e.currentTarget
      if (miss.length) return showToast(`❗ ยังไม่ให้คะแนน ${miss.join(' ')}`, 'error')
      const note = el.querySelector('#fs-note').value.trim(), h = { date: today, scores, note, by: getState('user')?.displayName || '' }
      btn.disabled = true
      try { await updateDocData('five_s_areas', a.id, { scores, note, lastAudit: today, history: [...a.history, h].slice(-60) }); showToast(`บันทึกแล้ว ได้ ${fiveSAvg(scores)} จาก 5`, 'success'); close(); await load() } catch { btn.disabled = false; showToast('บันทึกไม่สำเร็จ', 'error') }
    })
  }
  const history = a => openModal({ title: `🕘 ผลย้อนหลัง ${escHtml(a.name)}`, size: 'sm', body: [...a.history].reverse().map(h => `<div style="display:flex;justify-content:space-between;gap:12px;padding:9px 0;border-bottom:1px solid var(--border);font-size:0.86rem"><span style="min-width:0;overflow-wrap:anywhere">${formatDate(h.date)}${h.by ? ` · ${escHtml(h.by)}` : ''}${h.note ? `<div style="font-size:0.78rem;color:var(--text-muted)">${escHtml(h.note)}</div>` : ''}</span><b style="flex:none;color:var(--${tone(fiveSAvg(h.scores))})">${fiveSAvg(h.scores) ?? '—'}</b></div>`).join('') })

  function render() {
    const s = fiveSRows(areas, { today, due: addDaysBangkok(-14) })
    container.innerHTML = `
      <div class="page-content animate-slide fx-page">
        <section class="fx-hero fx-compact"><div class="page-header"><div><div class="page-title">🧹 ตรวจ 5ส</div><div class="page-subtitle">พื้นที่ไหนต้องปรับ และถึงรอบตรวจหรือยัง (ทุก 14 วัน)</div></div><div class="page-actions"><button class="btn btn-primary" id="fs-add">+ เพิ่มพื้นที่</button></div></div></section>
        <div class="kpi-grid" style="grid-template-columns:repeat(3,1fr);margin-bottom:16px">${kpi('📊 คะแนนเฉลี่ย', s.avg == null ? '—' : `${s.avg}/5`, s.avg == null ? 'text-muted' : tone(s.avg))}${kpi('🛠 ต่ำกว่า 3.5', s.low + ' พื้นที่', s.low ? 'danger' : 'success')}${kpi('📅 ถึงรอบตรวจ', s.due + ' พื้นที่', s.due ? 'warning' : 'success')}</div>
        <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(min(330px,100%),1fr));gap:12px">${s.rows.map(a => `<div class="card" style="padding:14px 16px;--tone:var(--${a.avg == null ? 'border' : tone(a.avg)})">
          <div style="display:flex;justify-content:space-between;gap:10px"><div style="min-width:0"><b style="overflow-wrap:anywhere">${escHtml(a.name)}</b><div style="font-size:0.78rem;color:var(--${a.isDue ? 'warning' : 'text-muted'})">${a.owner && a.owner !== '-' ? escHtml(a.owner) + ' · ' : ''}${a.lastAudit ? `ตรวจ ${formatDate(a.lastAudit)}${a.isDue ? ' ถึงรอบแล้ว' : ''}` : 'ยังไม่เคยตรวจ'}</div></div>
            <div style="flex:none;text-align:right;font-size:1.35rem;font-weight:800;color:var(--${tone(a.avg)})">${a.avg ?? '—'}${a.diff ? `<div style="font-size:0.75rem;color:var(--${a.diff > 0 ? 'success' : 'danger'})">${a.diff > 0 ? '▲' : '▼'} ${Math.abs(a.diff)}</div>` : ''}</div></div>
          ${a.avg == null ? '' : `<div style="display:grid;grid-template-columns:repeat(5,1fr);gap:6px;margin:11px 0 4px">${FIVE_S.map(([k, l]) => `<div style="text-align:center"><div style="height:6px;border-radius:3px;background:linear-gradient(90deg,var(--${tone(a.scores[k])}) ${(a.scores[k] || 0) * 20}%,var(--surface-2) 0)"></div><div style="font-size:0.7rem;color:var(--text-muted);margin-top:3px">${l}</div><b style="font-size:0.84rem">${a.scores[k] || '—'}</b></div>`).join('')}</div>`}
          ${a.note ? `<div style="font-size:0.82rem;margin-top:6px;overflow-wrap:anywhere">🛠 ${escHtml(a.note)}</div>` : ''}
          <div style="display:flex;flex-wrap:wrap;gap:7px;margin-top:11px"><button class="btn btn-sm btn-primary fs-do" data-id="${escHtml(a.id)}" data-do="audit">📋 ตรวจ</button>${a.history.length > 1 ? `<button class="btn btn-sm btn-secondary fs-do" data-id="${escHtml(a.id)}" data-do="log">🕘 ย้อนหลัง</button>` : ''}<button class="btn btn-sm btn-ghost fs-do" data-id="${escHtml(a.id)}" data-do="edit">✏️ แก้ไข</button></div></div>`).join('') || '<div class="empty-state" style="grid-column:1/-1"><div class="empty-icon">🧹</div><div class="empty-title">ยังไม่มีพื้นที่ตรวจ</div></div>'}</div>
      </div>`
    container.querySelector('#fs-add').addEventListener('click', () => openRecord(FORM, null, { rows: areas, reload: load }))
    container.querySelectorAll('.fs-do').forEach(b => b.addEventListener('click', () => { const a = s.rows.find(x => x.id === b.dataset.id); b.dataset.do === 'audit' ? audit(a) : b.dataset.do === 'log' ? history(a) : openRecord(FORM, a, { rows: areas, reload: load }) }))
  }
  await load()
}
