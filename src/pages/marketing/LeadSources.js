/**
 * ที่มาของลูกค้าและความคุ้มค่า
 * Route: /marketing/lead-sources (รวมหน้า ROI เดิม /marketing/roi)
 * (v1.0.3290) ลูกค้า การจอง รายได้ มาจากข้อมูลจริง ค่าใช้จ่ายมาจากแคมเปญ (เดิมสองหน้าให้ตัวเลขไม่ตรงกัน และหน้า ROI ใช้งบก้อนเดียวกันทุกเดือน)
 */
import { formatCurrency, todayBangkok } from '../../utils/format.js'
import { showToast } from '../../core/store.js'
import { exportMultiSheet } from '../../utils/importExport.js'
import { listAllDocs, listLive, createDoc, updateDocData } from '../../core/db.js'
import { navigate } from '../../core/router.js'
import { companyScopeFilters } from '../../core/companyScope.js'
import { summarizeSources, periodRange, summarizeEntryPoints } from '../../utils/sourcePerformance.js'
import { loadCampaigns } from '../../utils/campaignLoad.js'
import { typeOf } from '../../utils/campaignBook.js'
import { confirmDialog } from '../../utils/modal.js'
import { escHtml } from '../../utils/escape.js'
import { kpi } from '../../utils/kpiCard.js'

const PERIODS = [['month', 'เดือนนี้'], ['last-month', 'เดือนก่อน'], ['3m', '3 เดือน'], ['year', 'ปีนี้'], ['all', 'ทั้งหมด']]
const SORTS = [['leads', 'ลูกค้าเข้า'], ['booked', 'จองมากสุด'], ['bookRate', 'ปิดเก่งสุด'], ['roi', 'คุ้มสุด']]
// งบต่อช่องทางที่เคยตั้งในหน้า ROI เดิม (ก้อนเดียวใช้ทุกเดือน)
const OLD_BUDGET = { fb: ['facebook', 'Facebook'], gg: ['google', 'Google'], tt: ['tiktok', 'TikTok'], ig: ['instagram', 'Instagram'], line: ['line', 'LINE'], event: ['event', 'บูธ'], referral: ['referral', 'แนะนำ'] }

