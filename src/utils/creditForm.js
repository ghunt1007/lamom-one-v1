// (v1.0.3392) หน้าต่างใบลดหนี้ของบิลผู้ขาย: ลงใบใหม่ ลบใบที่ลงผิด และกดเมื่อผู้ขายโอนเงินคืน
import { openModal, confirmDialog } from './modal.js'
import { showToast } from '../core/store.js'
import { createDoc, updateDocData, softDelete } from '../core/db.js'
import { myEffectiveCompanyId } from '../core/companyScope.js'
import { escHtml } from './escape.js'
import { formatCurrency, formatDate, todayBangkok } from './format.js'
import { myName } from './myName.js'
import { CREDIT_WHY, creditPlan, creditProblem, creditRows } from './vendorCredit.js'

export function openCredit(po, { orders = [], reload } = {}) {
  const today = todayBangkok(), mine = creditRows(orders).filter(c => c.po.id === po.id), plan = creditPlan(orders).of
  const goes = c => c.used ? `หักตอนจ่ายบิล ${c.used.billNo || ''} แล้ว` : c.backDate ? `ผู้ขายโอนคืน ${formatDate(c.backDate)}` : (([id]) => id ? `จะหักตอนจ่ายบิล ${orders.find(o => o.id === id)?.billNo || ''}` : 'รอหักบิลถัดไปของผู้ขายรายนี้')([...plan].find(([, g]) => g.list.some(x => x.id === c.id)) || [])
  const save = credits => updateDocData(po._col || 'purchase_orders', po.id, { credits })
  const { el, close } = openModal({
    title: '➖ ใบลดหนี้จากผู้ขาย', size: 'sm', confirmText: '💾 บันทึกใบลดหนี้',
    body: `<div style="font-size:0.86rem;margin-bottom:12px;overflow-wrap:anywhere"><b>${escHtml(po.supplier)}</b><br>บิล ${escHtml(po.billNo)} ${formatCurrency(po.billAmount)}</div>
      ${mine.map((c, i) => `<div class="card" style="padding:10px 12px;margin-bottom:8px;font-size:0.84rem;overflow-wrap:anywhere"><div style="display:flex;justify-content:space-between;gap:10px"><b>${escHtml(c.no)}</b><b>${formatCurrency(c.amt)}</b></div>
        <div style="color:var(--text-muted);font-size:0.78rem">${formatDate(c.date)} · ${escHtml(CREDIT_WHY[c.why] || '')} · ${escHtml(goes(c))}</div>
        ${c.used ? '' : `<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px">${c.backDate ? `<button type="button" class="btn btn-xs btn-secondary" data-unback="${i}">↩ ยังไม่ได้เงินคืน</button>` : `<button type="button" class="btn btn-xs btn-secondary" data-back="${i}">💰 ผู้ขายโอนคืนแล้ว</button><button type="button" class="btn btn-xs btn-ghost" data-rm="${i}">ลบ</button>`}</div>`}</div>`).join('')}
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(140px,100%),1fr));gap:12px">
        <div class="input-group" style="margin:0"><label class="input-label" for="vc-no">เลขที่ใบลดหนี้</label><input class="input" id="vc-no"></div>
        <div class="input-group" style="margin:0"><label class="input-label" for="vc-date">วันที่ได้รับ</label><input class="input" type="date" id="vc-date" value="${today}" max="${today}"></div>
        <div class="input-group" style="margin:0"><label class="input-label" for="vc-amt">ยอดรวมภาษี (บาท)</label><input class="input" type="number" min="0" step="any" inputmode="decimal" id="vc-amt"></div>
        <div class="input-group" style="margin:0"><label class="input-label" for="vc-why">เพราะ</label><select class="input" id="vc-why">${Object.entries(CREDIT_WHY).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select></div>
      </div>
      <div style="font-size:0.78rem;color:var(--text-muted);margin-top:10px;line-height:1.6">ระบบหักยอดให้เองตอนจ่ายบิลของผู้ขายรายนี้${po.billVat === 'no' ? '' : ' และลดภาษีซื้อในเดือนที่ได้รับใบ'}${po.cat === 'parts' ? ' · ถ้าคืนของ ให้ปรับจำนวนในคลังอะไหล่ด้วย' : ''}</div>`,
    async onConfirm() {
      const c = { id: `cn${Date.now().toString(36)}`, no: el.querySelector('#vc-no').value.trim(), date: el.querySelector('#vc-date').value, amt: Number(el.querySelector('#vc-amt').value) || 0, why: el.querySelector('#vc-why').value, vat: po.billVat !== 'no', by: myName() }
      const bad = !c.no ? 'ใส่เลขที่ใบลดหนี้' : !c.date || c.date > today ? 'วันที่ได้รับต้องไม่เกินวันนี้' : creditProblem(po, c, orders)
      if (bad) { showToast('❗ ' + bad, 'error'); return false }
      try { await save([...(po.credits || []), c]); showToast(`➖ ลงใบลดหนี้ ${formatCurrency(c.amt)} แล้ว`, 'success'); await reload?.() } catch { showToast('บันทึกไม่สำเร็จ', 'error'); return false }
    },
  })
  const all = (k, run) => el.querySelectorAll(`[data-${k}]`).forEach(b => b.addEventListener('click', async () => {
    const c = mine[+b.dataset[k]]; b.disabled = true
    try { if (await run(c)) { close(); await reload?.() } else b.disabled = false } catch { b.disabled = false; showToast('บันทึกไม่สำเร็จ', 'error') }
  }))
  const put = (c, patch) => save(po.credits.map(x => x.id === c.id ? { ...x, ...patch } : x))
  all('rm', async c => { if (!await confirmDialog({ title: 'ลบใบลดหนี้', message: `${escHtml(c.no)} ${formatCurrency(c.amt)}`, confirmText: 'ลบ' })) return false; await save(po.credits.filter(x => x.id !== c.id)); showToast('ลบแล้ว', 'success'); return true })
  all('back', async c => {
    if (!await confirmDialog({ title: 'ผู้ขายโอนคืนแล้ว', message: `${escHtml(po.supplier)} โอนคืน <b>${formatCurrency(c.amt)}</b> วันนี้<br>ใบนี้จะไม่นำไปหักบิลอื่นอีก`, confirmText: 'ใช่ เงินเข้าแล้ว' })) return false
    const cashId = po.cat === 'vehicle' ? '' : await createDoc('cash_flow', { type: 'income', cat: po.cat === 'parts' ? 'vendor_back' : 'other_income', date: today, desc: `${po.supplier} โอนคืนตามใบลดหนี้ ${c.no}`, amount: c.amt, poId: po.id, companyId: myEffectiveCompanyId() })
    try { await put(c, { backDate: today, cashId }) } catch (e) { if (cashId) await softDelete('cash_flow', cashId).catch(() => {}); throw e }
    showToast('💰 ลงว่าได้เงินคืนแล้ว', 'success'); return true
  })
  all('unback', async c => { await put(c, { backDate: '', cashId: '' }); if (c.cashId) await softDelete('cash_flow', c.cashId).catch(() => {}); showToast('กลับเป็นรอหักบิลแล้ว', 'success'); return true })
}
