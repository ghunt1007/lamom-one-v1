import { onlyChanged } from '../../utils/freshEdit.js'
import { seesCost, costRows } from '../../utils/costView.js'
import { keepOpt } from '../../utils/keepOpt.js'
import { carOf } from '../../utils/carLabel.js'
import { listDocs, listAllDocs, watchDocs, createDoc, updateDocData, softDelete, seedDemoData, getSalesData } from '../../core/db.js'
import { showToast, getState, on } from '../../core/store.js'
import { companyScopeFilters, myEffectiveCompanyId } from '../../core/companyScope.js'
import { formatDate, formatCurrency, todayBangkok } from '../../utils/format.js'
import { openModal, confirmDialog } from '../../utils/modal.js'
import { exportToExcel, openImportModal } from '../../utils/importExport.js'
import { STOCK_IMPORT_COLS, planStockImport } from '../../utils/stockImport.js'
import { getBranches } from '../../data/masterData.js'
import { pickVehicle } from '../../utils/vehiclePicker.js'
import { navigate } from '../../core/router.js'
import { isProgramOwner } from '../../core/hierarchy.js'
import { stockAgeDays, stockAgeTone } from '../../utils/stockAge.js'
import { promoNote } from '../../utils/agePlan.js'
import { isOldYearStock } from '../../utils/stockYear.js'
import { bookingForVehicle, modelKey } from '../../utils/orderNeeds.js'
import { leadsForCar, leadCountByModel } from '../../utils/stockLeads.js'
import { getVisibilityScope, scopeIncludesRecord } from '../../core/hierarchy.js'
import { openTrash } from '../../utils/trash.js'
import { callLink } from '../../utils/callLink.js'
import { escHtml as __escA } from '../../utils/escape.js'
import { escHtml } from '../../utils/escape.js'
import { holdText } from '../../utils/carHold.js'

// ── ป้องกันขายซ้ำ (double-selling) ──────────────────────────────────────────────
// ระบบนี้มี 3 จุดที่ "ล็อค/จอง" รถแยกกันไม่ sync กันเลย: ReserveLock.js เขียนลง collection 'reservations',
// VehicleReservation.js เขียนลง 'vehicle_reservations', ส่วน Stock.js เขียน field status เองใน 'vehicles'
// ไม่ทำ full merge เป็น collection เดียว (เสี่ยงเกินไปสำหรับ patch เล็ก ต้องแก้ทั้ง 3 หน้าพร้อมกัน) แค่กัน
// อันตรายจริง (ขายรถที่มีคนจอง/ล็อคอยู่แล้วซ้ำ) โดยเช็คก่อนปล่อยรถกลับเป็น "พร้อมขาย" ทุกครั้งว่าไม่มีการ
// ล็อค/จองที่ยัง active อยู่ในอีก 2 ระบบ — vehicle_reservations ไม่มี field vin/stockId ที่ผูกกับรถจริงเลย
// (stockId มีอยู่ในสคีมาแต่ไม่เคยถูกเซ็ตจากหน้าไหนเลย) จึงเช็คได้แค่แบบ best-effort ด้วยรุ่น+สี ไม่ใช่ VIN ตรงๆ
async function checkActiveLocks(v) {
  const conflicts = []
  if (v.hold?.customer && (!v.hold.until || v.hold.until >= todayBangkok())) conflicts.push(`${holdText(v.hold)} (ปล่อยได้ที่หน้ากันรถให้ลูกค้า)`)
  try {
    const locks = await listDocs('reservations', [], 'lockedAt', 'desc', 2000)
    locks.filter(l => l.vin && v.vin && l.vin === v.vin && (l.status === 'reserved' || l.status === 'locked'))
      .forEach(l => conflicts.push(`🔐 ล็อกในรายการเดิม: ${l.customer || '-'} (${l.status === 'locked' ? 'ล็อคชั่วคราว' : 'จองแล้ว'})`))
  } catch (e) {}
  try {
    const resv = await listDocs('vehicle_reservations', [], 'created', 'desc', 2000)
    resv.filter(r => ['active', 'deposit', 'confirmed'].includes(r.status) &&
      ((r.stockId && r.stockId === v.id) || (r.model && v.model && r.model.toLowerCase().includes(String(v.model).toLowerCase()) && r.color === v.color)))
      .forEach(r => conflicts.push(`📋 จองคิว: ${r.customer || '-'} (${r.status})`))
  } catch (e) {}
  return conflicts
}

const STATUS = {
  available:  { label: '✅ พร้อมขาย',   badge: 'success' },
  reserved:   { label: '📝 จองแล้ว',    badge: 'warning' },
  sold:        { label: '🏁 ขายแล้ว',   badge: 'primary' },
  transit:    { label: '🚢 อยู่ระหว่างขนส่ง', badge: 'accent' },
  pdi:        { label: '🔧 อยู่ใน PDI', badge: 'warning' },
  demo:       { label: '🚗 รถทดลองขับ', badge: 'primary' },
}

// ยี่ห้อที่ร้านขายก่อน แล้วตามด้วยยี่ห้ออื่น (รถมือสอง/รับเทิร์น) — เดิมไม่มี OMODA, JAECOO, SUZUKI, NISSAN
const BRANDS = ['DEEPAL','AION','OMODA','JAECOO','SUZUKI','NISSAN','BYD','MG','NETA','CHANGAN','GWM','CHERY','ZEEKR','ORA','TOYOTA','HONDA','ISUZU','MAZDA','MITSUBISHI','FORD']

