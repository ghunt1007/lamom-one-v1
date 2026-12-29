import { loadPurchases } from '../../utils/billLoad.js'
import { loadVatMore } from '../../utils/vatLoad.js'
import { monShort } from '../../utils/monthShort.js'
import { formatCurrency, formatDate, todayBangkok } from '../../utils/format.js'
import { openModal } from '../../utils/modal.js'
import { showToast, getState } from '../../core/store.js'
import { exportToExcel } from '../../utils/importExport.js'
import { getSalesData, listDocs, listAllDocs, createDoc, updateDocData } from '../../core/db.js'
import { companyScopeFilters, myEffectiveCompanyId } from '../../core/companyScope.js'
import { escHtml as __escA } from '../../utils/escape.js'
import { escHtml } from '../../utils/escape.js'
import { openFiled } from '../../utils/taxFiledForm.js'
import { keyOfFiling } from '../../utils/taxPaid.js'
import { kpi } from '../../utils/kpiCard.js'
import { vatRows, pp30Figures, pnd1Figures, whtFigures } from '../../utils/taxFigures.js'

const TAX_TYPES = {
  pp30:  { label: 'ภพ.30 (VAT)', color: 'primary', due: 15 },
  pp36:  { label: 'ภพ.36 (VAT นำเข้า)', color: 'warning', due: 7 },
  pnd1:  { label: 'ภงด.1 (หัก ณ ที่จ่ายรายเดือน)', color: 'success', due: 7 },
  pnd3:  { label: 'ภงด.3 (บุคคลธรรมดา)', color: 'secondary', due: 7 },
  pnd53: { label: 'ภงด.53 (นิติบุคคล)', color: 'secondary', due: 7 },
  pnd51: { label: 'ภงด.51 (กลางปี)', color: 'danger', due: 30 },
  pnd50: { label: 'ภงด.50 (ประจำปี)', color: 'danger', due: 150 },
  pnd1a: { label: 'ภงด.1ก (เงินเดือนทั้งปี)', color: 'danger', due: 0 },
}

const FILING_STATUS = {
  pending:  { label: 'รอยื่น', color: 'warning' },
  filed:    { label: 'ยื่นแล้ว', color: 'success' },
  late:     { label: 'ยื่นช้า', color: 'danger' },
  amended:  { label: 'แก้ไข', color: 'secondary' },
}

// เดิม new Date().setMonth() คืนเดือนตาม UTC เสมอ ทำให้ "เดือนนี้" ผิดไป 1 วันทุกครั้งที่เวลาไทยยังไม่ถึง
// 07:00 น. (เที่ยงคืน UTC ตรงกับเวลาไทย 07:00 น.) — แก้ให้ยึดวันที่ไทยจริงจาก todayBangkok() เป็นจุดตั้งต้นเสมอ
// แล้วบวก/ลบเดือนด้วย UTC methods (ไม่ผูกกับ timezone ของเครื่อง/เบราว์เซอร์ผู้ใช้)
function addMonths(n) {
  const [y, m] = todayBangkok().split('-').map(Number)
  const dt = new Date(Date.UTC(y, m - 1, 1)) // วันที่ 1 กันเดือนล้น (31 ม.ค. + 1 เดือน ≠ มี.ค.)
  dt.setUTCMonth(dt.getUTCMonth() + n)
  return dt.toISOString().slice(0, 7)
}
function thisMonth() { return todayBangkok().slice(0, 7) }

// (v1.0.487) ราคา/ต้นทุนรถและมูลค่า PO เก็บเป็น "ราคารวม VAT แล้ว" เสมอตามกฎหมาย (ยืนยันใน
// QuotationBuilder.js) — เดิมแท็บ "ใบกำกับภาษี" ในไฟล์นี้เอาราคารวม VAT ไปคูณ 7% ซ้ำอีกชั้น ทำให้ VAT สูงเกิน
// จริง ~6.5% (ขัดแย้งกันเองกับ KPI "VAT สะสม" ด้านบนที่ใช้สูตรถูกอยู่แล้วที่บรรทัด pp30 taxBase/vatAmount)
// แก้ให้ใช้สูตรถอด VAT เดียวกัน (fullPrice × 7/107) ทั้งไฟล์ — ดู extractVat() เดียวกันใน VatReport.js
// (v1.0.3326) สูตรอยู่ที่ utils/taxFigures.js ใช้ร่วมกับหน้า VAT Report

