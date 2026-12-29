import { keepOpt } from '../../utils/keepOpt.js'
import { mineRows } from '../../utils/sellerView.js'
import { UNKNOWN_STATUS } from '../../utils/unknownStatus.js'
import { formatCurrency, formatDate, todayBangkok, daysFromToday } from '../../utils/format.js'
import { openModal, confirmDialog } from '../../utils/modal.js'
import { showToast } from '../../core/store.js'
import { exportToExcel } from '../../utils/importExport.js'
import { listLive, createDoc, updateDocData, readDoc, setDocData, seedDemoData } from '../../core/db.js'
import { companyScopeFilters, myEffectiveCompanyId } from '../../core/companyScope.js'
import { escHtml as __escA } from '../../utils/escape.js'
import { renderKeepFocus } from '../../utils/keepFocus.js'
import { escHtml } from '../../utils/escape.js'
import { kpi } from '../../utils/kpiCard.js'
import { carOf } from '../../utils/carLabel.js'
import { callLink } from '../../utils/callLink.js'
import { warrantyRows, termOf, brandKey } from '../../utils/warrantyRows.js'

const WARRANTY_STATUS = {
  active:   { label: 'มีผล', color: 'success' },
  expiring: { label: 'ใกล้หมด', color: 'warning' },
  expired:  { label: 'หมดอายุ', color: 'danger' },
  claimed:  { label: 'เคลม', color: 'primary' },
  void:     { label: 'ยกเลิก', color: 'secondary' },
  unset:    { label: 'ยังไม่ตั้งเงื่อนไข', color: 'secondary' },
}

const WARRANTY_TYPES = {
  factory:   { label: 'รับประกันโรงงาน', icon: '🏭' },
  dealer:    { label: 'รับประกันจากตัวแทน', icon: '🏪' },
  extended:  { label: 'รับประกันเพิ่มเติม', icon: '🛡' },
  parts:     { label: 'รับประกันอะไหล่', icon: '🔩' },
  gear:      { label: 'ของแต่ง / ที่ชาร์จ', icon: '🧩' },
  battery:   { label: 'รับประกันแบตเตอรี่ EV', icon: '🔋' },
}

const CLAIM_STATUS = {
  pending:  { label: 'รอดำเนินการ', color: 'warning' },
  approved: { label: 'อนุมัติ', color: 'success' },
  rejected: { label: 'ปฏิเสธ', color: 'danger' },
  closed:   { label: 'ปิด', color: 'secondary' },
}

// สถานะฝั่ง warranty_claims (WarrantyClaim.js) — ใช้แค่แสดง badge เชื่อมสถานะ ไม่ใช่สถานะของ collection นี้
const MFG_CLAIM_STATUS = {
  draft: 'ร่าง', submitted: 'ส่งค่ายแล้ว', approved: 'ค่ายอนุมัติ', rejected: 'ค่ายปฏิเสธ', reimbursed: 'รับเงินคืนแล้ว',
}


function addDays(d, n) { const dt = new Date(d); dt.setDate(dt.getDate() + n); return dt }
const daysLeft = endDate => daysFromToday(endDate)


// ดึงประกันจริงทั้งหมด (บันทึกไว้จริง + คำนวณสดจากใบจองที่ส่งมอบแล้วแต่ยังไม่มีเอกสารประกันของตัวเอง) — เดิม
// อยู่ในตัว WarrantyManagementPage() เท่านั้น แยกออกมาเป็น export ระดับโมดูล (v1.0.359) เพื่อให้
// WarrantyExpiry.js เรียกใช้ข้อมูลจริงชุดเดียวกันได้ ไม่ต้องมีคอลเลกชัน warranty_expiry_vehicles แยกที่ไม่มี
// ใครเขียนจริงอีกต่อไป (เดิมเป็นข้อมูล seed ตายตัว ไม่ sync กับใบจองจริงเลยเหมือนไฟล์นี้ทำอยู่แล้ว)
export const loadWarrantyTerms = () => readDoc('service_settings', 'warranty_terms').catch(() => null)

