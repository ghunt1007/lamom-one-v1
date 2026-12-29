/**
 * Repair Estimate — ใบประเมินราคาซ่อม
 * Route: /service/estimate
 * (v1.0.3267) เลือกอะไหล่จากคลังจริง ค่าแรงตามที่ศูนย์ตั้ง ผูกลูกค้า และเปิดใบงานต่อได้ — เดิมเป็นรายการ/ราคาตัวอย่างฝังในโค้ด
 */
import { formatCurrency, formatDate } from '../../utils/format.js'
import { confirmDialog } from '../../utils/modal.js'
import { showToast } from '../../core/store.js'
import { navigate } from '../../core/router.js'
import { listDocs, createDoc, updateDocData, softDelete } from '../../core/db.js'
import { companyScopeFilters, myEffectiveCompanyId } from '../../core/companyScope.js'
import { sendToCustomer } from '../../utils/customerSend.js'
import { loadContactPrefs } from '../../utils/marketingOptOut.js'
import { attachCustomerPicker } from '../../utils/customerPickUi.js'
import { escHtml } from '../../utils/escape.js'
import { printRepairEstimate } from '../../utils/repairEstimateDoc.js'
import { mountJobParts } from '../../utils/jobPartsEditor.js'
import { estimateTotals, jobFromEstimate } from '../../utils/estimateMath.js'
import { newShareToken } from '../../utils/quoteShare.js'
import { estShareUrl, estBadge, estMessage, estCanReply } from '../../utils/estimateShare.js'
import { copyText } from '../../utils/copyText.js'
import { myName } from '../../utils/myName.js'
import { openDeclined } from '../../utils/declinedWork.js'
import { canOfferTrade, offerTrade } from '../../utils/repairTrade.js'
import { deletedToast } from '../../utils/undoDelete.js'
import { loadLaborRate, askLaborRate } from '../../utils/laborRate.js'

