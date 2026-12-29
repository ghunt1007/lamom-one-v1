/**
 * Warranty Claim — เคลมประกันรถ/อะไหล่จากค่าย
 * Route: /service/warranty-claim
 */
import { needNum } from '../../utils/numInput.js'
import { toMoney } from '../../utils/money.js'
import { formatCurrency, formatDate, timeAgo, todayBangkok, monthBangkok } from '../../utils/format.js'
import { printWarrantyClaim, warrantyClaimValue } from '../../utils/warrantyClaimDoc.js'
import { openModal, confirmDialog } from '../../utils/modal.js'
import { showToast } from '../../core/store.js'
import { createDoc, updateDocData, seedDemoData, listLive } from '../../core/db.js'
import { escHtml } from '../../utils/escape.js'
import { kpi } from '../../utils/kpiCard.js'
import { editBtn, bindEdit } from '../../utils/recordForm.js'
import { loadLaborRate, askLaborRate } from '../../utils/laborRate.js'
import { addDaysBangkok as addDays } from '../../utils/format.js'
import { CLAIM_TYPES, findClaimCar, coverText } from '../../utils/claimCar.js'
import { loadWarranties } from './WarrantyManagement.js'

const WC_STATUS = {
  draft:      { label: 'ร่าง', color: 'secondary', icon: '📝' },
  submitted:  { label: 'ส่งค่ายแล้ว', color: 'primary', icon: '📤' },
  approved:   { label: 'ค่ายอนุมัติ', color: 'success', icon: '✅' },
  rejected:   { label: 'ค่ายปฏิเสธ', color: 'danger', icon: '❌' },
  reimbursed: { label: 'รับเงินคืนแล้ว', color: 'success', icon: '💰' },
}

const NEXT = { draft: 'submitted', submitted: 'approved', approved: 'reimbursed' }

// (v1.0.460) หน้ารถในสต็อก (Stock.js) เขียน sessionStorage key นี้เป็น JSON {vin, vehicleId, brand, model}
// แล้ว navigate('/service/warranty-claim') มา — หน้านี้จะอ่านค่า, ลบ key ทิ้งทันที, แล้วเปิดฟอร์ม "เปิดเคลม"
// อัตโนมัติพร้อมข้อมูลรถ (แพทเทิร์นเดียวกับ lamom_quote_prefill ใน QuotationBuilder.js)
const PREFILL_KEY = 'lamom_warranty_prefill'

// (v1.0.3295) แก้ค่าอะไหล่ ชั่วโมงแรง เลขอ้างอิงของค่าย หรือลบใบที่เปิดผิดได้
const FORM = {
  icon: '🛡️', col: 'warranty_claims', nameOf: c => `เคลม ${c.plate || ''}`,
  fields: [
    { key: 'plate', label: 'ทะเบียน', required: true }, { key: 'model', label: 'รุ่น' }, { key: 'vin', label: 'เลขตัวถัง', wide: true }, { key: 'issue', label: 'อาการ', required: true, wide: true }, { key: 'parts', label: 'อะไหล่ที่เปลี่ยน' }, { key: 'partCost', label: 'ค่าอะไหล่ (บาท)', type: 'number' },
    { key: 'laborHrs', label: 'ชั่วโมงแรง', type: 'number' }, { key: 'warrantyType', label: 'ประเภทประกัน', type: 'select', options: Object.fromEntries(CLAIM_TYPES.map(t => [t, t])) }, { key: 'claimNo', label: 'เลขอ้างอิงของค่าย' }, { key: 'status', label: 'สถานะ', type: 'select', options: Object.fromEntries(Object.entries(WC_STATUS).map(([k, v]) => [k, v.icon ? `${v.icon} ${v.label}` : v.label])), required: true },
  ],
  formValue: c => ({ ...c, parts: c.parts === '—' ? '' : c.parts, model: c.model === '—' ? '' : c.model }),
  toSave: (row, c) => ({ ...row, partCost: row.partCost ?? 0, laborHrs: row.laborHrs ?? 0, ...(row.status === 'reimbursed' && !c.reimbursedAt ? { reimbursedAt: todayBangkok() } : {}) }),
  keep: c => c.status === 'reimbursed' ? 'รับเงินคืนจากค่ายแล้ว ลบไม่ได้' : '',
}

