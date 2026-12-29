import { seesCost } from '../../utils/costView.js'
import { hasCost } from '../../utils/saleCost.js'
import { formatCurrency, formatDate, todayBangkok } from '../../utils/format.js'
import { exportToExcel, exportMultiSheet } from '../../utils/importExport.js'
import { showToast } from '../../core/store.js'
import { listDocs, listAllDocs, listLive } from '../../core/db.js'
import { openModal } from '../../utils/modal.js'
import { stockAsOf, stockSheets, stockTodo } from '../../utils/stockAsOf.js'
import { companyScopeFilters } from '../../core/companyScope.js'
import { escHtml as __escA } from '../../utils/escape.js'
import { escHtml } from '../../utils/escape.js'
import { kpi } from '../../utils/kpiCard.js'
import { carOf } from '../../utils/carLabel.js'

const STATUS_MAP = {
  available: { label: 'พร้อมขาย', color: 'success' },
  reserved:  { label: 'จอง', color: 'warning' },
  transit:   { label: 'ระหว่างขนส่ง', color: 'accent' },
  hold:      { label: 'พักไว้ก่อน', color: 'secondary' },
}

function daysAgo(n) { const d = new Date(); d.setDate(d.getDate() - n); return d.toISOString().slice(0, 10) }

const DEMO_STOCK = [] // (2026-11-02) เอาข้อมูลสมมติออก — ไม่มีข้อมูลจริงให้โชว์ว่าง ไม่ใช่ตัวเลขปลอม

// (v1.0.2819) คันที่ยังไม่ใส่ทุนหรือราคา ไม่นับเป็นกำไร
const hasBoth = s => hasCost(s.cost, s.listPrice)
const marginOf = s => hasBoth(s) ? s.listPrice - s.cost : -Infinity
const sumMargin = rows => rows.filter(hasBoth).reduce((a, s) => a + s.listPrice - s.cost, 0)