export default async function RepairEstimatePage(container) {
  const myGen = container.__routerGen
  const alive = () => container.__routerGen === myGen
  let rate = null, past = [], editor = null, picker = null, editing = null, stock = []

  container.innerHTML = `
    <div class="page-content animate-slide fx-page">
      <section class="fx-hero fx-compact">
      <div class="page-header">
        <div>
          <div class="page-title">🧾 ใบประเมินราคาซ่อม</div>
          <div class="page-subtitle" id="est-rate-sub">อะไหล่จากคลังจริง + ค่าแรง</div>
        </div>
        <div class="page-actions"><button class="btn btn-secondary btn-sm" id="est-rate-btn">⚙ ค่าแรง/ชม.</button></div>
      </div>
      </section>
      <div class="est-grid">
        <div class="card" style="padding:14px;display:flex;flex-direction:column;gap:12px">
          <div>
            <div class="est-2">
              <div class="input-group"><label class="input-label" for="est-customer">ลูกค้า *</label><input class="input" id="est-customer" autocomplete="off"></div>
              <div class="input-group"><label class="input-label" for="est-phone">เบอร์โทร</label><input class="input" id="est-phone" inputmode="tel" autocomplete="off"></div>
            </div>
            <div id="est-pick"></div>
          </div>
          <div class="est-2">
            <div class="input-group"><label class="input-label" for="est-plate">ทะเบียน</label><input class="input" id="est-plate"></div>
            <div class="input-group"><label class="input-label" for="est-model">รุ่นรถ</label><input class="input" id="est-model"></div>
          </div>
          <div class="input-group"><label class="input-label" for="est-desc">อาการ / งานที่ทำ</label><input class="input" id="est-desc" placeholder="เช่น เปลี่ยนผ้าเบรกหน้า"></div>
          <div class="input-group" id="est-parts"></div>
        </div>
        <div class="card" style="padding:14px;display:flex;flex-direction:column;gap:12px;align-self:start">
          <div class="est-2">
            <div class="input-group"><label class="input-label" for="est-hours">ค่าแรง (ชั่วโมง)</label><input class="input" id="est-hours" type="number" min="0" step="0.25" inputmode="decimal" placeholder="0"></div>
            <div class="input-group"><label class="input-label" for="est-disc">ส่วนลด (%)</label><input class="input" id="est-disc" type="number" min="0" max="100" inputmode="decimal" placeholder="0"></div>
          </div>
          <label style="display:flex;gap:8px;align-items:center;font-size:0.85rem"><input type="checkbox" id="est-vat" checked> รวม VAT 7%</label>
          <div id="est-sum"></div>
          <div id="est-editing" style="display:none;font-size:0.82rem;color:var(--warning)"></div>
          <button class="btn btn-primary" id="est-save" style="justify-content:center">💾 บันทึกใบประเมิน</button>
          <button class="btn btn-secondary" id="est-send" style="justify-content:center">📤 บันทึกและส่งราคาให้ลูกค้า</button>
        </div>
      </div>
      <div class="card" style="padding:14px;margin-top:14px">
        <div style="font-weight:700;margin-bottom:6px" id="est-past-h">📋 ใบประเมินที่ออกแล้ว</div>
        <div id="est-past"><div class="skeleton" style="height:40px;border-radius:6px"></div></div>
      </div>
    </div>`

  const $ = id => container.querySelector('#' + id)
  const val = id => $(id).value.trim()
  const calc = () => estimateTotals({ parts: editor?.value() || [], hours: val('est-hours'), rate: rate || 0, discount: val('est-disc'), vatOn: $('est-vat').checked })

  function drawSum() {
    const t = calc(), noRate = Number(val('est-hours')) > 0 && !rate
    $('est-sum').innerHTML = `<div style="font-size:0.85rem;display:flex;flex-direction:column;gap:5px">
      ${sumRow('ค่าอะไหล่', formatCurrency(t.partsTotal))}
      ${sumRow('ค่าแรง', noRate ? '<button class="btn btn-xs btn-secondary" id="est-need-rate">ตั้งค่าแรง/ชม. ก่อน</button>' : formatCurrency(t.laborTotal))}
      ${t.discountAmt ? sumRow('ส่วนลด', '−' + formatCurrency(t.discountAmt)) : ''}
      ${t.vat ? sumRow('VAT 7%', formatCurrency(t.vat)) : ''}
      <div style="display:flex;justify-content:space-between;font-weight:800;font-size:1.15rem;padding-top:8px;border-top:1px solid var(--border)"><span>รวมทั้งสิ้น</span><span style="color:var(--success)">${formatCurrency(t.grand)}</span></div></div>`
    $('est-need-rate')?.addEventListener('click', setRate)
  }
  const drawRate = () => { $('est-rate-sub').textContent = rate ? `อะไหล่จากคลังจริง + ค่าแรง ${formatCurrency(rate)}/ชม.` : 'อะไหล่จากคลังจริง + ค่าแรง (ยังไม่ได้ตั้งค่าแรงต่อชั่วโมง)' }
  const setRate = () => askLaborRate(rate, r => { rate = r; if (alive()) { drawRate(); drawSum() } })
  const mountParts = (stock, initial) => { editor = mountJobParts($('est-parts'), { stock, initial, label: 'อะไหล่ที่ต้องใช้', note: '(ยังไม่ตัดสต็อก จนกว่าจะเปิดใบงาน)', onChange: drawSum }) }

  function drawPast() {
    const wait = past.filter(e => !e.jobNo && !e.jobId && !e.followDate && e.custReply?.act !== 'ok'), agreed = past.filter(e => !e.jobNo && !e.jobId && e.custReply?.act === 'ok').length
    $('est-past-h').innerHTML = `📋 ใบประเมินที่ออกแล้ว (${past.length})${agreed ? `<div style="font-size:0.8rem;font-weight:400;color:var(--success);margin-top:2px">ลูกค้าให้ซ่อมแล้ว ${agreed} ใบ รอเปิดใบงาน</div>` : ''}${wait.length ? `<div style="font-size:0.8rem;font-weight:400;color:var(--warning);margin-top:2px">รอลูกค้าตอบ ${wait.length} ใบ รวม ${formatCurrency(wait.reduce((a, e) => a + (Number(e.grand) || 0), 0))}</div>` : ''}`
    $('est-past').innerHTML = past.map(e => `<div class="est-row">
        <div style="min-width:0;flex:1"><div style="font-weight:700">${escHtml(e.customer || '-')}${e.plate ? ' · ' + escHtml(e.plate) : ''}</div>
          <div style="font-size:0.75rem;color:var(--text-muted)">${formatDate(e.createdAt)} · ${escHtml(e.desc || (e.items || []).map(i => i.name).join(', ') || 'ค่าแรง')}</div></div>
        <strong style="color:var(--success)">${formatCurrency(e.grand)}</strong>
        <div style="display:flex;gap:6px;flex-wrap:nowrap">
          ${e.jobNo ? `<span class="badge badge-success">${escHtml(e.jobNo)}</span>` : `${(b => b ? `<span class="badge badge-${b[1]}" style="align-self:center">${b[0]}</span>` : '')(estBadge(e))}<button class="btn btn-sm btn-primary" data-job="${escHtml(e.id)}">🔧 เปิดใบงาน</button>${e.followDate ? `<span class="badge badge-warning" style="align-self:center">ตาม ${formatDate(e.followDate)}</span>` : `<button class="btn btn-sm btn-secondary" data-later="${escHtml(e.id)}">⏰ ยังไม่ทำ</button>`}${canOfferTrade(e) ? `<button class="btn btn-sm btn-secondary" data-trade="${escHtml(e.id)}">🚗 ชวนเทิร์น</button>` : e.tradeId ? '<span class="badge badge-info" style="align-self:center">ส่งเซลส์แล้ว</span>' : ''}`}
          ${estCanReply(e) ? `<button class="btn btn-sm btn-secondary" data-link="${escHtml(e.id)}" title="คัดลอกลิงก์ให้ลูกค้ากดตอบ">🔗 ลิงก์</button>` : ''}
          ${e.jobNo || e.jobId ? '' : `<button class="btn btn-sm btn-secondary" data-edit="${escHtml(e.id)}" aria-label="แก้ไขใบประเมิน">✏️</button>`}
          <button class="btn btn-sm btn-secondary" data-print="${escHtml(e.id)}" aria-label="พิมพ์ใบประเมิน">🖨</button>
          <button class="btn btn-sm btn-ghost" data-del="${escHtml(e.id)}" aria-label="ลบใบประเมิน">🗑</button>
        </div></div>`).join('') || '<div style="text-align:center;color:var(--text-muted);padding:16px;font-size:0.85rem">ยังไม่มีใบประเมิน</div>'
  }
  async function loadPast() {
    const rows = await listDocs('repair_estimates', [], 'createdAt', 'desc', 100).catch(() => [])
    past = rows.filter(e => !e.deleted)
    if (alive()) drawPast()
  }

  function startEdit(e) {
    editing = e
    for (const [id, k] of [['est-customer', 'customer'], ['est-phone', 'phone'], ['est-plate', 'plate'], ['est-model', 'model'], ['est-desc', 'desc']]) $(id).value = e[k] || ''
    $('est-hours').value = e.laborHours || ''; $('est-disc').value = e.discount || ''; $('est-vat').checked = Number(e.vat) > 0
    picker.use(e.customerId ? { id: e.customerId, name: e.customer, phone: e.phone } : null)
    if (e.laborRate) rate = e.laborRate // คงค่าแรงที่เคยบอกลูกค้าไว้
    mountParts(stock, e.items || []); drawSum()
    const box = $('est-editing'); box.style.display = ''
    box.innerHTML = `✏️ กำลังแก้ใบของ ${escHtml(e.customer || '-')} <button class="btn btn-xs btn-secondary" id="est-cancel">เลิกแก้</button>${e.custReply?.act ? '<br>ลูกค้าตอบราคาเดิมไว้แล้ว บันทึกแล้วต้องให้ลูกค้าตอบใหม่' : ''}`
    $('est-cancel').addEventListener('click', () => RepairEstimatePage(container))
    $('est-customer').scrollIntoView({ block: 'center', behavior: 'smooth' })
  }

  async function save(send) {
    const customer = val('est-customer'), phone = val('est-phone'), items = editor.value(), t = calc(), hours = Number(val('est-hours')) || 0
    const bad = !customer ? 'กรอกชื่อลูกค้าก่อน'
      : items.find(i => !(i.price > 0)) ? `ใส่ราคา "${items.find(i => !(i.price > 0)).name}" ก่อน`
          : !(t.subtotal > 0) && !(hours > 0) ? 'ใส่อะไหล่หรือค่าแรงก่อน'
            : send && !phone ? 'ใส่เบอร์โทรลูกค้าก่อนส่ง' : ''
    if (bad) { showToast('❗ ' + bad, 'error'); return }
    // (v1.0.3397) ยังไม่เคยตั้งค่าแรง: เปิดช่องให้ใส่ตรงนี้ แล้วบันทึกต่อให้เลย
    if (hours > 0 && !rate) return askLaborRate(rate, x => { rate = x; if (alive()) { drawRate(); drawSum(); save(send) } })
    const btns = [$('est-save'), $('est-send')]
    btns.forEach(b => { b.disabled = true })
    // แก้ใบเดิม: ลิงก์ที่ลูกค้าถืออยู่ใช้ต่อได้และเห็นราคาใหม่ แต่คำตอบเดิมเป็นของราคาเก่า ต้องให้ตอบใหม่
    const old = editing, link = send ? { shareToken: old?.shareToken || newShareToken(), shareAt: new Date().toISOString() } : {}
    const write = d => old ? updateDocData('repair_estimates', old.id, { ...d, by: old.by || myName(), custReply: null, status: send || old.status === 'sent' ? 'sent' : 'draft', editedBy: myName(), editedAt: new Date().toISOString() }) : createDoc('repair_estimates', { companyId: myEffectiveCompanyId(), ...d })
    try {
      const made = await write({
        by: myName(), ...link,
        customer, phone, customerId: picker.id || null, plate: val('est-plate'), model: val('est-model'), desc: val('est-desc'),
        items, laborHours: hours, laborRate: hours ? rate : 0, discount: Number(val('est-disc')) || 0, ...t, status: send ? 'sent' : 'draft',
      })
      let sent = false
      if (send) { try { await sendToCustomer(phone, estMessage({ plate: val('est-plate'), ...t }, estShareUrl(link.shareToken)), await loadContactPrefs()); sent = true } catch { /* แจ้งด้านล่าง */ } }
      // ส่งไม่ออก = ยังเป็นร่าง จะได้ไม่เข้าใจว่าลูกค้าเห็นราคาแล้ว
      if (send && !sent && old?.status !== 'sent') await updateDocData('repair_estimates', old?.id || made, { status: 'draft' }).catch(() => {})
      if (send && !sent) showToast('⚠️ บันทึกแล้ว แต่ส่งข้อความไม่สำเร็จ กรุณาโทรแจ้งลูกค้าเอง', 'error', 6000)
      else showToast(send ? `📤 บันทึกและส่งราคาให้ ${customer} แล้ว` : old ? '✅ แก้ใบประเมินแล้ว' : '✅ บันทึกใบประเมินแล้ว', 'success')
      if (alive()) RepairEstimatePage(container)
    } catch {
      showToast('บันทึกใบประเมินไม่สำเร็จ', 'error')
      btns.forEach(b => { b.disabled = false })
    }
  }

  picker = attachCustomerPicker({ nameEl: $('est-customer'), phoneEl: $('est-phone'), box: $('est-pick'),
    load: () => listDocs('customers', companyScopeFilters(), 'createdAt', 'desc', 5000).then(r => r.filter(c => !c.deleted)),
    onPick: c => { if (!val('est-plate') && c.plate) $('est-plate').value = c.plate; const m = c.interestedModel; if (!val('est-model') && m) $('est-model').value = m } })
  mountParts([], [])
  drawSum()
  ;['est-hours', 'est-disc', 'est-vat'].forEach(id => $(id).addEventListener('input', drawSum))
  $('est-rate-btn').addEventListener('click', setRate)
  $('est-save').addEventListener('click', () => save(false))
  $('est-send').addEventListener('click', () => save(true))
  $('est-past').addEventListener('click', async ev => {
    const b = ev.target.closest('button'), id = b?.dataset.job || b?.dataset.link || b?.dataset.later || b?.dataset.trade || b?.dataset.edit || b?.dataset.print || b?.dataset.del, e = past.find(x => x.id === id)
    if (!e) return
    if (b.dataset.edit) return startEdit(e)
    if (b.dataset.trade) {
      b.disabled = true
      try { const r = await offerTrade(e); e.tradeId = r.id; showToast(`🚗 ส่งให้${r.seller ? ` ${r.seller}` : 'ผู้จัดการ'}แล้ว อยู่ในหน้ารถเทิร์น`, 'success'); drawPast() } catch { b.disabled = false; showToast('ส่งไม่สำเร็จ', 'error') }
      return
    }
    if (b.dataset.print) return printRepairEstimate(e)
    if (b.dataset.link) {
      // (v1.0.3332) ลูกค้าดูรายการและกด "ซ่อมเลย" ในมือถือได้ พนักงานรู้ทันที
      if (!e.shareToken) { const s = { shareToken: newShareToken(), shareAt: new Date().toISOString(), ...(e.by ? {} : { by: myName() }) }; try { await updateDocData('repair_estimates', e.id, s) } catch { return showToast('สร้างลิงก์ไม่สำเร็จ', 'error') } Object.assign(e, s) }
      return copyText(estMessage(e, estShareUrl(e.shareToken)), '📋 คัดลอกข้อความพร้อมลิงก์แล้ว วางให้ลูกค้าได้เลย', 'คัดลอกไม่สำเร็จ')
    }
    if (b.dataset.later) return openDeclined({ customer: e.customer, phone: e.phone, plate: e.plate, model: e.model, work: e.desc || (e.items || []).map(i => i.name).join(', '), amount: e.grand, src: 'estimate:' + e.id }, async (rid, followDate) => { await updateDocData('repair_estimates', e.id, { followDate, followId: rid }).catch(() => {}); e.followDate = followDate; drawPast() })
    if (b.dataset.job) {
      try { sessionStorage.setItem('lamom_jobcard_prefill', JSON.stringify(jobFromEstimate(e))) } catch { /* เปิดฟอร์มเปล่า */ }
      return navigate('/service/jobs')
    }
    if (!await confirmDialog({ title: 'ลบใบประเมิน', message: 'ยืนยันลบใบประเมินนี้?', confirmText: 'ลบ', danger: true })) return
    try { await softDelete('repair_estimates', id); past = past.filter(x => x.id !== id); deletedToast('repair_estimates', id, loadPast); drawPast() } catch { showToast('ลบไม่สำเร็จ', 'error') }
  })

  loadPast()
  loadLaborRate().then(r => { rate = r; if (alive()) { drawRate(); drawSum() } })
  listDocs('parts', companyScopeFilters(), 'name', 'asc', 1000).then(rows => { stock = rows; if (alive() && rows.length) mountParts(rows, editor.value()) }).catch(() => {})
}

const sumRow = (l, v) => `<div style="display:flex;justify-content:space-between;align-items:center"><span style="color:var(--text-muted)">${l}</span><span>${v}</span></div>`
