import { loadPurchases } from '../../utils/billLoad.js'
import { monFull } from '../../utils/monthShort.js'
/**
 * VAT Report — รายงานภาษีมูลค่าเพิ่ม
 * Route: /finance/vat
 */
import { formatCurrency, formatDate, todayBangkok, monthBangkok } from '../../utils/format.js'
import { openModal } from '../../utils/modal.js'
import { showToast } from '../../core/store.js'
import { getSalesData, setDocData } from '../../core/db.js'
import { exportMultiSheet } from '../../utils/importExport.js'
import { dueDates } from '../../utils/payrollFiling.js'
import { escHtml } from '../../utils/escape.js'
import { vatStamp } from '../../utils/vatMonth.js'
import { loadVatMore } from '../../utils/vatLoad.js'
import { moreOf, VAT_MODES } from '../../utils/vatMore.js'
import { vatRows, vatChecks, vatYm } from '../../utils/taxFigures.js'
import { kpi } from '../../utils/kpiCard.js'
import { addDaysBangkok as addDays } from '../../utils/format.js'

function addMonths(n) {
  return monthBangkok(n)
}

// (v1.0.487) ราคา/ต้นทุนรถและมูลค่า PO ในระบบเก็บเป็น "ราคารวม VAT แล้ว" เสมอ (ตามกฎหมายไทยที่ราคาสินค้า
// ต้องรวม VAT ในป้ายราคา — ยืนยันชัดเจนแล้วใน QuotationBuilder.js: "ราคารถของไทยรวม VAT 7% ไว้ในราคาแล้ว
// ตามกฎหมาย") เดิมหน้านี้เอาราคาที่รวม VAT แล้วไปคูณ 7% ซ้ำอีกชั้น (เหมือนราคานั้นยังไม่รวม VAT) ทำให้ VAT
// สูงเกินจริง ~6.5% ของ VAT ที่ถูกต้อง (เช่น รถ 1,299,000 บาท คิดผิดเป็น 90,930 ที่ถูกคือ 84,981) ต้องถอด VAT
// ที่แฝงอยู่ในราคาด้วยสูตร fullPrice × 7/107 (เทียบเท่า fullPrice ÷ 1.07 × 0.07) แทนการคูณ 7% ตรงๆ — ฟังก์ชัน
// นี้คืนทั้ง base (ยอดก่อน VAT ที่แท้จริง) และ vat (ภาษีที่แฝงอยู่) ให้ base+vat = fullPrice เสมอ ตรงกับ column
// header "ยอดก่อน VAT" ที่หน้านี้แสดงอยู่แล้ว
// (v1.0.3326) สูตรอยู่ที่ utils/taxFigures.js ใช้ร่วมกับหน้า Tax Report

// (v1.0.320) เดิมถ้ามีข้อมูลจริงจาก collection 'vat_invoices' (ที่จริงไม่มีหน้าไหนในระบบเคยเขียนเข้าไปเลย
// แม้แต่รายการเดียว — เป็น collection ที่เตรียมชื่อไว้แต่ไม่ได้ใช้จริง) ก็จะเอาใบกำกับปลอมด้านล่างนี้
// (DEMO_INVOICES_OUT/IN) ผสมเข้าไปถาวรอยู่ดี ทำให้ "ภาษีสุทธิ" ที่ต้องชำระ/ขอคืนผิดจากความจริงเสมอ และ
// ปุ่มเปลี่ยนเดือน (◀/เดือนนี้) ก็ไม่ได้กรองข้อมูลตามเดือนที่เลือกจริงเลย (แค่เปลี่ยน label) — แก้ให้สร้าง
// ใบกำกับภาษีขาย/ซื้อจากข้อมูลจริงที่มีอยู่แล้วในระบบแทน: ขาออกจากยอดขายจริง (getSalesData), ขาเข้าจาก
// ต้นทุนรถจริงของแต่ละใบจอง (b.cost จริง ไม่ใช่ประมาณ 82% แบบที่ CashFlow.js เคยใช้) + ใบสั่งซื้อจริงที่
// สถานะ "รับแล้ว" (purchase_orders) สำหรับรายการที่ไม่ใช่รถ ใช้ของปลอมเฉพาะตอนยังไม่มีข้อมูลจริงเลยเท่านั้น
// และกรองตามเดือนที่เลือกจริงแล้ว (ไม่ใช่รวมทุกเดือนเข้าด้วยกันเหมือนเดิม)

