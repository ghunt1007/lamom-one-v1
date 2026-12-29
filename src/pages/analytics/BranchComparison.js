/**
 * เทียบสาขา — ขาย จอง งานซ่อม และคน ของแต่ละสาขาในช่วงเดียวกัน
 * Route: /analytics/branches
 */
import { formatCurrency, monthBangkok } from '../../utils/format.js'
import { getState, showToast } from '../../core/store.js'
import { getSalesData, listLive } from '../../core/db.js'
import { companyScopeFilters } from '../../core/companyScope.js'
import { exportToExcel } from '../../utils/importExport.js'
import { kpi } from '../../utils/kpiCard.js'
import { escHtml } from '../../utils/escape.js'
import { branchRows, NO_BRANCH } from '../../utils/branchBook.js'

const PERIODS = [['เดือนนี้', () => monthBangkok()], ['เดือนก่อน', () => monthBangkok(-1)], ['ปีนี้', () => monthBangkok().slice(0, 4)]]
const COLS = [['sold', '🚗 ขายได้', v => v + ' คัน'], ['booked', '📝 จองใหม่', v => v + ' ใบ'], ['revenue', '💰 ยอดขายรถ', formatCurrency], ['service', '🔧 งานซ่อม', formatCurrency]]

export default async function BranchComparisonPage(container) {
  const myGen = container.__routerGen
  let raw = null, period = 0
  const render = () => {
    const rows = raw ? branchRows(raw, PERIODS[period][1]()) : [], sum = k => rows.reduce((a, r) => a + r[k], 0), loose = rows.find(r => r.name === NO_BRANCH)
    container.innerHTML = `<div class="page-content animate-slide fx-page">
      <section class="fx-hero fx-compact"><div class="page-header"><div><div class="page-title">🏢 เทียบสาขา</div><div class="page-subtitle">ขาย จอง งานซ่อม และคน ของแต่ละสาขา ในช่วงเดียวกัน</div></div>
        <div class="page-actions">${rows.length ? '<button class="btn btn-secondary" id="br-x">📤 ส่งออก</button>' : ''}</div></div></section>
      <div style="display:flex;gap:6px;margin-bottom:14px;flex-wrap:wrap">${PERIODS.map(([l], i) => `<button class="btn btn-sm ${i === period ? 'btn-primary' : 'btn-secondary'} br-p" data-p="${i}" aria-pressed="${i === period}">${l}</button>`).join('')}</div>
      ${!raw ? '<div class="skeleton" style="height:160px;border-radius:12px"></div>' : `
      <div class="kpi-grid" style="grid-template-columns:repeat(4,1fr);margin-bottom:16px">${COLS.map(([k, l, f], i) => kpi(l, f(sum(k)), ['success', 'primary', 'warning', 'secondary'][i])).join('')}</div>
      ${rows.length < 2 ? '<div class="card" style="padding:14px 16px;margin-bottom:14px;font-size:0.85rem">ตอนนี้มีสาขาเดียว ถ้าเพิ่มบริษัทหรือโชว์รูมอื่นในหน้าตั้งค่าบริษัท ระบบจะเทียบให้เอง</div>' : ''}
      ${loose && rows.length > 1 ? `<div class="card" style="padding:12px 16px;margin-bottom:14px;--tone:var(--warning);font-size:0.84rem">⚠️ ขายได้ ${loose.sold} คัน จอง ${loose.booked} ใบ ยังไม่ระบุว่าเป็นของสาขาไหน</div>` : ''}
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(300px,100%),1fr));gap:14px">${rows.map((r, i) => `<div class="card" style="padding:16px 18px"><div style="display:flex;justify-content:space-between;gap:10px;margin-bottom:10px"><b style="min-width:0;overflow-wrap:anywhere">${i === 0 && r.sold && rows.length > 1 ? '👑 ' : ''}${escHtml(r.name)}</b><span style="font-size:0.8rem;color:var(--text-muted);white-space:nowrap">${r.staff ? `${r.staff} คน` : ''}</span></div>
        ${COLS.map(([k, l, f]) => { const top = Math.max(...rows.map(x => x[k])), pct = top > 0 ? Math.round(r[k] / top * 100) : 0
          return `<div style="margin-bottom:10px"><div style="display:flex;justify-content:space-between;font-size:0.84rem;margin-bottom:4px"><span>${l}</span><b>${f(r[k])}</b></div>${rows.length > 1 ? `<div style="background:var(--surface-3);border-radius:99px;height:6px;overflow:hidden"><div style="height:100%;width:${pct}%;background:var(--primary);border-radius:99px"></div></div>` : ''}</div>` }).join('')}
        ${r.perStaff != null ? `<div style="font-size:0.78rem;color:var(--text-muted)">ขายได้ ${r.perStaff} คันต่อพนักงานหนึ่งคน</div>` : ''}</div>`).join('')}</div>`}
    </div>`
    container.querySelectorAll('.br-p').forEach(b => b.addEventListener('click', () => { period = +b.dataset.p; render() }))
    container.querySelector('#br-x')?.addEventListener('click', () => { exportToExcel(rows.map(r => ({ 'สาขา': r.name, 'ขายได้ (คัน)': r.sold, 'จองใหม่ (ใบ)': r.booked, 'ยอดขายรถ (บาท)': r.revenue, 'งานซ่อม (บาท)': r.service, 'พนักงาน (คน)': r.staff })), `เทียบสาขา_${PERIODS[period][1]()}.xlsx`, 'สาขา'); showToast('📤 ส่งออกแล้ว', 'success') })
  }
  render()
  const f = companyScopeFilters(), [sales, jobs, staff] = await Promise.all([getSalesData().catch(() => []), listLive('job_cards', f, 'createdAt', 'desc', 3000).catch(() => []), listLive('staff', f, 'createdAt', 'desc', 1000).catch(() => [])])
  if (container.__routerGen !== myGen) return
  raw = { sales, jobs, staff, companies: getState('companies') || [] }
  render()
}
