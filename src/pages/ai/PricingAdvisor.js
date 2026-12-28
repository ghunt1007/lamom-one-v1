/**
 * AI Pricing Advisor — ที่ปรึกษาราคา AI
 * Route: /ai/pricing
 */
import { formatCurrency, todayBangkok } from '../../utils/format.js'
import { priceChange } from '../../utils/priceLog.js'
import { myName } from '../../utils/myName.js'
import { openModal } from '../../utils/modal.js'
import { showToast } from '../../core/store.js'
import { listDocs, createDoc, updateDocData, getSalesData } from '../../core/db.js'
import { escHtml as __escA } from '../../utils/escape.js'
import { agingRows, inStockByModel } from '../../utils/stockAnalysis.js'
import { getVehicles } from '../../data/vehicleDatabase.js'
import { shopModels } from '../../utils/shopModels.js'
import { discountWatch } from '../../utils/discountWatch.js'
import { pace, priceKey, priceSignals, readyCars } from '../../utils/priceSignals.js'

import { companyScopeFilters } from '../../core/companyScope.js'

// (v1.0.3279) เดิมหน้านี้คิด "ราคา AI" เองจากการคูณ 0.94 หรือบวก 5,000 แล้วมีปุ่มเขียนทับราคาโปรทุกรุ่นในทีเดียว
// ตอนนี้วางข้อเท็จจริงของแต่ละรุ่นให้ดู แล้วให้คนตั้งราคาเอง — ราคารุ่นและราคาคู่แข่งอยู่ใน vehicle_models (ชุดเดียวกับหน้า Price List)
function matchSales(sales, m) {
  const mb = (m.brand || '').toLowerCase().trim()
  const mm = (m.model || '').toLowerCase().trim()
  return sales.filter(s => {
    const sb = (s.brand || '').toLowerCase()
    const sm = ((s.model || '') + ' ' + (s.brand || '')).toLowerCase()
    return (!mb || sb.includes(mb)) && (!mm || sm.includes(mm))
  })
}

