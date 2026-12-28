import { mineRows } from '../../utils/sellerView.js'
import { monthChipValues, monthChipLabel } from '../../utils/monthChips.js'
import { monShort } from '../../utils/monthShort.js'
import { carOf } from '../../utils/carLabel.js'
import { listDocs, seedDemoData, getSalesData } from '../../core/db.js'
import { formatCurrency, formatDate, todayBangkok } from '../../utils/format.js'
import { exportToExcel } from '../../utils/importExport.js'
import { showToast } from '../../core/store.js'
import { escHtml } from '../../utils/escape.js'
import { hasCost, costedNote } from '../../utils/saleCost.js'

function calcMargin(s) {
  const gross = (s.salePrice || 0) - (s.cost || 0)
  const net = gross + (s.finance || 0) + (s.insurance || 0) + (s.accessory || 0) - (s.discount || 0)
  const pct = s.salePrice ? ((net / s.salePrice) * 100).toFixed(1) : '0'
  return { gross, net, pct }
}

export default async function MarginPage(container) {
  const myGen = container.__routerGen
  seedDemoData()

  let sales = []
  let filtered = []
  let monthFilter = 'all'

  async function loadData() {
    try { sales = await mineRows(getSalesData(), 'salesName') } catch {}
    applyFilter()
  }

  function applyFilter() {
    filtered = sales.filter(s => {
      if (monthFilter === 'all') return true
      return (s.date || '').startsWith(monthFilter)
    })
    updateSummary(); renderTable()
  }

  function updateSummary() {
    const totalSales = filtered.reduce((t, s) => t + (s.salePrice || 0), 0)
    const totalCost = filtered.reduce((t, s) => t + (s.cost || 0), 0)
    const costed = filtered.filter(s => hasCost(s.cost, s.salePrice))
    const totalNet = costed.reduce((t, s) => t + calcMargin(s).net, 0)
    const avgPct = costed.length ? (costed.reduce((t, s) => t + Number(calcMargin(s).pct), 0) / costed.length).toFixed(1) : '0'

    const fields = { 'sum-sales': totalSales, 'sum-cost': totalCost, 'sum-net': totalNet }
    Object.entries(fields).forEach(([id, v]) => { const el = document.getElementById(id); if (el) el.textContent = formatCurrency(v) })
    const netEl = document.getElementById('sum-net'); if (netEl && !costed.length) netEl.textContent = '-'
    const noteEl = document.getElementById('sum-note'); if (noteEl) { const t = costedNote(filtered); noteEl.innerHTML = t && `ℹ️ ${t} <button type="button" class="btn btn-xs btn-secondary" data-cost-fill>✏️ ใส่ต้นทุน</button>`; noteEl.hidden = !t }
    const pctEl = document.getElementById('sum-pct')
    if (pctEl && !costed.length) { pctEl.textContent = '-'; pctEl.style.color = '' } else if (pctEl) { pctEl.textContent = `${avgPct}%`; pctEl.style.color = Number(avgPct) >= 10 ? 'var(--success)' : 'var(--danger)' }
    const cntEl = document.getElementById('sum-count'); if (cntEl) cntEl.textContent = `${filtered.length} คัน`
  }

  function renderTable() {
    const wrap = document.getElementById('margin-table')
    if (!wrap) return

    if (!filtered.length) {
      wrap.innerHTML = !sales.length
        ? `<div class="empty-state" style="padding:48px"><div class="empty-icon">📊</div><div class="empty-title">ยังไม่มีใบจองจริงในระบบ</div><div class="empty-desc">กำไร/มาร์จิ้นคำนวณจากใบจองอัตโนมัติ</div></div>`
        : `<div class="empty-state" style="padding:48px"><div class="empty-icon">📊</div><div class="empty-title">ไม่มีข้อมูล</div></div>`
      return
    }

    wrap.innerHTML = `<div class="table-wrap">
      <table>
        <thead><tr>
          <th>วันที่</th><th>ลูกค้า</th><th>รถ</th><th>ราคาขาย</th><th>ต้นทุนรถ</th>
          <th>กำไรหยาบ</th><th>ไฟแนนซ์</th><th>ประกัน</th><th>อุปกรณ์</th><th>ส่วนลด</th>
          <th>กำไรสุทธิ</th><th>%</th><th>เซลส์</th>
        </tr></thead>
        <tbody>${filtered.map(s => {
          const m = calcMargin(s), ok = hasCost(s.cost, s.salePrice)
          return `
            <tr>
              <td style="font-size:0.78rem;color:var(--text-muted)">${formatDate(s.date)}</td>
              <td style="font-weight:600">${escHtml(s.custName)}</td>
              <td style="font-size:0.82rem">${escHtml(carOf(s))}</td>
              <td style="font-weight:600;color:var(--accent)">${formatCurrency(s.salePrice)}</td>
              <td style="color:var(--text-2)">${Number(s.cost) > 0 ? formatCurrency(s.cost) : '-'}</td>
              <td style="color:${!ok ? 'var(--text-muted)' : m.gross >= 0 ? 'var(--success)' : 'var(--danger)'};font-weight:600">${ok ? formatCurrency(m.gross) : '-'}</td>
              <td style="color:var(--accent)">${formatCurrency(s.finance)}</td>
              <td style="color:var(--accent)">${formatCurrency(s.insurance)}</td>
              <td style="color:var(--accent)">${formatCurrency(s.accessory)}</td>
              <td style="color:var(--danger)">-${formatCurrency(s.discount)}</td>
              <td style="font-weight:700;font-size:1rem;color:${!ok ? 'var(--text-muted)' : m.net >= 0 ? 'var(--success)' : 'var(--danger)'}">${ok ? formatCurrency(m.net) : '-'}</td>
              <td style="font-weight:700;color:${!ok ? 'var(--text-muted)' : Number(m.pct) >= 10 ? 'var(--success)' : 'var(--warning)'}">${ok ? m.pct + '%' : '-'}</td>
              <td style="font-size:0.8rem;color:var(--text-muted)">${s.salesName ? escHtml(s.salesName) : '-'}</td>
            </tr>`
        }).join('')}</tbody>
      </table>
    </div>`
  }

  // Get unique months
  function getMonths() {
    const months = [...new Set(sales.map(s => (s.date||'').slice(0,7)).filter(Boolean))].sort().reverse()
    return months
  }

  container.innerHTML = `
    <div class="page-content animate-slide fx-page">
      <section class="fx-hero fx-compact">
      <div class="page-header">
        <div>
          <div class="page-title">📊 Margin per Car</div>
          <div style="display:flex;gap:10px;align-items:center">
            <span class="page-subtitle">กำไรต่อคัน วิเคราะห์ยอดขาย</span>
          </div>
        </div>
        <div class="page-actions">
          <button class="btn btn-secondary btn-sm" id="margin-export">📥 ส่งออก</button>
        </div>
      </div>
      </section>

      <div id="sum-note" hidden style="font-size:0.78rem;color:var(--text-muted);margin-bottom:10px"></div>
      <!-- Summary Cards -->
      <div class="grid-4 mb-6">
        <div class="card" style="padding:16px 18px;--tone:var(--primary)">
          <div style="font-size:0.78rem;color:var(--text-muted);margin-bottom:4px">ใบจองที่แสดง (รวมที่ยังไม่ส่งมอบ)</div>
          <div class="kpi-num" style="font-size:1.6rem;font-weight:800;color:var(--primary)" id="sum-count">-</div>
        </div>
        <div class="card" style="padding:16px 18px;--tone:var(--accent)">
          <div style="font-size:0.78rem;color:var(--text-muted);margin-bottom:4px">ยอดขายรวม</div>
          <div class="kpi-num" style="font-size:1.1rem;font-weight:800;color:var(--accent)" id="sum-sales">-</div>
        </div>
        <div class="card" style="padding:16px 18px;--tone:var(--success)">
          <div style="font-size:0.78rem;color:var(--text-muted);margin-bottom:4px">กำไรสุทธิรวม</div>
          <div class="kpi-num" style="font-size:1.1rem;font-weight:800;color:var(--success)" id="sum-net">-</div>
        </div>
        <div class="card" style="padding:16px 18px;--tone:var(--warning)">
          <div style="font-size:0.78rem;color:var(--text-muted);margin-bottom:4px">Margin เฉลี่ย</div>
          <div class="kpi-num" style="font-size:1.6rem;font-weight:800" id="sum-pct">-</div>
        </div>
      </div>

      <!-- Filter -->
      <div class="card mb-4" style="padding:12px 16px">
        <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
          <span style="font-size:0.85rem;color:var(--text-muted)">เดือน:</span>
          <button class="btn btn-sm mf-btn btn-primary" data-mf="all">ทั้งหมด</button>
          <div id="month-btns" style="display:flex;gap:6px;flex-wrap:wrap"></div>
        </div>
      </div>

      <div id="margin-table">
        ${[...Array(4)].map(() => `<div class="skeleton" style="height:44px;border-radius:6px;margin-bottom:8px"></div>`).join('')}
      </div>
    </div>
  `

  document.getElementById('margin-export').addEventListener('click', () => {
    exportToExcel(filtered.map(s => {
      const m = hasCost(s.cost, s.salePrice) ? calcMargin(s) : null
      return { วันที่:s.date, ลูกค้า:s.custName, รถ:carOf(s), ราคาขาย:s.salePrice, ต้นทุน:s.cost, กำไรหยาบ:m ? m.gross : '', Finance:s.finance, ประกัน:s.insurance, อุปกรณ์:s.accessory, ส่วนลด:s.discount, กำไรสุทธิ:m ? m.net : '', Margin:m ? m.pct+'%' : '', เซลส์:s.salesName }
    }), `margin-${todayBangkok()}.xlsx`, 'Margin')
    showToast('Export แล้ว', 'success')
  })
  document.querySelector('.mf-btn').addEventListener('click', () => { monthFilter = 'all'; refreshMonthBtns(); applyFilter() })

  function refreshMonthBtns() {
    const wrap = document.getElementById('month-btns')
    if (!wrap) return
    const months = monthChipValues(getMonths(), monthFilter)
    wrap.innerHTML = months.map(m => `<button class="btn btn-sm mf-btn ${m === monthFilter ? 'btn-primary' : 'btn-secondary'}" data-mf="${m}" title="${m}">${monthChipLabel(m)}</button>`).join('')
    document.getElementById('month-btns').querySelectorAll('.mf-btn').forEach(btn => btn.addEventListener('click', () => {
      monthFilter = btn.dataset.mf; refreshMonthBtns(); applyFilter()
    }))
    document.querySelector('[data-mf="all"]').className = `btn btn-sm mf-btn ${monthFilter === 'all' ? 'btn-primary' : 'btn-secondary'}`
  }

  if (container.__routerGen === myGen) {
    await loadData()
    refreshMonthBtns()
    // (v1.0.3281) มาจาก LAMI "คันไหนยังไม่ใส่ต้นทุน"
    if (new URLSearchParams(location.search).get('costs') === '1') { window.history.replaceState(window.history.state, '', location.pathname); document.querySelector('[data-cost-fill]')?.click() }
  }
}
