/**
 * เทียบคู่แข่ง — เลือกรถเรา ระบบหาคู่แข่งราคาใกล้เคียงให้จากแคตตาล็อก
 * Route: /training/competitor
 */
import { formatCurrency } from '../../utils/format.js'
import { showToast } from '../../core/store.js'
import { exportToExcel } from '../../utils/importExport.js'
import { escHtml } from '../../utils/escape.js'
import { getVehicles } from '../../data/vehicleDatabase.js'
import { rivalsOf, compareCars, pitchText, isOurs, vName } from '../../utils/rivalMatch.js'

export default async function CompetitorIntelPage(container) {
  const all = getVehicles(), ours = all.filter(v => isOurs(v) && Number(v.price) > 0)
  const q = new URLSearchParams(location.search).get('id')
  let a = ours.find(v => v.id === q) || ours[0], b = null

  function render() {
    const rivals = rivalsOf(a, all)
    if (!rivals.includes(b)) b = rivals[0] || null
    const c = a && b ? compareCars(a, b) : null
    const groups = [...new Set(ours.map(v => v.brand))]
    container.innerHTML = `
      <div class="page-content animate-slide fx-page">
        <section class="fx-hero fx-compact"><div class="page-header">
          <div><div class="page-title">🥊 เทียบคู่แข่ง</div><div class="page-subtitle">เลือกรถเรา ระบบหาคู่แข่งราคาใกล้กันให้ จากแคตตาล็อกรถในระบบ</div></div>
          <div class="page-actions">${c ? '<button class="btn btn-secondary" id="ci-x">📥 ส่งออก</button>' : ''}</div>
        </div></section>
        <div class="card" style="padding:14px;margin-bottom:14px">
          <label class="input-label" for="ci-a">รถของเรา</label>
          <select class="input" id="ci-a">${groups.map(g => `<optgroup label="${escHtml(g)}">${ours.filter(v => v.brand === g).map(v => `<option value="${escHtml(v.id)}" ${v === a ? 'selected' : ''}>${escHtml(vName(v))} · ${formatCurrency(v.price)}</option>`).join('')}</optgroup>`).join('')}</select>
          <div class="input-label" style="margin-top:12px">คู่แข่งใกล้เคียง</div>
          ${rivals.length ? `<div style="display:flex;gap:8px;flex-wrap:wrap">${rivals.map(v => `<button type="button" class="btn btn-sm ${v === b ? 'btn-primary' : 'btn-secondary'} ci-b" data-id="${escHtml(v.id)}">${escHtml(v.brand)} ${escHtml(v.model)} · ${formatCurrency(v.price)}</button>`).join('')}</div>` : '<div style="font-size:0.85rem;color:var(--text-muted)">ไม่มีรถประเภทเดียวกันในช่วงราคา ±30%</div>'}
        </div>
        ${c ? `
        <div class="card" style="padding:14px;margin-bottom:14px">
          <div class="ci-grid ci-head"><b>${escHtml(vName(a))}</b><span></span><b>${escHtml(vName(b))}</b></div>
          ${c.rows.map(r => `<div class="ci-grid"><div class="ci-v ${r.win === 'a' ? 'win' : ''}">${escHtml(r.a)}</div><span>${r.label}</span><div class="ci-v ${r.win === 'b' ? 'win' : ''}">${escHtml(r.b)}</div></div>`).join('')}
          ${c.sameType ? '' : '<div style="font-size:0.76rem;color:var(--text-muted);margin-top:8px">คนละระบบขับเคลื่อน จึงไม่ตัดสินระยะวิ่ง แบต และการชาร์จ</div>'}
        </div>
        <div class="grid-2" style="gap:14px">
          <div class="card" style="padding:14px;--tone:var(--success)"><div class="dash-h" style="font-weight:700;margin-bottom:8px">💪 ใช้ปิดการขาย</div>
            ${c.ahead.length ? c.ahead.map(x => `<div style="font-size:0.88rem;padding:4px 0">✅ ${escHtml(x)}</div>`).join('') : '<div style="font-size:0.85rem;color:var(--text-muted)">สเปกหลักไม่มีข้อที่เหนือกว่า ลองชูโปรโมชัน ของแถม และบริการ</div>'}
            <button class="btn btn-primary btn-sm" id="ci-copy" style="margin-top:10px">📋 คัดลอกข้อความเทียบ</button></div>
          <div class="card" style="padding:14px;--tone:var(--warning)"><div class="dash-h" style="font-weight:700;margin-bottom:8px">⚠️ เตรียมคำตอบไว้</div>
            ${c.behind.length ? c.behind.map(x => `<div style="font-size:0.88rem;padding:4px 0">คู่แข่ง${escHtml(x)}</div>`).join('') : '<div style="font-size:0.85rem;color:var(--text-muted)">ไม่มีข้อที่คู่แข่งเหนือกว่าในสเปกหลัก</div>'}</div>
        </div>
        <p style="font-size:0.76rem;color:var(--text-muted);margin-top:10px">ราคาเป็นราคาตั้งในแคตตาล็อก ยังไม่รวมโปรโมชันของแต่ละค่าย เช็กราคาล่าสุดก่อนส่งให้ลูกค้า</p>` : ''}
      </div>`
    container.querySelector('#ci-a')?.addEventListener('change', e => { a = ours.find(v => v.id === e.target.value); b = null; render() })
    container.querySelectorAll('.ci-b').forEach(x => x.addEventListener('click', () => { b = all.find(v => v.id === x.dataset.id); render() }))
    container.querySelector('#ci-copy')?.addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(pitchText(a, b)); showToast('📋 คัดลอกแล้ว วางในแชตลูกค้าได้เลย', 'success') } catch { showToast('คัดลอกไม่ได้ ลองกดค้างที่ข้อความแทน', 'error') }
    })
    container.querySelector('#ci-x')?.addEventListener('click', () => {
      const head = ['หัวข้อ', vName(a), ...rivals.map(vName)], per = rivals.map(r => compareCars(a, r).rows)
      const keys = [...new Map(per.flat().map(r => [r.key, r.label]))]
      exportToExcel(keys.map(([k, l]) => Object.fromEntries(head.map((h, i) => [h, i === 0 ? l : i === 1 ? per.map(p => p.find(r => r.key === k)?.a).find(Boolean) || '—' : per[i - 2].find(r => r.key === k)?.b || '—']))), 'Competitor_Intel.xlsx', 'Competitor')
      showToast('📥 ส่งออกแล้ว', 'success')
    })
  }
  render()
}