export default async function WarrantyClaimPage(container) {
  const myGen = container.__routerGen
  seedDemoData()

  let prefillData = null
  try {
    const raw = sessionStorage.getItem(PREFILL_KEY)
    if (raw) { sessionStorage.removeItem(PREFILL_KEY); prefillData = JSON.parse(raw) }
  } catch { prefillData = null }

  let claims = []
  let statusFilter = 'all'
  let cars = null // รายการรับประกันของร้าน โหลดเมื่อเปิดฟอร์มเคลม
  let loading = true
  let laborRate = null // ค่าแรง/ชม. ที่ศูนย์ตั้ง (service_settings/labor) · ยังไม่ตั้ง = นับเฉพาะค่าอะไหล่

  async function loadData() {
    loading = true
    ;[claims, laborRate] = await Promise.all([listLive('warranty_claims', [], 'submitted', 'desc', 500).catch(() => []), loadLaborRate()])
    loading = false
    if (container.__routerGen === myGen) renderPage()
  }

  function claimValue(c) { return warrantyClaimValue(c, laborRate || 0) }

  const askRate = () => askLaborRate(laborRate, r => { laborRate = r; if (container.__routerGen === myGen) renderPage() })

  function renderPage() {
    if (loading) {
      container.innerHTML = `<div class="page-content"><div class="empty-state"><div class="empty-icon">⏳</div><div class="empty-title">กำลังโหลด...</div></div></div>`
      return
    }
    const list = claims.filter(c => statusFilter === 'all' || c.status === statusFilter)
    const pending = claims.filter(c => c.status === 'submitted')
    const pendingValue = pending.reduce((a, c) => a + claimValue(c), 0)
    // (v1.0.1344) "รับคืนแล้ว (เดือนนี้)" เดิมรวมทุกเดือน — ตอนนี้นับเฉพาะที่รับเงินคืนเดือนนี้ (ใบเก่าที่ไม่มีวันรับคืน ใช้วันส่งเคลมแทน)
    const thisMonth = monthBangkok()
    const reimbursed = claims.filter(c => c.status === 'reimbursed' && String(c.reimbursedAt || c.submitted || '').slice(0, 7) === thisMonth).reduce((a, c) => a + claimValue(c), 0)
    const decided = claims.filter(c => ['approved', 'reimbursed', 'rejected'].includes(c.status)).length
    const approveRate = decided ? Math.round(claims.filter(c => ['approved', 'reimbursed'].includes(c.status)).length / decided * 100) : null // ยังไม่มีผล = ไม่โชว์ 0%

    container.innerHTML = `
      <div class="page-content animate-slide fx-page">
        <section class="fx-hero fx-compact">
        <div class="page-header">
          <div>
            <div class="page-title">🛡 เคลมรับประกันกับค่าย</div>
            <div class="page-subtitle">เบิกค่าอะไหล่และค่าแรงคืนจากค่ายรถ${laborRate ? '' : ' · มูลค่าตอนนี้ยังไม่รวมค่าแรง เพราะยังไม่ได้ตั้งค่าแรง/ชม.'}</div>
          </div>
          <div class="page-actions">
            <button class="btn btn-secondary" id="wc-rate-btn">⚙ ค่าแรง/ชม.${laborRate ? ' ' + formatCurrency(laborRate) : ' ยังไม่ตั้ง'}</button>
            <button class="btn btn-primary" id="add-wc-btn">+ เปิดเคลม</button>
          </div>
        </div>
        </section>

        <div class="kpi-grid" style="grid-template-columns:repeat(4,1fr);margin-bottom:16px">
          ${kpi('📤 รอค่ายอนุมัติ', pending.length, pending.length > 0 ? 'warning' : 'success')}
          ${kpi('💸 มูลค่ารออนุมัติ', formatCurrency(pendingValue), 'primary')}
          ${kpi('💰 รับคืนแล้ว (เดือนนี้)', formatCurrency(reimbursed), 'success')}
          ${kpi('📊 อัตราอนุมัติ', approveRate == null ? '-' : approveRate + '%', approveRate == null || approveRate >= 70 ? 'success' : 'warning')}
        </div>

        <div style="display:flex;gap:4px;margin-bottom:12px;flex-wrap:wrap">
          <button class="btn btn-xs ${statusFilter==='all'?'btn-primary':'btn-secondary'} sf-btn" data-s="all">ทั้งหมด</button>
          ${Object.entries(WC_STATUS).map(([k,v]) => `<button class="btn btn-xs ${statusFilter===k?'btn-'+v.color:'btn-secondary'} sf-btn" data-s="${k}">${v.icon} ${v.label}</button>`).join('')}
        </div>

        <div style="display:flex;flex-direction:column;gap:10px">
          ${list.map(c => {
            const cs = WC_STATUS[c.status]
            const next = NEXT[c.status]
            return `<div class="card" style="padding:13px 14px;--tone:var(--${cs?.color ?? 'secondary'})">
              <div style="display:flex;justify-content:space-between;align-items:start;margin-bottom:6px">
                <div>
                  <div style="font-weight:700;font-size:0.86rem">${escHtml(c.plate)} — ${escHtml(c.model)} <span style="font-size:0.68rem;color:var(--text-muted)">VIN ${escHtml(c.vin)}</span></div>
                  <div style="font-size:0.74rem;color:var(--text-muted)">🔧 ${escHtml(c.issue)}</div>
                  <div style="font-size:0.72rem;color:var(--text-muted)">อะไหล่: ${escHtml(c.parts)} · แรง ${escHtml(c.laborHrs)} ชม.${c.jobNo ? ` · 🔧 ${escHtml(c.jobNo)}` : ''} · 🛡 ${escHtml(c.warrantyType)} · ส่ง ${timeAgo(c.submitted)}</div>
                </div>
                <div style="display:flex;flex-direction:column;align-items:flex-end;gap:4px">
                  <span class="badge badge-${cs?.color ?? 'secondary'}" style="font-size:0.62rem">${cs?.icon ?? ''} ${cs?.label ?? '-'}</span>
                  <div style="font-size:0.88rem;font-weight:700;color:var(--success)">${formatCurrency(claimValue(c))}</div>
                </div>
              </div>
              <div style="display:flex;gap:6px;flex-wrap:wrap">
                ${next ? `<button class="btn btn-xs btn-${WC_STATUS[next]?.color ?? 'secondary'} next-btn mgr-only" data-id="${c.id}">${WC_STATUS[next]?.icon ?? ''} → ${WC_STATUS[next]?.label ?? '-'}</button>` : ''}
                ${c.status === 'submitted' ? `<button class="btn btn-xs btn-danger reject-btn mgr-only" data-id="${c.id}">❌ ค่ายปฏิเสธ</button>` : ''}
                <button class="btn btn-xs btn-secondary wc-print-btn" data-id="${c.id}" title="พิมพ์ใบสรุปเคลม">🖨 พิมพ์</button>
                <span class="mgr-only">${editBtn(c.id)}</span>
              </div>
            </div>`
          }).join('')}
        </div>
      </div>
    `

    container.querySelector('#wc-rate-btn')?.addEventListener('click', askRate)
    container.querySelectorAll('.sf-btn').forEach(b => b.addEventListener('click', () => { statusFilter = b.dataset.s; renderPage() }))
    container.querySelectorAll('.next-btn').forEach(b => b.addEventListener('click', async () => {
      const c = claims.find(x => x.id === b.dataset.id)
      if (!c) return
      const status = NEXT[c.status]
      try {
        await updateDocData('warranty_claims', c.id, { status, ...(status === 'reimbursed' ? { reimbursedAt: todayBangkok() } : {}) })
        showToast(`${WC_STATUS[status]?.icon ?? ''} ${WC_STATUS[status]?.label ?? '-'}`, 'success')
        await loadData()
      } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
    }))
    bindEdit(container, FORM, claims, loadData)
    container.querySelectorAll('.wc-print-btn').forEach(b => b.addEventListener('click', () => {
      const c = claims.find(x => x.id === b.dataset.id)
      if (c && Number(c.laborHrs) > 0 && !laborRate) { showToast('❗ ตั้งค่าแรง/ชม. ก่อนพิมพ์ใบเคลม', 'error'); return askRate() }
      if (c) printWarrantyClaim(c, { laborRate, statusLabel: WC_STATUS[c.status]?.label || '' })
    }))
    container.querySelectorAll('.reject-btn').forEach(b => b.addEventListener('click', async () => {
      const c = claims.find(x => x.id === b.dataset.id)
      if (!c || !await confirmDialog({ title: 'ค่ายปฏิเสธเคลมนี้?', message: `${escHtml(c.plate)} — ${escHtml(c.issue)}`, confirmText: '❌ ค่ายปฏิเสธ', danger: true })) return
      try { await updateDocData('warranty_claims', c.id, { status: 'rejected' }); await loadData() } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
    }))
    document.getElementById('add-wc-btn')?.addEventListener('click', () => openCreateForm())
  }

  function openCreateForm(prefill = null) {
    let car = null
    openModal({
      title: '+ เปิดเคลมรับประกัน',
      size: 'md',
      body: `<div style="display:grid;grid-template-columns:1fr 1fr;gap:12px">
        ${prefill?.vehicleId ? `<div style="grid-column:1/-1;font-size:0.76rem;color:var(--primary);background:var(--primary-dim);padding:6px 10px;border-radius:8px">🔗 เชื่อมกับรถในสต็อก: ${escHtml(`${prefill.brand||''} ${prefill.model||''}`.trim())} (VIN ${escHtml(prefill.vin||'')})</div>` : ''}
        <div class="input-group"><label class="input-label">ทะเบียน *</label><input class="input" id="wc-plate" value="${escHtml(prefill?.plate||'')}"></div>
        <div id="wc-cover" style="grid-column:1/-1;font-size:0.78rem;order:-1" aria-live="polite"></div>
        <div class="input-group"><label class="input-label">รุ่น</label><input class="input" id="wc-model" value="${escHtml(`${prefill?.brand||''} ${prefill?.model||''}`.trim())}"></div>
        <div class="input-group" style="grid-column:1/-1"><label class="input-label">VIN</label><input class="input" id="wc-vin" value="${escHtml(prefill?.vin||'')}"></div>
        <div class="input-group" style="grid-column:1/-1"><label class="input-label">อาการ/ปัญหา *</label><input class="input" id="wc-issue" value="${escHtml(prefill?.issue||'')}"></div>
        <div class="input-group"><label class="input-label">อะไหล่ที่เปลี่ยน</label><input class="input" id="wc-parts" value="${escHtml(prefill?.parts||'')}"></div>
        <div class="input-group"><label class="input-label">ค่าอะไหล่ (บาท)</label><input class="input" type="number" id="wc-cost" min="0" value="${escHtml(prefill?.partCost||'')}"></div>
        <div class="input-group"><label class="input-label">ชั่วโมงแรง *</label><input class="input" type="number" step="0.5" id="wc-hrs" min="0"></div>
        <div class="input-group"><label class="input-label">ประเภทประกัน</label>
          <select class="input" id="wc-type">${CLAIM_TYPES.map(t => `<option>${t}</option>`).join('')}</select>
        </div>
      </div>`,
      confirmText: '📤 บันทึกเคลม (ส่งค่ายแล้ว)',
      async onConfirm() {
        const plate = document.getElementById('wc-plate')?.value?.trim()
        const issue = document.getElementById('wc-issue')?.value?.trim()
        if (!plate || !issue) { showToast('❗ กรอกทะเบียนและอาการ', 'error'); return false }
        const laborHrs = needNum('#wc-hrs', 'ชั่วโมงแรง'); if (laborHrs === null) return false
        try {
          await createDoc('warranty_claims', {
            plate, model: document.getElementById('wc-model')?.value || '—',
            vin: document.getElementById('wc-vin')?.value?.trim() || '',
            vehicleId: prefill?.vehicleId || null,
            issue, parts: document.getElementById('wc-parts')?.value || '—',
            laborHrs,
            partCost: toMoney(document.getElementById('wc-cost')?.value),
            status: 'submitted', submitted: addDays(0),
            warrantyType: document.getElementById('wc-type')?.value || CLAIM_TYPES[0],
            ...(prefill?.jobNo ? { jobNo: prefill.jobNo } : {}),
            ...(car?.customerId && car.customerId !== car.sourceBookingId ? { customerId: car.customerId } : {}),
          })
          showToast('📤 บันทึกเคลมแล้ว สถานะ "ส่งค่ายแล้ว" — ระบบไม่ได้ส่งให้ค่ายเอง ส่งเอกสารผ่านช่องทางของค่ายตามปกติ', 'success')
          await loadData()
        } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error'); return false }
      }
    })
    // (v1.0.3276) พิมพ์ทะเบียน/เลขตัวถัง → เติมรุ่นและเลขตัวถัง บอกว่ายังอยู่ในประกันไหม
    const $ = id => document.getElementById(id)
    const look = async () => {
      const plate = $('wc-plate').value, vin = $('wc-vin').value
      if (!plate.trim() && !vin.trim()) return
      cars = cars || await loadWarranties().catch(() => null)
      if (!$('wc-cover')) return
      car = cars ? findClaimCar(cars, { plate, vin }) : null
      const c = cars ? coverText(car, todayBangkok()) : { tone: 'muted', text: 'ตรวจประกันไม่ได้ตอนนี้' }
      $('wc-cover').innerHTML = `<div style="padding:7px 10px;border-radius:8px;background:var(--surface-2);color:var(--${c.tone === 'muted' ? 'text-muted' : c.tone})">🛡 ${escHtml(c.text)}</div>`
      if (!car) return
      if (!$('wc-plate').value.trim()) $('wc-plate').value = car.vehiclePlate || ''
      if (!$('wc-model').value.trim()) $('wc-model').value = [car.brand, car.model].filter(Boolean).join(' ')
      if (!$('wc-vin').value.trim() || car.vin?.length > $('wc-vin').value.trim().length) $('wc-vin').value = car.vin || ''
    }
    ;['wc-plate', 'wc-vin'].forEach(i => $(i).addEventListener('change', look)); look()
  }

  await loadData()
  if (prefillData) openCreateForm(prefillData)
}

