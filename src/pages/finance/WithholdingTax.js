/**
 * Withholding Tax Certificate — หนังสือรับรองการหักภาษี ณ ที่จ่าย (ใบ 50 ทวิ)
 * Route: /finance/withholding-tax
 */
import { editBtn, bindEdit } from '../../utils/recordForm.js'
import { formatCurrency, formatDate, timeAgo, todayBangkok } from '../../utils/format.js'
import { openModal } from '../../utils/modal.js'
import { showToast, getState } from '../../core/store.js'
import { listDocs, listLive, createDoc, seedDemoData } from '../../core/db.js'
import { printWithholdingTaxCert } from '../../utils/taxDocs.js'
import { companyScopeFilters, myEffectiveCompanyId } from '../../core/companyScope.js'
import { escHtml as __escA } from '../../utils/escape.js'
import { escHtml as esc } from '../../utils/escape.js'
import { kpi } from '../../utils/kpiCard.js'
import { nextDocNo } from '../../utils/nextDocNo.js'
import { buildWhtFiling } from '../../utils/whtFiling.js'
import { exportMultiSheet } from '../../utils/importExport.js'

function today() { return todayBangkok() }
function myName() {
  const me = getState('user') || {}
  return me.displayName || me.email || ''
}

const INCOME_TYPES = {
  salary:    { label: 'เงินเดือน ค่าจ้าง (มาตรา 40(1))', rate: 5 },
  fee:       { label: 'ค่าธรรมเนียม ค่านายหน้า (มาตรา 40(2))', rate: 3 },
  royalty:   { label: 'ค่าลิขสิทธิ์ (มาตรา 40(3))', rate: 3 },
  rent:      { label: 'ค่าเช่าทรัพย์สิน (มาตรา 40(5))', rate: 5 },
  service:   { label: 'ค่าจ้างทำของ/บริการ (มาตรา 40(8))', rate: 3 },
  transport: { label: 'ค่าขนส่ง', rate: 1 },
  other:     { label: 'อื่นๆ', rate: 3 },
}

const CERT_FORM = {
  col: 'withholding_tax_certs', nameOf: c => `${c.certNo} ${c.payeeName}`,
  fields: [{ key: 'payeeName', label: 'ผู้รับเงิน', required: true, wide: true }, { key: 'payeeTaxId', label: 'เลขผู้เสียภาษี' }, { key: 'incomeType', label: 'ประเภทเงินได้', type: 'select', options: Object.fromEntries(Object.entries(INCOME_TYPES).map(([k, v]) => [k, v.label])), required: true },
    { key: 'paymentDate', label: 'วันที่จ่าย', type: 'date', required: true }, { key: 'amountPaid', label: 'ยอดเงินที่จ่าย', type: 'number', required: true }, { key: 'taxRate', label: 'อัตราภาษี (%)', type: 'number', required: true }, { key: 'payeeAddress', label: 'ที่อยู่', type: 'textarea' }],
  toSave: r => ({ ...r, incomeTypeLabel: INCOME_TYPES[r.incomeType]?.label || '', taxWithheld: Math.round(r.amountPaid * r.taxRate / 100) }),
}

