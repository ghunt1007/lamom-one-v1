/**
 * ตารางราคารถ — /dms/pricelist
 * (v1.0.3319) อ่านและแก้ที่ฐานข้อมูลรุ่นรถชุดเดียวกับใบเสนอราคา · รวมหน้า "ดูก่อนปรับราคา" มาไว้ที่นี่
 */
import { formatCurrency, formatDate, todayBangkok } from '../../utils/format.js'
import { openModal } from '../../utils/modal.js'
import { showToast } from '../../core/store.js'
import { listDocs, listLive, updateDocData } from '../../core/db.js'
import { companyScopeFilters } from '../../core/companyScope.js'
import { navigate } from '../../core/router.js'
import { escHtml } from '../../utils/escape.js'
import { kpi } from '../../utils/kpiCard.js'
import { carLabel } from '../../utils/carLabel.js'
import { exportToExcel } from '../../utils/importExport.js'
import { getVehicles } from '../../data/vehicleDatabase.js'
import { priceBook, oldPrices, carsOfVariant } from '../../utils/priceBook.js'
import { priceNext, risingQuotes } from '../../utils/priceNext.js'
import { saveCarPrice } from '../../utils/carPriceSave.js'

export default async function PriceListPage(container) {
  const myGen = container.__routerGen, today = todayBangkok()
  let vehicles = null, bookings = [], programs = [], legacy = [], quotes = [], brand = 'all', only = 'all', all = false

  container.innerHTML = '<div class="page-content"><div class="empty-state"><div class="empty-icon">⏳</div><div class="empty-title">กำลังโหลด...</div></div></div>'
  const f = companyScopeFilters()
  ;[vehicles, bookings, programs, legacy, quotes] = await Promise.all([
    listLive('vehicles', f, 'arrivedAt', 'desc', 5000).catch(() => null), listLive('bookings', f, 'createdAt', 'desc', 5000).catch(() => []),
    listLive('sales_programs', [], 'dateFrom', 'desc', 1000).catch(() => []), listDocs('vehicle_models', [], 'basePrice', 'asc', 1000).catch(() => []),
    listLive('quotations', f, 'createdDate', 'desc', 1000).catch(() => []),
  ])
  if (container.__routerGen !== myGen) return

  const make = everything => priceBook({ catalog: getVehicles(), vehicles, bookings, programs, today, all: everything })
  function render() {
    const book = make(all), brands = [...new Set(book.map(m => m.brand))], warn = m => m.signals.some(s => s.tone === 'warning')
    if (brand !== 'all' && !brands.includes(brand)) brand = 'all'
    const list = book.filter(m => (brand === 'all' || m.brand === brand) && (only === 'all' || (only === 'stock' ? m.stock > 0 : only === 'warn' ? warn(m) : m.cars.some(c => c.promo.text)))), old = oldPrices(legacy, make(true))
    const chip = (cls, k, on, t) => `<button class="btn btn-xs ${on ? 'btn-primary' : 'btn-secondary'} ${cls}" data-k="${escHtml(k)}" aria-pressed="${on}">${escHtml(t)}</button>`
    container.innerHTML = `
      <div class="page-content animate-slide fx-page">
        <section class="fx-hero fx-compact"><div class="page-header">
          <div><div class="page-title">💰 ตารางราคารถ</div><div class="page-subtitle">ราคาชุดเดียวกับใบเสนอราคา แก้ที่นี่แล้วเปลี่ยนทุกหน้า</div></div>
          <div class="page-actions"><button class="btn btn-secondary" id="pl-xls">📤 ส่งออก</button><button class="btn btn-secondary" id="pl-db">+ เพิ่มรุ่น</button></div>
        </div></section>
        <div class="kpi-grid" style="grid-template-columns:repeat(4,1fr);margin-bottom:16px">
          ${kpi('🚗 รุ่นที่ขาย', book.length + ' รุ่น', 'primary')}${kpi('📦 รถพร้อมขาย', vehicles ? book.reduce((a, m) => a + m.stock, 0) + ' คัน' : '—', 'success')}
          ${kpi('🎁 มีโปรวันนี้', book.filter(m => m.cars.some(c => c.promo.text)).length + ' รุ่น', 'accent')}${kpi('👀 ควรดูราคา', book.filter(warn).length + ' รุ่น', 'warning')}
        </div>
        ${(s => s.length ? `<div class="card" style="padding:13px 15px;margin-bottom:14px;--tone:var(--warning);display:flex;gap:10px;flex-wrap:wrap;align-items:center"><div style="flex:1;min-width:220px;font-size:0.85rem"><b>ราคาใหม่เริ่มใช้แล้ว ${s.length} รุ่น</b><br><span style="color:var(--text-muted)">รถในสต็อก ${s.reduce((a, x) => a + x.cars.length, 0)} คันยังติดราคาเดิม</span></div><button class="btn btn-sm btn-primary" id="pl-sync">ปรับรถในสต็อกตาม</button></div>` : '')(started())}
        ${old.length ? `<div class="card" style="padding:13px 15px;margin-bottom:14px;--tone:var(--warning);display:flex;gap:10px;flex-wrap:wrap;align-items:center"><div style="flex:1;min-width:220px;font-size:0.85rem"><b>ราคาที่เคยตั้งในหน้านี้ ${old.length} รุ่น ไม่เคยไปขึ้นในใบเสนอราคา</b><div style="color:var(--text-muted);margin-top:3px">ดูว่ายังใช้ราคาไหน แล้วแก้ในตารางด้านล่าง</div></div><button class="btn btn-sm btn-primary" id="pl-old">ดูราคาเดิม</button></div>` : ''}
        <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:14px">
          ${[['all', 'ทุกรุ่น'], ['stock', '📦 มีของ'], ['promo', '🎁 มีโปร'], ['warn', '👀 ควรดูราคา']].map(([k, t]) => chip('pl-only', k, only === k, t)).join('')}
          ${brands.length > 1 ? `<select class="input" id="pl-brand" aria-label="ยี่ห้อ" style="width:auto;max-width:100%"><option value="all">ทุกยี่ห้อ</option>${brands.map(b => `<option ${b === brand ? 'selected' : ''}>${escHtml(b)}</option>`).join('')}</select>` : ''}
          ${chip('pl-all', 'x', all, all ? 'ดูเฉพาะยี่ห้อที่ร้านขาย' : 'รวมยี่ห้ออื่น')}
        </div>
        ${list.length ? `<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(min(360px,100%),1fr));gap:12px;align-items:start">${list.map(card).join('')}</div>` : '<div class="empty-state"><div class="empty-icon">🚗</div><div class="empty-title">ไม่มีรุ่นที่ตรงกับที่เลือก</div></div>'}
      </div>`
    container.querySelectorAll('.pl-only').forEach(b => b.addEventListener('click', () => { only = b.dataset.k; render() }))
    container.querySelector('#pl-brand')?.addEventListener('change', e => { brand = e.target.value; render() })
    container.querySelector('.pl-all').addEventListener('click', () => { all = !all; render() })
    container.querySelector('#pl-db').addEventListener('click', () => navigate('/dms/vehicle-db'))
    container.querySelector('#pl-sync')?.addEventListener('click', async e => {
      e.currentTarget.disabled = true
      let ok = 0, bad = 0
      for (const x of started()) for (const c of x.cars) { try { await updateDocData('vehicles', c.id, { price: x.v.price }); c.price = x.v.price; ok++ } catch { bad++ } }
      showToast(bad ? `ปรับได้ ${ok} คัน ไม่สำเร็จ ${bad} คัน` : `✅ ปรับราคารถในสต็อก ${ok} คันแล้ว`, bad ? 'warning' : 'success')
      if (container.__routerGen === myGen) render()
    })
    container.querySelector('#pl-old')?.addEventListener('click', () => openOld(old))
    container.querySelector('#pl-xls').addEventListener('click', () => exportToExcel(list.flatMap(m => m.cars.map(c => ({ ยี่ห้อ: m.brand, รุ่น: m.model, ปี: m.year, รุ่นย่อย: c.v.variant || '', ราคา: c.price, ราคาคู่แข่ง: c.rival || '', พร้อมขาย: c.stock, โปรวันนี้: promoOf(c) }))), 'ตารางราคารถ'))
    container.querySelectorAll('.pl-car').forEach(b => b.addEventListener('click', () => edit(getVehicles().find(v => v.id === b.dataset.id))))
  }

  const promoOf = c => c.promo.text.split('\n')[0].replace('🎁 แคมเปญวันนี้: ', '')
  function card(m) {
    const same = m.cars.length > 1 && promoOf(m.cars[0]) && m.cars.every(c => promoOf(c) === promoOf(m.cars[0]))
    return `<div class="card" style="padding:15px 16px;display:flex;flex-direction:column;gap:10px">
      <div style="display:flex;justify-content:space-between;gap:12px"><div style="min-width:0"><b style="font-size:1rem;overflow-wrap:anywhere">${escHtml(carLabel(m.brand, m.model))}</b>
        <div style="font-size:0.78rem;color:var(--text-muted);margin-top:2px">${[m.year && !m.model.includes(m.year) && `ปี ${m.year}`, vehicles ? `พร้อมขาย ${m.stock} คัน` : 'อ่านสต็อกไม่ได้', `จอง 90 วัน ${m.booked} คัน`].filter(Boolean).join(' · ')}</div></div>
        <div style="flex:none;text-align:right;font-weight:800">${formatCurrency(m.from)}${m.to > m.from ? `<div style="font-size:0.76rem;font-weight:400;color:var(--text-muted)">ถึง ${formatCurrency(m.to)}</div>` : ''}</div></div>
      ${same ? `<div style="font-size:0.8rem;color:var(--accent);overflow-wrap:anywhere">🎁 ${escHtml(promoOf(m.cars[0]))}</div>` : ''}
      <div>${m.cars.map(c => `<button class="pl-car" data-id="${escHtml(c.v.id)}" style="display:flex;width:100%;gap:10px;align-items:center;min-height:44px;padding:8px 0;border:0;border-top:1px solid var(--border);background:none;color:inherit;font:inherit;text-align:left;cursor:pointer">
        <span style="flex:1;min-width:0;overflow-wrap:anywhere;font-size:0.86rem">${escHtml(c.v.variant || 'รุ่นเดียว')}<span style="display:block;font-size:0.74rem;color:var(--text-muted)">${[c.stock && `📦 ${c.stock} คัน`, !same && promoOf(c) && '🎁 ' + escHtml(promoOf(c)), c.rival && `คู่แข่ง ${formatCurrency(c.rival)}`].filter(Boolean).join(' · ')}</span>${nextLine(c.v)}</span>
        <b style="flex:none;font-size:0.88rem">${formatCurrency(c.price)}</b><span aria-hidden="true">✏️</span></button>`).join('')}</div>
      ${m.signals.length ? `<div style="display:grid;gap:5px;font-size:0.8rem">${m.signals.map(s => `<div style="display:flex;gap:8px;align-items:baseline"><span style="width:7px;height:7px;border-radius:50%;flex:none;background:var(--${s.tone === 'secondary' ? 'text-muted' : s.tone})"></span><span>${escHtml(s.text)}</span></div>`).join('')}</div>` : ''}
    </div>`
  }

  // (v1.0.3339) ราคาที่ตั้งไว้ล่วงหน้า + ใบเสนอราคาเดิมที่ต้องโทรบอกก่อนราคาขึ้น
  function nextLine(v) {
    const n = priceNext(v, today); if (!n) return ''
    const open = n.diff > 0 ? risingQuotes(quotes || [], [v], today, 400).length : 0
    return `<span style="display:block;font-size:0.76rem;color:var(--${n.diff > 0 ? 'warning' : 'success'})">${n.diff > 0 ? '⏫' : '⏬'} ${formatCurrency(n.price)} ตั้งแต่ ${formatDate(n.from)}${open ? ` · ใบเสนอราคาเดิมยังเปิดอยู่ ${open} ใบ` : ''}</span>`
  }
  // ราคาใหม่เริ่มใช้แล้ว แต่รถในสต็อกยังติดราคาเดิม
  const started = () => getVehicles().filter(v => v.wasPrice && v.wasPrice !== v.price).map(v => ({ v, cars: carsOfVariant(v, vehicles || []).filter(c => Number(c.price) === v.wasPrice) })).filter(x => x.cars.length)

  function edit(v) {
    if (!v) return
    const cars = carsOfVariant(v, vehicles || []).filter(c => Number(c.price) !== 0), same = cars.filter(c => Number(c.price) === Number(v.price))
    const inp = (id, label, val) => `<div class="input-group" style="margin:0"><label class="input-label" for="${id}">${label}</label><input class="input" id="${id}" type="number" inputmode="numeric" min="0" value="${escHtml(val || '')}"></div>`
    const { el, close } = openModal({
      title: '💰 ' + escHtml(carLabel(v.brand, v.model, v.variant)), size: 'sm',
      body: `<div style="display:grid;gap:12px">${inp('pl-price', 'ราคาขาย (บาท) *', v.price)}${inp('pl-rival', 'ราคาคู่แข่งที่สำรวจมา', v.competitorPrice)}
        <div class="input-group" style="margin:0"><label class="input-label" for="pl-why">เหตุผล (ขึ้นในประวัติราคา)</label><input class="input" id="pl-why" placeholder="เช่น ค่ายประกาศราคาใหม่"></div>
        <div><div class="input-label" style="margin-bottom:6px">ตั้งราคาใหม่ล่วงหน้า (ไม่บังคับ)</div><div style="display:grid;grid-template-columns:1fr 1fr;gap:10px"><input class="input" id="pl-next" type="number" inputmode="numeric" min="0" placeholder="ราคาใหม่" aria-label="ราคาใหม่" value="${escHtml(v.nextPrice || '')}"><input class="input" id="pl-from" type="date" aria-label="เริ่มใช้วันที่" value="${escHtml(v.nextFrom || '')}"></div><div style="font-size:0.76rem;color:var(--text-muted);margin-top:4px">ถึงวันแล้วใบเสนอราคาและ LAMI ใช้ราคาใหม่เอง เซลส์เห็นรายชื่อลูกค้าที่ควรโทรบอกก่อน</div></div>
        ${same.length ? `<label style="display:flex;gap:10px;align-items:center;min-height:44px;font-size:0.85rem"><input type="checkbox" id="pl-stock" checked> ปรับราคารถพร้อมขายในสต็อกตาม ${same.length} คัน</label>` : ''}
        ${cars.length > same.length ? `<div style="font-size:0.8rem;color:var(--text-muted)">อีก ${cars.length - same.length} คันตั้งราคาเฉพาะคันไว้ จะไม่เปลี่ยน</div>` : ''}
        <div style="font-size:0.8rem;color:var(--text-muted)">ส่วนลดหรือโปรตามช่วงเวลา ตั้งที่ <a href="/crm/sales-programs" data-link>โปร ดอกเบี้ย &amp; เงินพิเศษ</a></div></div>`,
      footer: '<button class="btn btn-secondary" id="pl-x">ยกเลิก</button><button class="btn btn-primary" id="pl-ok">💾 บันทึก</button>',
    })
    el.querySelector('#pl-x').addEventListener('click', close)
    el.querySelector('#pl-ok').addEventListener('click', async e => {
      const price = Number(el.querySelector('#pl-price').value), rival = Number(el.querySelector('#pl-rival').value) || 0
      if (!(price > 0)) return showToast('❗ ใส่ราคาขาย', 'error')
      const np = Number(el.querySelector('#pl-next').value) || 0, from = el.querySelector('#pl-from').value
      if (!!np !== !!from) return showToast('❗ ราคาล่วงหน้าต้องใส่ทั้งราคาและวันเริ่มใช้', 'error')
      if (from && from <= today) return showToast('❗ วันเริ่มใช้ต้องเป็นวันหลังจากวันนี้ ถ้าใช้ราคาใหม่วันนี้ให้แก้ช่องราคาขาย', 'error')
      e.currentTarget.disabled = true
      const btn = e.currentTarget, move = price !== Number(v.price) && el.querySelector('#pl-stock')?.checked ? same : []
      try {
        const n = await saveCarPrice(v, { price, rival, reason: el.querySelector('#pl-why').value.trim(), cars: move, next: np ? { price: np, from } : null })
        move.slice(0, n).forEach(c => { c.price = price })
        showToast(move.length && n < move.length ? `บันทึกราคาแล้ว แต่ปรับรถในสต็อกได้ ${n} จาก ${move.length} คัน` : '✅ บันทึกราคาแล้ว' + (n ? ` และปรับรถในสต็อก ${n} คัน` : ''), n < move.length ? 'warning' : 'success')
        close(); if (container.__routerGen === myGen) render()
      } catch { btn.disabled = false; showToast('บันทึกไม่สำเร็จ', 'error') }
    })
  }

  function openOld(rows) {
    const { el, close } = openModal({
      title: '💰 ราคาที่เคยตั้งในหน้านี้', size: 'md',
      body: `<div style="font-size:0.84rem;color:var(--text-muted);margin-bottom:8px">รุ่นที่ยังใช้ราคานี้ ให้แก้ในตารางราคา หรือตั้งเป็นโปร ดูครบแล้วกดปุ่มด้านล่าง</div>${rows.map(r => `<div style="display:flex;gap:12px;padding:10px 0;border-bottom:1px solid var(--border);font-size:0.86rem"><b style="flex:1;min-width:0;overflow-wrap:anywhere">${escHtml(r.name)}</b><div style="flex:none;text-align:right">เคยตั้ง ${formatCurrency(r.base)}${r.promo ? `<div>ราคาโปร ${formatCurrency(r.promo)}</div>` : ''}<div style="color:var(--text-muted)">${r.now ? `ตอนนี้เริ่ม ${formatCurrency(r.now)}` : 'ไม่มีในฐานข้อมูลรุ่น'}</div></div></div>`).join('')}`,
      footer: '<button class="btn btn-secondary" id="po-x">ปิด</button><button class="btn btn-primary" id="po-ok">✓ ดูครบแล้ว ไม่ต้องเตือนอีก</button>',
    })
    el.querySelector('#po-x').addEventListener('click', close)
    el.querySelector('#po-ok').addEventListener('click', async () => {
      const at = new Date().toISOString()
      try { for (const r of rows) await updateDocData('vehicle_models', r.id, { movedAt: at }); legacy.forEach(l => { if (rows.some(r => r.id === l.id)) l.movedAt = at }); close(); render() } catch { showToast('บันทึกไม่สำเร็จ', 'error') }
    })
  }

  render()
}
