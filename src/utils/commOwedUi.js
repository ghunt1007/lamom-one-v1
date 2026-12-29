// (v1.0.3353) การ์ด "ค่าคอมที่รอรับ" หน้าภาพรวมการเงิน · รับเป็นงวดตามบริษัทและเดือน แก้ยอดรายคันได้
import { commOwed, commReceipt, splitTax, taxDocsWaiting } from './commOwed.js'
import { listInsurance, updateInsurance } from './insuranceLoad.js'
import { updateDocData } from '../core/db.js'
import { showToast } from '../core/store.js'
import { openModal, confirmDialog } from './modal.js'
import { formatCurrency, formatDate, todayBangkok } from './format.js'
import { monthChipLabel } from './monthChips.js'
import { escHtml } from './escape.js'
import { myName } from './myName.js'

const ICON = { fin: '🏦', ins: '🛡️' }

export async function mountCommOwed(host, bookings, alive = () => true) {
  const policies = await listInsurance({ withOld: true }).catch(() => [])
  if (!host || !alive()) return
  const save = (r, patch) => {
    const src = (r.kind === 'fin' ? bookings : policies).find(x => x.id === r.id && (r.kind === 'fin' || x._col === r.col))
    return (r.kind === 'fin' ? updateDocData('bookings', r.id, { ...patch, __fromSheet: true }) : updateInsurance(src, patch)).then(() => Object.assign(src, patch))
  }
  let groups = [], docs = []
  function draw() {
    groups = commOwed({ bookings, policies }, todayBangkok())
    docs = taxDocsWaiting({ bookings, policies })
    host.innerHTML = (!groups.length ? '' : `<div class="card" style="padding:14px 16px;margin-bottom:16px">
      <div style="font-weight:800">🧾 ค่าคอมที่ยังไม่ได้รับ ${formatCurrency(groups.reduce((t, g) => t + g.sum, 0))}</div>
      <div style="font-size:0.78rem;color:var(--text-muted);margin:2px 0 8px;line-height:1.6">จากไฟแนนซ์และบริษัทประกัน ตามยอดที่กรอกไว้ นับตั้งแต่ธันวาคม 2569</div>
      <div style="display:flex;flex-direction:column;gap:10px">${groups.map((g, i) => `<div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap">
        <div style="flex:1 1 180px;min-width:0;overflow-wrap:anywhere"><b>${ICON[g.kind]} ${escHtml(g.payer)}</b> · ${formatCurrency(g.sum)}
          <div style="font-size:0.76rem;color:var(--${g.days >= 45 ? 'danger' : 'text-muted'})">${monthChipLabel(g.month)} · ${g.rows.length} ${g.kind === 'fin' ? 'คัน' : 'กรมธรรม์'} · รอนานสุด ${g.days} วัน</div></div>
        <button class="btn btn-secondary btn-sm" data-comm="${i}">💰 รับเงินแล้ว</button></div>`).join('')}</div></div>`) + (!docs.length ? '' : `<div class="card" style="padding:14px 16px;margin-bottom:16px">
      <div style="font-weight:800">📄 รอใบหัก ณ ที่จ่าย (50 ทวิ) ${docs.length} ใบ</div>
      <div style="font-size:0.78rem;color:var(--text-muted);margin:2px 0 8px;line-height:1.6">ภาษีที่ถูกหักไว้ใช้ลดภาษีสิ้นปีของร้านได้ แต่ต้องมีใบเป็นหลักฐาน</div>
      ${docs.map((d, i) => `<div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-top:8px"><div style="flex:1 1 180px;min-width:0;overflow-wrap:anywhere"><b>${escHtml(d.payer)}</b> · ภาษี ${formatCurrency(d.tax)}<div style="font-size:0.76rem;color:var(--text-muted)">รับเงิน ${formatDate(d.date)}</div></div><button class="btn btn-secondary btn-sm" data-cdoc="${i}">✅ ได้ใบแล้ว</button></div>`).join('')}</div>`)
  }
  host.addEventListener('click', e => { const b = e.target.closest('[data-comm]'); if (b) return receive(groups[+b.dataset.comm]); const d = e.target.closest('[data-cdoc]'); if (d) gotDoc(d, docs[+d.dataset.cdoc]) })
  async function gotDoc(btn, g) {
    btn.disabled = true
    const res = await Promise.allSettled(g.rows.map(r => save(r, { commWhtDoc: true })))
    showToast(res.some(x => x.status === 'rejected') ? '❌ บันทึกไม่สำเร็จ ลองใหม่' : `📄 ได้ใบ 50 ทวิ จาก ${g.payer} แล้ว`, res.some(x => x.status === 'rejected') ? 'error' : 'success')
    draw()
  }

  function receive(g) {
    const { el } = openModal({
      title: `💰 รับค่าคอมจาก ${escHtml(g.payer)}`, size: 'md', confirmText: '💾 บันทึก',
      body: `<div class="input-group"><label class="input-label" for="cm-date">วันที่เงินเข้า</label><input class="input" type="date" id="cm-date" value="${todayBangkok()}" max="${todayBangkok()}"></div>
        <div style="font-size:0.8rem;color:var(--text-muted);margin:10px 0 4px;line-height:1.6">ใส่ยอดก่อนหักภาษี ณ ที่จ่าย · ช่องไหนยังไม่ได้เงินให้ลบเป็นว่าง · ใส่ 0 ถ้าบริษัทไม่จ่ายแล้ว</div>
        ${g.rows.map((r, i) => `<div style="display:flex;gap:10px;align-items:center;padding:8px 0;border-bottom:1px solid var(--border)"><label for="cm-${i}" style="flex:1;min-width:0;overflow-wrap:anywhere;font-size:0.86rem"><b>${escHtml(r.name)}</b><br><small style="color:var(--text-muted)">${formatDate(r.at)} · ควรได้ ${formatCurrency(r.amt)}</small></label><input class="input cm-v" id="cm-${i}" type="number" min="0" step="any" inputmode="decimal" value="${r.amt}" style="flex:none;width:110px;text-align:right"></div>`).join('')}
        <div style="display:flex;gap:12px;align-items:end;flex-wrap:wrap;margin-top:12px"><div class="input-group" style="flex:1 1 150px;margin:0"><label class="input-label" for="cm-tax">ถูกหักภาษีไว้ (บาท)</label><input class="input" id="cm-tax" type="number" min="0" step="any" inputmode="decimal" placeholder="ไม่ถูกหักเว้นว่าง"></div>
          <label style="display:flex;gap:8px;align-items:center;min-height:44px;font-size:0.86rem"><input type="checkbox" id="cm-doc"> ได้ใบ 50 ทวิ แล้ว</label></div>
        <div id="cm-sum" style="margin-top:12px;font-weight:700"></div>`,
      async onConfirm() {
        const date = el.querySelector('#cm-date').value, r = read()
        if (!date || date > todayBangkok()) { showToast('❗ วันที่เงินเข้าต้องไม่เกินวันนี้', 'error'); return false }
        if (!r.got.length) { showToast('❗ ใส่ยอดที่ได้อย่างน้อย 1 รายการ', 'error'); return false }
        if (r.bad) { showToast('❗ ยอดต้องไม่ติดลบ', 'error'); return false }
        if (r.diff && !await confirmDialog({ title: 'ยอดไม่ตรงกับที่ควรได้', message: `ได้${r.diff < 0 ? 'ขาด' : 'เกิน'} <b>${formatCurrency(Math.abs(r.diff))}</b><br>บันทึกแล้วรายการเหล่านี้จะถือว่ารับครบ ไม่ตามต่อ`, confirmText: 'บันทึกตามนี้' })) return false
        const tax = Number(el.querySelector('#cm-tax').value) || 0, doc = el.querySelector('#cm-doc').checked
        if (tax < 0 || tax >= r.paid && tax > 0) { showToast('❗ ภาษีที่ถูกหักต้องน้อยกว่ายอดที่ได้', 'error'); return false }
        const part = splitTax(r.got, tax)
        const res = await Promise.allSettled(r.got.map((x, i) => save(x, { commPaidDate: date, commPaidAmount: x.got, commPaidBy: myName(), commWht: part[i], commWhtDoc: doc })))
        const miss = res.filter(x => x.status === 'rejected').length
        showToast(miss ? `⚠️ บันทึกไม่สำเร็จ ${miss} รายการ ยังอยู่ในรายการรอรับ` : `💰 ลงรับค่าคอม ${formatCurrency(r.paid)} แล้ว`, miss ? 'error' : 'success')
        draw()
      },
    })
    const read = () => commReceipt(g.rows, [...el.querySelectorAll('.cm-v')].map(x => x.value))
    const sum = () => { const r = read(), tax = Number(el.querySelector('#cm-tax').value) || 0; el.querySelector('#cm-sum').innerHTML = `รวมที่ได้ ${formatCurrency(r.paid)}${tax > 0 ? ` เข้าบัญชีจริง ${formatCurrency(r.paid - tax)}` : ''}${r.diff ? ` <span style="color:var(--${r.diff < 0 ? 'danger' : 'warning'})">${r.diff < 0 ? 'ขาด' : 'เกิน'} ${formatCurrency(Math.abs(r.diff))}</span>` : ''}${r.left ? ` <span style="color:var(--text-muted);font-weight:400">· ยังรออีก ${r.left} รายการ</span>` : ''}` }
    el.querySelectorAll('.cm-v, #cm-tax').forEach(x => x.addEventListener('input', sum))
    sum()
  }
  draw()
}