export default async function WithholdingTaxPage(container) {
  const myGen = container.__routerGen
  seedDemoData()

  let certs = []
  let typeFilter = 'all'
  let loading = true

  async function loadData() {
    loading = true
    try { certs = await listLive('withholding_tax_certs', companyScopeFilters(), 'paymentDate', 'desc', 500) } catch (e) { certs = [] }
    loading = false
    if (container.__routerGen === myGen) render()
  }

  function render() {
    if (loading) {
      container.innerHTML = `<div class="page-content"><div class="empty-state"><div class="empty-icon">⏳</div><div class="empty-title">กำลังโหลด...</div></div></div>`
      return
    }
    const list = typeFilter === 'all' ? certs : certs.filter(c => c.incomeType === typeFilter)
    const totalPaid = certs.reduce((a, c) => a + c.amountPaid, 0)
    const totalWithheld = certs.reduce((a, c) => a + c.taxWithheld, 0)
    const thisMonth = certs.filter(c => (c.paymentDate || '').slice(0, 7) === today().slice(0, 7)).length

    container.innerHTML = `
      <div class="page-content animate-slide fx-page">
        <section class="fx-hero fx-compact">
        <div class="page-header">
          <div>
            <div class="page-title">🧾 หนังสือรับรองหัก ณ ที่จ่าย</div>
            <div class="page-subtitle">หนังสือรับรองหักภาษี ณ ที่จ่าย (ใบ 50 ทวิ) ตามมาตรา 50 ทวิ ประมวลรัษฎากร</div>
          </div>
          <div class="page-actions">
            <button class="btn btn-secondary" id="wt-filing-btn">🧾 ยื่น ภ.ง.ด.3/53</button>
            <button class="btn btn-primary" id="new-cert-btn">+ ออกหนังสือรับรอง</button>
          </div>
        </div>
        </section>

        <div class="kpi-grid" style="grid-template-columns:repeat(4,1fr);margin-bottom:16px">
          ${kpi('🧾 ใบรับรองทั้งหมด', certs.length, 'primary')}
          ${kpi('📅 เดือนนี้', thisMonth, 'secondary')}
          ${kpi('💰 ยอดจ่ายรวม', formatCurrency(totalPaid), 'primary')}
          ${kpi('📉 ภาษีที่หักรวม', formatCurrency(totalWithheld), 'warning')}
        </div>

        <div class="chip-scroll" style="display:flex;gap:4px;margin-bottom:12px;flex-wrap:wrap;overflow-x:auto">
          <button class="btn btn-xs ${typeFilter==='all'?'btn-primary':'btn-secondary'} tf-btn" data-t="all">ทั้งหมด</button>
          ${Object.entries(INCOME_TYPES).map(([k,v]) => `<button class="btn btn-xs ${typeFilter===k?'btn-primary':'btn-secondary'} tf-btn" data-t="${k}">${v.label.split(' (')[0]}</button>`).join('')}
        </div>

        <div class="card tbl-cards-wrap" style="padding:0;overflow:hidden">
          <div class="table-wrap"><table class="table tbl-cards">
            <thead><tr><th>เลขที่</th><th>ผู้รับเงิน</th><th>ประเภทเงินได้</th><th>วันที่จ่าย</th><th class="text-right">จำนวนเงิน</th><th class="text-right">อัตรา</th><th class="text-right">ภาษีหัก</th><th></th></tr></thead>
            <tbody>
              ${list.map(c => `<tr>
                <td style="font-family:monospace;font-size:0.8rem">${esc(c.certNo)}</td>
                <td style="font-size:0.83rem;font-weight:600">${esc(c.payeeName)}</td>
                <td style="font-size:0.78rem">${esc((INCOME_TYPES[c.incomeType]||{}).label || c.incomeTypeLabel)}</td>
                <td style="font-size:0.8rem" data-l="จ่าย">${c.year != null ? 'ปี ' + (Number(c.year) + 543) : formatDate(c.paymentDate)}</td>
                <td class="text-right" style="font-size:0.83rem" data-l="ยอด">${formatCurrency(c.amountPaid)}</td>
                <td class="text-right" style="font-size:0.83rem">${c.taxRate == null || c.taxRate === '' ? '-' : c.taxRate + '%'}</td>
                <td class="text-right" style="font-weight:700;color:var(--warning)" data-l="ภาษี">${formatCurrency(c.taxWithheld)}</td>
                <td><button class="btn btn-xs btn-secondary print-btn" data-id="${c.id}">🖨 พิมพ์</button>${c.year == null ? ' ' + editBtn(c.id) : ''}</td>
              </tr>`).join('')}
              ${!list.length ? `<tr><td colspan="8" style="text-align:center;padding:32px;color:var(--text-muted)">ไม่พบรายการ</td></tr>` : ''}
            </tbody>
          </table></div>
        </div>
      </div>
    `

    container.querySelectorAll('.tf-btn').forEach(b => b.addEventListener('click', () => { typeFilter = b.dataset.t; render() }))
    document.getElementById('new-cert-btn')?.addEventListener('click', openNewCertModal)
    document.getElementById('wt-filing-btn')?.addEventListener('click', openFiling)
    bindEdit(container, CERT_FORM, certs, loadData)
    container.querySelectorAll('.print-btn').forEach(b => b.addEventListener('click', () => {
      const c = certs.find(x => x.id === b.dataset.id); if (c) printWithholdingTaxCert(c)
    }))
  }

  // (v1.0.3023) ใบแนบ ภ.ง.ด.3 / ภ.ง.ด.53 ของเดือน (ค่าเริ่มต้น = เดือนก่อน เพราะยื่นภายในวันที่ 7 เดือนถัดไป)
  function openFiling() {
    const t = today()
    const prev = (() => { const [y, m] = t.slice(0, 7).split('-').map(Number); return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}` })()
    const months = [...new Set([prev, t.slice(0, 7), ...certs.map(c => String(c.paymentDate || '').slice(0, 7)).filter(Boolean)])].sort().reverse().slice(0, 12)
    const { el, close } = openModal({ title: '🧾 ยื่น ภ.ง.ด.3 / ภ.ง.ด.53', size: 'md',
      body: `<div class="input-group"><label class="input-label">เดือนที่จ่ายเงิน</label><select class="input" id="wf-month">${months.map(m => `<option value="${m}" ${m === prev ? 'selected' : ''}>${m.slice(5, 7)}/${+m.slice(0, 4) + 543}</option>`).join('')}</select></div><div id="wf-body" style="margin-top:10px"></div>`,
      footer: '<button class="btn btn-secondary" id="wf-close">ปิด</button><button class="btn btn-primary" id="wf-dl">📥 ดาวน์โหลด Excel</button>' })
    const paint = () => {
      const f = buildWhtFiling(certs, el.querySelector('#wf-month').value)
      const box = el.querySelector('#wf-body')
      box.innerHTML = !f.count ? '<div class="empty-state" style="padding:18px"><div class="empty-desc">เดือนนี้ยังไม่มีหนังสือรับรองหัก ณ ที่จ่าย (นอกจากเงินเดือน)</div></div>' : `
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px">
          <div class="card" style="padding:10px"><div style="font-size:0.75rem;color:var(--text-muted)">ภ.ง.ด.3 · บุคคลธรรมดา ${f.pnd3.length} ราย</div><div style="font-weight:700">ภาษี ${formatCurrency(f.totals.pnd3.tax)}</div><div style="font-size:0.75rem;color:var(--text-muted)">ยอดจ่าย ${formatCurrency(f.totals.pnd3.paid)}</div></div>
          <div class="card" style="padding:10px"><div style="font-size:0.75rem;color:var(--text-muted)">ภ.ง.ด.53 · นิติบุคคล ${f.pnd53.length} ราย</div><div style="font-weight:700">ภาษี ${formatCurrency(f.totals.pnd53.tax)}</div><div style="font-size:0.75rem;color:var(--text-muted)">ยอดจ่าย ${formatCurrency(f.totals.pnd53.paid)}</div></div>
        </div>
        <div style="font-size:0.78rem;color:var(--text-muted);margin-top:8px">ยื่นภายใน ${f.due} (ออนไลน์ถึง ${f.dueOnline}) · ไฟล์ช่วยกรอก ให้นักบัญชีตรวจก่อนยื่น</div>
        ${f.missingId.length ? `<div style="font-size:0.8rem;color:var(--warning);margin-top:6px">⚠️ ยังไม่มีเลขผู้เสียภาษี ${f.missingId.length} ราย: ${f.missingId.slice(0, 5).map(esc).join(', ')}${f.missingId.length > 5 ? ' …' : ''} (ถือเป็นบุคคลธรรมดาไว้ก่อน)</div>` : ''}`
      return f
    }
    let f = paint()
    el.querySelector('#wf-month').addEventListener('change', () => { f = paint() })
    el.querySelector('#wf-close').addEventListener('click', close)
    el.querySelector('#wf-dl').addEventListener('click', () => {
      if (!f.count) { showToast('เดือนนี้ไม่มีรายการ', 'warning'); return }
      exportMultiSheet([...(f.pnd3.length ? [{ name: 'ภ.ง.ด.3', data: f.pnd3 }] : []), ...(f.pnd53.length ? [{ name: 'ภ.ง.ด.53', data: f.pnd53 }] : [])], `ภงด3_53_${el.querySelector('#wf-month').value}.xlsx`)
    })
  }

  function openNewCertModal() {
    openModal({
      title: '+ ออกหนังสือรับรองหัก ณ ที่จ่าย',
      size: 'lg',
      body: `
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
          <div class="input-group" style="grid-column:1/-1"><label class="input-label">ชื่อผู้รับเงิน *</label><input class="input" id="wt-payee"></div>
          <div class="input-group"><label class="input-label">เลขประจำตัวผู้เสียภาษี/บัตร ปชช.</label><input class="input" id="wt-taxid"></div>
          <div class="input-group"><label class="input-label">ที่อยู่</label><input class="input" id="wt-addr"></div>
          <div class="input-group"><label class="input-label">ประเภทเงินได้</label>
            <select class="input" id="wt-type">${Object.entries(INCOME_TYPES).map(([k,v]) => `<option value="${__escA(k)}">${v.label}</option>`).join('')}</select>
          </div>
          <div class="input-group"><label class="input-label">วันที่จ่ายเงิน</label><input type="date" class="input" id="wt-date" value="${today()}"></div>
          <div class="input-group"><label class="input-label">จำนวนเงินที่จ่าย (บาท) *</label><input type="number" class="input" id="wt-amount"></div>
          <div class="input-group"><label class="input-label">อัตราภาษี (%)</label><input type="number" class="input" id="wt-rate" step="0.5"></div>
          <div class="input-group"><label class="input-label">ผู้ออกหนังสือ *</label><input class="input" id="wt-issuer" value="${esc(myName())}" placeholder="ชื่อผู้ออกหนังสือจริง"></div>
        </div>
      `,
      async onConfirm() {
        const payeeName = document.getElementById('wt-payee')?.value?.trim()
        const amountPaid = +document.getElementById('wt-amount')?.value || 0
        const issuedBy = document.getElementById('wt-issuer')?.value?.trim()
        if (!payeeName || amountPaid <= 0) { showToast('❗ กรุณากรอกชื่อผู้รับเงินและจำนวนเงิน', 'error'); return false }
        // เดิม default ผู้ออกหนังสือเป็น "คุณ (Demo)" ถ้าผู้ใช้ไม่แก้ ค่านี้ถูกบันทึกเป็นเอกสารทางกฎหมายจริง
        // (หนังสือรับรองหัก ณ ที่จ่าย) แก้ default เป็นชื่อผู้ใช้ที่ล็อกอินจริง แล้วบังคับกรอกชื่อจริงเสมอ
        if (!issuedBy) { showToast('❗ กรุณากรอกชื่อผู้ออกหนังสือ (ห้ามเว้นว่าง — เป็นเอกสารทางกฎหมาย)', 'error'); return false }
        const incomeType = document.getElementById('wt-type')?.value || 'service'
        const rateInput = document.getElementById('wt-rate')?.value
        const taxRate = rateInput ? +rateInput : INCOME_TYPES[incomeType].rate
        const taxWithheld = Math.round(amountPaid * taxRate / 100)
        try {
          const certNo = nextDocNo('WHT', certs.map(c => c.certNo), { pad: 4 })
          await createDoc('withholding_tax_certs', {
            certNo, payeeName,
            payeeTaxId: document.getElementById('wt-taxid')?.value?.trim() || '',
            payeeAddress: document.getElementById('wt-addr')?.value?.trim() || '',
            incomeType, incomeTypeLabel: INCOME_TYPES[incomeType].label,
            paymentDate: document.getElementById('wt-date')?.value || today(),
            amountPaid, taxRate, taxWithheld,
            issuedBy,
            companyId: myEffectiveCompanyId(),
          })
          showToast('✅ ออกหนังสือรับรองแล้ว!', 'success')
          await loadData()
        } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
      }
    })
  }

  await loadData()
}

