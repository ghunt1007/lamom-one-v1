/**
 * ประวัติราคารถ
 * Route: /dms/price-history
 * (v1.0.3288) จดเองทุกครั้งที่แก้ราคาในตารางราคา ไม่ต้องพิมพ์ซ้ำ
 */
import { listLive } from '../../core/db.js'
import { navigate } from '../../core/router.js'
import { escHtml } from '../../utils/escape.js'
import { formatCurrency, formatDate } from '../../utils/format.js'
import { exportToExcel } from '../../utils/importExport.js'
import { kpi } from '../../utils/kpiCard.js'
import { getVehicles } from '../../data/vehicleDatabase.js'
import { priceChange } from '../../utils/priceLog.js'
import { carLabel } from '../../utils/carLabel.js'

export default async function PriceHistoryPage(container) {
  const myGen = container.__routerGen
  let rows = [], model = 'all'

  function render() {
    const models = [...new Set(rows.map(h => h.model).filter(Boolean))].sort(), list = model === 'all' ? rows : rows.filter(h => h.model === model)
    const tone = h => !h.change ? 'text-muted' : h.change < 0 ? 'success' : 'danger'
    container.innerHTML = `
      <div class="page-content animate-slide fx-page">
        <section class="fx-hero fx-compact"><div class="page-header">
          <div><div class="page-title">📈 ประวัติราคารถ</div><div class="page-subtitle">จดเองทุกครั้งที่แก้ราคาในตารางราคา</div></div>
          <div class="page-actions">${rows.length ? '<button class="btn btn-secondary" id="ph-xls">📥 ส่งออก</button>' : ''}<button class="btn btn-primary" id="ph-go">💰 ตารางราคา</button></div>
        </div></section>
        <div class="kpi-grid" style="grid-template-columns:repeat(auto-fit,minmax(130px,1fr));margin-bottom:14px">
          ${kpi('ปรับราคา', `${list.filter(h => h.change).length} ครั้ง`, 'primary')}${kpi('ลดราคา', `${list.filter(h => h.change < 0).length} ครั้ง`, 'success')}${model !== 'all' && list.length ? kpi('ราคาล่าสุด', formatCurrency(list[0].newPrice), 'primary') : ''}
        </div>
        ${models.length > 1 ? `<select class="input" id="ph-model" aria-label="รุ่นรถ" style="max-width:320px;margin-bottom:14px"><option value="all">ทุกรุ่น</option>${models.map(m => `<option value="${escHtml(m)}" ${model === m ? 'selected' : ''}>${escHtml(m)}</option>`).join('')}</select>` : ''}
        ${list.length ? `<div class="card" style="padding:4px 14px">${list.map(h => `<div style="display:flex;gap:12px;align-items:center;padding:10px 0;border-bottom:1px solid var(--border)">
          <div style="flex:1;min-width:0"><b style="overflow-wrap:anywhere">${escHtml(h.model)}</b><div style="font-size:0.78rem;color:var(--text-muted);overflow-wrap:anywhere">${[formatDate(h.date), h.reason, h.by].filter(Boolean).map(escHtml).join(' · ')}</div></div>
          <div style="flex:none;text-align:right"><b>${formatCurrency(h.newPrice)}</b><div style="font-size:0.78rem;color:var(--${tone(h)})">${h.change ? `${h.change < 0 ? 'ลด' : 'ขึ้น'} ${formatCurrency(Math.abs(h.change))}` : 'ราคาเริ่มต้น'}</div></div></div>`).join('')}</div>`
        : '<div class="empty-state"><div class="empty-icon">📈</div><div class="empty-title">ยังไม่มีการปรับราคา</div><div class="empty-desc">แก้ราคาในตารางราคาแล้วจะขึ้นที่นี่เอง</div></div>'}
      </div>`
    container.querySelector('#ph-go').addEventListener('click', () => navigate('/dms/pricelist'))
    container.querySelector('#ph-model')?.addEventListener('change', e => { model = e.target.value; render() })
    container.querySelector('#ph-xls')?.addEventListener('click', () => exportToExcel(list.map(h => ({ รุ่นรถ: h.model, วันที่: formatDate(h.date), ราคาเดิม: h.oldPrice, ราคาใหม่: h.newPrice, เปลี่ยนแปลง: h.change, เหตุผล: h.reason, ผู้แก้: h.by })), 'price_history'))
  }

  rows = await listLive('price_history', [], 'date', 'desc', 500).catch(() => [])
  // (v1.0.3339) ราคาที่ตั้งล่วงหน้าซึ่งเริ่มใช้แล้ว ยังไม่มีคนมาแก้ต่อ = ยังไม่ถูกจด
  const auto = getVehicles().filter(v => v.wasPrice && v.wasPrice !== v.price).map(v => priceChange({ basePrice: v.wasPrice }, { id: v.id, brand: v.brand, model: carLabel(v.brand, v.model, v.variant), basePrice: v.price }, { by: v._verifiedBy || '', today: v.changedOn, reason: 'ตั้งราคาไว้ล่วงหน้า' })).filter(Boolean)
  rows = [...auto, ...rows].sort((a, b) => String(b.date).localeCompare(String(a.date)))
  if (container.__routerGen === myGen) render()
}