export default async function StockPage(container) {
  const myGen = container.__routerGen
  seedDemoData()

  let stock = []
  // (v1.0.1423) ลูกค้าที่สนใจรุ่นเดียวกับรถในสต็อก (เฉพาะลูกค้าที่ผู้ใช้มองเห็น) — โหลดครั้งเดียวตอนเปิดหน้า
  let leadCustomers = [], leadCounts = new Map()
  ;(async () => {
    try {
      const scope = await getVisibilityScope()
      const rows = await listDocs('customers', companyScopeFilters(), 'createdAt', 'desc', 1500)
      if (container.__routerGen !== myGen) return
      leadCustomers = rows.filter(c => !c.deleted && scopeIncludesRecord(scope, c.assignedTo, c))
      leadCounts = leadCountByModel(leadCustomers)
      if (leadCounts.size && stock.length) applyFilter()
    } catch { /* ไม่มีสิทธิ์/โหลดไม่ได้ ก็ไม่แสดงชิป */ }
  })()
  let bookingByVin = {}
  let filtered = []
  let statusFilter = 'all'
  let brandFilter = 'all'
  let search = ''
  // มือถือเริ่มที่แบบการ์ด (ตาราง 8 คอลัมน์บีบจนชื่อรุ่น/สีตกบรรทัดทีละตัวอักษร)
  // มือถือ+แท็บเล็ต (≤1180px รวม iPad แนวนอน) เริ่มที่แบบการ์ด — ตาราง 9 คอลัมน์ต้องเลื่อนข้างบนแท็บเล็ต · จำแบบที่เลือกไว้ในเครื่องนี้
  let viewMode = (() => { try { const v = localStorage.getItem('lamom.stockView'); if (v === 'card' || v === 'table') return v } catch {} return window.matchMedia?.('(max-width: 1180px)').matches ? 'card' : 'table' })() // table | card

  // Real-time: อัปเดตสดเมื่อมีคนแก้ไขสต็อกรถจากเครื่องอื่น — หน้านี้ renderContent()/updateStats()
  // แก้แค่ #stock-content/#stock-filtered/#vstat-*/#stock-total เท่านั้น ไม่แตะช่องค้นหาเลย จึงปลอดภัย
  let unsubStock = () => {}
  // (v1.0.453) การกรองตามบริษัทย้ายเข้า query จริงแล้ว (companyScopeFilters()) — ต้องยกเลิก subscription
  // เก่าแล้วยิงใหม่ทุกครั้งที่ activeCompanyFilter (ตัวกรอง Topbar) เปลี่ยน ไม่งั้นตัวกรองจะหยุดทำงาน
  function startWatchStock() {
    unsubStock()
    unsubStock = watchDocs('vehicles', companyScopeFilters(), 'arrivedAt', 'desc', 500, async rows => {
      if (container.__routerGen !== myGen) { unsubStock(); return }
      // softDelete() ไม่ได้ลบเอกสารจริง แค่ตั้ง deleted:true — ถ้าไม่กรองออก รถที่ "ลบ" ไปแล้วจะยังโผล่กลับมา
      // ในสต็อกทุกครั้งที่มี snapshot ใหม่เข้ามา (รวมถึง snapshot จากการลบเองด้วย)
      // (v1.0.528) เดิมถ้า collection ว่างจริง (ยังไม่เคยมีใครใช้หน้านี้เลย) จะเติม DEMO_STOCK (7 คันตัวอย่าง
      // ปลอม) เข้ามาแสดงแทนแบบไม่มีทางแยกออกจากรถจริงชัดเจน — เจ้าของแจ้งว่าดูเหมือนมีสต็อกจริงทั้งที่ไม่มี
      // เลย ตรวจสอบฐานข้อมูลจริงแล้วยืนยันว่า 'vehicles' ว่างเปล่า 100% (โมดูลนี้ไม่เคยถูกใช้งานจริง ธุรกิจ
      // บันทึกการขายผ่านหน้า "ใบจอง" ทั้งหมด) เอา fallback ปลอมออก ให้โชว์ "ว่างเปล่าจริง" แทนตรงไปตรงมา
      stock = rows.filter(v => !v.deleted)
      // ลิงก์ใบจอง (แหล่งกลาง): จับคู่ตาม VIN → แสดงสถานะจอง/ลูกค้าบนรถในสต็อก
      try {
        const sales = await getSalesData()
        bookingByVin = {}
        sales.forEach(s => { if (s.plate) bookingByVin[s.plate] = s })
      } catch (e) {}
      if (container.__routerGen !== myGen) return
      updateStats(); applyFilter()
      if (canBackfill) checkBackfillCandidates()
    })
  }
  startWatchStock()
  const offCompanyFilter = on('activeCompanyFilter', startWatchStock)

  // (v1.0.528) เครื่องมือดึงรถจากใบจองเก่ามาสร้างเป็นสต็อกจริง (เฉพาะเจ้าของโปรแกรม) — ธุรกิจบันทึกการขาย
  // ผ่านหน้า "ใบจอง" มาตลอดโดยไม่เคยสร้างเอกสารรถใน 'vehicles' คู่กันเลย ทำให้สต็อกว่างเปล่าแม้จะขาย/ส่งมอบ
  // รถไปแล้วจริงหลายคัน — ดึงจากใบจองที่มี VIN จริง (ไม่ใช่ถอนจอง) มาสร้างรถ 1 คันต่อ 1 VIN ไม่ซ้ำ สถานะ
  // ตั้งตาม booking: ส่งมอบแล้ว → sold, อื่นๆที่ยังไม่ถอนจอง → reserved (มีคนจองอยู่จริง)
  const canBackfill = isProgramOwner()
  let backfillCandidates = []
  let backfilling = false

  async function checkBackfillCandidates() {
    if (!canBackfill) return
    try {
      const bookings = await listAllDocs('bookings', companyScopeFilters(), 'createdAt', 'desc')
      const existingVins = new Set(stock.map(v => v.vin).filter(Boolean))
      const seen = new Set()
      backfillCandidates = bookings.filter(b => {
        if (!b.deleted && b.vin && b.status !== 'ถอนจอง' && !existingVins.has(b.vin) && !seen.has(b.vin)) {
          seen.add(b.vin); return true
        }
        return false
      })
    } catch { backfillCandidates = [] }
    if (container.__routerGen === myGen) updateBackfillBanner()
  }

  function updateBackfillBanner() {
    const el = document.getElementById('stock-backfill-banner')
    if (!el) return
    if (!canBackfill || !backfillCandidates.length) { el.innerHTML = ''; return }
    el.innerHTML = `<div class="card" style="padding:10px 14px;margin-bottom:14px;border:1px solid var(--warning);display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap">
      <span style="font-size:0.8rem;color:var(--warning)">⚠️ พบใบจองเก่า ${backfillCandidates.length} คันที่มี VIN แต่ยังไม่มีเอกสารรถในสต็อก</span>
      <button class="btn btn-warning btn-sm" id="stock-backfill-btn" ${backfilling ? 'disabled' : ''}>${backfilling ? '⏳ กำลังสร้าง...' : '🔧 ดึงรถจากใบจองเก่ามาเป็นสต็อก'}</button>
    </div>`
    document.getElementById('stock-backfill-btn')?.addEventListener('click', runBackfill)
  }

  async function runBackfill() {
    backfilling = true
    updateBackfillBanner()
    let created = 0, errors = 0
    for (const b of backfillCandidates) {
      try {
        await createDoc('vehicles', {
          brand: b.brand || '', model: b.model || '', variant: b.variant || '',
          color: b.colorOut || '', vin: b.vin, year: new Date().getFullYear(),
          price: b.price || 0, cost: b.cost || 0,
          status: b.status === 'ส่งมอบแล้ว' ? 'sold' : 'reserved',
          mileage: 0, location: b.status === 'ส่งมอบแล้ว' ? '-' : (getBranches()[0] || 'โชว์รูมหลัก'),
          arrivedAt: b.actualDeliveryDate || b.cutDate || b.bookingDate || todayBangkok(),
          notes: `ดึงจากใบจอง ${b.bookingNo || b.id} (${b.custName || '-'})`,
          companyId: b.companyId || myEffectiveCompanyId(),
        })
        created++
      } catch { errors++ }
    }
    backfilling = false
    showToast(`✅ สร้างรถเข้าสต็อกจากใบจองเก่าแล้ว ${created} คัน${errors ? ` (พลาด ${errors} คัน)` : ''}`, errors ? 'warning' : 'success')
    await checkBackfillCandidates()
  }

  // รถพร้อมขายที่อยู่ในสต็อก 60 วันขึ้นไป (เกณฑ์เดียวกับป้าย "ในสต็อก N วัน" สีเหลือง/แดง) — ควรเร่งขาย/จัดโปร
  const isAged = v => v.status === 'available' && (stockAgeDays(v.arrivedAt, todayBangkok()) ?? 0) >= 60
  const isOldYear = v => isOldYearStock(v, todayBangkok())
  // (v1.0.3266) ตัวกรองยี่ห้อ = ยี่ห้อที่มีรถอยู่จริง (เดิมเป็นรายชื่อตายตัว เลือกแล้วว่าง และขาดยี่ห้อที่ร้านขาย)
  function fillBrandFilter() {
    const sel = document.getElementById('brand-filter')
    if (!sel) return
    const n = {}; stock.forEach(v => { const b = String(v.brand || '').toUpperCase(); if (b) n[b] = (n[b] || 0) + 1 })
    const list = Object.keys(n).sort((a, b) => n[b] - n[a] || a.localeCompare(b))
    if (brandFilter !== 'all' && !list.includes(brandFilter)) brandFilter = 'all'
    sel.innerHTML = '<option value="all">ทุกยี่ห้อ</option>' + list.map(b => `<option value="${__escA(b)}">${escHtml(b)} (${n[b]})</option>`).join('')
    sel.value = brandFilter
  }

  function updateStats() {
    fillBrandFilter()
    const counts = {}
    Object.keys(STATUS).forEach(k => counts[k] = stock.filter(v => v.status === k).length)
    Object.keys(STATUS).forEach(k => {
      const el = document.getElementById(`vstat-${k}`)
      if (el) el.textContent = counts[k]
      // สถานะที่ไม่มีรถเลยไม่ต้องโชว์ (แถวสั้นลง เลื่อนน้อยลง) — ยกเว้นตัวที่เลือกอยู่
      const card = el?.closest('.sf-card'); if (card) card.style.display = counts[k] || statusFilter === k ? 'flex' : 'none'
    })
    const aged = stock.filter(isAged).length, agedCard = document.querySelector('.sf-card[data-sf="aged"]')
    if (agedCard) { agedCard.style.display = aged || statusFilter === 'aged' ? 'flex' : 'none'; agedCard.querySelector('#vstat-aged').textContent = aged }
    const oldY = stock.filter(isOldYear).length, oldCard = document.querySelector('.sf-card[data-sf="oldyear"]')
    if (oldCard) { oldCard.style.display = oldY || statusFilter === 'oldyear' ? 'flex' : 'none'; oldCard.querySelector('#vstat-oldyear').textContent = oldY }
    const allEl = document.getElementById('vstat-all')
    if (allEl) allEl.textContent = stock.length
    const totalEl = document.getElementById('stock-total')
    if (totalEl) totalEl.textContent = `${stock.length} คัน`

    // Value stats
    const el = document.getElementById('stock-value')
    if (el) el.textContent = stockValueText(stock.filter(v => v.status === 'available'))
  }

  function applyFilter() {
    // (v1.0.453) การกรองตามบริษัทย้ายเข้า query จริงแล้ว (companyScopeFilters() ใน startWatchStock()) —
    // ไม่ต้องกรองซ้ำที่นี่อีก
    filtered = stock.filter(v => {
      const ms = statusFilter === 'all' || v.status === statusFilter || (statusFilter === 'aged' && isAged(v)) || (statusFilter === 'oldyear' && isOldYear(v))
      const bs = brandFilter === 'all' || String(v.brand || '').toUpperCase() === brandFilter
      // (v1.0.1053) ค้นหลายคำได้ เช่น "s07 ขาว" — ทุกคำต้องเจอ ไม่ต้องเรียงติดกัน
      const hay = `${v.brand} ${v.model} ${v.color} ${v.vin}`.toLowerCase()
      const ss = !search || search.split(/\s+/).filter(Boolean).every(w => hay.includes(w))
      return ms && bs && ss
    })
    renderContent()
  }

  function renderContent() {
    const wrap = document.getElementById('stock-content')
    if (!wrap) return
    const countEl = document.getElementById('stock-filtered')
    // ไม่กรองอะไร = ตัวเลขเดียวกับชิป "ทั้งหมด" ด้านบนอยู่แล้ว ไม่ต้องบอกซ้ำ · กรองแล้วบอกว่าเหลือกี่คันจากทั้งหมด
    if (countEl) countEl.textContent = filtered.length === stock.length ? '' : `แสดง ${filtered.length} จาก ${stock.length} คัน`

    if (!filtered.length) {
      // (v1.0.528) แยกข้อความให้ชัดว่า "สต็อกว่างจริงยังไม่มีรถเลย" กับ "มีรถแต่ตัวกรองไม่ตรง" ไม่ใช่แบบเดียวกัน
      wrap.innerHTML = !stock.length
        ? `<div class="empty-state" style="padding:48px"><div class="empty-icon">🚗</div><div class="empty-title">ยังไม่มีรถในสต็อกเลย</div><div class="empty-desc">กด "📂 นำเข้า Excel" เพื่อลงรถทั้งล็อตทีเดียว หรือ "➕ เพิ่มรถ" ทีละคัน${canBackfill ? ' หรือใช้ปุ่มดึงจากใบจองเก่าด้านบน (ถ้ามี)' : ''}</div></div>`
        : `<div class="empty-state" style="padding:48px"><div class="empty-icon">🚗</div><div class="empty-title">ไม่พบรถ</div><div class="empty-desc">ลองเปลี่ยนตัวกรอง</div></div>`
      return
    }

    if (viewMode === 'card') {
      wrap.innerHTML = `<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:14px">
        ${filtered.map(v => cardView(v)).join('')}
      </div>`
    } else {
      wrap.innerHTML = `<div class="table-wrap">
        <table>
          <thead><tr>
            <th>ยี่ห้อ/รุ่น</th><th>สี</th><th>VIN</th><th>ปี</th>
            <th>ราคา</th><th class="cost-only">กำไร</th><th>สถานะ</th><th>ที่ตั้ง</th><th>รับมา</th><th></th>
          </tr></thead>
          <tbody>${filtered.map(v => tableRow(v)).join('')}</tbody>
        </table>
      </div>`
    }

    bindEvents()
  }

  function tableRow(v) {
    const st = STATUS[v.status] || { label: v.status || 'ไม่ระบุสถานะ', badge: 'secondary' }
    const margin = (v.price || 0) - (v.cost || 0)
    return `
      <tr class="stock-row" data-id="${v.id}" style="cursor:pointer">
        <td>
          <div style="font-weight:600">${escHtml(carOf(v))}</div>
          <div style="font-size:0.75rem;color:var(--text-muted)">${escHtml(v.variant || '')}</div>
          ${promoNote(v) ? `<div style="font-size:0.75rem;color:var(--success)">${promoNote(v)}</div>` : ''}
          ${(() => { const n = v.status === 'available' ? (leadCounts.get(modelKey(v)) || 0) : 0
            return n ? `<button type="button" class="btn btn-ghost btn-xs stk-leads" data-id="${__escA(v.id)}" style="padding:1px 6px;margin-top:2px">🎯 สนใจ ${n} คน</button>` : '' })()}
        </td>
        <td><div style="display:flex;align-items:center;gap:6px"><div style="width:12px;height:12px;border-radius:50%;background:${colorDot(v.color)};border:1px solid var(--border)"></div>${escHtml(v.color)}</div></td>
        <td style="font-size:0.75rem;color:var(--text-muted);font-family:monospace">${escHtml(v.vin || '-')}</td>
        <td style="text-align:center">${v.year || '-'}</td>
        <td style="color:var(--accent);font-weight:600">${formatCurrency(v.price)}</td>
        <td class="cost-only" style="color:${!v.price || !v.cost ? 'var(--text-muted)' : margin > 0 ? 'var(--success)' : 'var(--danger)'};font-size:0.85rem">${v.price && v.cost ? `${margin > 0 ? '+' : ''}${formatCurrency(margin)}` : '-'}</td>
        <td><span class="badge badge-${st.badge}">${st.label}</span>${(v.vin && bookingByVin[v.vin]) ? `<div style="font-size:0.66rem;color:var(--warning);margin-top:2px" title="${escHtml(bookingByVin[v.vin].custName)}">🔗 จอง: ${escHtml(bookingByVin[v.vin].status)}</div>` : v.hold?.customer ? `<div style="font-size:0.66rem;color:var(--warning);margin-top:2px">${escHtml(holdText(v.hold))}</div>` : ''}</td>
        <td style="font-size:0.8rem;color:var(--text-2)">${escHtml(v.location || '-')}</td>
        <td style="font-size:0.78rem;color:var(--text-muted)">${formatDate(v.arrivedAt)}</td>
        <td>
          <div style="display:flex;gap:3px">
            <button class="btn btn-ghost btn-sm edit-v" data-id="${v.id}" title="แก้ไข">✏️</button>
            <button class="btn btn-ghost btn-sm del-v" data-id="${v.id}" title="ลบ" style="color:var(--danger)">🗑</button>
          </div>
        </td>
      </tr>`
  }

  function cardView(v) {
    const st = STATUS[v.status] || { label: v.status || 'ไม่ระบุสถานะ', badge: 'secondary' }
    const margin = (v.price || 0) - (v.cost || 0)
    return `
      <div class="card card-lift stock-row" data-id="${v.id}" style="cursor:pointer;padding:14px">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:10px">
          <div>
            <div style="font-weight:700;font-size:1rem">${escHtml(carOf(v))}</div>
            ${[v.variant, v.year].filter(Boolean).length ? `<div style="font-size:0.78rem;color:var(--text-muted)">${escHtml([v.variant, v.year].filter(Boolean).join(' · '))}</div>` : ''}
          </div>
          <span class="badge badge-${st.badge}">${st.label}</span>
        </div>
        <div style="display:flex;align-items:center;gap:6px;margin-bottom:8px">
          <div style="width:14px;height:14px;border-radius:50%;background:${colorDot(v.color)};border:1px solid var(--border);flex-shrink:0"></div>
          <span style="font-size:0.85rem;color:var(--text-2)">${escHtml(v.color || 'ไม่ระบุสี')}</span>
          ${(() => { /* รถพร้อมขาย: บอกว่าอยู่ในสต็อกมากี่วัน 60+ วันเหลือง 90+ วันแดง */
            const age = v.status === 'available' ? stockAgeDays(v.arrivedAt, todayBangkok()) : null
            if (age == null) return ''
            const tone = stockAgeTone(age)
            return `<span title="นับจากวันรับรถ" style="margin-left:auto;font-size:0.72rem;white-space:nowrap;color:var(--${tone === 'muted' ? 'text-muted' : tone});${tone === 'muted' ? '' : 'font-weight:700'}">${tone === 'danger' ? '⚠️ ' : ''}ในสต็อก ${age} วัน</span>`
          })()}
        </div>
        ${v.vin ? `<div style="font-size:0.72rem;color:var(--text-muted);font-family:monospace;margin-bottom:10px;overflow-wrap:anywhere">VIN ${escHtml(v.vin)}</div>` : ''}
        ${(() => { const n = v.status === 'available' ? (leadCounts.get(modelKey(v)) || 0) : 0
          return n ? `<button type="button" class="btn btn-secondary btn-xs stk-leads" data-id="${__escA(v.id)}" style="margin-bottom:10px;width:100%;justify-content:center">🎯 ลูกค้าสนใจรุ่นนี้ ${n} คน — ดูรายชื่อ</button>` : '' })()}
        <div style="display:flex;justify-content:space-between;align-items:center">
          <div>
            ${v.price ? `<div style="font-size:1.1rem;font-weight:700;color:var(--accent)">${formatCurrency(v.price)}</div>` : '<div style="font-size:0.8rem;color:var(--text-muted)">ยังไม่ใส่ราคา</div>'}
            ${promoNote(v) ? `<div style="font-size:0.78rem;color:var(--success)">${promoNote(v)}</div>` : ''}
            ${v.price && v.cost ? `<div class="cost-only" style="font-size:0.75rem;color:${margin > 0 ? 'var(--success)' : 'var(--danger)'}">กำไร ${margin > 0 ? '+' : ''}${formatCurrency(margin)}</div>` : ''}
          </div>
          <div style="display:flex;gap:4px">
            <button class="btn btn-ghost btn-sm edit-v" data-id="${v.id}">✏️</button>
            <button class="btn btn-ghost btn-sm del-v" data-id="${v.id}" style="color:var(--danger)">🗑</button>
          </div>
        </div>
      </div>`
  }

  function openLeadsForCar(v) {
    const list = leadsForCar(v, leadCustomers).slice(0, 30)
    const TEMP = { hot: '🔥 Hot', warm: '🌤 Warm', cold: '❄️ Cold' }
    const nameOf = c => [c.firstName, c.lastName].filter(Boolean).join(' ').trim() || c.name || 'ไม่ระบุชื่อ'
    const { close } = openModal({
      title: `🎯 ลูกค้าที่สนใจ ${escHtml(carOf(v))}`,
      body: `<div style="font-size:0.8rem;color:var(--text-muted);margin-bottom:8px">รถคันนี้ ${escHtml(v.color || 'ไม่ระบุสี')}${(() => { const a = stockAgeDays(v.arrivedAt, todayBangkok()); return a != null ? ` · ในสต็อก ${a} วัน` : '' })()} — ลูกค้า Lead/Prospect ที่ยังไม่เสียดีลและสนใจรุ่นนี้ เรียง Hot ก่อน</div>
        <div style="display:flex;flex-direction:column;gap:6px">${list.map(({ c, colorHit }) => `<div class="card" style="padding:8px 12px;display:flex;gap:8px;align-items:center;flex-wrap:wrap">
          <div style="flex:1 1 160px;min-width:0"><a href="/crm/customers?id=${encodeURIComponent(c.id)}" data-link class="stk-lead-go" style="font-weight:700;color:var(--text);text-decoration:none">${escHtml(nameOf(c))}</a>
            <div style="font-size:0.72rem;color:var(--text-muted)">${TEMP[c.temperature] || '—'}${colorHit ? ' · 🎨 สีตรงที่อยากได้' : ''}${String(c.assignedTo || '').trim() ? ` · 👤 ${escHtml(c.assignedTo)}` : ' · ยังไม่มีผู้ดูแล'}</div></div>
          ${callLink(c.phone, nameOf(c), { cid: c.id || '' })}</div>`).join('') || '<div style="color:var(--text-muted)">ไม่พบ</div>'}</div>`,
    })
    document.querySelectorAll('.stk-lead-go').forEach(a => a.addEventListener('click', () => close?.()))
  }

  function bindEvents() {
    document.querySelectorAll('.stock-row').forEach(row => {
      row.addEventListener('click', e => {
        if (e.target.closest('.edit-v,.del-v')) return
        openDetail(stock.find(x => x.id === row.dataset.id))
      })
    })
    document.querySelectorAll('.stk-leads').forEach(btn => btn.addEventListener('click', e => {
      e.stopPropagation()
      const v = stock.find(x => x.id === btn.dataset.id)
      if (v) openLeadsForCar(v)
    }))
    document.querySelectorAll('.edit-v').forEach(btn => btn.addEventListener('click', e => {
      e.stopPropagation(); openForm(stock.find(x => x.id === btn.dataset.id))
    }))
    document.querySelectorAll('.del-v').forEach(btn => btn.addEventListener('click', async e => {
      e.stopPropagation()
      const v = stock.find(x => x.id === btn.dataset.id)
      if (!await confirmDialog({ title:'ลบรถ', message:`ลบ ${escHtml([v?.brand, v?.model, v?.color && `สี${v.color}`].filter(Boolean).join(' '))} ออกจากสต็อก? (กู้คืนได้ที่ ♻️ รายการที่ลบ)`, confirmText:'ลบ', danger:true })) return
      try {
        await softDelete('vehicles', btn.dataset.id)
        stock = stock.filter(x => x.id !== btn.dataset.id)
        showToast('ลบแล้ว', 'success'); updateStats(); applyFilter()
      } catch { showToast('เกิดข้อผิดพลาด','error') }
    }))
  }

  function openDetail(v) {
    if (!v) return
    const st = STATUS[v.status] || { label: v.status || 'ไม่ระบุสถานะ', badge: 'secondary' }
    const margin = (v.price || 0) - (v.cost || 0)
    openModal({
      title: '🚗 ' + escHtml(carOf(v)) + ' — ' + escHtml(v.color),
      size: 'md',
      body: `
        <div style="display:flex;flex-direction:column;gap:14px">
          <div style="display:flex;justify-content:space-between;align-items:center">
            <span class="badge badge-${st.badge}" style="font-size:0.9rem">${escHtml(st.label)}</span>
            <span style="font-size:1.2rem;font-weight:700;color:var(--accent)">${formatCurrency(v.price)}</span>
          </div>
          <div class="grid-2" style="gap:8px">
            ${dRow('🚗','ยี่ห้อ/รุ่น', escHtml(carOf(v, true)))}
            ${dRow('🎨','สี', escHtml(v.color))}
            ${dRow('🔢','VIN', escHtml(v.vin||'-'))}
            ${dRow('📅','ปีรถ',v.year||'-')}
            ${dRow('💰','ราคาขาย',formatCurrency(v.price))}
            ${promoNote(v) ? dRow('🎁', 'ลดเพิ่ม', formatCurrency(v.promoDisc)) : ''}
            ${!seesCost() ? '' : dRow('📦','ต้นทุน',v.cost ? formatCurrency(v.cost) : 'ยังไม่ได้กรอก')}
            ${!seesCost() ? '' : dRow('📊','กำไร',!v.price || !v.cost ? '-' : `<span style="color:${margin>0?'var(--success)':'var(--danger)'}">${margin>0?'+':''}${formatCurrency(margin)}</span>`)}
            ${dRow('📍','ที่ตั้ง', escHtml(v.location||'-'))}
            ${v.mileage ? dRow('🛣','เลขไมล์',`${v.mileage.toLocaleString()} km`) : ''}
          </div>
          <div class="dash-h" style="font-weight:700;font-size:0.78rem;color:var(--primary);margin:2px 0;border-bottom:1px solid var(--border-subtle);padding-bottom:3px"><span class="fx-chip fx-chip-sm">📅</span> ไทม์ไลน์รถ</div>
          <div class="grid-2" style="gap:8px">
            ${dRow('📝','สั่งซื้อ', v.orderDate ? formatDate(v.orderDate) : '-')}
            ${dRow('💳','ตัดฟอร์แพลน', v.floorPlanCutDate ? formatDate(v.floorPlanCutDate) : '-')}
            ${dRow('🗓','รับรถ/PDI', formatDate(v.arrivedAt))}
            ${dRow('🔑','คีย์ขาย', v.saleDate ? formatDate(v.saleDate) : '-')}
            ${dRow('🚚','ส่งมอบ', v.deliveryDate ? formatDate(v.deliveryDate) : '-')}
          </div>
          ${v.notes ? `<div style="background:var(--surface-2);padding:10px 12px;border-radius:var(--radius-md);font-size:0.85rem">📝 ${escHtml(v.notes)}</div>` : ''}
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <button class="btn btn-primary btn-sm" id="v-reserve" ${v.status !== 'available' ? 'disabled' : ''}>📝 จอง</button>
            <button class="btn btn-secondary btn-sm" id="v-status">🔄 เปลี่ยนสถานะ</button>
            <button class="btn btn-ghost btn-sm" id="v-qr">🔗 QR Code</button>
            <button class="btn btn-ghost btn-sm service-only" id="v-jobcard-btn">🔧 เปิด Job Card</button>
            <button class="btn btn-ghost btn-sm service-only" id="v-warranty-btn">🛡 แจ้งเคลมประกัน</button>
          </div>
          <div id="v-booking-panel"><div class="skeleton" style="height:34px;border-radius:10px"></div></div>
          <div id="v-pdi-panel"><div class="skeleton" style="height:34px;border-radius:10px"></div></div>
          <div id="v-jobcard-panel"><div class="skeleton" style="height:34px;border-radius:10px"></div></div>
          <div id="v-warranty-panel"><div class="skeleton" style="height:34px;border-radius:10px"></div></div>
        </div>
      `,
      footer: `<button class="btn btn-secondary" onclick="this.closest('.modal-overlay').remove()">ปิด</button>
               <button class="btn btn-primary" id="v-edit-btn">✏️ แก้ไข</button>`
    })
    document.getElementById('v-edit-btn')?.addEventListener('click', () => { document.querySelector('.modal-overlay')?.remove(); openForm(v) })
    document.getElementById('v-jobcard-btn')?.addEventListener('click', () => {
      sessionStorage.setItem('lamom_jobcard_prefill', JSON.stringify({
        vehicleId: v.id, vin: v.vin || '', brand: v.brand || '', model: v.model || '',
      }))
      document.querySelectorAll('.modal-overlay').forEach(m => m.remove())
      navigate('/service/jobs')
    })
    document.getElementById('v-warranty-btn')?.addEventListener('click', () => {
      sessionStorage.setItem('lamom_warranty_prefill', JSON.stringify({
        vehicleId: v.id, vin: v.vin || '', brand: v.brand || '', model: v.model || '',
      }))
      document.querySelectorAll('.modal-overlay').forEach(m => m.remove())
      navigate('/service/warranty-claim')
    })
    refreshBookingPanelForVehicle(v)
    refreshPdiPanel(v)
    refreshJobCardPanelForVehicle(v)
    refreshWarrantyPanelForVehicle(v)
    document.getElementById('v-reserve')?.addEventListener('click', async () => {
      try {
        await updateDocData('vehicles', v.id, { status: 'reserved' })
        v.status = 'reserved'; showToast('เปลี่ยนสถานะเป็น จองแล้ว', 'success')
        document.querySelector('.modal-overlay')?.remove(); updateStats(); applyFilter()
      } catch { showToast('เกิดข้อผิดพลาด','error') }
    })
    document.getElementById('v-status')?.addEventListener('click', () => openStatusModal(v))
    document.getElementById('v-qr')?.addEventListener('click', () => {
      openModal({
        title: '🔗 QR Code — ' + escHtml(v.brand) + ' ' + escHtml(v.model),
        size: 'sm',
        body: `
          <div style="text-align:center;padding:4px">
            <div style="background:#fff;border:1px solid var(--border);border-radius:8px;padding:14px;display:inline-block;margin-bottom:12px">
              <svg width="150" height="150" viewBox="0 0 150 150" xmlns="http://www.w3.org/2000/svg">
                <rect x="5" y="5" width="49" height="49" fill="#111" rx="2"/>
                <rect x="12" y="12" width="35" height="35" fill="#fff"/>
                <rect x="19" y="19" width="21" height="21" fill="#111"/>
                <rect x="96" y="5" width="49" height="49" fill="#111" rx="2"/>
                <rect x="103" y="12" width="35" height="35" fill="#fff"/>
                <rect x="110" y="19" width="21" height="21" fill="#111"/>
                <rect x="5" y="96" width="49" height="49" fill="#111" rx="2"/>
                <rect x="12" y="103" width="35" height="35" fill="#fff"/>
                <rect x="19" y="110" width="21" height="21" fill="#111"/>
                <rect x="60" y="5" width="8" height="8" fill="#111"/><rect x="76" y="5" width="8" height="8" fill="#111"/>
                <rect x="68" y="13" width="8" height="8" fill="#111"/><rect x="84" y="13" width="8" height="8" fill="#111"/>
                <rect x="60" y="21" width="8" height="8" fill="#111"/><rect x="76" y="21" width="8" height="8" fill="#111"/>
                <rect x="5" y="60" width="8" height="8" fill="#111"/><rect x="21" y="60" width="8" height="8" fill="#111"/>
                <rect x="37" y="68" width="8" height="8" fill="#111"/><rect x="5" y="76" width="8" height="8" fill="#111"/>
                <rect x="29" y="76" width="8" height="8" fill="#111"/><rect x="13" y="84" width="8" height="8" fill="#111"/>
                <rect x="60" y="60" width="8" height="8" fill="#111"/><rect x="76" y="68" width="8" height="8" fill="#111"/>
                <rect x="68" y="76" width="8" height="8" fill="#111"/><rect x="84" y="60" width="8" height="8" fill="#111"/>
                <rect x="60" y="84" width="8" height="8" fill="#111"/><rect x="76" y="84" width="8" height="8" fill="#111"/>
                <rect x="96" y="60" width="8" height="8" fill="#111"/><rect x="112" y="68" width="8" height="8" fill="#111"/>
                <rect x="128" y="60" width="8" height="8" fill="#111"/><rect x="120" y="76" width="8" height="8" fill="#111"/>
                <rect x="96" y="84" width="8" height="8" fill="#111"/><rect x="112" y="84" width="8" height="8" fill="#111"/>
                <rect x="60" y="96" width="8" height="8" fill="#111"/><rect x="76" y="104" width="8" height="8" fill="#111"/>
                <rect x="68" y="112" width="8" height="8" fill="#111"/><rect x="84" y="120" width="8" height="8" fill="#111"/>
                <rect x="60" y="128" width="8" height="8" fill="#111"/><rect x="84" y="104" width="8" height="8" fill="#111"/>
                <rect x="96" y="96" width="8" height="8" fill="#111"/><rect x="128" y="104" width="8" height="8" fill="#111"/>
                <rect x="112" y="112" width="8" height="8" fill="#111"/><rect x="128" y="128" width="8" height="8" fill="#111"/>
              </svg>
            </div>
            <div style="font-family:monospace;font-size:0.63rem;color:var(--text-muted);word-break:break-all;margin-bottom:12px;padding:0 4px">${escHtml(v.vin)}</div>
            <div style="background:var(--surface-2);border-radius:8px;padding:10px;text-align:left;font-size:0.76rem">
              <div style="display:flex;justify-content:space-between;padding:3px 0"><span style="color:var(--text-muted)">รุ่น</span><strong>${escHtml(carOf(v, true))}</strong></div>
              <div style="display:flex;justify-content:space-between;padding:3px 0"><span style="color:var(--text-muted)">สี</span><span>${escHtml(v.color)}</span></div>
              <div style="display:flex;justify-content:space-between;padding:3px 0"><span style="color:var(--text-muted)">สถานะ</span><span>${STATUS[v.status]?.label || escHtml(v.status)}</span></div>
              <div style="display:flex;justify-content:space-between;padding:3px 0"><span style="color:var(--text-muted)">ราคา</span><strong style="color:var(--success)">${formatCurrency(v.price)}</strong></div>
            </div>
            <div style="font-size:0.65rem;color:var(--text-muted);margin-top:8px">สแกน QR เพื่อดูข้อมูลรถคันนี้</div>
          </div>
        `
      })
    })
  }

  // (v1.0.460) รถ 1 คัน — ดูประวัติทั้งวงจร (จอง/PDI/ซ่อม/เคลมประกัน) ในหน้าเดียวกัน ไม่ต้องไล่ค้นทีละหน้า
  // ตามที่ขอ ("เบ็ดเสร็จจุดเดียว") — bookingByVin คำนวณไว้แล้วในสโคปด้านนอก (จับคู่ด้วย VIN จริง)
  // ส่วน PDI ผูก vehicleId จริงอยู่แล้ว (real FK) แต่ job_cards/warranty_claims เพิ่งเพิ่ม field vin ให้ใหม่
  // ในรอบนี้ (ก่อนหน้านี้ไม่มีเลย) จึงจับคู่ได้แม่นยำเฉพาะรายการที่เปิดผ่านปุ่มในหน้านี้นับจากนี้ไป
  function refreshBookingPanelForVehicle(v) {
    const el = document.getElementById('v-booking-panel')
    if (!el) return
    const b = v.vin ? bookingByVin[v.vin] : null
    if (!b) {
      el.innerHTML = `<div style="font-size:0.8rem;color:var(--text-muted)">📋 ยังไม่มีใบจอง</div>`
      if (v.status === 'available' || v.status === 'transit') suggestBookingForVehicle(v)
      return
    }
    el.innerHTML = `<div class="card" style="padding:8px 12px;font-size:0.8rem">📋 <strong>จองแล้ว</strong> — ${escHtml(b.custName || '-')} · ${escHtml(b.status || '-')}</div>`
  }
  // (v1.0.1249) รถว่าง/กำลังขนส่งที่ยังไม่ผูกใบจอง → บอกว่าควรให้ลูกค้าคนไหนที่จองรอ (จองก่อนได้ก่อน · รถเข้าก่อนออกก่อน)
  async function suggestBookingForVehicle(v) {
    let bks = [], ords = []
    try {
      ;[bks, ords] = await Promise.all([
        listDocs('bookings', companyScopeFilters(), 'createdAt', 'desc', 2000),
        listDocs('vehicle_orders', companyScopeFilters(), 'createdAt', 'desc', 500).catch(() => []),
      ])
    } catch { return }
    const el = document.getElementById('v-booking-panel')
    if (!el) return
    const b = bookingForVehicle({ bookings: bks, vehicles: stock, orders: ords, today: todayBangkok() }, v.id)
    if (!b) { el.innerHTML = `<div style="font-size:0.8rem;color:var(--text-muted)">📋 ยังไม่มีใบจอง · ไม่มีลูกค้าที่จองรอรุ่น/สีนี้ — ขายลูกค้าใหม่ได้เลย</div>`; return }
    el.innerHTML = `<div class="card" style="padding:8px 12px;font-size:0.8rem;display:flex;gap:8px;align-items:center;flex-wrap:wrap;border-color:var(--success)">
      <span style="flex:1 1 180px;min-width:0">🔑 <strong>คันนี้ควรให้</strong> ${escHtml(String(b.custName || '').trim() || 'ลูกค้า')}${b.salesName ? ` · ${escHtml(b.salesName)}` : ''}${b.bookingDate ? ` · จอง ${formatDate(b.bookingDate)}` : ''} <span style="color:var(--text-muted)">(จองรอรุ่น/สีนี้ก่อน)</span></span>
      <button type="button" class="btn btn-xs btn-secondary" id="v-open-bk">เปิดใบจอง</button>
    </div>`
    document.getElementById('v-open-bk')?.addEventListener('click', () => { document.querySelectorAll('.modal-overlay').forEach(m => m.remove()); navigate('/crm/bookings?id=' + encodeURIComponent(b.id)) })
  }
  async function refreshPdiPanel(v) {
    const el = document.getElementById('v-pdi-panel')
    if (!el) return
    let pdis = []
    try { pdis = await listDocs('pdi', companyScopeFilters(), 'startDate', 'desc', 2000) } catch { pdis = [] }
    if (!document.getElementById('v-pdi-panel')) return
    const p = pdis.find(x => x.vehicleId === v.id)
    if (!p) { el.innerHTML = `<div style="font-size:0.8rem;color:var(--text-muted)">🔧 ยังไม่มีประวัติ PDI</div>`; return }
    el.innerHTML = `<div class="card" style="padding:8px 12px;font-size:0.8rem">🔧 <strong>PDI</strong> — ${escHtml(p.status || '-')} · ช่าง ${escHtml(p.techName || '-')} · ${formatDate(p.startDate)}</div>`
  }
  async function refreshJobCardPanelForVehicle(v) {
    const el = document.getElementById('v-jobcard-panel')
    if (!el) return
    let jobs = []
    try { jobs = await listDocs('job_cards', companyScopeFilters(), 'createdAt', 'desc', 2000) } catch { jobs = [] }
    if (!document.getElementById('v-jobcard-panel')) return
    const matched = jobs.filter(j => !j.deleted && v.vin && j.vin === v.vin)
    if (!matched.length) { el.innerHTML = `<div style="font-size:0.8rem;color:var(--text-muted)">🗂️ ยังไม่มีประวัติ Job Card</div>`; return }
    el.innerHTML = `<div style="display:flex;flex-direction:column;gap:6px">
      ${matched.slice(0, 3).map(j => `<div class="card" style="padding:8px 12px;font-size:0.8rem">🗂️ ${escHtml(j.jobNo || '')} — ${escHtml(j.status || '-')} · ${formatDate(j.createdAt)}</div>`).join('')}
      ${matched.length > 3 ? `<div style="font-size:0.72rem;color:var(--text-muted)">และอีก ${matched.length - 3} รายการ</div>` : ''}
    </div>`
  }
  async function refreshWarrantyPanelForVehicle(v) {
    const el = document.getElementById('v-warranty-panel')
    if (!el) return
    let claims = []
    try { claims = await listDocs('warranty_claims', [], 'submitted', 'desc', 2000) } catch { claims = [] }
    if (!document.getElementById('v-warranty-panel')) return
    const matched = claims.filter(c => v.vin && c.vin === v.vin)
    if (!matched.length) { el.innerHTML = `<div style="font-size:0.8rem;color:var(--text-muted)">🛡 ยังไม่มีเคลมประกัน</div>`; return }
    el.innerHTML = `<div style="display:flex;flex-direction:column;gap:6px">
      ${matched.slice(0, 3).map(c => `<div class="card" style="padding:8px 12px;font-size:0.8rem">🛡 ${escHtml(c.issue || '-')} — ${escHtml(c.status || '-')} · ${formatDate(c.submitted)}</div>`).join('')}
      ${matched.length > 3 ? `<div style="font-size:0.72rem;color:var(--text-muted)">และอีก ${matched.length - 3} รายการ</div>` : ''}
    </div>`
  }

  function openStatusModal(v) {
    const { el, close } = openModal({
      title: '🔄 เปลี่ยนสถานะ', size: 'sm',
      body: `<div style="display:flex;flex-direction:column;gap:8px">
        ${Object.entries(STATUS).map(([k, s]) => `
          <button class="btn btn-secondary" data-st="${k}" style="justify-content:flex-start;gap:10px;${v.status===k?'border-color:var(--primary);background:var(--primary-dim)':''}">
            <span class="badge badge-${s.badge}">${s.label}</span>
          </button>
        `).join('')}
      </div>`,
      footer: `<button class="btn btn-secondary" id="vsc">ยกเลิก</button>`
    })
    el.querySelector('#vsc').addEventListener('click', close)
    el.querySelectorAll('[data-st]').forEach(btn => btn.addEventListener('click', async () => {
      try {
        if (btn.dataset.st === 'available') {
          const conflicts = await checkActiveLocks(v)
          if (conflicts.length) {
            showToast('⚠️ ห้ามปล่อยขาย — รถคันนี้ยังมีการจอง/ล็อคค้างอยู่: ' + conflicts.join(' · '), 'error')
            return
          }
        }
        // (v1.0.1315) รถที่สร้างจากใบสั่ง (กำลังขนส่ง) ตั้งวันรับรถเป็นวันสั่ง — พอรถมาถึงจริง (ออกจากสถานะขนส่ง)
        // ใช้วันนี้เป็นวันรับรถ อายุสต็อก/ดอกเบี้ยฟลอร์แพลนจะนับจากวันที่รถอยู่ที่โชว์รูมจริง
        const patch = { status: btn.dataset.st, ...(v.hold && ['available', 'sold'].includes(btn.dataset.st) ? { hold: null } : {}) }
        if (v.status === 'transit' && btn.dataset.st !== 'transit' && btn.dataset.st !== 'sold') patch.arrivedAt = todayBangkok()
        await updateDocData('vehicles', v.id, patch)
        Object.assign(v, patch); showToast(`เปลี่ยนสถานะเป็น ${STATUS[btn.dataset.st]?.label ?? '-'}`, 'success')
        close(); document.querySelector('.modal-overlay')?.remove(); updateStats(); applyFilter()
      } catch { showToast('เกิดข้อผิดพลาด','error') }
    }))
  }

  function openForm(existing = null) {
    const isEdit = !!existing, opened = { ...existing } // ค่าตอนเปิดฟอร์ม
    const { el, close } = openModal({
      title: isEdit ? `✏️ แก้ไขรถ` : '➕ เพิ่มรถใหม่',
      size: 'lg',
      body: `
        <div style="display:flex;flex-direction:column;gap:12px">
          <button type="button" class="btn btn-secondary btn-sm" id="vf-pick" style="align-self:flex-start;white-space:normal;text-align:left;max-width:100%">🚘 เลือกจาก Catalog (140 รุ่น) — เติมสเปก/ราคาอัตโนมัติ</button>
          <div class="grid-2">
            <div class="input-group"><label class="input-label">ยี่ห้อ *</label>
              <select class="input" id="vf-brand">
                ${keepOpt(existing?.brand, BRANDS, existing)}${BRANDS.map(b => `<option value="${__escA(b)}" ${existing?.brand===b?'selected':''}>${b}</option>`).join('')}
                <option value="other" ${(existing && !BRANDS.includes(existing.brand))?'selected':''}>อื่นๆ</option>
              </select>
              <input class="input" id="vf-brand-other" value="${escHtml((existing && !BRANDS.includes(existing.brand)) ? existing.brand : '')}" placeholder="ระบุยี่ห้อ..." style="margin-top:6px;display:${(existing && !BRANDS.includes(existing.brand)) ? 'block' : 'none'}">
            </div>
            <div class="input-group"><label class="input-label">รุ่น *</label><input class="input" id="vf-model" value="${escHtml(existing?.model||'')}" placeholder="เช่น S07"><span class="input-error" id="vf-model-e"></span></div>
          </div>
          <div class="grid-2">
            <div class="input-group"><label class="input-label">Variant</label><input class="input" id="vf-variant" value="${escHtml(existing?.variant||'')}" placeholder="เช่น AWD, Extended Range"></div>
            <div class="input-group"><label class="input-label">ปีรถ</label><input class="input" type="number" id="vf-year" value="${existing?.year||new Date().getFullYear()}"></div>
          </div>
          <div class="grid-2">
            <div class="input-group"><label class="input-label">สี</label><input class="input" id="vf-color" value="${escHtml(existing?.color||'')}" placeholder="เช่น ขาว Pearl"></div>
            <div class="input-group"><label class="input-label">VIN</label><input class="input" id="vf-vin" value="${escHtml(existing?.vin||'')}" placeholder="17 หลัก"></div>
          </div>
          <div class="grid-2">
            <div class="input-group"><label class="input-label">ราคาขาย (บาท)</label><input class="input" type="number" id="vf-price" value="${__escA(existing?.price||'')}"></div>
            <div class="input-group cost-only"><label class="input-label">ต้นทุน (บาท)</label><input class="input" type="number" id="vf-cost" value="${__escA(existing?.cost||'')}"></div>
          </div>
          <div class="grid-2">
            <div class="input-group"><label class="input-label">สถานะ</label>
              <select class="input" id="vf-status">
                ${keepOpt(existing?.status, Object.keys(STATUS))}${Object.entries(STATUS).map(([k,v]) => `<option value="${__escA(k)}" ${existing?.status===k?'selected':''}>${v.label}</option>`).join('')}
              </select>
            </div>
            <div class="input-group"><label class="input-label">ที่ตั้ง</label><input class="input" id="vf-loc" list="vf-locs" value="${escHtml(existing ? (existing.location || '') : getBranches()[0]||'โชว์รูมหลัก')}"><datalist id="vf-locs">${getBranches().map(b => `<option value="${__escA(b)}">`).join('')}<option value="ห้อง PDI"><option value="-"></datalist></div>
          </div>
          <div class="grid-2">
            <!-- เดิม new Date().toISOString().slice(0,10) คืนวันที่ตาม UTC เสมอ ทำให้ "วันนี้" ผิดไป 1 วันทุกครั้งที่
            เวลาไทยยังไม่ถึง 07:00 น. (เที่ยงคืน UTC ตรงกับเวลาไทย 07:00 น.) — แก้ให้ยึดวันที่ไทยจริงจาก todayBangkok() -->
            <div class="input-group"><label class="input-label">วันที่รับรถ</label><input class="input" type="date" id="vf-arrived" value="${existing?.arrivedAt||todayBangkok()}"></div>
            <div class="input-group"><label class="input-label">เลขไมล์ (km)</label><input class="input" type="number" id="vf-mileage" value="${__escA(existing?.mileage||0)}"></div>
          </div>
          <div class="dash-h" style="font-weight:700;font-size:0.78rem;color:var(--primary);margin:6px 0 2px;border-bottom:1px solid var(--border-subtle);padding-bottom:3px"><span class="fx-chip fx-chip-sm">📅</span> ไทม์ไลน์รถ (ไม่บังคับ)</div>
          <div class="grid-2">
            <div class="input-group"><label class="input-label">วันที่สั่งซื้อ</label><input class="input" type="date" id="vf-order" value="${__escA(existing?.orderDate||'')}"></div>
            <div class="input-group"><label class="input-label">วันที่ตัดฟอร์แพลน</label><input class="input" type="date" id="vf-floorplan" value="${__escA(existing?.floorPlanCutDate||'')}"></div>
          </div>
          <div class="grid-2">
            <div class="input-group"><label class="input-label">วันที่คีย์ขาย</label><input class="input" type="date" id="vf-sale" value="${__escA(existing?.saleDate||'')}"></div>
            <div class="input-group"><label class="input-label">วันที่ส่งมอบ</label><input class="input" type="date" id="vf-delivery" value="${__escA(existing?.deliveryDate||'')}"></div>
          </div>
          <div class="input-group"><label class="input-label">หมายเหตุ</label><input class="input" id="vf-notes" value="${escHtml(existing?.notes||'')}"></div>
        </div>
      `,
      footer: `<button class="btn btn-secondary" id="vfc">ยกเลิก</button><button class="btn btn-primary" id="vfs">💾 บันทึก</button>`
    })
    el.querySelector('#vf-brand')?.addEventListener('change', e => {
      el.querySelector('#vf-brand-other').style.display = e.target.value === 'other' ? 'block' : 'none'
    })
    el.querySelector('#vf-pick')?.addEventListener('click', () => pickVehicle(v => {
      const bsel = el.querySelector('#vf-brand')
      if (![...bsel.options].some(o => o.value === v.brand)) { const o = document.createElement('option'); o.value = v.brand; o.textContent = v.brand; bsel.insertBefore(o, bsel.firstChild) }
      bsel.value = v.brand
      el.querySelector('#vf-model').value = v.model
      el.querySelector('#vf-variant').value = v.variant
      if (!el.querySelector('#vf-price').value) el.querySelector('#vf-price').value = v.price || ''
      el.querySelector('#vf-year').value = v.year || el.querySelector('#vf-year').value
    }))
    el.querySelector('#vfc').addEventListener('click', close)
    el.querySelector('#vfs').addEventListener('click', async () => {
      const model = el.querySelector('#vf-model').value.trim()
      if (!model) { el.querySelector('#vf-model-e').textContent = 'กรุณาระบุ'; return }
      const brandSel = el.querySelector('#vf-brand').value
      const brandOther = el.querySelector('#vf-brand-other').value.trim()
      if (brandSel === 'other' && !brandOther) { showToast('❗ กรุณาระบุชื่อยี่ห้อ', 'error'); return }
      const btn = el.querySelector('#vfs'); btn.disabled = true; btn.innerHTML = '<span class="spinner spinner-sm"></span>'
      const data = {
        brand: brandSel === 'other' ? brandOther : brandSel,
        model, variant: el.querySelector('#vf-variant').value,
        year: Number(el.querySelector('#vf-year').value),
        color: el.querySelector('#vf-color').value,
        vin: el.querySelector('#vf-vin').value.trim(),
        price: Number(el.querySelector('#vf-price').value) || 0,
        cost: Number(el.querySelector('#vf-cost').value) || 0,
        status: el.querySelector('#vf-status').value,
        location: el.querySelector('#vf-loc').value,
        arrivedAt: el.querySelector('#vf-arrived').value,
        mileage: Number(el.querySelector('#vf-mileage').value) || 0,
        // (v1.0.519) ไทม์ไลน์รถละเอียดขึ้น — วันสั่งซื้อ/ตัดฟอร์แพลน/คีย์ขาย/ส่งมอบ ไม่บังคับกรอก (ปล่อยว่าง
        // ได้ถ้ายังไม่ถึงขั้นตอนนั้น) เก็บเป็น null แทน '' เพื่อไม่ให้ formatDate() ขึ้น NaN/Invalid Date
        orderDate: el.querySelector('#vf-order').value || null,
        floorPlanCutDate: el.querySelector('#vf-floorplan').value || null,
        saleDate: el.querySelector('#vf-sale').value || null,
        deliveryDate: el.querySelector('#vf-delivery').value || null,
        notes: el.querySelector('#vf-notes').value.trim(),
      }
      try {
        if (isEdit) {
          if (data.status === 'available' && existing.status !== 'available') {
            const conflicts = await checkActiveLocks({ ...existing, ...data })
            if (conflicts.length) {
              showToast('⚠️ ห้ามปล่อยขาย — รถคันนี้ยังมีการจอง/ล็อคค้างอยู่: ' + conflicts.join(' · '), 'error')
              btn.disabled = false; btn.innerHTML = '💾 บันทึก'
              return
            }
          }
          const patch = onlyChanged(data, opened); if (Object.keys(patch).length) await updateDocData('vehicles', existing.id, patch); Object.assign(existing, patch)
        }
        else {
          // Phase 2 หลายบริษัท — ติด companyId ของบริษัทหลักที่พนักงานคนรับรถเข้าสังกัดอยู่ (ถ้ามี) รถเดิม
          // ที่ไม่มี companyId ยังเห็นได้ทุกคนเหมือนเดิม (ไม่ถูกกรองออก)
          const payload = { ...data, companyId: myEffectiveCompanyId() }
          const id = await createDoc('vehicles', payload); stock.unshift({ ...payload, id })
        }
        showToast(isEdit ? 'แก้ไขแล้ว' : '✅ เพิ่มรถแล้ว', 'success')
        close(); updateStats(); applyFilter()
      } catch { showToast('บันทึกไม่สำเร็จ','error') }
    })
  }

  // ── Page HTML ─────────────────────
  container.innerHTML = `
    <div class="page-content animate-slide fx-page">
      <section class="fx-hero fx-compact">
      <div class="page-header">
        <div>
          <div class="page-title">📦 สต็อกรถยนต์</div>
          <div style="display:flex;gap:12px;align-items:center">
            <span class="page-subtitle" id="stock-total">กำลังโหลด...</span>
            <span style="font-size:0.8rem;color:var(--accent)" id="stock-value"></span>
          </div>
        </div>
        <div class="page-actions">
          <button class="btn btn-ghost btn-sm" id="view-toggle-btn">${viewMode === 'table' ? '🃏 แบบการ์ด' : '📋 แบบตาราง'}</button>
          <button class="btn btn-ghost btn-sm" id="stock-trash-btn" title="ดูรายการที่ลบไป และกดกู้คืน">♻️ รายการที่ลบ</button>
          <button class="btn btn-secondary btn-sm" id="stock-import-btn">📂 นำเข้า Excel</button>
          <button class="btn btn-secondary btn-sm" id="stock-export-btn">📥 ส่งออก</button>
          <button class="btn btn-primary" id="add-stock-btn">+ เพิ่มรถ</button>
        </div>
      </div>
      </section>

      <div id="stock-backfill-banner"></div>

      <!-- Status Stats = ตัวกรองสถานะในตัว (เดิมมีปุ่มกรองสถานะชุดเดียวกันซ้ำอีกแถวในกล่องค้นหา) -->
      <div class="chip-scroll" style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:16px;overflow-x:auto">
        <div class="card sf-card sf-on" data-sf="all" style="padding:8px 14px;cursor:pointer;display:flex;align-items:center;gap:8px;flex-shrink:0;transition:all 150ms">
          <span id="vstat-all" style="font-size:1.2rem;font-weight:700">0</span>
          <span style="font-size:0.78rem;color:var(--text-muted)">ทั้งหมด</span>
        </div>
        <div class="card sf-card" data-sf="aged" title="รถพร้อมขายที่อยู่ในสต็อก 60 วันขึ้นไป — ควรเร่งขาย/จัดโปร" style="padding:8px 14px;cursor:pointer;display:none;align-items:center;gap:8px;flex-shrink:0;transition:all 150ms;border-color:var(--warning)">
          <span id="vstat-aged" style="font-size:1.2rem;font-weight:700;color:var(--warning)">0</span>
          <span style="font-size:0.78rem;color:var(--text-muted)">⏳ ค้าง 60 วัน+</span>
        </div>
        <div class="card sf-card" data-sf="oldyear" title="รถพร้อมขายที่ปีรถเก่ากว่าปีนี้ — ขึ้นปีใหม่แล้วขายยากขึ้น ควรจัดโปร/เร่งปล่อย" style="padding:8px 14px;cursor:pointer;display:none;align-items:center;gap:8px;flex-shrink:0;transition:all 150ms;border-color:var(--danger)">
          <span id="vstat-oldyear" style="font-size:1.2rem;font-weight:700;color:var(--danger)">0</span>
          <span style="font-size:0.78rem;color:var(--text-muted)">📅 รถปี ${Number(todayBangkok().slice(0, 4)) - 1} ลงไป</span>
        </div>
        ${Object.entries(STATUS).map(([k,v]) => `
          <div class="card sf-card" data-sf="${k}" style="padding:8px 14px;cursor:pointer;display:flex;align-items:center;gap:8px;flex-shrink:0;transition:all 150ms">
            <span id="vstat-${k}" style="font-size:1.2rem;font-weight:700;color:var(--${v.badge})">0</span>
            <span style="font-size:0.78rem;color:var(--text-muted)">${v.label}</span>
          </div>
        `).join('')}
      </div>

      <!-- Filter Bar -->
      <div class="card mb-4" style="padding:12px 16px">
        <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center">
          <div style="position:relative;flex:1;min-width:180px">
            <span style="position:absolute;left:10px;top:50%;transform:translateY(-50%);color:var(--text-muted)">🔍</span>
            <input class="input" id="stock-search" placeholder="ค้นหา ยี่ห้อ รุ่น สี VIN..." style="padding-left:32px">
          </div>
          <select class="input" id="brand-filter" style="width:140px">
            <option value="all">ทุกยี่ห้อ</option>
          </select>
        </div>
      </div>
      <div style="font-size:0.8rem;color:var(--text-muted);margin-bottom:8px" id="stock-filtered"></div>

      <!-- Content -->
      <div id="stock-content">
        ${[...Array(5)].map(() => `<div class="skeleton" style="height:44px;border-radius:6px;margin-bottom:8px"></div>`).join('')}
      </div>
    </div>
  `

  if (!document.getElementById('stock-style')) {
    const s = document.createElement('style')
    s.id = 'stock-style'
    s.textContent = `.stock-row:hover td{background:var(--surface-2)}`
    document.head.appendChild(s)
  }

  document.getElementById('add-stock-btn').addEventListener('click', () => openForm())
  document.getElementById('stock-search').addEventListener('input', e => { search = e.target.value.toLowerCase(); applyFilter() })
  // (v1.0.1053) เปิดมาพร้อมคำค้น (/dms/stock?q=...) จาก LAMI หรือช่องค้นหา
  { const q0 = new URLSearchParams(location.search).get('q'); if (q0) { document.getElementById('stock-search').value = q0; search = q0.toLowerCase(); applyFilter() } }
  document.getElementById('brand-filter').addEventListener('change', e => { brandFilter = e.target.value; applyFilter() })
  document.getElementById('view-toggle-btn').addEventListener('click', () => {
    viewMode = viewMode === 'table' ? 'card' : 'table'
    try { localStorage.setItem('lamom.stockView', viewMode) } catch {}
    document.getElementById('view-toggle-btn').textContent = viewMode === 'table' ? '🃏 แบบการ์ด' : '📋 แบบตาราง'
    applyFilter()
  })
  document.getElementById('stock-import-btn').addEventListener('click', () => {
    openImportModal({
      title: 'นำเข้ารถเข้าสต็อก',
      columns: STOCK_IMPORT_COLS,
      onImport: async (rows) => {
        // เช็ค VIN ซ้ำกับรถทั้งหมดในระบบ (ไม่ใช่แค่ที่หน้านี้โหลดไว้) — ถ้าโหลดไม่ได้ใช้เท่าที่มี
        let all = stock
        try { all = (await listAllDocs('vehicles', companyScopeFilters(), 'arrivedAt', 'desc', 500)).filter(v => !v.deleted) } catch {}
        const plan = planStockImport(rows, all, { today: todayBangkok(), defaultLocation: getBranches()[0] || '' })
        let added = 0, failed = 0
        for (const doc of plan.creates) {
          try { await createDoc('vehicles', { ...doc, companyId: myEffectiveCompanyId() }); added++ } catch { failed++ }
        }
        showToast(`นำเข้ารถ ${added} คัน${plan.skipped.length ? ` · ข้าม ${plan.skipped.length}` : ''}${failed ? ` · พลาด ${failed}` : ''}`, failed ? 'warning' : 'success', 8000)
        if (plan.skipped.length) {
          openModal({
            title: `⚠️ ข้าม ${plan.skipped.length} แถว`, size: 'md',
            body: `<div class="table-wrap" style="max-height:320px;overflow:auto"><table><thead><tr><th>แถว</th><th>รถ</th><th>เหตุผล</th></tr></thead><tbody>
              ${plan.skipped.map(d => `<tr><td>${d.row}</td><td>${escHtml(d.name)}</td><td style="font-size:0.75rem">${escHtml(d.reason)}</td></tr>`).join('')}
              </tbody></table></div>`,
          })
        }
      },
    })
  })

  document.getElementById('stock-trash-btn').addEventListener('click', () => openTrash('vehicles'))
  document.getElementById('stock-export-btn').addEventListener('click', () => {
    if (!stock.length) return
    // เดิม new Date().toISOString().slice(0,10) คืนวันที่ตาม UTC เสมอ ทำให้ "วันนี้" ผิดไป 1 วันทุกครั้งที่
    // เวลาไทยยังไม่ถึง 07:00 น. (เที่ยงคืน UTC ตรงกับเวลาไทย 07:00 น.) — แก้ให้ยึดวันที่ไทยจริงจาก todayBangkok()
    exportToExcel(costRows(stock.map(v => ({ ยี่ห้อ:v.brand, รุ่น:v.model, Variant:v.variant, ปี:v.year, สี:v.color, VIN:v.vin, ราคา:v.price, ต้นทุน:v.cost, กำไร:v.price && v.cost ? v.price - v.cost : '', สถานะ:STATUS[v.status]?.label||v.status, ที่ตั้ง:v.location, สั่งซื้อ:v.orderDate?formatDate(v.orderDate):'-', ตัดฟอร์แพลน:v.floorPlanCutDate?formatDate(v.floorPlanCutDate):'-', รับมา:formatDate(v.arrivedAt), คีย์ขาย:v.saleDate?formatDate(v.saleDate):'-', ส่งมอบ:v.deliveryDate?formatDate(v.deliveryDate):'-' }))), `stock-${todayBangkok()}.xlsx`, 'สต็อกรถ')
  })
  document.querySelectorAll('.sf-card[data-sf]').forEach(card => card.addEventListener('click', () => {
    // กดการ์ดที่เลือกอยู่ซ้ำ = กลับไปดูทั้งหมด
    statusFilter = statusFilter === card.dataset.sf ? 'all' : card.dataset.sf
    document.querySelectorAll('.sf-card').forEach(c => c.classList.toggle('sf-on', c.dataset.sf === statusFilter))
    applyFilter()
  }))
  // (v1.0.2458) เปิดมาพร้อมตัวกรอง (/dms/stock?f=oldyear|aged|available…) จาก LAMI
  { const f0 = new URLSearchParams(location.search).get('f'); if (f0 && document.querySelector(`.sf-card[data-sf="${CSS.escape(f0)}"]`)) { statusFilter = f0; document.querySelectorAll('.sf-card').forEach(c => c.classList.toggle('sf-on', c.dataset.sf === statusFilter)); applyFilter() } }

  return function cleanupStock() { unsubStock(); offCompanyFilter() }
}