export default async function StockValuationPage(container) {
  const myGen = container.__routerGen
  let brandFilter = 'all'
  let statusFilter = 'all'
  let branchFilter = 'all'
  let sortBy = 'daysInStock'
  let viewMode = 'table' // table | summary
  let stock = DEMO_STOCK
  let dataSource = 'demo'

  try {
    // เดิม orderBy('createdAt') — Firestore orderBy ตัดเอกสารที่ไม่มี field นี้ออกจากผลลัพธ์ไปเงียบๆทั้งหมด
    // (ไม่ error, ไม่ sort ไปท้ายแถว แต่หายไปเลย) รถจริงในระบบส่วนใหญ่ไม่มี createdAt (มีแต่ arrivedAt ซึ่งเป็น
    // field ที่ Stock.js ใช้จริงและเห็นรถจริงครบ) ทำให้หน้านี้เห็นรถจริง 0 คันเสมอ ต้องใช้ arrivedAt ให้ตรงกัน
    const vehicles = await listDocs('vehicles', companyScopeFilters(), 'arrivedAt', 'desc', 500).catch(() => [])
    if (container.__routerGen !== myGen) return
    // มูลค่าสต็อก = รถที่ยังอยู่จริง (ไม่นับคันที่ลบ ขายแล้ว หรือส่งมอบแล้ว)
    const live = vehicles.filter(v => !v.deleted && !['sold', 'delivered'].includes(v.status)).map(v => ({
      id: v.id, vin: v.vin || '', plate: v.plate || '',
      brand: v.brand || '', model: v.model || '', year: v.year || new Date().getFullYear(),
      color: v.color || '', cost: Number(v.cost || v.purchasePrice) || 0,
      listPrice: Number(v.price || v.listPrice || v.salePrice) || 0, // (v1.0.2819) ฟอร์มสต็อกเก็บเป็น price — เดิมหาชื่ออื่นแล้วใช้ทุนแทน กำไรจึงเป็น 0 เสมอ
      status: v.status || 'available', branch: v.branch || v.location || 'สำนักงานใหญ่',
      stockDate: (v.arrivedAt || v.stockDate || v.arrivedDate || v.createdAt?.toDate?.()?.toISOString() || new Date().toISOString()).slice(0, 10),
      mileage: v.mileage || 0, notes: v.notes || '', _live: true,
    })).filter(v => v.brand || v.model)
    // แสดงเฉพาะข้อมูลจริงเมื่อมีจริง — ห้ามเอาข้อมูลตัวอย่าง (DEMO_STOCK) มาปนกับตัวเลขจริง
    // DEMO_STOCK ใช้เป็น placeholder ก็ต่อเมื่อยังไม่มีรถในสต็อกจริงเลยเท่านั้น
    if (live.length) {
      stock = live
      dataSource = 'live'
    }
  } catch {}

  let branches = [...new Set(stock.map(s => s.branch))]

  // (v1.0.3257) รถระหว่างขนส่งยังไม่ถึงร้าน ไม่มีอายุสต็อก (เดิมนับเป็นรถค้าง 90+ วันด้วย)
  const ageOf = s => s.status === 'transit' ? null : getAge(s.stockDate)
  function getAge(stockDate) {
    return Math.round((Date.now() - new Date(stockDate)) / 86400000)
  }

  function filtered() {
    return stock.filter(s => {
      if (brandFilter !== 'all' && s.brand !== brandFilter) return false
      if (statusFilter !== 'all' && s.status !== statusFilter) return false
      if (branchFilter !== 'all' && s.branch !== branchFilter) return false
      return true
    }).sort((a, b) => {
      if (sortBy === 'daysInStock') return (ageOf(b) ?? -1) - (ageOf(a) ?? -1)
      if (sortBy === 'cost') return b.cost - a.cost
      if (sortBy === 'margin') return marginOf(b) - marginOf(a)
      return 0
    })
  }

  function renderPage() {
    if (!seesCost()) {
      container.innerHTML = '<div class="page-content fx-page"><div class="empty-state" style="padding:60px 20px"><div class="empty-icon">🔒</div><div class="empty-title">หน้านี้เป็นต้นทุนรถของร้าน</div><div class="empty-desc">ตำแหน่งของคุณดูรถและราคาขายได้ที่หน้าสต็อก</div><a href="/dms/stock" data-link class="btn btn-primary" style="margin-top:14px">🚙 ไปหน้าสต็อก</a></div></div>'
      return
    }
    const list = filtered()
    const totalCost = list.reduce((a, s) => a + s.cost, 0)
    const totalList = list.reduce((a, s) => a + s.listPrice, 0)
    const totalMargin = sumMargin(list)
    const avgAge = (ages => ages.length ? Math.round(ages.reduce((a, n) => a + n, 0) / ages.length) : 0)(list.map(ageOf).filter(n => n != null))
    const aged90 = list.filter(s => ageOf(s) >= 90).length

    // By brand summary
    const byBrand = {}
    stock.forEach(s => {
      if (!byBrand[s.brand]) byBrand[s.brand] = { count: 0, cost: 0, listPrice: 0, rows: [] }
      byBrand[s.brand].count++
      byBrand[s.brand].rows.push(s)
      byBrand[s.brand].cost += s.cost
      byBrand[s.brand].listPrice += s.listPrice
    })

    container.innerHTML = `
      <div class="page-content animate-slide fx-page">
        <section class="fx-hero fx-compact">
        <div class="page-header">
          <div>
            <div class="page-title">📦 มูลค่าสต็อก</div>
            <div class="page-subtitle">มูลค่าสินค้าคงคลัง — รถยนต์ในสต็อก${dataSource === 'live' ? ' <span style="color:var(--success);font-size:0.75rem">● ข้อมูลจริง</span>' : ' <span style="color:var(--warning);font-size:0.75rem">● ยังไม่มีรถในสต็อกจริง</span>'}</div>
          </div>
          <div class="page-actions">
            <div style="display:flex;gap:6px">
              <button class="btn btn-sm ${viewMode==='table'?'btn-primary':'btn-secondary'}" id="view-table">📋 ตาราง</button>
              <button class="btn btn-sm ${viewMode==='summary'?'btn-primary':'btn-secondary'}" id="view-sum">📊 สรุป</button>
            </div>
            <button class="btn btn-secondary" id="asof-btn">📅 ณ วันที่</button>
            <button class="btn btn-secondary" id="export-btn">📥 ส่งออก</button>
          </div>
        </div>
        </section>

        <!-- KPIs -->
        <div class="kpi-grid" style="grid-template-columns:repeat(5,1fr);margin-bottom:20px">
          ${kpi('🚗 คันทั้งหมด', list.length, 'primary')}
          ${kpi('💰 ทุนรวม', formatCurrency(totalCost), 'warning')}
          ${kpi('🏷 ราคาขายรวม', formatCurrency(totalList), 'success')}
          ${kpi('📈 Margin รวม', list.some(hasBoth) ? formatCurrency(totalMargin) : '-', 'success')}
          ${kpi('⏳ รถค้างสต็อก 90+วัน', aged90, aged90 > 0 ? 'danger' : 'secondary')}
        </div>

        <!-- Filters -->
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:14px;align-items:center">
          <select class="input" id="brand-filter" style="width:120px">
            <option value="all">แบรนด์ทั้งหมด</option>
            ${[...new Set(stock.map(s=>s.brand))].map(b => `<option value="${__escA(b)}" ${brandFilter===b?'selected':''}>${b}</option>`).join('')}
          </select>
          <select class="input" id="status-filter" style="width:130px">
            <option value="all">สถานะทั้งหมด</option>
            ${Object.entries(STATUS_MAP).map(([k,v]) => `<option value="${__escA(k)}" ${statusFilter===k?'selected':''}>${v.label}</option>`).join('')}
          </select>
          <select class="input" id="branch-filter" style="width:180px">
            <option value="all">ทุกสาขา</option>
            ${branches.map(b => `<option value="${escHtml(b)}" ${branchFilter===b?'selected':''}>${escHtml(b)}</option>`).join('')}
          </select>
          <select class="input" id="sort-by" style="width:160px">
            <option value="daysInStock" ${sortBy==='daysInStock'?'selected':''}>เรียงตามวันในสต็อก</option>
            <option value="cost" ${sortBy==='cost'?'selected':''}>เรียงตามต้นทุน</option>
            <option value="margin" ${sortBy==='margin'?'selected':''}>เรียงตาม Margin</option>
          </select>
          <div style="margin-left:auto;font-size:0.82rem;color:var(--text-muted)">${list.length} คัน</div>
        </div>

        ${viewMode === 'table' ? renderTable(list) : renderSummary(byBrand, list)}
      </div>
    `

    document.getElementById('brand-filter')?.addEventListener('change', e => { brandFilter = e.target.value; renderPage() })
    document.getElementById('status-filter')?.addEventListener('change', e => { statusFilter = e.target.value; renderPage() })
    document.getElementById('branch-filter')?.addEventListener('change', e => { branchFilter = e.target.value; renderPage() })
    document.getElementById('sort-by')?.addEventListener('change', e => { sortBy = e.target.value; renderPage() })
    document.getElementById('view-table')?.addEventListener('click', () => { viewMode = 'table'; renderPage() })
    document.getElementById('view-sum')?.addEventListener('click', () => { viewMode = 'summary'; renderPage() })
    document.getElementById('asof-btn')?.addEventListener('click', openAsOf)
    document.getElementById('export-btn')?.addEventListener('click', () => {
      exportToExcel(list.map(s => ({
        ID: s.id, แบรนด์: s.brand, รุ่น: s.model, Variant: s.variant, สี: s.color, VIN: s.vin,
        ต้นทุน: s.cost, ราคาขาย: s.listPrice, Margin: hasBoth(s) ? s.listPrice - s.cost : '', 'Margin%': s.cost > 0 && s.listPrice > 0 ? (((s.listPrice - s.cost) / s.cost) * 100).toFixed(1) + '%' : '-',
        วันที่รับ: s.stockDate, วันในสต็อก: ageOf(s) ?? '', สาขา: s.branch, สถานะ: STATUS_MAP[s.status]?.label
      })), 'stock_valuation')
    })
  }

  // (v1.0.3340) บัญชีรถคงเหลือ ณ สิ้นเดือน/สิ้นปี ให้นับจริงและส่งสำนักงานบัญชี
  async function openAsOf() {
    const f = companyScopeFilters()
    let src
    try {
      const [vehicles, bookings, used] = await Promise.all([listAllDocs('vehicles', f, 'arrivedAt', 'desc'), listAllDocs('bookings', f, 'createdAt', 'desc'), listLive('used_cars', [], 'date', 'desc', 2000)])
      src = { vehicles, bookings, used }
    } catch { showToast('อ่านข้อมูลไม่ครบ ลองใหม่อีกครั้ง', 'error'); return }
    if (container.__routerGen !== myGen) return
    const today = todayBangkok()
    let s = null
    const { el } = openModal({
      title: '📅 รถคงเหลือ ณ วันที่', size: 'sm', confirmText: '📥 ดาวน์โหลด Excel',
      body: `<div class="input-group"><label class="input-label" for="asof-date">นับถึงสิ้นวันที่</label><input class="input" type="date" id="asof-date" value="${today}" max="${today}"></div><div id="asof-out"></div>`,
      async onConfirm() { if (!s?.rows.length) { showToast('ไม่มีรถคงเหลือในวันนั้น', 'error'); return false }
        try { await exportMultiSheet(stockSheets(s), `รถคงเหลือ_${s.date}.xlsx`); showToast('📥 ดาวน์โหลดแล้ว', 'success') } catch { showToast('สร้างไฟล์ไม่สำเร็จ', 'error'); return false } },
    })
    const draw = () => {
      const d = el.querySelector('#asof-date').value
      s = d && d <= today ? stockAsOf(src, d) : null
      const todo = s ? stockTodo(s) : []
      el.querySelector('#asof-out').innerHTML = !s ? '<div style="color:var(--text-muted);font-size:0.85rem">เลือกวันที่ไม่เกินวันนี้</div>' : `
        <div style="display:flex;flex-wrap:wrap;gap:4px 16px;justify-content:space-between;align-items:baseline;margin:6px 0 10px"><b style="font-size:1.3rem">${s.rows.length} คัน</b><b style="font-size:1.1rem">${s.rows.length && s.noCost === s.rows.length ? "ยังไม่มีต้นทุน" : formatCurrency(s.total)}</b></div>
        <div style="font-size:0.82rem;color:var(--text-muted);line-height:1.7">${[s.back ? `รวม ${s.back} คันที่ส่งมอบหลังวันนั้น` : '', s.transit.length ? `รถระหว่างขนส่ง ${s.transit.length} คัน แยกไว้ ไม่รวมในยอด` : '', 'ในไฟล์มีช่องให้ติ๊กตอนเดินนับจริง'].filter(Boolean).join('<br>')}</div>
        ${todo.map(t => `<div style="font-size:0.82rem;color:var(--warning);padding-top:6px">⚠️ ${t}</div>`).join('')}`
    }
    el.querySelector('#asof-date').addEventListener('change', draw); draw()
  }

  function renderTable(list) {
    return `
      <div class="card" style="padding:0;overflow:hidden;overflow-x:auto">
        <div class="table-wrap"><table class="table">
          <thead>
            <tr>
              <th>ID</th><th>รถ</th><th>สี / VIN</th><th>สาขา</th>
              <th class="text-right">ต้นทุน</th><th class="text-right">ราคาขาย</th><th class="text-right">กำไร</th><th class="text-right">%</th>
              <th>วันในสต็อก</th><th>สถานะ</th>
            </tr>
          </thead>
          <tbody>
            ${list.map(s => {
              const margin = s.listPrice - s.cost
              const hasPrice = s.cost > 0 && s.listPrice > 0
              const marginPct = hasPrice ? (margin / s.cost * 100).toFixed(1) + '%' : '-'
              const age = ageOf(s)
              const st = STATUS_MAP[s.status] || STATUS_MAP.available
              const ageColor = age >= 90 ? 'var(--danger)' : age >= 60 ? 'var(--warning)' : 'var(--text-muted)'
              return `<tr>
                <td style="font-family:monospace;font-size:0.78rem">${escHtml(s.id)}</td>
                <td>
                  <div style="font-weight:700;font-size:0.85rem">${escHtml(carOf(s))}</div>
                  <div style="font-size:0.73rem;color:var(--text-muted)">${escHtml(s.variant)}</div>
                </td>
                <td>
                  <div style="font-size:0.82rem">${escHtml(s.color)}</div>
                  <div style="font-family:monospace;font-size:0.68rem;color:var(--text-muted)">${escHtml(s.vin)}</div>
                </td>
                <td style="font-size:0.8rem">${escHtml(s.branch)}</td>
                <td class="text-right" style="font-size:0.83rem">${s.cost > 0 ? formatCurrency(s.cost) : "-"}</td>
                <td class="text-right" style="font-size:0.83rem;font-weight:600">${s.listPrice > 0 ? formatCurrency(s.listPrice) : "-"}</td>
                <td class="text-right" style="font-size:0.83rem;color:var(--success);font-weight:600">${hasPrice ? formatCurrency(margin) : '-'}</td>
                <td class="text-right" style="font-size:0.83rem;color:var(--success)">${marginPct}</td>
                <td>
                  <div style="font-size:0.85rem;font-weight:700;color:${ageColor}">${age == null ? 'ยังไม่ถึงร้าน' : age + ' วัน'}</div>
                  <div style="font-size:0.68rem;color:var(--text-muted)">${formatDate(s.stockDate)}</div>
                </td>
                <td><span class="badge badge-${st.color}">${st.label}</span></td>
              </tr>`
            }).join('')}
            ${!list.length ? `<tr><td colspan="10" style="text-align:center;padding:32px;color:var(--text-muted)">ไม่พบข้อมูล</td></tr>` : ''}
          </tbody>
          <tfoot>
            <tr style="background:var(--surface-2)">
              <td colspan="4" style="font-weight:700;padding:10px 12px">รวม ${list.length} คัน</td>
              <td class="text-right" style="font-weight:700;padding:10px 12px">${formatCurrency(list.reduce((a,s)=>a+s.cost,0))}</td>
              <td class="text-right" style="font-weight:700;padding:10px 12px">${formatCurrency(list.reduce((a,s)=>a+s.listPrice,0))}</td>
              <td class="text-right" style="font-weight:700;padding:10px 12px;color:var(--success)">${formatCurrency(sumMargin(list))}</td>
              <td colspan="3"></td>
            </tr>
          </tfoot>
        </table></div>
      </div>
    `
  }

  function renderSummary(byBrand, list) {
    const maxCost = Math.max(...Object.values(byBrand).map(b => b.cost))
    // Age buckets
    const buckets = { '0-30 วัน': 0, '31-60 วัน': 0, '61-90 วัน': 0, '90+ วัน': 0 }
    list.forEach(s => {
      const age = ageOf(s)
      if (age == null) return
      if (age <= 30) buckets['0-30 วัน']++
      else if (age <= 60) buckets['31-60 วัน']++
      else if (age <= 90) buckets['61-90 วัน']++
      else buckets['90+ วัน']++
    })
    const maxBucket = Math.max(...Object.values(buckets))

    return `
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:16px">

        <!-- By Brand -->
        <div class="card" style="padding:16px">
          <div class="dash-h" style="font-weight:700;font-size:0.9rem;margin-bottom:14px"><span class="fx-chip fx-chip-sm">📊</span> มูลค่าสต็อกตามแบรนด์</div>
          ${Object.entries(byBrand).map(([brand, data]) => {
            const pct = maxCost > 0 ? Math.round(data.cost / maxCost * 100) : 0
            const margin = sumMargin(data.rows)
            return `<div style="margin-bottom:12px">
              <div style="display:flex;justify-content:space-between;margin-bottom:4px;font-size:0.83rem">
                <span style="font-weight:600">${escHtml(brand)} <span style="color:var(--text-muted);font-weight:400">(${data.count} คัน)</span></span>
                <span style="font-weight:700;color:var(--success)">${formatCurrency(data.cost)}</span>
              </div>
              <div style="height:6px;background:var(--surface-2);border-radius:3px;overflow:hidden">
                <div style="height:100%;width:${pct}%;background:var(--primary);border-radius:3px"></div>
              </div>
              <div style="display:flex;justify-content:space-between;margin-top:3px;font-size:0.7rem;color:var(--text-muted)">
                <span>ราคาขาย ${formatCurrency(data.listPrice)}</span>
                <span>Margin ${data.rows.some(hasBoth) ? formatCurrency(margin) : '-'}</span>
              </div>
            </div>`
          }).join('')}
        </div>

        <!-- Age Analysis -->
        <div>
          <div class="card" style="padding:16px;margin-bottom:16px">
            <div class="dash-h" style="font-weight:700;font-size:0.9rem;margin-bottom:14px"><span class="fx-chip fx-chip-sm">⏳</span> อายุสต็อก (Stock Age)</div>
            ${Object.entries(buckets).map(([label, count]) => {
              const pct = maxBucket ? Math.round(count / maxBucket * 100) : 0
              const isOld = label === '90+ วัน'
              return `<div style="margin-bottom:10px">
                <div style="display:flex;justify-content:space-between;font-size:0.82rem;margin-bottom:4px">
                  <span style="color:${isOld?'var(--danger)':''}">${label}</span>
                  <span style="font-weight:700;color:${isOld?'var(--danger)':'var(--text)'}">${count} คัน</span>
                </div>
                <div style="height:8px;background:var(--surface-2);border-radius:4px;overflow:hidden">
                  <div style="height:100%;width:${pct}%;background:${isOld?'var(--danger)':'var(--primary)'};border-radius:4px"></div>
                </div>
              </div>`
            }).join('')}
          </div>

          <!-- By Status -->
          <div class="card" style="padding:16px">
            <div class="dash-h" style="font-weight:700;font-size:0.9rem;margin-bottom:12px"><span class="fx-chip fx-chip-sm">📋</span> สถานะสต็อก</div>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
              ${Object.entries(STATUS_MAP).map(([k, v]) => {
                const cnt = stock.filter(s => s.status === k).length
                const val = stock.filter(s => s.status === k).reduce((a,s)=>a+s.cost,0)
                return `<div style="padding:10px;background:var(--surface-2);border-radius:var(--radius-sm);--tone:var(--${v.color})">
                  <div style="font-size:0.72rem;color:var(--text-muted)">${v.label}</div>
                  <div style="font-weight:800;font-size:1.1rem;color:var(--${v.color})">${cnt}</div>
                  <div style="font-size:0.72rem;color:var(--text-muted)">${formatCurrency(val)}</div>
                </div>`
              }).join('')}
            </div>
          </div>
        </div>
      </div>
    `
  }

  renderPage()
}