export async function loadWarranties() {
  const stored = await listLive('vehicle_warranties', companyScopeFilters(), 'endDate', 'asc', 500)
  let bookings = []
  try {
    bookings = await mineRows(listLive('bookings', [['status', '==', 'ส่งมอบแล้ว'], ...companyScopeFilters()], 'createdAt', 'desc', 500), 'salesName')
  } catch (e) {}
  return warrantyRows(stored, bookings, await loadWarrantyTerms())
}

// บันทึกการแก้ไข/เพิ่มเติมประกัน — ถ้าเป็นประกัน "virtual" (คำนวณสดจากใบจอง ยังไม่มีเอกสารจริง) จะสร้างเอกสาร
// จริงใน vehicle_warranties ให้ครั้งแรกที่มีคนแก้ไข (promote จาก virtual → stored)
export async function persistWarranty(w, fields) {
  if (w._source === 'booking') {
    const { _source, id, ...rest } = w
    const newId = await createDoc('vehicle_warranties', { ...rest, sourceBookingId: w.sourceBookingId, ...fields, companyId: myEffectiveCompanyId() })
    return newId
  }
  if (Object.keys(fields).length) await updateDocData('vehicle_warranties', w.id, fields)
  return w.id
}

export default async function WarrantyManagementPage(container) {
  const myGen = container.__routerGen
  seedDemoData()
  let tab = 'warranties'
  let statusFilter = 'all'
  let typeFilter = 'all'
  let searchQ = ''
  let warranties = []
  let claims = []
  let mfgClaimsByPlate = {}
  let loading = true

  // (v1.0.482) เชื่อมสถานะกับ warranty_claims (WarrantyClaim.js /service/warranty-claim — workflow เคลม
  // เงินคืนจากค่ายรถ คำนวณค่าอะไหล่+ค่าแรงเอง) ตามที่เจ้าของยืนยัน "เชื่อมสถานะเท่านั้น ไม่รวมสคีมา" — สอง
  // ระบบนี้ทำงานคนละอย่างจริง (ที่นี่เป็นแค่ตั๋วเก็บเรื่องร้องเรียนช่วงประกัน ไม่มีการคำนวณเงิน) จับคู่แบบ
  // best-effort ด้วยทะเบียนรถ (ฟิลด์เดียวที่ทั้งสอง collection มีร่วมกัน) แสดงเป็น badge เสริมเท่านั้น
  function normPlate(p) { return String(p || '').replace(/\s/g, '').toLowerCase() }
  async function loadMfgClaims() {
    try {
      const rows = await listLive('warranty_claims', [], 'submitted', 'desc', 500)
      mfgClaimsByPlate = {}
      rows.forEach(c => { const p = normPlate(c.plate); if (p && !mfgClaimsByPlate[p]) mfgClaimsByPlate[p] = c })
    } catch { mfgClaimsByPlate = {} }
  }

  async function loadData() {
    loading = true
    try {
      warranties = await loadWarranties()
      claims = await listLive('warranty_service_claims', [], 'date', 'desc', 500)
      await loadMfgClaims()
    } catch (e) { warranties = []; claims = [] }
    loading = false
    if (container.__routerGen === myGen) renderPage()
  }

  function claimCount(warrantyId) { return claims.filter(c => c.warrantyId === warrantyId).length }

  function getWarrantyStatus(w) {
    // สถานะจริงที่ตั้งไว้แล้ว (เคลม/ยกเลิก) ต้องมาก่อนเสมอ — เดิมฟังก์ชันนี้คำนวณจากวันที่ล้วนๆ ทำให้ประกันที่
    // เคลมไปแล้ว (status:'claimed') หรือถูกยกเลิก (status:'void') ที่วันหมดอายุยังไม่ถึง/ใกล้ถึง ถูกแสดงเป็น
    // 'active'/'expiring' ผิดๆ ทับสถานะจริงที่ตั้งใจบันทึกไว้
    if (w.status === 'claimed' || w.status === 'void') return w.status
    const days = daysLeft(w.endDate)
    if (days < 0) return 'expired'
    if (days <= 90) return 'expiring'
    return w.status
  }

  function filtered() {
    return warranties.filter(w => {
      const s = getWarrantyStatus(w)
      if (statusFilter !== 'all' && s !== statusFilter) return false
      if (typeFilter !== 'all' && w.type !== typeFilter) return false
      if (searchQ) {
        const q = searchQ.toLowerCase()
        if (!w.customerName.includes(searchQ) && !w.vehiclePlate.toLowerCase().includes(q) && !w.model.toLowerCase().includes(q)) return false
      }
      return true
    })
  }

  function renderPage() {
    if (loading) {
      container.innerHTML = `<div class="page-content"><div class="empty-state"><div class="empty-icon">⏳</div><div class="empty-title">กำลังโหลด...</div></div></div>`
      return
    }
    const list = filtered()
    const activeCount = warranties.filter(w => getWarrantyStatus(w) === 'active').length
    const expiringCount = warranties.filter(w => getWarrantyStatus(w) === 'expiring').length
    const expiredCount = warranties.filter(w => getWarrantyStatus(w) === 'expired').length
    const pendingClaims = claims.filter(c => c.status === 'pending').length

    renderKeepFocus(container, `
      <div class="page-content animate-slide fx-page">
        <section class="fx-hero fx-compact">
        <div class="page-header">
          <div>
            <div class="page-title">🛡 การรับประกัน</div>
            <div class="page-subtitle">จัดการรับประกันและการเคลมสินค้า</div>
          </div>
          <div class="page-actions">
            <button class="btn btn-secondary" id="terms-btn">⚙️ เงื่อนไขต่อยี่ห้อ</button>
            <button class="btn btn-secondary" id="export-btn">📥 ส่งออก</button>
            <button class="btn btn-primary" id="add-btn">+ เพิ่มรับประกัน</button>
          </div>
        </div>
        </section>

        <!-- KPIs -->
        <div class="kpi-grid" style="grid-template-columns:repeat(4,1fr);margin-bottom:20px">
          ${kpi('✅ มีผล', activeCount, 'success')}
          ${kpi('⚠️ ใกล้หมด', expiringCount, 'warning')}
          ${kpi('❌ หมดอายุ', expiredCount, 'danger')}
          ${kpi('📋 เคลมรอดำเนิน', pendingClaims, 'primary')}
        </div>

        ${(() => { const n = warranties.filter(w => w.status === 'unset').length; return n ? `<button type="button" class="btn btn-warning" id="terms-warn" style="width:100%;margin-bottom:12px;padding:12px;white-space:normal">⚠️ ${n} คันยังไม่รู้วันหมดรับประกัน กดเพื่อใส่จำนวนปีของแต่ละยี่ห้อครั้งเดียว</button>` : '' })()}

        <!-- Tabs -->
        <div style="display:flex;gap:4px;margin-bottom:16px">
          ${[['warranties','🛡 รับประกันทั้งหมด'],['claims','📋 ประวัติการเคลม'],['expiring','⚠️ ใกล้หมดอายุ']].map(([t,l]) => `<button class="btn btn-sm ${tab===t?'btn-primary':'btn-secondary'} tab-btn" data-t="${t}">${l}</button>`).join('')}
        </div>

        ${tab === 'warranties' ? renderWarranties(list) : tab === 'claims' ? renderClaims() : renderExpiring()}
      </div>
    `)

    document.querySelectorAll('.tab-btn').forEach(b => b.addEventListener('click', () => { tab = b.dataset.t; renderPage() }))
    ;['terms-btn', 'terms-warn'].forEach(i => document.getElementById(i)?.addEventListener('click', openTerms))
    document.getElementById('add-btn')?.addEventListener('click', () => openWarrantyForm(null))
    document.getElementById('export-btn')?.addEventListener('click', () => { exportToExcel(list.map(w => ({ ID: w.id, ลูกค้า: w.customerName, ทะเบียน: w.vehiclePlate, รุ่น: w.model, ประเภท: WARRANTY_TYPES[w.type]?.label, วันหมด: w.endDate, สถานะ: WARRANTY_STATUS[getWarrantyStatus(w)]?.label })), 'warranty_report') })
    document.getElementById('search-w')?.addEventListener('input', e => { searchQ = e.target.value; renderPage() })
    document.getElementById('status-filter')?.addEventListener('change', e => { statusFilter = e.target.value; renderPage() })
    document.getElementById('type-filter')?.addEventListener('change', e => { typeFilter = e.target.value; renderPage() })
    document.querySelectorAll('.open-w-btn').forEach(b => b.addEventListener('click', () => { const w = warranties.find(x => x.id === b.dataset.id); if (w) openWarrantyDetail(w) }))
    document.querySelectorAll('.claim-btn').forEach(b => b.addEventListener('click', () => { const w = warranties.find(x => x.id === b.dataset.id); if (w) openClaimForm(w) }))
    document.querySelectorAll('.claim-action-btn').forEach(b => b.addEventListener('click', async () => {
      const c = claims.find(x => x.id === b.dataset.id)
      if (!c) return
      try {
        await updateDocData('warranty_service_claims', c.id, { status: b.dataset.action })
        showToast(`✅ อัปเดตสถานะเคลมแล้ว`, 'success')
        await loadData()
      } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
    }))
  }

  async function openTerms() {
    const terms = await loadWarrantyTerms(), seen = new Map()
    for (const b of [...(terms?.brands || []).map(x => x.brand), ...warranties.map(w => w.brand)]) if (brandKey(b) && !seen.has(brandKey(b))) seen.set(brandKey(b), b)
    const brands = [...seen.values()]
    if (!brands.length) { showToast('ยังไม่มีรถที่ส่งมอบแล้วในระบบ', 'info'); return }
    openModal({
      title: '⚙️ รับประกันตัวรถต่อยี่ห้อ', size: 'sm',
      body: `<div style="font-size:0.8rem;color:var(--text-muted);margin-bottom:10px">ใส่ตามสมุดรับประกันของแต่ละยี่ห้อ นับจากวันส่งมอบ รถคันที่เงื่อนไขต่างออกไปแก้รายคันได้</div>
        ${brands.map((b, i) => { const t = termOf(terms, b); return `<div style="display:grid;grid-template-columns:1fr 70px 110px;gap:8px;align-items:center;margin-bottom:8px"><b style="min-width:0;overflow-wrap:anywhere">${escHtml(b)}</b>
          <input class="input" type="number" min="0" step="1" id="wt-y${i}" placeholder="ปี" aria-label="จำนวนปี ${__escA(b)}" value="${t?.years || ''}"><input class="input" type="number" min="0" id="wt-k${i}" placeholder="กม." aria-label="ระยะทาง ${__escA(b)}" value="${t?.km || ''}"></div>` }).join('')}`,
      confirmText: '💾 บันทึก',
      async onConfirm() {
        const val = id => Number(document.getElementById(id)?.value) || 0
        const out = brands.map((brand, i) => ({ brand, years: val('wt-y' + i), km: val('wt-k' + i) })).filter(x => x.years > 0)
        try { await setDocData('service_settings', 'warranty_terms', { brands: out }) } catch { showToast('บันทึกไม่สำเร็จ', 'error'); return false }
        showToast('✅ บันทึกเงื่อนไขรับประกันแล้ว', 'success'); await loadData()
      },
    })
  }

  function renderWarranties(list) {
    return `
      <!-- Filters -->
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px;align-items:center">
        <input class="input" id="search-w" placeholder="🔍 ค้นหา ชื่อ/ทะเบียน/รุ่น..." value="${escHtml(searchQ)}" style="width:220px">
        <select class="input" id="status-filter" style="width:150px">
          <option value="all">สถานะทั้งหมด</option>
          ${Object.entries(WARRANTY_STATUS).map(([k,v]) => `<option value="${__escA(k)}" ${statusFilter===k?'selected':''}>${v.label}</option>`).join('')}
        </select>
        <select class="input" id="type-filter" style="width:170px">
          <option value="all">ประเภทรับประกันทั้งหมด</option>
          ${Object.entries(WARRANTY_TYPES).map(([k,v]) => `<option value="${__escA(k)}" ${typeFilter===k?'selected':''}>${v.icon} ${v.label}</option>`).join('')}
        </select>
      </div>

      <div class="card tbl-cards-wrap" style="padding:0;overflow:hidden">
        <div class="table-wrap"><table class="table tbl-cards">
          <thead><tr>
            <th>รหัส</th><th>ลูกค้า</th><th>รถ</th><th>ประเภท</th>
            <th>วันหมดอายุ</th><th>เหลือ</th><th>เคลม</th><th>สถานะ</th><th>การจัดการ</th>
          </tr></thead>
          <tbody>
            ${list.map(w => {
              const s = getWarrantyStatus(w)
              const st = WARRANTY_STATUS[s]
              const days = daysLeft(w.endDate)
              const tp = WARRANTY_TYPES[w.type]
              return `<tr>
                <td><span style="font-family:monospace;font-size:0.8rem">${escHtml(w.id)}</span></td>
                <td>
                  <div style="font-weight:600;font-size:0.85rem">${escHtml(w.customerName)}</div>
                  <div style="font-size:0.73rem;color:var(--text-muted)">${callLink(w.phone, w.customerName, { icon: '' })}</div>
                </td>
                <td>
                  <div style="font-weight:600;font-size:0.85rem">${escHtml(w.vehiclePlate)}</div>
                  <div style="font-size:0.73rem;color:var(--text-muted)">${escHtml(carOf(w))} ${w.year}</div>
                </td>
                <td><span style="font-size:0.82rem">${tp?.icon ?? ''} ${w.item ? escHtml(w.item) : tp?.label ?? '-'}</span></td>
                <td style="font-size:0.83rem" data-l="หมดอายุ">${formatDate(w.endDate)}</td>
                <td style="font-size:0.83rem;color:${days < 0 ? 'var(--danger)' : days <= 90 ? 'var(--warning)' : 'var(--success)'}">
                  ${!Number.isFinite(days) ? '<span class="tbl-empty">-</span>' : days < 0 ? `หมดแล้ว ${Math.abs(days)} วัน` : `${days} วัน`}
                </td>
                <td style="text-align:center"${claimCount(w.id) > 0 ? ' data-l="เคลม"' : ''}>${claimCount(w.id) > 0 ? `<span class="badge badge-warning">${claimCount(w.id)}</span>` : '<span class="tbl-empty" style="color:var(--text-muted);font-size:0.8rem">-</span>'}</td>
                <td><span class="badge badge-${(st || UNKNOWN_STATUS).color}">${(st || UNKNOWN_STATUS).label}</span></td>
                <td>
                  <div style="display:flex;gap:4px">
                    <button class="btn btn-xs btn-secondary open-w-btn" data-id="${w.id}">ดู</button>
                    ${s !== 'expired' ? `<button class="btn btn-xs btn-primary claim-btn" data-id="${w.id}">เคลม</button>` : ''}
                  </div>
                </td>
              </tr>`
            }).join('')}
            ${!list.length ? `<tr><td colspan="9" style="text-align:center;padding:32px;color:var(--text-muted)">ไม่พบข้อมูล</td></tr>` : ''}
          </tbody>
        </table></div>
      </div>
    `
  }

  function renderClaims() {
    return `
      <div class="card" style="padding:0;overflow:hidden">
        <div class="table-wrap"><table class="table">
          <thead><tr>
            <th>รหัส</th><th>ลูกค้า</th><th>ทะเบียน</th><th>วันที่</th><th>ปัญหา</th><th>ค่าใช้จ่าย</th><th>คุ้มครอง</th><th>สถานะ</th><th>เคลมค่ายรถ</th><th>การจัดการ</th>
          </tr></thead>
          <tbody>
            ${claims.map(c => {
              const st = CLAIM_STATUS[c.status] || UNKNOWN_STATUS
              const mfg = mfgClaimsByPlate[normPlate(c.vehiclePlate)]
              return `<tr>
                <td style="font-family:monospace;font-size:0.8rem">${escHtml(c.id)}</td>
                <td style="font-size:0.85rem;font-weight:600">${escHtml(c.customerName)}</td>
                <td style="font-size:0.83rem">${escHtml(c.vehiclePlate)}</td>
                <td style="font-size:0.82rem">${formatDate(c.date)}</td>
                <td style="font-size:0.82rem;max-width:200px">${escHtml(c.issue)}</td>
                <td style="font-size:0.82rem">${c.cost > 0 ? formatCurrency(c.cost) : '-'}</td>
                <td>${c.covered === true ? '<span class="badge badge-success">✓ คุ้มครอง</span>' : c.covered === false ? '<span class="badge badge-danger">✗ ไม่คุ้มครอง</span>' : '<span class="badge badge-secondary">รอ</span>'}</td>
                <td><span class="badge badge-${st.color}">${st.label}</span></td>
                <td>${mfg ? `<span class="badge badge-primary" style="font-size:0.68rem" title="เคลมเงินคืนจากค่ายรถ">🏭 ${escHtml(MFG_CLAIM_STATUS[mfg.status] || mfg.status)}</span>` : '<span style="font-size:0.72rem;color:var(--text-muted)">-</span>'}</td>
                <td>
                  ${c.status === 'pending' ? `
                    <div style="display:flex;gap:4px">
                      <button class="btn btn-xs btn-success claim-action-btn mgr-only" data-id="${c.id}" data-action="approved">✓ อนุมัติ</button>
                      <button class="btn btn-xs btn-danger claim-action-btn mgr-only" data-id="${c.id}" data-action="rejected">✗ ปฏิเสธ</button>
                    </div>` : '<span style="font-size:0.75rem;color:var(--text-muted)">ดำเนินการแล้ว</span>'}
                </td>
              </tr>`
            }).join('')}
          </tbody>
        </table></div>
      </div>
    `
  }

  function renderExpiring() {
    const exp = warranties.filter(w => getWarrantyStatus(w) === 'expiring').sort((a, b) => new Date(a.endDate) - new Date(b.endDate))
    return `
      <div style="display:flex;flex-direction:column;gap:10px">
        ${exp.map(w => {
          const days = daysLeft(w.endDate)
          const tp = WARRANTY_TYPES[w.type]
          return `<div class="card" style="padding:16px;--tone:var(--warning)">
            <div style="display:flex;justify-content:space-between;align-items:flex-start">
              <div>
                <div style="font-weight:700;font-size:0.92rem">${escHtml(w.customerName)} — ${escHtml(w.vehiclePlate)}</div>
                <div style="font-size:0.8rem;color:var(--text-muted)">${escHtml(carOf(w))} · ${tp?.icon ?? ''} ${w.item ? escHtml(w.item) : tp?.label ?? '-'}</div>
                <div style="font-size:0.8rem;margin-top:6px">หมดอายุ: <strong>${formatDate(w.endDate)}</strong> · เหลือ <strong style="color:var(--warning)">${days} วัน</strong></div>
              </div>
              <div style="display:flex;gap:6px">
                <button class="btn btn-sm btn-warning open-w-btn" data-id="${escHtml(w.id)}">ดูรายละเอียด</button>
                ${w.phone ? callLink(w.phone, w.customerName, { icon: '📞 ' }) : '<span style="font-size:0.72rem;color:var(--text-muted)">ไม่มีเบอร์โทร</span>'}
              </div>
            </div>
          </div>`
        }).join('')}
        ${!exp.length ? `<div class="empty-state"><div class="empty-state-icon">✅</div><div class="empty-title">ไม่มีรับประกันที่ใกล้หมดอายุ</div></div>` : ''}
      </div>
    `
  }

  function openWarrantyDetail(w) {
    const s = getWarrantyStatus(w)
    const st = WARRANTY_STATUS[s]
    const tp = WARRANTY_TYPES[w.type]
    const days = daysLeft(w.endDate)
    const wClaims = claims.filter(c => c.warrantyId === w.id)
    openModal({
      title: '🛡 รับประกัน ' + escHtml(w.vehiclePlate || w.customerName || ''),
      size: 'lg',
      body: `
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:16px">
          <div>
            <div style="font-size:0.75rem;font-weight:700;color:var(--text-muted);margin-bottom:8px">ข้อมูลลูกค้า</div>
            ${row('ชื่อ', escHtml(w.customerName))}${row('โทร', w.phone ? callLink(w.phone, w.customerName, { icon: '' }) : '-')}${row('ทะเบียน', escHtml(w.vehiclePlate))}${row('รถ', escHtml(`${w.brand} ${w.model} ${w.year}`))}${row('VIN', `<span style="font-family:monospace;font-size:0.78rem">${escHtml(w.vin||'-')}</span>`)}
          </div>
          <div>
            <div style="font-size:0.75rem;font-weight:700;color:var(--text-muted);margin-bottom:8px">ข้อมูลรับประกัน</div>
            ${row('ประเภท', `${tp?.icon ?? ''} ${tp?.label ?? '-'}${w.item ? ` · ${escHtml(w.item)}` : ''}`)}${row('วันเริ่ม', formatDate(w.startDate))}${row('วันหมด', formatDate(w.endDate))}${row('ระยะทาง', w.km ? `${(w.km/1000).toFixed(0)}k กม.` : '-')}${row('สถานะ', `<span class="badge badge-${st.color}">${st.label}</span>`)}${row('เหลือ', `<span style="color:${days<0?'var(--danger)':days<=90?'var(--warning)':'var(--success)'};font-weight:700">${!Number.isFinite(days) ? '- (ยังไม่มีวันเริ่ม)' : days < 0 ? `หมดแล้ว ${Math.abs(days)} วัน` : `${days} วัน`}</span>`)}
          </div>
        </div>
        <div style="margin-top:12px;padding:10px;background:var(--surface-2);border-radius:var(--radius-sm);font-size:0.82rem;color:var(--text-muted)">${escHtml(w.notes)}</div>
        ${wClaims.length ? `<div style="margin-top:14px"><div style="font-size:0.78rem;font-weight:700;margin-bottom:8px">ประวัติการเคลม (${wClaims.length})</div>${wClaims.map(c => `<div style="padding:8px 10px;border:1px solid var(--border);border-radius:var(--radius-sm);margin-bottom:6px;font-size:0.8rem"><div style="font-weight:600">${escHtml(c.issue)}</div><div style="color:var(--text-muted);margin-top:2px">${formatDate(c.date)} · ${c.techNote ? escHtml(c.techNote) : 'รอดำเนินการ'}</div></div>`).join('')}</div>` : ''}
      `,
      footer: `<button class="btn btn-secondary edit-w-btn">✏️ แก้ไข</button>${s !== 'expired' ? `<button class="btn btn-primary claim-btn" data-id="${w.id}">📋 ยื่นเคลม</button>` : ''}`
    })
    setTimeout(() => {
      document.querySelector('.modal .edit-w-btn')?.addEventListener('click', () => { Array.from(document.querySelectorAll('.modal-close-btn')).pop()?.click(); openWarrantyForm(w) })
      document.querySelector('.modal .claim-btn')?.addEventListener('click', () => { Array.from(document.querySelectorAll('.modal-close-btn')).pop()?.click(); openClaimForm(w) })
    }, 50)
  }

  function openClaimForm(w) {
    openModal({
      title: '📋 ยื่นเคลมรับประกัน — ' + escHtml(w.vehiclePlate),
      size: 'md',
      body: `<div style="display:flex;flex-direction:column;gap:12px">
        <div class="input-group"><label class="input-label">ปัญหา / อาการที่พบ</label><textarea class="input" id="claim-issue" rows="3" placeholder="อธิบายปัญหาที่พบ..."></textarea></div>
        <div class="input-group"><label class="input-label">วันที่พบปัญหา</label><input type="date" class="input" id="claim-date" value="${todayBangkok()}"></div>
        <div class="input-group"><label class="input-label">เลขกิโลปัจจุบัน</label><input type="number" class="input" id="claim-km" placeholder="กม."></div>
      </div>`,
      async onConfirm() {
        const issue = document.getElementById('claim-issue')?.value?.trim()
        if (!issue) { showToast('❗ กรุณาระบุปัญหา', 'error'); return false }
        try {
          const warrantyId = await persistWarranty(w, {})
          await createDoc('warranty_service_claims', {
            warrantyId, customerName: w.customerName, vehiclePlate: w.vehiclePlate, type: w.type,
            date: document.getElementById('claim-date')?.value, mileage: parseInt(document.getElementById('claim-km')?.value) || 0,
            issue, status: 'pending', techNote: '', cost: 0, covered: null
          })
          showToast('📋 ยื่นเคลมแล้ว รอการอนุมัติ', 'success')
          tab = 'claims'
          await loadData()
        } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
      }
    })
  }

  function openWarrantyForm(w) {
    openModal({
      title: w ? '✏️ แก้ไขรับประกัน' : '+ เพิ่มรับประกันใหม่',
      size: 'lg',
      body: `<div style="display:grid;grid-template-columns:1fr 1fr;gap:12px">
        <div class="input-group"><label class="input-label">ชื่อลูกค้า *</label><input class="input" id="wf-name" value="${escHtml(w?.customerName||'')}"></div>
        <div class="input-group"><label class="input-label">โทรศัพท์</label><input class="input" id="wf-phone" value="${escHtml(w?.phone||'')}"></div>
        <div class="input-group"><label class="input-label">ทะเบียนรถ *</label><input class="input" id="wf-plate" value="${escHtml(w?.vehiclePlate||'')}"></div>
        <div class="input-group"><label class="input-label">รุ่นรถ</label><input class="input" id="wf-model" value="${escHtml(w?.model||'')}"></div>
        <div class="input-group"><label class="input-label">ประเภทรับประกัน</label>
          <select class="input" id="wf-type">${keepOpt(w?.type, Object.keys(WARRANTY_TYPES))}${Object.entries(WARRANTY_TYPES).map(([k,v]) => `<option value="${__escA(k)}" ${w?.type===k?'selected':''}>${v.icon} ${v.label}</option>`).join('')}</select>
        </div>
        <div class="input-group"><label class="input-label">ระยะทาง (กม.)</label><input type="number" class="input" id="wf-km" value="${__escA(w?.km ?? (w?.type === 'gear' ? 0 : ''))}"></div>
        <div class="input-group"><label class="input-label">วันเริ่ม</label><input type="date" class="input" id="wf-start" value="${w?.startDate||todayBangkok()}"></div>
        <div class="input-group"><label class="input-label">วันหมดอายุ</label><input type="date" class="input" id="wf-end" value="${__escA(w?.endDate||'')}"></div>
        <div class="input-group" style="grid-column:1/-1"><label class="input-label">หมายเหตุ</label><input class="input" id="wf-notes" value="${escHtml(w?.notes||'')}"></div>
      </div>`,
      async onConfirm() {
        const name = document.getElementById('wf-name')?.value?.trim()
        const plate = document.getElementById('wf-plate')?.value?.trim()
        if (!name || !plate) { showToast('❗ กรุณากรอกข้อมูลที่จำเป็น', 'error'); return false }
        const fields = {
          customerName: name, phone: document.getElementById('wf-phone').value, vehiclePlate: plate,
          model: document.getElementById('wf-model').value, type: document.getElementById('wf-type').value,
          startDate: document.getElementById('wf-start').value, endDate: document.getElementById('wf-end').value,
          km: +document.getElementById('wf-km').value || 0, ...(w?.status === 'unset' ? { status: 'active' } : {}), notes: document.getElementById('wf-notes').value,
        }
        try {
          if (w) {
            await persistWarranty(w, fields)
            showToast('✅ แก้ไขรับประกันแล้ว', 'success')
          } else {
            await createDoc('vehicle_warranties', { ...fields, status: 'active', companyId: myEffectiveCompanyId() })
            showToast('✅ เพิ่มรับประกันแล้ว', 'success')
          }
          await loadData()
        } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
      }
    })
  }

  await loadData()
}

function row(label, value) {
  return `<div style="display:flex;justify-content:space-between;padding:5px 0;border-bottom:1px solid var(--border);font-size:0.82rem"><span style="color:var(--text-muted)">${label}</span><span>${value}</span></div>`
}