function dRow(icon, label, value) {
  return `<div style="font-size:0.83rem;display:flex;gap:6px"><span>${icon}</span><span style="color:var(--text-muted);min-width:80px;flex-shrink:0">${label}</span><span style="color:var(--text-2)">${value}</span></div>`
}

function colorDot(color = '') {
  const map = { ขาว:'#f5f5f5', น้ำเงิน:'#1976D2', แดง:'#E53935', ดำ:'#212121', เทา:'#9E9E9E', เขียว:'#43A047', เงิน:'#BDBDBD', ทอง:'#FDD835' }
  for (const [k, v] of Object.entries(map)) { if (color.includes(k)) return v }
  return '#6B7280'
}

// (v1.0.2379) มูลค่าสต็อกพร้อมขาย — เดิมรวมแค่ "ต้นทุน" รถที่ยังไม่ใส่ทุนนับเป็น 0 เลยขึ้น ฿0 ทั้งที่มีรถราคาล้านกว่า
// ใส่ทุนครบ → มูลค่าตามทุน · ยังไม่ครบ → มูลค่าตามราคาขาย พร้อมบอกว่ากี่คันยังไม่ใส่ทุน · ไม่มีรถพร้อมขาย → บอกตรงๆ
export function stockValueText(avail) {
  if (!avail.length) return 'ยังไม่มีรถพร้อมขาย'
  const noCost = avail.filter(v => !(Number(v.cost) > 0)).length
  if (!noCost && seesCost()) return `มูลค่าสต็อก (ทุน): ${formatCurrency(avail.reduce((s, v) => s + Number(v.cost), 0))}`
  const price = avail.reduce((s, v) => s + (Number(v.price) || 0), 0)
  if (!price) return `พร้อมขาย ${avail.length} คัน · ยังไม่ใส่ราคา`
  return `มูลค่าพร้อมขาย (ราคาขาย): ${formatCurrency(price)}` + (noCost < avail.length ? ` · ยังไม่ใส่ทุน ${noCost} คัน` : '')
}
