/**
 * สัดส่วนรถไฟฟ้าที่เราขาย — Route: /analytics/ev-adoption
 * (v1.0.3270) เดิมเป็นยอดตลาด EV และ "ประเภทลูกค้า" ที่พิมพ์ไว้ในโค้ด และเอายอดสมมติมาเติมเดือนที่ไม่มีขาย
 * ตอนนี้นับจากรถที่ขายจริง จับชนิดพลังงานจากแคตตาล็อก รุ่นที่แยกไม่ออกขึ้นว่าไม่ทราบ
 */
import { getSoldData } from '../../core/db.js'
import { getVehicles } from '../../data/vehicleDatabase.js'
import { exportToExcel } from '../../utils/importExport.js'
import { monthBangkok } from '../../utils/format.js'
import { showToast } from '../../core/store.js'
import { escHtml } from '../../utils/escape.js'
import { kpi } from '../../utils/kpiCard.js'
import { fuelMix, FUEL_GROUPS } from '../../utils/fuelMix.js'

const TH = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.']
const TONE = { BEV: 'success', PLUG: 'primary', HEV: 'warning', ICE: 'danger', '': 'text-muted' }
const label = ym => `${TH[+ym.slice(5, 7) - 1]} ${String(+ym.slice(0, 4) + 543).slice(2)}`

export default async function EvAdoptionPage(container) {
  const myGen = container.__routerGen
  container.innerHTML = '<div class="page-content"><div class="skeleton" style="height:120px;border-radius:12px"></div></div>'
  const sold = await getSoldData().catch(() => [])
  if (container.__routerGen !== myGen) return
  let span = 6

  function render() {
    const mix = fuelMix(sold, getVehicles(), Array.from({ length: span }, (_, i) => monthBangkok(i - span + 1)))
    const known = mix.n - (mix.total[''] || 0), pct = g => known ? Math.round((mix.total[g] || 0) / known * 100) : 0, max = Math.max(1, ...mix.months.map(m => m.n))
    const groups = Object.keys(FUEL_GROUPS).filter(g => mix.total[g])
    container.innerHTML = `<div class="page-content animate-slide fx-page">
      <section class="fx-hero fx-compact"><div class="page-header">
        <div><div class="page-title">🔋 สัดส่วนรถไฟฟ้าที่ขาย</div><div class="page-subtitle">นับจากรถที่ขายจริงของร้าน ไม่ใช่ยอดทั้งตลาด</div></div>
        <div class="page-actions"><button class="btn btn-primary" id="ev-xls">📥 ส่งออก</button></div></div></section>
      <div class="chip-scroll" style="display:flex;gap:6px;margin-bottom:12px">${[6, 12].map(n => `<button class="btn btn-sm ${n === span ? 'btn-primary' : 'btn-secondary'}" data-n="${n}">${n} เดือนล่าสุด</button>`).join('')}</div>
      ${mix.n ? `<div class="kpi-grid" style="margin-bottom:14px">
        ${kpi('🚗 ขายทั้งหมด', `${mix.n} คัน`, 'primary')}${kpi('🔋 ไฟฟ้า 100%', known ? `${pct('BEV')}%` : '-', 'success')}
        ${kpi('🔌 เสียบปลั๊ก + เครื่อง', known ? `${pct('PLUG')}%` : '-', 'primary')}${kpi('⛽ น้ำมันและไฮบริด', known ? `${known ? 100 - pct('BEV') - pct('PLUG') : 0}%` : '-', 'warning')}</div>
      ${mix.total[''] ? `<div class="card" style="padding:10px 14px;margin-bottom:14px;font-size:0.85rem">ℹ️ มี ${mix.total['']} คันที่ใบจองบอกรุ่นไม่พอจะรู้ชนิดพลังงาน จึงไม่นับในเปอร์เซ็นต์</div>` : ''}
      <div class="est-grid">
        <div class="card" style="padding:16px"><div style="font-weight:700;margin-bottom:12px">รายเดือน</div>
          ${mix.months.map(m => `<div style="display:flex;align-items:center;gap:10px;margin-bottom:9px;font-size:0.82rem"><span style="width:52px;color:var(--text-muted)">${label(m.ym)}</span>
            <div style="flex:1;height:16px;background:var(--surface-2);border-radius:5px;overflow:hidden"><div style="display:flex;height:100%;width:${m.n / max * 100}%">${groups.map(g => m.by[g] ? `<span title="${FUEL_GROUPS[g]} ${m.by[g]} คัน" style="flex:${m.by[g]};background:var(--${TONE[g]})"></span>` : '').join('')}</div></div>
            <b style="width:48px;text-align:right">${m.n} คัน</b></div>`).join('')}
          <div style="display:flex;gap:12px;flex-wrap:wrap;font-size:0.76rem;color:var(--text-muted);margin-top:10px">${groups.map(g => `<span><span style="color:var(--${TONE[g]})">■</span> ${FUEL_GROUPS[g]} ${mix.total[g]}</span>`).join('')}</div></div>
        <div class="card" style="padding:16px"><div style="font-weight:700;margin-bottom:6px">รุ่นที่ขาย</div>
          ${mix.models.slice(0, 15).map(m => `<div class="est-row" style="flex-wrap:nowrap"><span style="flex:1;min-width:0;overflow-wrap:anywhere">${escHtml(m.name)}<small style="display:block;font-size:0.75rem;color:var(--${TONE[m.group]})">${FUEL_GROUPS[m.group]}</small></span><b>${m.n} คัน</b></div>`).join('')}</div>
      </div>` : '<div class="card empty-state" style="padding:36px"><div class="empty-icon">🔋</div><div class="empty-title">ยังไม่มีรถที่ขายในช่วงนี้</div></div>'}
    </div>`
    container.querySelectorAll('[data-n]').forEach(b => b.addEventListener('click', () => { span = +b.dataset.n; render() }))
    container.querySelector('#ev-xls').addEventListener('click', () => {
      if (!mix.n) { showToast('ยังไม่มีข้อมูลให้ส่งออก', 'info'); return }
      exportToExcel(mix.months.map(m => ({ เดือน: label(m.ym), ขายทั้งหมด: m.n, ...Object.fromEntries(Object.entries(FUEL_GROUPS).map(([g, l]) => [l, m.by[g] || 0])) })), 'สัดส่วนรถไฟฟ้าที่ขาย.xlsx', 'สัดส่วน')
    })
  }
  render()
}