// (v1.0.950) ตารางยื่นภาษีประจำเดือน: งวดเดือนก่อน (ต้องยื่นเดือนนี้) และงวดเดือนนี้ — ภพ.30 ครบ 15 ของเดือนถัดไป
// ภงด.1/3/53 ครบ 7 ของเดือนถัดไป · เดิมรายการนี้เป็นตัวอย่าง (ยอดสมมติ/ชื่อพนักงานบัญชีสมมติ) แล้วถูกเอาออกจนหน้าว่าง
// กดยื่นไม่ได้ — ตอนนี้สร้างตามปฏิทินจริง ยอด VAT จากใบจองจริง สถานะที่กดจะจำไว้ใน tax_filings (baseId = id ด้านล่าง)
export function monthlyFilings(periods) {
  const out = []
  for (const period of periods) {
    const [y, m] = period.split('-').map(Number)
    const next = m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`
    for (const type of ['pp30', 'pnd1', 'pnd3', 'pnd53']) {
      out.push({ id: `auto-${type}-${period}`, type, period, dueDate: `${next}-${type === 'pp30' ? '15' : '07'}`, filedDate: null, status: 'pending', taxBase: null, vatAmount: null, refundable: 0, notes: '' })
    }
  }
  return out
}
// (v1.0.2448) รายการยื่นประจำปี — ม.ค.–ก.พ. ขึ้น ภงด.1ก ของปีที่แล้ว (ครบสิ้น ก.พ.) ให้ติ๊กยื่นได้เหมือนรายเดือน
export function yearlyFilings(today) {
  const [y, m] = String(today || '').split('-').map(Number)
  if (!y || !(m >= 1 && m <= 2)) return []
  const feb = new Date(Date.UTC(y, 2, 0)).getUTCDate()
  return [{ id: `auto-pnd1a-${y - 1}`, type: 'pnd1a', period: String(y - 1), dueDate: `${y}-02-${feb}`, filedDate: null, status: 'pending', taxBase: null, vatAmount: null, refundable: 0, notes: 'ใช้ไฟล์ Excel จากหน้าเงินเดือน → 📅 สรุปทั้งปี' }]
}
const DEMO_FILINGS = [...yearlyFilings(todayBangkok()), ...monthlyFilings([addMonths(-1), thisMonth()])]

const DEMO_INVOICES = [] // (2026-11-02) เอาข้อมูลสมมติออก — ไม่มีข้อมูลจริงให้โชว์ว่าง ไม่ใช่ตัวเลขปลอม

export default async function TaxReportPage(container) {
  const myGen = container.__routerGen
  let tab = 'filings'
  let filingFilter = 'all'
  let liveVatBase = null
  // เดิมสถานะ "ยื่นแล้ว/ยื่นช้า" ที่กดจากปุ่มในหน้านี้อยู่ใน DEMO_FILINGS (ตัวแปร module-level) ในหน่วยความจำ
  // เท่านั้น รีเฟรชหน้าแล้วหายทุกครั้ง (ทีมบัญชีคิดว่ายื่นแล้วแต่ระบบไม่จำ) แก้ให้บันทึกจริงลง Firestore
  // collection ใหม่ tax_filings — filing จาก DEMO_FILINGS ใช้ baseId อ้างกลับ ส่วน filing ที่สร้างเองใหม่
  // ถือเป็นเอกสารของตัวเอง ไม่มี baseId
  let filings = DEMO_FILINGS.map(f => ({ ...f }))
  let sales = []
  const missing = [] // แหล่งข้อมูลที่เปิดอ่านไม่ได้ — บอกบนหน้า ไม่ปล่อยให้ยอดดูครบ

  try {
    // (v1.0.3250) ภาษีขาย/ซื้อ นับเฉพาะคันที่ส่งมอบ/ตัดตัวเลขแล้ว — ใบจองที่ยังรอรถยังไม่ได้ออกใบกำกับภาษี
    sales = (await getSalesData().catch(() => [])).filter(s => s.delivered)
    if (container.__routerGen !== myGen) return
  } catch {}

  try {
    const filingDocs = await listDocs('tax_filings', companyScopeFilters(), 'createdAt', 'desc', 2000)
    if (container.__routerGen !== myGen) return
    filingDocs.slice().reverse().forEach(fd => {
      if (fd.baseId) {
        const base = filings.find(x => x.id === fd.baseId)
        if (base) { base.status = fd.status; base.filedDate = fd.filedDate }
      } else {
        const existing = filings.find(x => x.id === fd.id)
        if (existing) Object.assign(existing, fd, { id: fd.id })
        else filings.push({ ...fd, _custom: true })
      }
    })
  } catch {}

  // (v1.0.3391) กดยื่นแล้วจากปฏิทินภาษี เห็นที่หน้านี้ด้วย
  let events = []
  try {
    events = await listDocs('compliance_events', companyScopeFilters(), 'dueDate', 'desc', 1000)
    if (container.__routerGen !== myGen) return
    for (const e of events.filter(e => e.key && !e.deleted && e.status === 'done')) for (const f of filings) if (f.status === 'pending' && keyOfFiling(f) === e.key) { f.status = 'filed'; f.filedDate = e.paidDate || '' }
  } catch {}
  const markFiled = f => {
    const key = keyOfFiling(f), same = filings.filter(x => key && keyOfFiling(x) === key && x.status === 'pending')
    if (f._custom || !key) return null
    return openFiled({ key, title: `${key.startsWith('pnd3') ? 'ภ.ง.ด.3/53 หัก ณ ที่จ่าย' : TAX_TYPES[f.type].label} ${/^\d{4}$/.test(f.period) ? 'ปี ' + (+f.period + 543) : monShort(f.period)}`, category: 'ภาษี', date: f.dueDate },
      { old: events.find(e => e.key === key && !e.deleted) || null, suggest: same.reduce((a, x) => a + Math.max(0, Number(x.vatAmount) || 0), 0), reload: () => TaxReportPage(container) }), true
  }

  // (v1.0.321) เดิม KPI "WHT สะสม" และแท็บ "ใบกำกับภาษี" ทั้งแท็บใช้ DEMO_INVOICES 4 รายการตายตัวเสมอ
  // ไม่มีทางเป็นข้อมูลจริงได้เลย ทั้งที่ระบบมีข้อมูลจริงพร้อมใช้อยู่แล้ว: ภาษีขายจากยอดขายรถจริง
  // (getSalesData เหมือนที่ VatReport.js ใช้ v1.0.320), ภาษีซื้อจากต้นทุนรถจริง + ใบสั่งซื้อจริงที่รับแล้ว
  // (purchase_orders), และ WHT จริงจากหนังสือรับรองหัก ณ ที่จ่ายที่ออกจริง (withholding_tax_certs — มีหน้า
  // WithholdingTax.js ออกใบจริงอยู่แล้ว) ใช้ของปลอมเฉพาะตอนยังไม่มีข้อมูลจริงเลยสักรายการเท่านั้น
  let liveInvoices = null
  let liveTotalWH = 0
  try {
    let pos = []
    try { pos = await loadPurchases() } catch { missing.push('ใบสั่งซื้อ') }
    const vr = vatRows(sales, pos), more = await loadVatMore(sales).catch(() => ({ rows: [], missing: ['รายได้อื่น'] })) // (v1.0.3375) งานซ่อม ของแต่ง รถมือสอง ค่าคอม ตามที่ร้านเลือกไว้หน้าภาษีมูลค่าเพิ่ม
    vr.out.push(...more.rows); missing.push(...more.missing)
    const inv = (r, type, pre) => ({ id: r.id, vendor: r.who, date: r.date, amount: r.amount, vat: r.vat, withheld: 0, type, taxInvNo: r.id.replace(/^(INV|PO)-/, pre) })
    const out = vr.out.map(r => inv(r, 'sale', 'TSV-')), inp = vr.inp.map(r => inv(r, 'purchase', 'TIV-'))
    const wht = []
    let certs = null
    try {
      certs = (await listAllDocs('withholding_tax_certs', companyScopeFilters(), 'paymentDate', 'desc')).filter(c => !c.deleted)
      certs.forEach(c => {
        const d = (c.paymentDate || '').slice(0, 10)
        if (!d) return
        wht.push({ id: c.id, vendor: c.payeeName || 'ผู้รับเงิน', date: d, amount: c.amountPaid || 0, vat: 0, withheld: c.taxWithheld || 0, type: 'purchase', taxInvNo: c.certNo || c.id })
      })
    } catch { missing.push('หนังสือรับรองหัก ณ ที่จ่าย') }
    // (v1.0.3326) ยอดของแต่ละงวดจากข้อมูลจริง — เดิม ภ.ง.ด.1/3/53/1ก ขึ้น ฿0 เสมอ และ ภ.พ.30 ไม่ได้หักภาษีซื้อ
    const autos = filings.filter(f => !f._custom)
    const payMonths = [...new Set(autos.flatMap(f => f.type === 'pnd1' ? [f.period] : f.type === 'pnd1a' ? Array.from({ length: 12 }, (_, i) => `${f.period}-${String(i + 1).padStart(2, '0')}`) : []))]
    const pay = {}
    await Promise.all(payMonths.map(async m => { try { pay[m] = (await listDocs('payroll_records', [['month', '==', m]], 'createdAt', 'asc', 500)).filter(r => r.month === m) } catch { pay[m] = null } }))
    if (Object.values(pay).some(v => !v)) missing.push('เงินเดือน')
    for (const f of autos) {
      const year = f.type === 'pnd1a' ? payMonths.filter(m => m.startsWith(f.period)).map(m => pay[m]) : []
      const fig = f.type === 'pp30' ? pp30Figures(vr, f.period) : f.type === 'pnd1' ? pnd1Figures(pay[f.period], f.period)
        : f.type === 'pnd1a' ? (year.some(v => !v) ? null : pnd1Figures(year.flat(), `${f.period}-12`)) : whtFigures(certs, f.period, f.type)
      if (fig) Object.assign(f, fig, { notes: [fig.notes, f.notes].filter(Boolean).join(' · ') })
      if (f.type === 'pp30' && f.period === thisMonth() && fig) liveVatBase = fig
    }
    if (container.__routerGen !== myGen) return
    if (out.length || inp.length || wht.length) {
      liveInvoices = [...out, ...inp, ...wht]
      liveTotalWH = wht.reduce((a, w) => a + w.withheld, 0)
    }
  } catch {}

  const money = v => v == null ? '—' : v < 0 ? `ขอคืน ${formatCurrency(-v)}` : formatCurrency(v)
  function filteredFilings() {
    return filings.filter(f => filingFilter === 'all' || f.status === filingFilter)
      // (v1.0.3325) ที่ยังไม่ยื่นขึ้นก่อน ใกล้กำหนดสุดอยู่บนสุด · ยื่นแล้วเรียงใหม่ไปเก่า
      .sort((a, b) => { const x = Number(a.status !== 'pending'), y = Number(b.status !== 'pending'); return x - y || (x ? -1 : 1) * String(a.dueDate || '').localeCompare(String(b.dueDate || '')) })
  }

  const today = todayBangkok()
  function isOverdue(f) { return f.status === 'pending' && f.dueDate < today }
  function daysUntilDue(f) {
    const diff = Math.ceil((new Date(f.dueDate) - new Date(today)) / 86400000)
    return diff
  }

  function renderPage() {
    const filteredList = filteredFilings()
    const pending = filings.filter(f => f.status === 'pending').length
    const overdue = filings.filter(f => isOverdue(f)).length
    // เดิมรวม vatAmount ของทุกประเภทการยื่นเข้าด้วยกันหมด รวม pnd1/pnd53/pnd51 (ภาษีหัก ณ ที่จ่าย ไม่ใช่ VAT)
    // เข้าไปใน KPI "VAT สะสม" ด้วย ทำให้ตัวเลขเพี้ยนสูงกว่า VAT จริงมาก — กรองเหลือแค่ pp30 (VAT ตัวจริง)
    const totalVat = filings.filter(f => f.type === 'pp30').reduce((a, f) => a + (f.vatAmount || 0), 0)
    const totalWH = liveInvoices ? liveTotalWH : DEMO_INVOICES.reduce((a, i) => a + i.withheld, 0)

    container.innerHTML = `
      <div class="page-content animate-slide fx-page">
        <section class="fx-hero fx-compact">
        <div class="page-header">
          <div>
            <div class="page-title">🧾 ภาษี</div>
            <div class="page-subtitle">ภาษีมูลค่าเพิ่ม (VAT) และภาษีหัก ณ ที่จ่าย${liveVatBase ? ' <span style="color:var(--success);font-size:0.75rem">● VAT จากยอดขายจริง</span>' : ''}</div>
          </div>
          <div class="page-actions">
            <button class="btn btn-secondary" id="export-btn">📥 ส่งออก</button>
            <button class="btn btn-primary" id="add-filing-btn">+ บันทึกการยื่น</button>
          </div>
        </div>
        </section>

        <!-- KPIs -->
        <div class="kpi-grid" style="grid-template-columns:repeat(4,1fr);margin-bottom:16px">
          ${kpi('⏳ รอยื่น', pending, 'warning')}
          ${kpi('❗ เกินกำหนด', overdue, overdue > 0 ? 'danger' : 'secondary')}
          ${kpi(totalVat < 0 ? '💰 VAT ขอคืน (งวดที่แสดง)' : '💰 VAT สุทธิ (งวดที่แสดง)', filings.some(f => f.type === 'pp30' && f.vatAmount != null) ? formatCurrency(Math.abs(totalVat)) : '—', 'primary')}
          ${kpi('🔒 หัก ณ ที่จ่าย (ทุกใบที่ออก)', formatCurrency(totalWH), 'success')}
        </div>

        <!-- Tabs -->
        <div class="tab-nav" style="margin-bottom:14px">
          ${[['filings','📋 รายการยื่น'],['invoices','🧾 ใบกำกับภาษี'],['calendar','📅 ปฏิทินภาษี']].map(([t,l]) => `<button class="tab-btn ${tab===t?'active':''}" data-tab="${t}">${l}</button>`).join('')}
        </div>

        ${missing.length ? `<div class="card" style="padding:10px 14px;margin-bottom:12px;font-size:0.82rem;color:var(--warning)">⚠️ บัญชีนี้เปิดอ่าน${missing.join(' / ')}ไม่ได้ ยอดที่เกี่ยวข้องจึงยังไม่ครบ</div>` : ''}
        <div style="font-size:0.75rem;color:var(--text-muted);margin-bottom:10px">ภ.พ.30 นับจากรถที่ส่งมอบแล้วและใบสั่งซื้อที่รับของแล้ว · งานซ่อม ของแต่ง รถมือสอง และค่าคอม นับตามที่เลือกไว้ในหน้าภาษีมูลค่าเพิ่ม · — คือยังไม่มีรายการในระบบ</div>

        ${tab === 'filings' ? renderFilings(filteredList) : tab === 'invoices' ? renderInvoices() : renderCalendar()}
      </div>
    `

    container.querySelectorAll('.tab-btn').forEach(b => b.addEventListener('click', () => { tab = b.dataset.tab; renderPage() }))
    container.querySelectorAll('.ff-btn').forEach(b => b.addEventListener('click', () => { filingFilter = b.dataset.f; renderPage() }))
    document.getElementById('add-filing-btn')?.addEventListener('click', openFilingForm)
    document.getElementById('export-btn')?.addEventListener('click', () => {
      exportToExcel(filings.map(f => ({ ID: f.id, ประเภท: TAX_TYPES[f.type]?.label, งวด: f.period, ครบกำหนด: f.dueDate, สถานะ: FILING_STATUS[f.status]?.label, 'ฐานภาษี': f.taxBase, 'ภาษี': f.vatAmount })), 'tax_report')
    })
    container.querySelectorAll('.open-filing-btn').forEach(b => b.addEventListener('click', () => {
      const f = filings.find(x => x.id === b.dataset.id); if (f) openFilingDetail(f)
    }))
    container.querySelectorAll('.file-now-btn').forEach(b => b.addEventListener('click', async () => {
      const f = filings.find(x => x.id === b.dataset.id)
      if (!f) return
      if (markFiled(f)) return
      const newStatus = isOverdue(f) ? 'late' : 'filed'
      try {
        if (f._custom) await updateDocData('tax_filings', f.id, { status: newStatus, filedDate: today })
        else await createDoc('tax_filings', { baseId: f.id, status: newStatus, filedDate: today, companyId: myEffectiveCompanyId() })
        f.status = newStatus; f.filedDate = today
        showToast(`✅ บันทึกการยื่น ${TAX_TYPES[f.type]?.label ?? '-'} แล้ว`, 'success')
        renderPage()
      } catch { showToast('บันทึกไม่สำเร็จ', 'error') }
    }))
  }

  function renderFilings(filings) {
    return `<div>
      <div style="display:flex;gap:4px;margin-bottom:12px">
        <button class="btn btn-sm ${filingFilter==='all'?'btn-primary':'btn-secondary'} ff-btn" data-f="all">ทั้งหมด</button>
        ${Object.entries(FILING_STATUS).map(([k,v]) => `<button class="btn btn-sm ${filingFilter===k?'btn-'+v.color:'btn-secondary'} ff-btn" data-f="${k}">${v.label}</button>`).join('')}
      </div>
      <div class="card tbl-cards-wrap" style="padding:0;overflow:hidden">
        <div class="table-wrap"><table class="table tbl-cards">
          <thead><tr><th>ประเภท</th><th>งวด</th><th>ครบกำหนด</th><th>ฐานภาษี</th><th>ภาษี</th><th>สถานะ</th><th></th></tr></thead>
          <tbody>
            ${filings.map(f => {
              const tt = TAX_TYPES[f.type]
              const st = FILING_STATUS[f.status]
              const overdue = isOverdue(f)
              const days = daysUntilDue(f)
              return `<tr>
                <td><span class="badge badge-${tt?.color ?? 'secondary'}">${tt?.label ?? '-'}</span></td>
                <td style="font-size:0.83rem" data-l="งวด">${escHtml(/^\d{4}$/.test(String(f.period)) ? 'ทั้งปี ' + (+f.period + 543) : monShort(f.period))}</td>
                <td data-l="ครบกำหนด">
                  <div style="display:inline;font-size:0.83rem;color:${overdue ? 'var(--danger)' : days <= 3 && f.status==='pending' ? 'var(--warning)' : 'inherit'}">${formatDate(f.dueDate)}</div>
                  ${f.status === 'pending' ? `<div style="font-size:0.7rem;color:var(--text-muted)">${overdue ? '❗ เกิน '+Math.abs(days)+' วัน' : days <= 3 ? '⚠️ อีก '+days+' วัน' : 'อีก '+days+' วัน'}</div>` : ''}
                </td>
                <td class="text-right" style="font-size:0.83rem" data-l="ฐาน">${money(f.taxBase)}</td>
                <td class="text-right" style="font-size:0.83rem;font-weight:700;color:var(--${tt?.color ?? 'secondary'})" data-l="ภาษี">${money(f.vatAmount)}</td>
                <td><span class="badge badge-${st?.color ?? 'secondary'}">${st?.label ?? '-'}</span></td>
                <td>
                  <div style="display:flex;gap:4px">
                    <button class="btn btn-xs btn-secondary open-filing-btn" data-id="${f.id}">ดู</button>
                    ${f.status === 'pending' ? `<button class="btn btn-xs btn-success file-now-btn" data-id="${f.id}">✓ ยื่นแล้ว</button>` : ''}
                  </div>
                </td>
              </tr>`
            }).join('')}
            ${!filings.length ? `<tr><td colspan="7" style="text-align:center;padding:32px;color:var(--text-muted)">ไม่พบรายการ</td></tr>` : ''}
          </tbody>
        </table></div>
      </div>
    </div>`
  }

  function renderInvoices() {
    const invoices = liveInvoices || DEMO_INVOICES
    const inputVat = invoices.filter(i => i.type === 'purchase').reduce((a, i) => a + i.vat, 0)
    const outputVat = invoices.filter(i => i.type === 'sale').reduce((a, i) => a + i.vat, 0)
    const netVat = outputVat - inputVat
    return `
      ${liveInvoices ? '' : `<div style="font-size:0.75rem;color:var(--text-muted);margin-bottom:10px">ยังไม่มีข้อมูล</div>`}
      <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:12px;margin-bottom:14px">
        ${kpi('📤 VAT ขาออก', formatCurrency(outputVat), 'success')}
        ${kpi('📥 VAT ขาเข้า', formatCurrency(inputVat), 'warning')}
        ${kpi(netVat >= 0 ? '💸 ภาษีที่ต้องชำระ' : '💰 ขอคืน', formatCurrency(Math.abs(netVat)), netVat >= 0 ? 'danger' : 'success')}
      </div>
      <div class="card" style="padding:0;overflow:hidden">
        <div class="table-wrap"><table class="table">
          <thead><tr><th>เลขใบกำกับ</th><th>คู่ค้า</th><th>วันที่</th><th>ประเภท</th><th>มูลค่า</th><th>VAT</th><th>WHT</th></tr></thead>
          <tbody>
            ${invoices.map(i => `<tr>
              <td style="font-family:monospace;font-size:0.78rem">${escHtml(i.taxInvNo)}</td>
              <td style="font-size:0.83rem">${escHtml(i.vendor)}</td>
              <td style="font-size:0.82rem">${formatDate(i.date)}</td>
              <td><span class="badge badge-${i.type==='sale'?'success':'warning'}">${i.type==='sale'?'ขาออก':'ขาเข้า'}</span></td>
              <td class="text-right" style="font-size:0.83rem">${formatCurrency(i.amount)}</td>
              <td class="text-right" style="font-size:0.83rem;color:var(--${i.type==='sale'?'success':'warning'})">${formatCurrency(i.vat)}</td>
              <td class="text-right" style="font-size:0.83rem">${i.withheld ? formatCurrency(i.withheld) : '-'}</td>
            </tr>`).join('')}
            ${!invoices.length ? `<tr><td colspan="7" style="text-align:center;padding:32px;color:var(--text-muted)">ไม่พบรายการ</td></tr>` : ''}
          </tbody>
        </table></div>
      </div>`
  }

  function renderCalendar() {
    const months = Array.from({ length: 12 }, (_, i) => i)
    const MONTH_TH = ['ม.ค.','ก.พ.','มี.ค.','เม.ย.','พ.ค.','มิ.ย.','ก.ค.','ส.ค.','ก.ย.','ต.ค.','พ.ย.','ธ.ค.']
    const currentMonth = new Date().getMonth()
    return `
      <div class="card" style="padding:14px">
        <div class="dash-h" style="font-weight:700;font-size:0.85rem;margin-bottom:12px"><span class="fx-chip fx-chip-sm">📅</span> ปฏิทินภาษี ${new Date().getFullYear() + 543}</div>
        <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:10px">
          ${months.map(m => {
            const isPast = m < currentMonth
            const isCurrent = m === currentMonth
            const duties = []
            // (v1.0.2448) ภพ.30 ยื่นทุกเดือนรวม ธ.ค. (เดิมข้าม ธ.ค.) · ภงด.51 ครึ่งปี (รอบบัญชีปีปฏิทิน) ครบ 31 ส.ค. (เดิมใส่ มิ.ย.)
            // · เพิ่ม ภงด.1ก (สรุปเงินเดือนทั้งปี) ครบสิ้น ก.พ. · ยื่นออนไลน์ได้เพิ่ม 8 วัน
            duties.push({ label: 'ภพ.30 (VAT)', due: 15, color: 'primary' })
            duties.push({ label: 'ภงด.1', due: 7, color: 'success' })
            duties.push({ label: 'ภงด.53', due: 7, color: 'secondary' })
            if (m === 1) duties.push({ label: 'ภงด.1ก (เงินเดือนทั้งปี)', due: 'สิ้นเดือน', color: 'danger', go: '/finance/payroll' })
            if (m === 7) duties.push({ label: 'ภงด.51 (ครึ่งปี)', due: 31, color: 'danger' })
            if (m === 4) duties.push({ label: 'ภงด.50 (ประจำปี)', due: 31, color: 'danger' })
            return `<div style="padding:10px;background:${isCurrent?'var(--primary-dim)':'var(--surface-2)'};border-radius:var(--radius-sm);border:${isCurrent?'1px solid var(--primary)':'1px solid var(--border)'}">
              <div style="font-weight:700;font-size:0.82rem;margin-bottom:6px;color:${isCurrent?'var(--primary)':isPast?'var(--text-muted)':'inherit'}">${MONTH_TH[m]}${isCurrent?' ← ปัจจุบัน':''}</div>
              ${duties.map(d => `<div style="font-size:0.72rem;padding:2px 6px;border-radius:3px;background:var(--${d.color}-dim,var(--surface));color:var(--${d.color});margin-bottom:2px">${typeof d.due === 'number' ? 'วันที่ ' + d.due : d.due}: ${d.label}</div>`).join('')}
            </div>`
          }).join('')}
        </div>
        <div style="font-size:0.72rem;color:var(--text-muted);margin-top:8px">วันครบกำหนดแบบยื่นกระดาษ · ยื่นออนไลน์ (e-Filing) ได้ช้ากว่านี้ 8 วัน · ภงด.1ก ใช้ไฟล์ Excel จากหน้าเงินเดือน → 📅 สรุปทั้งปี</div>
      </div>`
  }

  function openFilingDetail(f) {
    const tt = TAX_TYPES[f.type]
    const st = FILING_STATUS[f.status]
    openModal({
      title: `🧾 ${tt?.label ?? '-'} · งวด ${/^\d{4}$/.test(String(f.period)) ? 'ปี ' + (+f.period + 543) : monShort(f.period)}`,
      size: 'md',
      body: `
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:14px">
          <div>
            ${row('งวด', /^\d{4}$/.test(String(f.period)) ? 'ปี ' + (+f.period + 543) : monShort(f.period))}${row('ครบกำหนด', formatDate(f.dueDate))}${row('ยื่นวันที่', f.filedDate ? formatDate(f.filedDate) : '-')}
            ${row('ผู้รับผิดชอบ', f.officer)}${row('สถานะ', `<span class="badge badge-${st?.color ?? 'secondary'}">${st?.label ?? '-'}</span>`)}
          </div>
          <div>
            ${row('ฐานภาษี', money(f.taxBase))}${row('ภาษี', `<strong style="color:var(--${tt?.color ?? 'secondary'})">${money(f.vatAmount)}</strong>`)}
            ${row('ขอคืน', formatCurrency(f.refundable))}
          </div>
        </div>
        ${f.notes ? `<div style="margin-top:12px;padding:10px;background:var(--surface-2);border-radius:var(--radius-sm);font-size:0.82rem">📌 ${escHtml(f.notes)}</div>` : ''}
      `,
      footer: f.status === 'pending' ? `<button class="btn btn-success mark-filed-btn" data-id="${f.id}">✓ บันทึกว่ายื่นแล้ว</button>` : ''
    })
    setTimeout(() => {
      document.querySelector('.modal .mark-filed-btn')?.addEventListener('click', async () => {
        const filing = filings.find(x => x.id === f.id)
        if (!filing) return
        if (keyOfFiling(filing) && !filing._custom) { Array.from(document.querySelectorAll('.modal-close-btn')).pop()?.click(); return markFiled(filing) }
        const newStatus = isOverdue(filing) ? 'late' : 'filed'
        try {
          if (filing._custom) await updateDocData('tax_filings', filing.id, { status: newStatus, filedDate: today })
          else await createDoc('tax_filings', { baseId: filing.id, status: newStatus, filedDate: today, companyId: myEffectiveCompanyId() })
          filing.status = newStatus; filing.filedDate = today
          Array.from(document.querySelectorAll('.modal-close-btn')).pop()?.click()
          showToast('✅ บันทึกการยื่นแล้ว!', 'success')
          renderPage()
        } catch { showToast('บันทึกไม่สำเร็จ', 'error') }
      })
    }, 50)
  }

  function openFilingForm() {
    openModal({
      title: '+ บันทึกการยื่นภาษี',
      size: 'md',
      body: `
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px">
          <div class="input-group" style="grid-column:1/-1">
            <label class="input-label">ประเภทภาษี *</label>
            <select class="input" id="ff-type">
              ${Object.entries(TAX_TYPES).map(([k,v]) => `<option value="${__escA(k)}">${v.label}</option>`).join('')}
            </select>
          </div>
          <div class="input-group"><label class="input-label">งวด (เดือน-ปี)</label><input type="month" class="input" id="ff-period" value="${thisMonth()}"></div>
          <div class="input-group"><label class="input-label">วันครบกำหนด</label><input type="date" class="input" id="ff-due"></div>
          <div class="input-group"><label class="input-label">ฐานภาษี (บาท)</label><input type="number" class="input" id="ff-base" placeholder="0"></div>
          <div class="input-group"><label class="input-label">ภาษี (บาท)</label><input type="number" class="input" id="ff-tax" placeholder="0"></div>
          <div class="input-group" style="grid-column:1/-1"><label class="input-label">หมายเหตุ</label><textarea class="input" id="ff-notes" rows="2" placeholder="บันทึกเพิ่มเติม..."></textarea></div>
        </div>
      `,
      async onConfirm() {
        const type = document.getElementById('ff-type')?.value
        const period = document.getElementById('ff-period')?.value
        if (!type || !period) { showToast('❗ กรุณากรอกข้อมูลที่จำเป็น', 'error'); return }
        const newFiling = {
          type, period, dueDate: document.getElementById('ff-due')?.value||'',
          filedDate: null, status: 'pending',
          taxBase: +document.getElementById('ff-base')?.value||0,
          vatAmount: +document.getElementById('ff-tax')?.value||0,
          refundable: 0, notes: document.getElementById('ff-notes')?.value||'',
          officer: getState('user')?.displayName || getState('user')?.email || ''
        }
        try {
          const id = await createDoc('tax_filings', { ...newFiling, companyId: myEffectiveCompanyId() })
          filings.unshift({ id, ...newFiling, _custom: true })
          showToast('✅ บันทึกการยื่นภาษีแล้ว!', 'success')
          renderPage()
        } catch { showToast('บันทึกไม่สำเร็จ', 'error') }
      }
    })
  }

  renderPage()
}

function row(l, v) { return `<div style="display:flex;justify-content:space-between;padding:5px 0;border-bottom:1px solid var(--border);font-size:0.82rem"><span style="color:var(--text-muted)">${l}</span><span>${v}</span></div>` }
