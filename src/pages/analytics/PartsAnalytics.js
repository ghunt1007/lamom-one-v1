/**
 * Parts Analytics — วิเคราะห์อะไหล่
 * Route: /analytics/parts
 * (v1.0.3265) ใช้คลังอะไหล่จริง (parts) + ที่เบิกในใบงานซ่อม 90 วัน — เดิมเป็นตารางแยก (parts_inventory) ที่ต้องกรอกยอดขาย/วันค้างเอง
 */
import { formatCurrency, formatDate, todayBangkok } from '../../utils/format.js'
import { showToast } from '../../core/store.js'
import { listLive } from '../../core/db.js'
import { companyScopeFilters } from '../../core/companyScope.js'
import { exportToExcel } from '../../utils/importExport.js'
import { escHtml } from '../../utils/escape.js'
import { kpi } from '../../utils/kpiCard.js'
import { partsAnalysis, CLASS_DAYS } from '../../utils/partsFlow.js'

const CLASS_INFO = {
  fast: { label: 'หมุนเร็ว', color: 'success', icon: '🟢' },
  slow: { label: 'หมุนช้า', color: 'warning', icon: '🟡' },
  dead: { label: 'ค้างนาน', color: 'danger', icon: '🔴' },
  out:  { label: 'หมด', color: 'secondary', icon: '⚪' },
}
const SORTS = [['used', '📊 ใช้บ่อย'], ['turn', '🔄 หมุนเร็ว'], ['margin', '💰 กำไรดี'], ['idle', '⏳ ค้างนาน']]

