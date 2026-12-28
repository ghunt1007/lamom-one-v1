/**
 * Profit Analysis — วิเคราะห์กำไรเชิงลึก
 * Route: /analytics/profit
 */
import { formatCurrency, todayBangkok } from '../../utils/format.js'
import { getSalesData } from '../../core/db.js'
import { knownGross, costEstimateNote } from '../../utils/saleCost.js'
import { escHtml } from '../../utils/escape.js'
import { kpi } from '../../utils/kpiCard.js'

const TH_M = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.']

export default async function ProfitAnalysisPage(container) {
  const myGen = container.__routerGen
  let months = [], products = [], total = { units: 0, revenue: 0, cost: null, gross: null, pct: null }
  // ปีปัจจุบันเท่านั้น — เดิมรวมทุกปีเข้าเดือนเดียวกัน (ม.ค. ปีนี้ + ม.ค. ปีก่อน) และหัวข้อเขียนตายตัว "ครึ่งปีแรก 2568"
  // (v1.0.2461) ปีตามเวลาไทย · ต้นปียังไม่มียอด → ดูปีที่แล้วแทนหน้าว่าง
  let year = Number(todayBangkok().slice(0, 4)) || new Date().getFullYear()
  let lastYearView = false
  let costNote = ''

  try {
    const all = (await getSalesData()).filter(s => s.delivered) // (v1.0.3250) กำไรนับเฉพาะคันที่ขายแล้ว
    if (!all.some(s => String(s.date || '').startsWith(String(year))) && all.some(s => String(s.date || '').startsWith(String(year - 1)))) { year -= 1; lastYearView = true }
    const sales = all.filter(s => String(s.date || '').startsWith(String(year)))
    if (container.__routerGen !== myGen) return
    costNote = costEstimateNote(sales)
    // (v1.0.3282) กำไรนับเฉพาะคันที่รู้ต้นทุน ให้ตรงกับหน้ากำไรอื่น · เอา "กำไรสุทธิ" ออก เพราะหน้านี้ไม่ได้อ่านค่าใช้จ่ายร้าน (เดิมค่าใช้จ่ายเป็น 0 เสมอ กำไรสุทธิจึงเท่ากับกำไรขั้นต้น)
    const sum = rows => ({ units: rows.length, revenue: rows.reduce((a, x) => a + (x.salePrice || 0), 0), ...knownGross(rows) })
    const groupBy = key => { const m = new Map(); for (const x of sales) { const k = key(x); if (k) m.set(k, [...(m.get(k) || []), x]) } return [...m] }
    total = sum(sales)
    months = groupBy(x => String(x.date || '').slice(5, 7)).sort((a, b) => a[0].localeCompare(b[0])).map(([k, rows]) => ({ month: TH_M[Number(k) - 1] || k, ...sum(rows) }))
    products = groupBy(x => `${x.brand || '-'}|${String(x.model || '-').trim()}`).map(([, rows]) => ({ name: String(rows[0].model || '-').trim(), brand: rows[0].brand || '-', ...sum(rows) })).sort((a, b) => b.revenue - a.revenue)
  } catch {}

  function renderPage() {
    const maxRevenue = Math.max(1, ...months.map(m => m.revenue))
    const money = v => v == null ? '<span style="color:var(--text-muted)">ยังไม่มีต้นทุน</span>' : formatCurrency(v)
    const pct = v => v == null ? '—' : v + '%'
    const tone = v => v == null ? 'text-muted' : v < 0 ? 'danger' : 'success'

    container.innerHTML = `
      <div class="page-content animate-slide fx-page">
        <section class="fx-hero fx-compact">
        <div class="page-header">
          <div>
            <div class="page-title">📈 วิเคราะห์กำไร</div>
            <div class="page-subtitle">วิเคราะห์กำไร-ขาดทุน ปี ${year + 543}${lastYearView ? ' (ปีนี้ยังไม่มียอด)' : ''}
              ${months.length ? '<span style="font-size:0.72rem;color:var(--success);margin-left:8px">● ข้อมูลจริงจากใบจอง</span>' : '<span style="font-size:0.72rem;color:var(--text-muted);margin-left:8px">ยังไม่มีข้อมูล</span>'}
            </div>
          </div>
        </div>
        </section>

        <div class="kpi-grid" style="grid-template-columns:repeat(4,1fr);margin-bottom:16px">
          ${kpi('🚗 ขายแล้ว', total.units + ' คัน', 'primary')}
          ${kpi('💰 ยอดขายรถ', formatCurrency(total.revenue), 'primary')}
          ${kpi('📊 กำไรขั้นต้น', money(total.gross), tone(total.gross))}
          ${kpi('📈 กำไรต่อยอดขาย', pct(total.pct), tone(total.pct))}
        </div>
        <div class="card" style="padding:12px 16px;margin-bottom:14px;display:flex;gap:10px;align-items:center;justify-content:space-between;flex-wrap:wrap">
          <div style="font-size:0.8rem;color:var(--text-muted)">หน้านี้คือกำไรก่อนหักค่าใช้จ่ายร้าน เงินเดือน ค่าเช่า และภาษี${costNote}</div>
          <a class="btn btn-sm btn-secondary" href="/finance/pl" data-link>ดูกำไรสุทธิที่หน้างบกำไรขาดทุน</a>
        </div>

        <!-- Monthly chart -->
        <div class="card" style="padding:16px;margin-bottom:14px">
          <div style="font-size:0.8rem;font-weight:700;margin-bottom:12px;color:var(--text-muted)">📊 รายได้รายเดือน (ล้านบาท)</div>
          <div style="display:flex;gap:4px;align-items:flex-end;min-height:165px">
            ${months.map(m => {
              const revenueH = Math.round(m.revenue / maxRevenue * 120)
              const grossH = Math.max(0, Math.round((m.gross || 0) / maxRevenue * 120))
              return `<div style="flex:1;display:flex;flex-direction:column;align-items:center;gap:3px">
                <div style="font-size:0.65rem;color:var(--text-muted)">${m.revenue ? (m.revenue/1000000).toFixed(1) + ' ล.' : ''}</div>
                <div style="width:100%;display:flex;flex-direction:column;justify-content:flex-end;height:${revenueH}px;position:relative">
                  <div style="position:absolute;bottom:0;width:100%;background:var(--primary);opacity:0.3;height:${revenueH}px;border-radius:2px 2px 0 0"></div>
                  <div style="position:absolute;bottom:0;width:100%;background:var(--success);height:${grossH}px;border-radius:2px 2px 0 0"></div>
                </div>
                <div style="font-size:0.65rem;color:var(--text-muted)">${m.month}</div>
                <div style="font-size:0.6rem;color:var(--${tone(m.pct)})">${pct(m.pct)}</div>
              </div>`
            }).join('')}
          </div>
          <div style="display:flex;gap:16px;margin-top:8px;font-size:0.72rem">
            <span><span style="display:inline-block;width:10px;height:10px;background:var(--primary);opacity:0.3;border-radius:2px"></span> รายได้</span>
            <span><span style="display:inline-block;width:10px;height:10px;background:var(--success);border-radius:2px"></span> กำไรขั้นต้น</span>
          </div>
        </div>

        <!-- Product profitability -->
        <div class="card" style="overflow-x:auto">
          <div style="padding:12px 14px;border-bottom:1px solid var(--border);font-size:0.8rem;font-weight:700;color:var(--text-muted)">🏆 กำไรแยกตามรุ่น</div>
          <table style="width:100%;border-collapse:collapse">
            <thead>
              <tr style="border-bottom:1px solid var(--border);font-size:0.75rem;color:var(--text-muted)">
                <th style="padding:10px 14px;text-align:left">รุ่น</th>
                <th style="padding:10px 14px;text-align:right">ยอดขาย</th>
                <th style="padding:10px 14px;text-align:right">ต้นทุน</th>
                <th style="padding:10px 14px;text-align:right">กำไรขั้นต้น</th>
                <th style="padding:10px 14px;text-align:right">%</th>
                <th style="padding:10px 14px;text-align:center">เทียบกัน</th>
              </tr>
            </thead>
            <tbody>
              ${products.map(p => `<tr style="border-bottom:1px solid var(--border)">
                  <td style="padding:10px 14px">
                    <div style="font-weight:600;font-size:0.85rem">${escHtml(p.name)}</div>
                    <div style="font-size:0.72rem;color:var(--text-muted)">${escHtml(p.brand)} · ${p.units} คัน</div>
                  </td>
                  <td style="padding:10px 14px;text-align:right;font-size:0.83rem">${formatCurrency(p.revenue)}</td>
                  <td style="padding:10px 14px;text-align:right;font-size:0.83rem">${p.cost == null ? '—' : formatCurrency(p.cost)}</td>
                  <td style="padding:10px 14px;text-align:right;font-size:0.83rem;font-weight:700;color:var(--${tone(p.gross)})">${money(p.gross)}</td>
                  <td style="padding:10px 14px;text-align:right;font-weight:800;color:var(--${tone(p.pct)})">${pct(p.pct)}</td>
                  <td style="padding:10px 14px">
                    <div style="background:var(--surface-2);border-radius:3px;height:8px;min-width:80px">
                      <div style="width:${Math.round(Math.max(0, p.gross || 0) / Math.max(1, ...products.map(x => x.gross || 0)) * 100)}%;background:var(--success);height:8px;border-radius:3px"></div>
                    </div>
                  </td>
                </tr>`).join('') || '<tr><td colspan="6" style="padding:20px;text-align:center;color:var(--text-muted);font-size:0.8rem">ยังไม่มีรถที่ขายแล้วในปีนี้</td></tr>'}
            </tbody>
          </table>
        </div>
      </div>
    `
  }

  renderPage()
}