export default async function LeadSourcesPage(container) {
  const myGen = container.__routerGen, today = todayBangkok()
  let period = 'month', sort = 'leads', campaigns = [], customers = [], bookings = [], old = null
  const live = r => r.filter(x => !x.deleted)

  async function load() {
    const [cus, bks, bud] = await Promise.all([
      listAllDocs('customers', companyScopeFilters(), 'createdAt', 'desc').then(live).catch(() => []),
      listAllDocs('bookings', companyScopeFilters(), 'createdAt', 'desc').then(live).catch(() => []),
      listLive('marketing_budgets', [], 'createdAt', 'asc', 1).catch(() => []),
    ])
    customers = cus; bookings = bks
    campaigns = await loadCampaigns({ customers, bookings }).catch(() => [])
    old = bud[0] && !bud[0].movedAt && Object.values(bud[0].budgets || {}).some(v => Number(v) > 0) ? bud[0] : null
    if (container.__routerGen === myGen) render()
  }

  const box = (l, v, color = 'text') => `<span style="flex:1;min-width:0;text-align:center"><span style="display:block;font-size:0.7rem;color:var(--text-muted)">${l}</span><b style="color:var(--${color});font-size:0.9rem">${v}</b></span>`
  const strip = xs => `<div style="display:flex;gap:4px;background:var(--surface-2);border-radius:var(--radius-sm);padding:8px 2px;margin-top:10px">${xs.join('')}</div>`

  function render() {
    const range = periodRange(period, today), { rows, total, best } = summarizeSources({ customers, bookings, campaigns }, range)
    const list = [...rows].sort((a, b) => (b[sort] ?? -Infinity) - (a[sort] ?? -Infinity) || b.leads - a.leads), max = Math.max(1, ...rows.map(r => r.leads))
    const entry = summarizeEntryPoints({ customers, bookings }, range).rows, roi = total.spent && total.income ? Math.round((total.income - total.spent) / total.spent * 100) : null
    const gap = rows.filter(r => r.spent && !r.booked).sort((a, b) => b.spent - a.spent)[0]
    container.innerHTML = `
      <div class="page-content animate-slide fx-page">
        <section class="fx-hero fx-compact"><div class="page-header">
          <div><div class="page-title">🧲 ที่มาของลูกค้า</div><div class="page-subtitle">ช่องทางไหนขายได้จริง และคุ้มค่าโฆษณาไหม</div></div>
          <div class="page-actions"><button class="btn btn-secondary" id="ls-xls">📥 ส่งออก</button><button class="btn btn-primary" id="ls-camp">📣 แคมเปญ</button></div>
        </div></section>
        <div style="display:flex;gap:6px;margin-bottom:12px;overflow-x:auto">${PERIODS.map(([k, l]) => `<button class="btn btn-sm ${period === k ? 'btn-primary' : 'btn-secondary'} ls-p" data-k="${k}" aria-pressed="${period === k}" style="flex:none">${l}</button>`).join('')}</div>
        <div class="kpi-grid" style="grid-template-columns:repeat(auto-fit,minmax(140px,1fr));margin-bottom:14px">
          ${kpi('ลูกค้าเข้า', total.leads + ' ราย', 'primary')}${kpi('จอง', `${total.booked} ราย${total.leads ? ` (${total.bookRate}%)` : ''}`, 'success')}${kpi('ค่าโฆษณา', total.spent ? formatCurrency(total.spent) : '-', 'warning')}${kpi('ผลตอบแทน', roi == null ? '-' : roi + '%', roi != null && roi < 0 ? 'danger' : 'success')}
        </div>
        ${old ? `<div class="card" style="padding:12px 14px;margin-bottom:12px;display:flex;gap:10px;align-items:center;flex-wrap:wrap"><span style="flex:1 1 220px;font-size:0.85rem">มีงบต่อช่องทางที่เคยตั้งในหน้าผลตอบแทนเดิม ย้ายมาเป็นแคมเปญของเดือนนี้ได้</span><button class="btn btn-sm btn-primary mgr-only" id="ls-old">ย้าย</button></div>` : ''}
        ${best || gap || !total.spent ? `<div class="card" style="padding:12px 14px;margin-bottom:12px;font-size:0.86rem;line-height:1.7">${[best && `🏆 <b>${escHtml(best.label)}</b> ปิดเป็นใบจองเก่งที่สุด ${best.bookRate}%`, gap && `⚠️ <b>${escHtml(gap.label)}</b> จ่ายไป ${formatCurrency(gap.spent)} ยังไม่มีคนจอง`, !total.spent && '💡 ใส่ยอดที่ใช้ไปในหน้าแคมเปญ แล้วจะเห็นต้นทุนต่อคันและความคุ้ม'].filter(Boolean).join('<br>')}</div>` : ''}
        <div style="display:flex;gap:6px;margin-bottom:12px;overflow-x:auto">${SORTS.map(([k, l]) => `<button class="btn btn-sm ${sort === k ? 'btn-primary' : 'btn-secondary'} ls-s" data-k="${k}" aria-pressed="${sort === k}" style="flex:none">${l}</button>`).join('')}</div>
        <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(min(330px,100%),1fr));gap:10px">
          ${list.map(r => `<div class="card" style="padding:14px"><div style="display:flex;align-items:center;gap:10px"><b style="flex:1;min-width:0;overflow-wrap:anywhere">${r.icon} ${escHtml(r.label)}</b>${r.roi == null ? '' : `<span class="badge badge-${r.roi >= 0 ? 'success' : 'danger'}" style="flex:none">ผลตอบแทน ${r.roi}%</span>`}</div>
            <div style="height:5px;background:var(--surface-2);border-radius:3px;margin-top:8px"><div style="height:100%;width:${Math.round(r.leads / max * 100)}%;background:var(--primary);border-radius:3px"></div></div>
            ${strip([box('ลูกค้าเข้า', r.leads), box('จอง', `${r.booked} (${r.bookRate}%)`, r.leads && r.bookRate >= total.bookRate ? 'success' : 'text'), box('ส่งมอบ', r.delivered), box('ยังคุยอยู่', r.open)])}
            <div style="font-size:0.8rem;color:var(--text-muted);margin-top:8px">${[r.avgDaysToBook != null && `ใช้เวลาตัดสินใจ ${r.avgDaysToBook} วัน`, r.income > 0 && `รายได้ ${formatCurrency(r.income)}`, r.spent > 0 && `จ่าย ${formatCurrency(r.spent)}`, r.costPerLead != null && `ลีดละ ${formatCurrency(r.costPerLead)}`, r.costPerSale != null && `คันละ ${formatCurrency(r.costPerSale)}`].filter(Boolean).join(' · ')}</div></div>`).join('') || '<div class="empty-state" style="grid-column:1/-1"><div class="empty-icon">🧲</div><div class="empty-title">ยังไม่มีลูกค้าใหม่ในช่วงนี้</div></div>'}
        </div>
        ${entry.length ? `<div class="card" style="padding:14px;margin-top:14px"><b>🔳 จากลิงก์และ QR ของเรา</b>${entry.map(r => `<div style="display:flex;gap:10px;padding:10px 0;border-top:1px solid var(--border);margin-top:8px"><span style="flex:1;min-width:0;overflow-wrap:anywhere">${r.icon} ${escHtml(r.label)}</span><span style="flex:none">${r.leads} ราย จอง <b>${r.booked}</b></span></div>`).join('')}</div>` : ''}
        <div style="font-size:0.76rem;color:var(--text-muted);margin-top:12px">รายได้คือยอดที่กรอกในใบจองของลูกค้าที่เข้ามาในช่วงนี้ ค่าโฆษณามาจากแคมเปญ แคมเปญที่คร่อมเดือนเฉลี่ยตามวัน</div>
      </div>`
    container.querySelectorAll('.ls-p').forEach(b => b.addEventListener('click', () => { period = b.dataset.k; render() }))
    container.querySelectorAll('.ls-s').forEach(b => b.addEventListener('click', () => { sort = b.dataset.k; render() }))
    container.querySelector('#ls-camp').addEventListener('click', () => navigate('/marketing/campaigns'))
    container.querySelector('#ls-old')?.addEventListener('click', moveOld)
    container.querySelector('#ls-xls').addEventListener('click', () => {
      const row = r => ({ ช่องทาง: r.label, ลูกค้าเข้า: r.leads, จอง: r.booked, 'จอง %': r.bookRate, ส่งมอบ: r.delivered, ยังคุยอยู่: r.open, เสียดีล: r.lost, รายได้: r.income, ค่าโฆษณา: r.spent, ต้นทุนต่อลีด: r.costPerLead ?? '', ต้นทุนต่อคัน: r.costPerSale ?? '', 'ผลตอบแทน %': r.roi ?? '' })
      exportMultiSheet([{ name: 'ช่องทาง', data: list.map(row) }, { name: 'ลิงก์และ QR', data: entry.map(r => ({ จุด: r.label, ลูกค้าเข้า: r.leads, จอง: r.booked, ส่งมอบ: r.delivered })) }], 'ที่มาลูกค้า.xlsx')
    })
  }

  async function moveOld() {
    const xs = Object.entries(old.budgets).filter(([k, v]) => OLD_BUDGET[k] && Number(v) > 0), m = today.slice(0, 7), end = new Date(Date.UTC(+m.slice(0, 4), +m.slice(5), 0)).toISOString().slice(0, 10)
    if (!await confirmDialog({ title: 'ย้ายงบเดิม', message: `สร้างแคมเปญของเดือนนี้ ${xs.length} รายการ<br>${xs.map(([k, v]) => `${OLD_BUDGET[k][1]} ${formatCurrency(Number(v))}`).join('<br>')}<br>ยอดใช้จริงให้ใส่เองในหน้าแคมเปญ`, confirmText: 'ย้าย' })) return
    try {
      for (const [k, v] of xs) await createDoc('marketing_campaigns', { name: `${OLD_BUDGET[k][1]} เดือน ${m.slice(5)}/${m.slice(0, 4)}`, channel: OLD_BUDGET[k][0], type: typeOf(OLD_BUDGET[k][0]), status: 'active', startDate: m + '-01', endDate: end, budget: Number(v), spent: 0 })
      await updateDocData('marketing_budgets', old.id, { movedAt: new Date().toISOString() })
      showToast('✅ ย้ายแล้ว ใส่ยอดที่ใช้จริงในหน้าแคมเปญ', 'success'); navigate('/marketing/campaigns')
    } catch { showToast('ย้ายไม่สำเร็จ', 'error') }
  }
  await load()
}