const DEMO_INVOICES_OUT = [] // (2026-11-02) เอาข้อมูลสมมติออก — ไม่มีข้อมูลจริงให้โชว์ว่าง ไม่ใช่ตัวเลขปลอม

const DEMO_INVOICES_IN = [] // (2026-11-02) เอาข้อมูลสมมติออก — ไม่มีข้อมูลจริงให้โชว์ว่าง ไม่ใช่ตัวเลขปลอม

export default async function VatReportPage(container) {
  const myGen = container.__routerGen
  let viewMonth = addMonths(0)
  let activeTab = 'out'
  let allInvoicesOut = []
  let allInvoicesIn = []
  let dataSource = 'demo'
  let missing = [], more = { cfg: {}, income: [], rows: [], used: [] }, raw = { sales: [], pos: [] }

  async function loadData() {
    let sales = [], pos = [], every = []
    missing = []
    await Promise.all([
      getSalesData().then(r => { every = r; sales = r.filter(s => s.delivered) }).catch(() => missing.push('รายการขาย')), // (v1.0.3257) ออกใบกำกับเมื่อส่งมอบ
      loadPurchases().then(r => { pos = r }).catch(() => missing.push('ใบสั่งซื้อ')),
    ])
    more = await loadVatMore(sales); missing.push(...more.missing)
    raw = { sales, pos, all: every, used: more.cfg.used ? [] : more.used }
    const vr = vatRows(sales, pos)
    const out = [...vr.out, ...more.rows].map(r => ({ ...r, customer: r.who })), inp = vr.inp.map(r => ({ ...r, supplier: r.who }))

    if (container.__routerGen !== myGen) return
    if (out.length || inp.length) {
      allInvoicesOut = out; allInvoicesIn = inp; dataSource = 'live'
    } else {
      allInvoicesOut = DEMO_INVOICES_OUT.map(i => ({ ...i }))
      allInvoicesIn = DEMO_INVOICES_IN.map(i => ({ ...i }))
      dataSource = 'demo'
    }
  }
  await loadData()

  function renderPage() {
    const invoicesOut = allInvoicesOut.filter(i => i.date.startsWith(viewMonth))
    const invoicesIn = allInvoicesIn.filter(i => vatYm(i) === viewMonth)
    const vatOut = invoicesOut.reduce((a, i) => a + i.vat, 0)
    const vatIn = invoicesIn.reduce((a, i) => a + i.vat, 0)
    const netVat = vatOut - vatIn
    const salesTotal = invoicesOut.reduce((a, i) => a + i.amount, 0)
    const purchaseTotal = invoicesIn.reduce((a, i) => a + i.amount, 0)
    // (v1.0.3028) ภ.พ.30 ยื่นภายในวันที่ 15 ของเดือนถัดไป (ออนไลน์ถึงวันที่ 23)
    const vatDue = (() => { const d = dueDates(viewMonth); return { paper: d.sso, online: d.sso.replace(/^15/, '23') } })()

    // (v1.0.3375) งานซ่อม ของแต่ง รถมือสอง ค่าคอม: ร้านบอกครั้งเดียวว่าราคารวมภาษีแล้วหรือยัง
    const others = moreOf(more.income, more.cfg, viewMonth), unset = others.filter(o => !o.mode)
    const notCounted = `${missing.length ? `⚠️ บัญชีนี้เปิดอ่าน${missing.join(' / ')}ไม่ได้ ยอดจึงยังไม่ครบ · ` : ''}${unset.length ? `ยังไม่รวมภาษีขายของ${unset.map(o => `${o.label} ${formatCurrency(o.sum)}`).join(' ')} เพราะยังไม่ได้เลือกว่าราคารวมภาษีแล้วหรือยัง` : 'นับรายได้ครบทุกประเภทที่มีในระบบเดือนนี้'}`

    container.innerHTML = `
      <div class="page-content animate-slide fx-page">
        <section class="fx-hero fx-compact">
        <div class="page-header">
          <div>
            <div class="page-title">🧾 ภาษีมูลค่าเพิ่ม</div>
            <div class="page-subtitle">รายงานภาษีมูลค่าเพิ่ม — ${monFull(viewMonth)}${dataSource === 'live' ? ' <span style="color:var(--success);font-size:0.75rem">● ข้อมูลจริง</span>' : ' <span style="color:var(--text-muted);font-size:0.75rem">ยังไม่มีข้อมูล</span>'}</div>
          </div>
          <div class="page-actions">
            <button class="btn btn-secondary btn-xs" id="prev-m-btn">◀</button>
            <button class="btn btn-secondary btn-xs" id="curr-m-btn">เดือนนี้</button>
            <button class="btn btn-secondary btn-xs" id="next-m-btn" ${viewMonth >= addMonths(0) ? 'disabled' : ''}>▶</button>
            <button class="btn btn-primary" id="export-btn">📤 ส่ง สรรพากร</button>
          </div>
        </div>
        </section>

        <div class="kpi-grid" style="grid-template-columns:repeat(4,1fr);margin-bottom:16px">
          ${kpi('💰 ภาษีขาออก', formatCurrency(vatOut), 'warning')}
          ${kpi('💸 ภาษีขาเข้า', formatCurrency(vatIn), 'primary')}
          ${kpi('📊 ภาษีสุทธิ', formatCurrency(netVat), netVat >= 0 ? 'danger' : 'success')}
          ${kpi('📅 ยื่น ภ.พ.30 ภายใน', `${vatDue.paper}<div style="font-size:0.7rem;font-weight:400;color:var(--text-muted)">ออนไลน์ถึง ${vatDue.online}</div>`, 'secondary')}
        </div>

        ${(c => c.length ? `<div class="card" style="padding:14px;margin-bottom:14px;--tone:var(--warning)"><b>🔎 ดูก่อนยื่น ภ.พ.30</b>${c.map(x => `<a href="${x.link}" style="display:flex;gap:10px;padding:9px 0;border-bottom:1px solid var(--border);font-size:0.85rem;color:inherit;text-decoration:none"><span>${x.icon}</span><span style="min-width:0;overflow-wrap:anywhere">${escHtml(x.text)}<br><span style="font-size:0.75rem;color:var(--text-muted)">${escHtml(x.sub)}</span></span></a>`).join('')}</div>` : '')(vatChecks(raw, viewMonth))}
        <!-- VAT summary card -->
        <div class="card" style="padding:14px;margin-bottom:14px">
          <div style="font-size:0.8rem;font-weight:700;color:var(--text-muted);margin-bottom:12px">📊 สรุป VAT</div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px">
            <div>
              <div style="font-size:0.75rem;color:var(--text-muted);margin-bottom:4px">ยอดขายรวม (ก่อน VAT)</div>
              <div style="font-weight:700;font-size:1.1rem">${formatCurrency(salesTotal)}</div>
              <div style="font-size:0.75rem;color:var(--warning)">VAT ขาออก: +${formatCurrency(vatOut)}</div>
            </div>
            <div>
              <div style="font-size:0.75rem;color:var(--text-muted);margin-bottom:4px">ยอดซื้อรวม (ก่อน VAT)</div>
              <div style="font-weight:700;font-size:1.1rem">${formatCurrency(purchaseTotal)}</div>
              <div style="font-size:0.75rem;color:var(--primary)">VAT ขาเข้า: -${formatCurrency(vatIn)}</div>
            </div>
          </div>
          <div style="margin-top:12px;padding:10px;background:var(--surface-2);border-radius:var(--radius-sm);display:flex;justify-content:space-between;align-items:center">
            <span style="font-weight:700">ต้องชำระ / ขอคืน:</span>
            <span style="font-size:1.2rem;font-weight:900;color:var(--${netVat>=0?'danger':'success'})">${netVat >= 0 ? '⚠️ ต้องชำระ' : '✅ ขอคืน'} ${formatCurrency(Math.abs(netVat))}</span>
          </div>
        </div>

        ${others.length ? `<div class="card" style="padding:14px;margin-bottom:14px${unset.length ? ';--tone:var(--warning)' : ''}"><b>🧾 รายได้อื่นของเดือนนี้ ราคารวมภาษีแล้วหรือยัง</b><div style="font-size:0.78rem;color:var(--text-muted);margin-top:2px">เลือกครั้งเดียว ระบบนับภาษีขายให้ทุกเดือน ไม่แน่ใจให้ถามผู้ทำบัญชี</div>
          ${others.map(o => `<label style="display:flex;flex-wrap:wrap;gap:6px 12px;align-items:center;padding:10px 0;border-bottom:1px solid var(--border);font-size:0.85rem"><span style="flex:1 1 150px;min-width:0">${o.label}<br><b>${formatCurrency(o.sum)}</b></span><select class="input" data-vat-mode="${o.kind}" style="flex:1 1 190px;max-width:260px"><option value="">ยังไม่เลือก ไม่นับ</option>${Object.entries(VAT_MODES).map(([k, l]) => `<option value="${k}" ${o.mode === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>`).join('')}</div>` : ''}
        <div style="font-size:0.78rem;color:var(--text-muted);margin-bottom:12px">ℹ️ ${notCounted}</div>

        <!-- Tabs -->
        <div style="display:flex;gap:4px;margin-bottom:12px">
          <button class="btn btn-xs ${activeTab==='out'?'btn-warning':'btn-secondary'} tab-btn" data-t="out">📤 ใบกำกับขาออก (${invoicesOut.length})</button>
          <button class="btn btn-xs ${activeTab==='in'?'btn-primary':'btn-secondary'} tab-btn" data-t="in">📥 ใบกำกับขาเข้า (${invoicesIn.length})</button>
        </div>

        ${activeTab === 'out' ? `
          <div class="card tbl-cards-wrap" style="overflow-x:auto">
            <table class="tbl-cards" style="width:100%;border-collapse:collapse">
              <thead>
                <tr style="border-bottom:1px solid var(--border);font-size:0.73rem;color:var(--text-muted)">
                  <th style="padding:8px 14px;text-align:left">เลขที่</th>
                  <th style="padding:8px 10px;text-align:left">ลูกค้า</th>
                  <th style="padding:8px 10px">ประเภท</th>
                  <th style="padding:8px 10px;text-align:right">ยอดก่อน VAT</th>
                  <th style="padding:8px 14px;text-align:right">VAT (7%)</th>
                </tr>
              </thead>
              <tbody>
                ${invoicesOut.map(i => `
                  <tr style="border-bottom:1px solid var(--border);font-size:0.8rem">
                    <td style="padding:8px 14px;font-size:0.74rem;color:var(--text-muted)">${formatDate(i.date)} · ${escHtml(i.id)}</td>
                    <td style="padding:8px 10px">${escHtml(i.customer)}</td>
                    <td style="padding:8px 10px;text-align:center"><span class="badge badge-secondary" style="font-size:0.6rem">${escHtml(i.category)}</span></td>
                    <td style="padding:8px 10px;text-align:right" data-l="ก่อน VAT">${formatCurrency(i.amount)}</td>
                    <td style="padding:8px 14px;text-align:right;font-weight:700;color:var(--warning)" data-l="VAT">${formatCurrency(i.vat)}</td>
                  </tr>
                `).join('')}
                <tr style="background:var(--surface-2);font-weight:700;font-size:0.82rem">
                  <td colspan="4" style="padding:8px 14px;text-align:right">รวม VAT ขาออก</td>
                  <td style="padding:8px 14px;text-align:right;color:var(--warning)">${formatCurrency(vatOut)}</td>
                </tr>
              </tbody>
            </table>
          </div>
        ` : `
          <div class="card tbl-cards-wrap" style="overflow-x:auto">
            <table class="tbl-cards" style="width:100%;border-collapse:collapse">
              <thead>
                <tr style="border-bottom:1px solid var(--border);font-size:0.73rem;color:var(--text-muted)">
                  <th style="padding:8px 14px;text-align:left">เลขที่</th>
                  <th style="padding:8px 10px;text-align:left">ผู้ขาย</th>
                  <th style="padding:8px 10px">ประเภท</th>
                  <th style="padding:8px 10px;text-align:right">ยอดก่อน VAT</th>
                  <th style="padding:8px 14px;text-align:right">VAT (7%)</th>
                </tr>
              </thead>
              <tbody>
                ${invoicesIn.map(i => `
                  <tr style="border-bottom:1px solid var(--border);font-size:0.8rem">
                    <td style="padding:8px 14px;font-size:0.74rem;color:var(--text-muted)">${formatDate(i.date)} · ${escHtml(i.id)}</td>
                    <td style="padding:8px 10px">${escHtml(i.supplier)}${i.ym ? `<div style="font-size:0.72rem;color:var(--warning)">🖊 เขียนบนใบ: ${vatStamp(i.ym)}</div>` : ''}</td>
                    <td style="padding:8px 10px;text-align:center"><span class="badge badge-secondary" style="font-size:0.6rem">${escHtml(i.category)}</span></td>
                    <td style="padding:8px 10px;text-align:right" data-l="ก่อน VAT">${formatCurrency(i.amount)}</td>
                    <td style="padding:8px 14px;text-align:right;font-weight:700;color:var(--primary)" data-l="VAT">${formatCurrency(i.vat)}</td>
                  </tr>
                `).join('')}
                <tr style="background:var(--surface-2);font-weight:700;font-size:0.82rem">
                  <td colspan="4" style="padding:8px 14px;text-align:right">รวม VAT ขาเข้า</td>
                  <td style="padding:8px 14px;text-align:right;color:var(--primary)">${formatCurrency(vatIn)}</td>
                </tr>
              </tbody>
            </table>
          </div>
        `}
      </div>
    `

    container.querySelectorAll('[data-vat-mode]').forEach(sel => sel.addEventListener('change', async () => {
      const modes = { ...more.cfg, [sel.dataset.vatMode]: sel.value }
      sel.disabled = true
      try { await setDocData('finance_settings', 'vat', { modes }) } catch { sel.disabled = false; sel.value = more.cfg[sel.dataset.vatMode] || ''; return showToast('บันทึกไม่สำเร็จ', 'error') }
      showToast('บันทึกแล้ว', 'success'); await loadData(); if (container.__routerGen === myGen) renderPage()
    }))
    container.querySelectorAll('.tab-btn').forEach(b => b.addEventListener('click', () => { activeTab = b.dataset.t; renderPage() }))
    document.getElementById('prev-m-btn')?.addEventListener('click', () => { const d = new Date(viewMonth+'-01'); d.setUTCMonth(d.getUTCMonth()-1); viewMonth = d.toISOString().slice(0,7); renderPage() })
    document.getElementById('curr-m-btn')?.addEventListener('click', () => { viewMonth = addMonths(0); renderPage() })
    document.getElementById('next-m-btn')?.addEventListener('click', () => { const d = new Date(viewMonth+'-01'); d.setUTCMonth(d.getUTCMonth()+1); const n = d.toISOString().slice(0,7); if (n <= addMonths(0)) { viewMonth = n; renderPage() } })
    document.getElementById('export-btn')?.addEventListener('click', () => {
      // (v1.0.3028) แยกแผ่นแบบรายงานภาษีขาย/ภาษีซื้อ + สรุป ภ.พ.30 · วันที่ DD/MM/YYYY (พ.ศ.) · ตัวเลขจากใบจอง/ใบสั่งซื้อ ให้นักบัญชีเทียบกับใบกำกับภาษีจริง
      const dmy = d => `${d.slice(8, 10)}/${d.slice(5, 7)}/${+d.slice(0, 4) + 543}`
      const sorted = a => [...a].sort((x, y) => x.date.localeCompare(y.date))
      const outRows = sorted(invoicesOut).map((i, n) => ({ 'ลำดับ': n + 1, 'วันที่': dmy(i.date), 'อ้างอิง': i.id, 'ชื่อผู้ซื้อ': i.customer, 'รายการ': i.category, 'มูลค่าสินค้า/บริการ': i.amount, 'ภาษีมูลค่าเพิ่ม': i.vat }))
      const inRows = sorted(invoicesIn).map((i, n) => ({ 'ลำดับ': n + 1, 'วันที่': dmy(i.date), 'อ้างอิง': i.id, 'ชื่อผู้ขาย': i.supplier, 'รายการ': i.ym ? `${i.category} (${vatStamp(i.ym)})` : i.category, 'มูลค่าสินค้า/บริการ': i.amount, 'ภาษีมูลค่าเพิ่ม': i.vat }))
      const tot = (rows, nameKey) => rows.length ? [...rows, { 'ลำดับ': '', 'วันที่': '', 'อ้างอิง': '', [nameKey]: 'รวม', 'รายการ': '', 'มูลค่าสินค้า/บริการ': rows.reduce((a, r) => a + r['มูลค่าสินค้า/บริการ'], 0), 'ภาษีมูลค่าเพิ่ม': rows.reduce((a, r) => a + r['ภาษีมูลค่าเพิ่ม'], 0) }] : []
      const summary = [
        { 'รายการ': 'ยอดขาย (ก่อน VAT)', 'บาท': salesTotal }, { 'รายการ': 'ภาษีขาย', 'บาท': vatOut },
        { 'รายการ': 'ยอดซื้อ (ก่อน VAT)', 'บาท': purchaseTotal }, { 'รายการ': 'ภาษีซื้อ', 'บาท': vatIn },
        { 'รายการ': netVat >= 0 ? 'ภาษีที่ต้องชำระ' : 'ภาษีที่ชำระเกิน (ขอคืน/ยกไป)', 'บาท': Math.abs(netVat) },
        { 'รายการ': `ยื่นภายใน ${vatDue.paper} (ออนไลน์ ${vatDue.online})`, 'บาท': '' },
        { 'รายการ': notCounted, 'บาท': '' },
        { 'รายการ': 'ตัวเลขจากใบจอง/ใบสั่งซื้อในระบบ — เทียบกับใบกำกับภาษีจริงก่อนยื่น', 'บาท': '' },
      ]
      exportMultiSheet([{ name: 'สรุป ภ.พ.30', data: summary }, { name: 'รายงานภาษีขาย', data: tot(outRows, 'ชื่อผู้ซื้อ') }, { name: 'รายงานภาษีซื้อ', data: tot(inRows, 'ชื่อผู้ขาย') }], `VAT_${viewMonth}.xlsx`)
      showToast(`📥 ส่งออกรายงานภาษีมูลค่าเพิ่มแล้ว`, 'success')
    })
  }

  renderPage()
}

