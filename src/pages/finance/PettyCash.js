/**
 * Petty Cash — เงินสดย่อย
 * Route: /finance/petty-cash
 */
import { billField, bindBillField, takeBill, billTag, bindBills } from '../../utils/billPhoto.js'
import { myName } from '../../utils/myName.js'
import { okToDecide } from '../../utils/ownRequest.js'
import { toMoney } from '../../utils/money.js'
import { formatCurrency, formatDate, timeAgo, todayBangkok, toDateStr, ymdBangkok } from '../../utils/format.js'
import { openModal } from '../../utils/modal.js'
import { showToast, getState } from '../../core/store.js'
import { listDocs, createDoc, updateDocData, readDoc, setDocData, seedDemoData } from '../../core/db.js'
import { companyScopeFilters, myEffectiveCompanyId } from '../../core/companyScope.js'
import { escHtml as __escA } from '../../utils/escape.js'
import { escHtml } from '../../utils/escape.js'
import { kpi } from '../../utils/kpiCard.js'
import { notifyTeam } from '../../utils/teamNotify.js'
import { requestNotice } from '../../utils/leaveNotice.js'
import { loadSpend, okToSpend } from '../../utils/moneyGuard.js'
import { editBtn, bindEdit } from '../../utils/recordForm.js'

const PC_CATS = {
  supplies: { label: 'ของใช้สำนักงาน', icon: '📎' },
  refresh:  { label: 'น้ำ/กาแฟ/ขนมรับแขก', icon: '☕' },
  transport:{ label: 'เดินทาง/น้ำมัน', icon: '⛽' },
  postage:  { label: 'ไปรษณีย์/เอกสาร', icon: '📮' },
  repair:   { label: 'ซ่อมเล็กน้อย', icon: '🔨' },
  other:    { label: 'อื่นๆ', icon: '📌' },
}

const APPROVERS = ['owner', 'admin', 'manager', 'finance']
const TXN_FORM = {
  icon: '💵', editText: 'แก้รายการเงินสดย่อย', col: 'petty_cash', nameOf: r => r.desc,
  fields: [
    { key: 'desc', label: 'รายการ', required: true, wide: true },
    { key: 'cat', label: 'หมวด', type: 'select', required: true, options: Object.fromEntries(Object.entries(PC_CATS).map(([k, c]) => [k, c.label])) },
    { key: 'amount', label: 'จำนวนเงิน (บาท)', type: 'number', required: true },
    { key: 'by', label: 'ผู้เบิก' },
    { key: 'receipt', label: 'ใบเสร็จ', type: 'select', required: true, options: { yes: 'มีใบเสร็จ', no: 'ไม่มีใบเสร็จ' } },
  ],
  formValue: r => ({ ...r, receipt: r.receipt ? 'yes' : 'no' }),
  toSave: row => ({ ...row, receipt: row.receipt === 'yes' }),
}