export default async function PartsAnalyticsPage(container) {
  const myGen = container.__routerGen
  let rows = [], sortBy = 'used', failed = false

  async function loadData() {
    const [parts, jobs] = await Promise.all([
      listLive('parts', companyScopeFilters(), 'name', 'asc', 1000).catch(() => { failed = true; return [] }),
      listLive('job_cards', companyScopeFilters(), 'createdAt', 'desc', 2000).catch(() => { failed = true; return [] }),
    ])
    rows = partsAnalysis(parts, jobs, { today: todayBangkok() })
    if (container.__routerGen === myGen) renderPage()
  }

  function renderPage() {
    const sorted = [...rows].sort((a, b) => (b[sortBy] ?? -1) - (a[sortBy] ?? -1))
    const sum = f => rows.reduce((a, p) => a + f(p), 0)
    const dead = rows.filter(p => p.cls === 'dead'), deadValue = dead.reduce((a, p) => a + p.stock * p.cost, 0)
    const noCost = rows.filter(p => !p.cost).length, noPrice = rows.filter(p => !p.price).length
    const dash = '<span style="color:var(--text-muted)">—</span>'

    container.innerHTML = `
      <div class="page-content animate-slide fx-page">
        <section class="fx-hero fx-compact">
        <div class="page-header">
          <div>
            <div class="page-title">🔩 วิเคราะห์อะไหล่</div>
            <div class="page-subtitle">จากคลังอะไหล่และใบงานซ่อม 90 วันล่าสุด</div>
          </div>
          <div class="page-actions">
            <a class="btn btn-secondary" href="/service/parts-inventory" data-link>⚙️ คลังอะไหล่</a>
            ${rows.length ? '<button class="btn btn-primary" id="export-btn">📤 ส่งออก</button>' : ''}
          </div>
        </div>
        </section>

        ${!rows.length ? `<div class="card"><div class="empty-state"><div class="empty-icon">🔩</div><div class="empty-title">${failed ? 'โหลดไม่สำเร็จ ลองเปิดใหม่อีกครั้ง' : 'ยังไม่มีอะไหล่ในคลัง'}</div>${failed ? '' : '<div class="empty-desc">เพิ่มที่หน้าคลังอะไหล่ หรือกดรับของจากใบสั่งซื้อ แล้วหน้านี้จะคำนวณให้เอง</div>'}</div></div>` : `
        <div class="kpi-grid" style="grid-template-columns:repeat(4,1fr);margin-bottom:16px">
          ${kpi('💰 ค่าอะไหล่ในใบงาน 90 วัน', formatCurrency(sum(p => p.revenue)), 'primary')}
          ${kpi('📊 กำไรอะไหล่ 90 วัน', formatCurrency(sum(p => p.profit)), 'success')}
          ${kpi('📦 มูลค่าคลัง (ทุน)', formatCurrency(sum(p => Math.max(0, p.stock) * p.cost)), 'primary')}
          ${kpi('💸 ทุนจมของค้างนาน', formatCurrency(deadValue), deadValue > 0 ? 'warning' : 'success')}
        </div>
        ${dead.length ? `<div class="card" style="padding:12px 14px;margin-bottom:12px;font-size:0.82rem;--tone:var(--danger)">🔴 <b>ไม่ถูกใช้เกิน ${CLASS_DAYS} วัน ${dead.length} รายการ:</b> ${dead.slice(0, 8).map(p => escHtml(p.name)).join(' · ')}${dead.length > 8 ? ` และอีก ${dead.length - 8}` : ''}</div>` : ''}
        ${noCost || noPrice ? `<div style="font-size:0.78rem;color:var(--warning);margin-bottom:12px">⚠️ ${[noCost && `ยังไม่ใส่ราคาทุน ${noCost} รายการ`, noPrice && `ยังไม่ใส่ราคาขาย ${noPrice} รายการ`].filter(Boolean).join(' · ')} — กำไรจะยังไม่ครบ</div>` : ''}
        <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:12px">${SORTS.map(([k, l]) => `<button class="btn btn-sm ${sortBy === k ? 'btn-primary' : 'btn-secondary'} sort-btn" data-s="${k}">${l}</button>`).join('')}</div>
        <div class="card" style="overflow-x:auto">
          <table class="table" style="width:100%">
            <thead><tr><th>อะไหล่</th><th>สถานะ</th><th style="text-align:right">ใช้ 90 วัน</th><th style="text-align:right">คงเหลือ</th><th style="text-align:right">หมุน/เดือน</th><th style="text-align:right">กำไร</th><th style="text-align:right">ใช้ล่าสุด</th></tr></thead>
            <tbody>${sorted.map(p => { const ci = CLASS_INFO[p.cls]; return `<tr>
              <td style="font-weight:600;min-width:130px">${escHtml(p.name)}${p.sku ? `<div style="font-size:0.7rem;color:var(--text-muted);font-weight:400">${escHtml(p.sku)}</div>` : ''}</td>
              <td><span class="badge badge-${ci.color}">${ci.icon} ${ci.label}</span></td>
              <td style="text-align:right">${p.used} ${escHtml(p.unit)}</td>
              <td style="text-align:right">${p.stock}</td>
              <td style="text-align:right">${p.turn == null ? dash : p.turn + '×'}</td>
              <td style="text-align:right">${p.margin == null ? dash : p.margin + '%'}</td>
              <td style="text-align:right">${p.lastUsed ? formatDate(p.lastUsed) : dash}</td>
            </tr>` }).join('')}</tbody>
          </table>
        </div>
        <p style="font-size:0.74rem;color:var(--text-muted);margin-top:8px">💡 หมุน/เดือน = จำนวนที่ใช้เฉลี่ยต่อเดือน ÷ คงเหลือ · นับจากอะไหล่ที่เลือกในใบงานซ่อม</p>`}
      </div>`

    container.querySelectorAll('.sort-btn').forEach(b => b.addEventListener('click', () => { sortBy = b.dataset.s; renderPage() }))
    container.querySelector('#export-btn')?.addEventListener('click', () => {
      exportToExcel(sorted.map(p => ({ 'อะไหล่': p.name, 'รหัส': p.sku, 'สถานะ': CLASS_INFO[p.cls].label, 'ใช้ 90 วัน': p.used, 'คงเหลือ': p.stock, 'ราคาทุน': p.cost || '', 'ราคาขาย': p.price || '', 'กำไร %': p.margin ?? '', 'หมุน/เดือน': p.turn ?? '', 'ใช้ล่าสุด': p.lastUsed ? formatDate(p.lastUsed) : '' })), 'Parts_Analytics.xlsx', 'Parts')
      showToast('📥 ส่งออกแล้ว', 'success')
    })
  }

  await loadData()
}