export default async function PricingAdvisorPage(container) {
  const myGen = container.__routerGen
  let models = []
  let loading = true, fromCatalog = false

  async function loadData() {
    loading = true
    const f = companyScopeFilters()
    const [vModels, sales, vehicles, bookings] = await Promise.all([
      listDocs('vehicle_models', [], 'basePrice', 'asc', 1000).catch(() => []), getSalesData().catch(() => []),
      // (v1.0.1351) สต็อกนับจากรถจริงใน 'vehicles' ต่อรุ่น
      listDocs('vehicles', f, 'arrivedAt', 'desc', 1000).catch(() => null), listDocs('bookings', f, 'createdAt', 'desc', 2000).catch(() => []),
    ])
    if (container.__routerGen !== myGen) return
    const today = todayBangkok(), ready = readyCars(vehicles || []), cars = agingRows(ready, today), stockBy = inStockByModel(ready)
    const disc = new Map((discountWatch(bookings, today)?.models || []).map(d => [d.key, d]))
    // ยังไม่มีรุ่นใน Price List = ใช้รุ่นที่ร้านขายจากฐานข้อมูลรถ (ดูได้ แต่ยังตั้งราคาไม่ได้)
    const live = vModels.filter(m => !m.deleted), cat = getVehicles()
    fromCatalog = !live.length
    const base = live.length ? live : shopModels(cat).filter((s, i, a) => a.findIndex(x => priceKey(x) === priceKey(s) && x.brand === s.brand) === i).map(s => ({ brand: s.brand, model: s.model, basePrice: Math.min(...cat.filter(v => v.brand === s.brand && String(v.model) === s.model && Number(v.price) > 0).map(v => Number(v.price))) }))
    models = base.map(m => {
      const k = priceKey(m), withCost = matchSales(sales, m).filter(s => s.delivered !== false && s.salePrice > 0 && s.cost > 0)
      const stock = stockBy.get(k) || 0, price = m.promotionPrice || m.basePrice
      const x = { stock, price, rival: Number(m.competitorPrice) || 0, disc: disc.get(k) || null, oldest: Math.max(0, ...cars.filter(c => c.key === k).map(c => c.days)), ...pace(m, bookings, stock, today) }
      return { ...m, ...x, noStock: !vehicles, signals: vehicles ? priceSignals(x) : [],
        marginPct: withCost.length ? Math.round(withCost.reduce((a, s) => a + (s.salePrice - s.cost) / s.salePrice * 100, 0) / withCost.length) : null }
    }).sort((a, b) => b.signals.filter(s => s.tone === 'warning').length - a.signals.filter(s => s.tone === 'warning').length || b.stock - a.stock)
    loading = false
    if (container.__routerGen === myGen) renderPage()
  }

  function renderPage() {
    if (loading) {
      container.innerHTML = `<div class="page-content"><div class="empty-state"><div class="empty-icon">⏳</div><div class="empty-title">กำลังโหลด...</div></div></div>`
      return
    }
    container.innerHTML = `
      <div class="page-content animate-slide fx-page">
        <section class="fx-hero fx-compact">
        <div class="page-header">
          <div>
            <div class="page-title">💲 ดูก่อนปรับราคา</div>
            <div class="page-subtitle">ยอดจอง สต็อก ส่วนลดที่ให้จริง และราคาคู่แข่งของแต่ละรุ่น</div>
          </div>
        </div>
        </section>

        ${!models.length ? `<div class="empty-state"><div class="empty-icon">🚗</div><div class="empty-title">ยังไม่มีรุ่นรถใน Price List</div><div class="empty-desc">เพิ่มรุ่นรถได้ที่หน้า Price List ก่อน</div></div>` : `
        <!-- Model pricing cards -->
        ${fromCatalog ? '<div style="font-size:0.8rem;color:var(--text-muted);margin-bottom:10px">ราคาจากฐานข้อมูลรถ อยากตั้งราคาโปรหรือกรอกราคาคู่แข่ง ให้เพิ่มรุ่นที่หน้า <a href="/dms/pricelist" data-link>Price List</a> ก่อน</div>' : ''}
        <div style="display:flex;flex-direction:column;gap:12px">
          ${models.map(m => {
            const promo = m.promotionPrice && m.promotionPrice !== m.basePrice
            return `<div class="card" style="padding:14px">
              <div style="display:flex;justify-content:space-between;align-items:start;gap:10px;margin-bottom:10px">
                <div style="min-width:0">
                  <div style="font-weight:700;font-size:0.93rem">${__escA(m.brand || '')} ${__escA(m.model || '')}</div>
                  <div style="font-size:0.74rem;color:var(--text-muted)">${m.noStock ? 'อ่านสต็อกไม่ได้ตอนนี้' : `📦 พร้อมขาย ${m.stock} คัน`} · จอง 90 วัน ${m.booked} คัน</div>
                </div>
                ${m.id ? `<button class="btn btn-sm btn-secondary adj-btn" data-id="${m.id}" style="flex-shrink:0">✏️ ตั้งราคา</button>` : ''}
              </div>
              <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(110px,1fr));gap:10px">
                ${priceBox(fromCatalog ? 'ราคาเริ่มต้น' : 'ราคาปกติ', m.basePrice)}
                ${priceBox('ราคาโปร', promo ? m.promotionPrice : 'ไม่มี', promo ? 'danger' : '')}
                ${priceBox('คู่แข่ง', m.rival || 'ยังไม่ได้กรอก')}
                ${priceBox('กำไรขั้นต้นจริง', m.marginPct != null ? m.marginPct + '%' : 'ยังไม่มีต้นทุน')}
              </div>
              ${m.signals.length ? `<div style="display:grid;gap:5px;margin-top:10px;font-size:0.8rem">${m.signals.map(s => `<div style="display:flex;flex-wrap:nowrap;gap:8px;align-items:baseline"><span style="width:7px;height:7px;border-radius:50%;flex-shrink:0;background:var(--${s.tone === 'secondary' ? 'text-muted' : s.tone})"></span><span>${s.text}</span></div>`).join('')}</div>` : ''}
            </div>`
          }).join('')}
        </div>
        `}
      </div>
    `

    container.querySelectorAll('.adj-btn').forEach(b => b.addEventListener('click', () => {
      const m = models.find(x => x.id === b.dataset.id); if (m) openAdjustModal(m)
    }))
  }

  function openAdjustModal(m) {
    openModal({
      title: `⚙️ ปรับราคา ${m.brand} ${m.model}`,
      size: 'sm',
      body: `<div style="display:grid;gap:12px">
        ${row('ราคาปกติ', formatCurrency(m.basePrice))}
        ${m.signals.map(x => row('•', x.text)).join('')}
        <div class="input-group"><label class="input-label">ราคาคู่แข่ง (บาท) — กรอกเองจากที่สำรวจ</label><input class="input" id="adj-comp" type="number" value="${__escA(m.competitorPrice || '')}"></div>
        <div class="input-group"><label class="input-label">ราคาโปร (บาท) เว้นว่าง = ใช้ราคาปกติ</label><input class="input" id="adj-price" type="number" value="${__escA(m.promotionPrice || '')}"></div>
      </div>`,
      async onConfirm() {
        const compVal = +document.getElementById('adj-comp')?.value || 0
        const priceVal = +document.getElementById('adj-price')?.value || 0
        try {
          await updateDocData('vehicle_models', m.id, {
            competitorPrice: compVal > 0 ? compVal : null,
            promotionPrice: priceVal > 0 && priceVal !== m.basePrice ? priceVal : null,
          })
          const log = priceChange(m, { ...m, promotionPrice: priceVal !== m.basePrice ? priceVal : 0 }, { by: myName(), today: todayBangkok() }); if (log) await createDoc('price_history', log).catch(() => {})
          showToast(`✅ ปรับราคา ${m.brand} ${m.model} แล้ว`, 'success')
          await loadData()
        } catch { showToast('บันทึกไม่สำเร็จ', 'error'); return false }
      }
    })
  }

  await loadData()
}

function priceBox(label, val, color = '') {
  return `<div style="background:var(--surface-2);border-radius:var(--radius-sm);padding:8px;text-align:center">
    <div style="font-size:0.65rem;color:var(--text-muted);margin-bottom:2px">${label}</div>
    <div style="font-size:0.83rem;font-weight:700${color ? `;color:var(--${color})` : ''}">${typeof val === 'number' ? formatCurrency(val) : val}</div>
  </div>`
}
function row(l, v) { return `<div style="display:flex;justify-content:space-between;font-size:0.8rem;padding:4px 0;border-bottom:1px solid var(--border)"><span style="color:var(--text-muted)">${l}</span><span>${v}</span></div>` }