export default async function PettyCashPage(container) {
  const myGen = container.__routerGen
  seedDemoData()

  const isApprover = APPROVERS.includes(getState('role') || getState('user')?.role || 'staff')
  let txns = []
  let floatAmount = null // null = ยังไม่ได้ตั้งวงเงิน จึงบอกยอดคงเหลือไม่ได้
  let loading = true

  async function loadData() {
    loading = true
    const cfg = await readDoc('finance_settings', 'petty_cash').catch(() => null)
    if (Number(cfg?.float) > 0) floatAmount = Number(cfg.float)
    try { txns = (await listDocs('petty_cash', companyScopeFilters(), 'time', 'desc', 2000)).filter(t => !t.deleted) } catch (e) { txns = [] }
    loading = false
    if (container.__routerGen === myGen) renderPage()
  }

  function balance() {
    // เดิมมี "- 10000" ต่อท้ายโดยไม่มีที่มา/ไม่ผูกกับรายการใดเลย ทำให้ยอดเงินสดย่อยที่แสดงจริงต่ำกว่าความ
    // เป็นจริง ฿10,000 ตลอดเวลา (รวมถึงเกณฑ์เตือน "ยอดต่ำ" ที่จะเตือนเร็วเกินจริงไปด้วย) แก้ให้คำนวณตรงตาม
    // วงเงินตั้งต้น + รายรับ - รายจ่ายที่อนุมัติแล้วเท่านั้น
    if (floatAmount == null) return null
    const settled = txns.filter(t => t.status !== 'pending' && t.status !== 'rejected')
    return floatAmount + settled.reduce((a, t) => a + (t.type === 'in' ? t.amount : -t.amount), 0)
  }

  function renderPage() {
    if (loading) {
      container.innerHTML = `<div class="page-content"><div class="empty-state"><div class="empty-icon">⏳</div><div class="empty-title">กำลังโหลด...</div></div></div>`
      return
    }
    const bal = balance()
    const settled = txns.filter(t => t.status !== 'pending' && t.status !== 'rejected')
    const pending = txns.filter(t => t.status === 'pending')
    const spentMonth = settled.filter(t => t.type === 'out' && toDateStr(t.time).startsWith(todayBangkok().slice(0, 7))).reduce((a, t) => a + t.amount, 0)
    const noReceipt = settled.filter(t => t.type === 'out' && !t.receipt).length
    const lowBalance = bal != null && bal < floatAmount * 0.25
    const sorted = [...settled].sort((a, b) => String(b.time || '').localeCompare(String(a.time || '')))

    // spending by category
    const byCat = Object.keys(PC_CATS).map(k => ({
      cat: k, total: settled.filter(t => t.type === 'out' && t.cat === k).reduce((a, t) => a + t.amount, 0)
    })).filter(c => c.total > 0).sort((a, b) => b.total - a.total)
    const maxCat = Math.max(...byCat.map(c => c.total), 1)

    container.innerHTML = `
      <div class="page-content animate-slide fx-page">
        <section class="fx-hero fx-compact">
        <div class="page-header">
          <div>
            <div class="page-title">💵 เงินสดย่อย</div>
            <div class="page-subtitle">เงินสดย่อย — ${floatAmount == null ? 'ยังไม่ได้ตั้งวงเงิน' : 'วงเงิน ' + formatCurrency(floatAmount)}</div>
          </div>
          <div class="page-actions">
            <button class="btn btn-secondary" id="float-btn">⚙ ตั้งวงเงิน</button>
            <button class="btn btn-secondary" id="refill-btn">💰 เติมเงิน</button>
            <button class="btn btn-primary" id="add-txn-btn">+ ขอเบิกเงิน</button>
          </div>
        </div>
        </section>

        <div class="kpi-grid" style="grid-template-columns:repeat(4,1fr);margin-bottom:16px">
          ${kpi('💵 คงเหลือ', bal == null ? '—' : formatCurrency(bal), lowBalance ? 'danger' : 'success')}
          ${kpi('📉 ใช้ไปเดือนนี้', formatCurrency(spentMonth), 'warning')}
          ${kpi('🧾 ไม่มีใบเสร็จ', noReceipt + ' รายการ', noReceipt > 0 ? 'danger' : 'success')}
          ${kpi('⏳ รออนุมัติ', pending.length, pending.length > 0 ? 'warning' : 'secondary')}
        </div>

        ${bal == null ? '<div class="card" style="padding:12px 16px;margin-bottom:12px;font-size:0.82rem;--tone:var(--warning)">⚙ ตั้งวงเงินเงินสดย่อยก่อน ระบบถึงจะบอกยอดคงเหลือได้ <button class="btn btn-xs btn-primary" data-float style="margin-left:6px">⚙ ตั้งเลย</button></div>' : ''}
        ${lowBalance ? `
          <div style="padding:10px 14px;background:var(--danger)11;border:1px solid var(--danger)33;border-radius:var(--radius);margin-bottom:12px;font-size:0.78rem">
            ⚠️ <strong>เงินสดย่อยเหลือน้อย</strong> (${formatCurrency(bal)}) — ควรเบิกเติมจากบัญชีหลัก
          </div>
        ` : ''}

        ${pending.length ? `
        <div class="card" style="padding:14px;margin-bottom:12px;border:1px solid var(--warning)">
          <div style="font-size:0.8rem;font-weight:700;margin-bottom:8px">⏳ รายการรออนุมัติ (${pending.length})</div>
          ${pending.map(t => {
            const pc = PC_CATS[t.cat] || { icon: '📌', label: escHtml(t.cat || 'อื่นๆ') }
            return `<div style="display:flex;justify-content:space-between;align-items:center;padding:6px 0;border-bottom:1px solid var(--border)">
              <div>
                <div style="font-size:0.8rem;font-weight:600">${pc?.icon ?? ''} ${escHtml(t.desc)}</div>
                <div style="font-size:0.68rem;color:var(--text-muted)">${escHtml(t.by)} · ${timeAgo(t.time)} · ${formatCurrency(t.amount)}</div>
                <div style="display:flex;margin:6px 0">${billTag(t, isApprover)}</div>
              </div>
              <div style="display:flex;gap:4px">
                <button class="btn btn-xs btn-success approve-btn" data-id="${t.id}">✓ อนุมัติ</button>
                <button class="btn btn-xs btn-danger reject-btn" data-id="${t.id}">✕ ปฏิเสธ</button>
                ${isApprover ? editBtn(t.id) : ''}
              </div>
            </div>`
          }).join('')}
        </div>` : ''}

        <div style="display:grid;grid-template-columns:2fr 1fr;gap:14px">
          <!-- Transactions -->
          <div style="display:flex;flex-direction:column;gap:8px">
            ${sorted.map(t => {
              const pc = PC_CATS[t.cat] || { icon: '📌', label: escHtml(t.cat || 'อื่นๆ') }
              const isIn = t.type === 'in'
              return `<div class="card" style="padding:11px 14px;display:flex;justify-content:space-between;align-items:center;--tone:var(--${isIn?'success':'border'})">
                <div>
                  <div style="font-size:0.82rem;font-weight:600">${pc?.icon ?? ''} ${escHtml(t.desc)}</div>
                  <div style="font-size:0.68rem;color:var(--text-muted)">${escHtml(t.by)}${t.approvedBy ? ` · อนุมัติโดย ${escHtml(t.approvedBy)}` : ''} · ${timeAgo(t.time)} ${t.receipt ? '· 🧾 มีใบเสร็จ' : '· <span style="color:var(--danger)">❗ ไม่มีใบเสร็จ</span>'}</div>${isIn ? '' : `<div style="display:flex;margin:6px 0">${billTag(t, isApprover)}</div>`}
                </div>
                <div style="display:flex;flex-direction:column;align-items:flex-end;gap:4px;flex-shrink:0"><div style="font-weight:700;font-size:0.88rem;color:var(--${isIn?'success':'danger'})">${isIn?'+':'−'}${formatCurrency(t.amount)}</div>${isApprover ? editBtn(t.id) : ''}</div>
              </div>`
            }).join('')}
          </div>

          <!-- By category -->
          <div class="card" style="padding:14px;height:fit-content">
            <div style="font-size:0.78rem;font-weight:700;color:var(--text-muted);margin-bottom:10px">📊 ใช้จ่ายแยกหมวด</div>
            ${byCat.map(c => {
              const pc = PC_CATS[c.cat] || { icon: '📌', label: escHtml(c.cat || 'อื่นๆ') }
              const pct = Math.round(c.total / maxCat * 100)
              return `<div style="margin-bottom:8px">
                <div style="display:flex;justify-content:space-between;font-size:0.72rem;margin-bottom:3px">
                  <span>${pc?.icon ?? ''} ${pc?.label ?? '-'}</span><strong>${formatCurrency(c.total)}</strong>
                </div>
                <div style="background:var(--surface-2);border-radius:3px;height:7px">
                  <div style="width:${pct}%;background:var(--warning);height:7px;border-radius:3px"></div>
                </div>
              </div>`
            }).join('')}
          </div>
        </div>
      </div>
    `

    bindEdit(container, TXN_FORM, txns, loadData)
    bindBills(container, 'petty_cash', () => loadSpend().catch(() => []), loadData)
    document.getElementById('add-txn-btn')?.addEventListener('click', () => {
      openModal({
        title: '+ ขอเบิกเงินสดย่อย',
        size: 'sm',
        body: `<div style="display:grid;gap:10px">
          <div class="input-group"><label class="input-label">รายการ *</label><input class="input" id="pt-desc"></div>
          <div class="input-group"><label class="input-label">หมวด</label>
            <select class="input" id="pt-cat">${Object.entries(PC_CATS).map(([k,v])=>`<option value="${__escA(k)}">${v.icon} ${v.label}</option>`).join('')}</select>
          </div>
          <div class="input-group"><label class="input-label">จำนวนเงิน (บาท) *</label><input class="input" type="number" id="pt-amount"></div>
          <div class="input-group"><label class="input-label">ผู้เบิก</label><input class="input" id="pt-by" value="${escHtml(myName() || '')}"></div>
          <label style="display:flex;align-items:center;gap:6px;font-size:0.8rem;cursor:pointer">
            <input type="checkbox" id="pt-receipt" checked style="accent-color:var(--primary)"> มีใบเสร็จ
          </label>
          ${billField('pt-bill')}
        </div>`,
        confirmText: '📝 ส่งขออนุมัติ',
        async onConfirm() {
          const desc = document.getElementById('pt-desc')?.value?.trim()
          const amount = toMoney(document.getElementById('pt-amount')?.value)
          if (!desc || amount <= 0) { showToast('❗ กรอกรายการและจำนวนเงิน', 'error'); return false }
          if (amount > balance()) { showToast('❗ เงินสดย่อยไม่พอ', 'error'); return false }
          if (!await okToSpend({ id: '', col: 'petty_cash', date: todayBangkok(), who: document.getElementById('pt-by')?.value || '', text: desc, amt: amount, cat: document.getElementById('pt-cat')?.value }, { action: 'ส่งขอเบิก' })) return false
          const bill = await takeBill(document, 'pt-bill', await loadSpend().catch(() => []))
          if (!bill) return false
          try {
            const newId = await createDoc('petty_cash', { type:'out', cat:document.getElementById('pt-cat')?.value||'other', amount, desc, by:document.getElementById('pt-by')?.value||'—', time:new Date().toISOString(), receipt:document.getElementById('pt-receipt')?.checked||false, ...bill, status:'pending', companyId: myEffectiveCompanyId() })
            // (v1.0.1798) แจ้งการเงิน/ผู้จัดการทันที
            notifyTeam({ ...requestNotice({ what: `เบิกเงินสดย่อย ${formatCurrency(amount)}`, staff: document.getElementById('pt-by')?.value || '', link: '/finance/petty-cash', detail: desc }), roles: ['finance', 'manager'], apprRef: newId ? 'petty_cash/' + newId : '' }).catch(() => {})
            showToast(`📝 ส่งคำขอเบิก ${formatCurrency(amount)} รออนุมัติแล้ว`, 'success')
            await loadData()
          } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
        }
      })
    })
    // (v1.0.3258) วงเงินเคยตายตัว 20,000 บาทในโค้ด — ตั้งเองได้ และ LAMI/ไลน์ใช้ค่าเดียวกัน
    container.querySelectorAll('#float-btn,[data-float]').forEach(b => b.addEventListener('click', () => openModal({
      title: '⚙ ตั้งวงเงินเงินสดย่อย', size: 'sm',
      body: `<div class="input-group"><label class="input-label">วงเงิน (บาท)</label><input class="input" type="number" inputmode="numeric" id="pc-float" value="${floatAmount ?? ''}"></div>
        <div style="font-size:0.75rem;color:var(--text-muted);margin-top:8px">คงเหลือ = วงเงิน + เงินที่เติม − รายการที่อนุมัติแล้ว</div>`,
      async onConfirm() {
        const v = toMoney(document.getElementById('pc-float')?.value)
        if (v <= 0) { showToast('❗ กรอกวงเงินมากกว่า 0', 'error'); return false }
        try {
          await setDocData('finance_settings', 'petty_cash', { float: v })
          floatAmount = v
          showToast('✅ บันทึกวงเงินแล้ว', 'success'); renderPage()
        } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error'); return false }
      }
    })))
    document.getElementById('refill-btn')?.addEventListener('click', () => {
      const need = floatAmount == null ? 0 : floatAmount - balance()
      openModal({
        title: '💰 เติมเงินสดย่อย',
        size: 'sm',
        body: `<div style="display:grid;gap:10px">
          ${floatAmount == null ? '' : `<div style="font-size:0.8rem">คงเหลือ: <strong>${formatCurrency(balance())}</strong> / วงเงิน ${formatCurrency(floatAmount)}</div>`}
          <div class="input-group"><label class="input-label">จำนวนที่เติม</label><input class="input" type="number" id="rf-amount" value="${need > 0 ? need : ''}"></div>
        </div>`,
        async onConfirm() {
          const amount = toMoney(document.getElementById('rf-amount')?.value)
          if (amount <= 0) return false
          try {
            await createDoc('petty_cash', { type:'in', cat:'other', amount, desc:'เติมเงินสดย่อย (เบิกจากบัญชีหลัก)', by:'การเงิน', time:new Date().toISOString(), receipt:true, status:'approved', companyId: myEffectiveCompanyId() })
            showToast(`💰 เติม ${formatCurrency(amount)} แล้ว`, 'success')
            await loadData()
          } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
        }
      })
    })
    container.querySelectorAll('.approve-btn').forEach(b => b.addEventListener('click', async () => {
      const ask = txns.find(x => x.id === b.dataset.id)
      if (ask && !await okToDecide(ask.by)) return
      if (ask && !await okToSpend({ id: ask.id, col: 'petty_cash', date: ymdBangkok(ask.time), who: ask.by === '—' ? '' : ask.by, text: ask.desc, amt: Number(ask.amount) || 0, cat: ask.cat }, { action: 'อนุมัติ' })) return
      try {
        await updateDocData('petty_cash', b.dataset.id, { status: 'approved', approvedBy: myName() })
        { const t = txns.find(x => x.id === b.dataset.id); if (t) notifyTeam(requestNotice({ what: `เบิกเงินสดย่อย ${formatCurrency(t.amount)}`, staff: t.by, status: 'approved', link: '' })).catch(() => {}) }
        showToast('✓ อนุมัติแล้ว', 'success')
        await loadData()
      } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
    }))
    container.querySelectorAll('.reject-btn').forEach(b => b.addEventListener('click', async () => {
      try {
        await updateDocData('petty_cash', b.dataset.id, { status: 'rejected' })
        { const t = txns.find(x => x.id === b.dataset.id); if (t) notifyTeam(requestNotice({ what: `เบิกเงินสดย่อย ${formatCurrency(t.amount)}`, staff: t.by, status: 'rejected', link: '' })).catch(() => {}) }
        showToast('✕ ปฏิเสธคำขอแล้ว', 'warning')
        await loadData()
      } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
    }))
  }

  await loadData()
}

