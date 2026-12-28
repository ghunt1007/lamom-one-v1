// ไฟแนนซ์ไม่ผ่าน → หน้าต่าง "💡 แผนผ่อนใหม่" (ใช้ทั้งหน้างานของฉันวันนี้ และรายละเอียดใบจอง)
import { bookingDiscount, bookingAccessories } from './bookingFields.js'
import { openModal } from './modal.js'
import { showToast } from '../core/store.js'
import { replanOptions, replanText, bookingRate } from './installment.js'
import { copyText } from './copyText.js'
import { escHtml } from './escape.js'
import { carLabel } from './carLabel.js'
import { pickShopRate, rateVal, rateNoteText, NO_RATE } from './shopRate.js'
import { loadShopRates } from './shopRateLoad.js'

// ราคารวมของใบจอง (ราคา − ส่วนลด + อุปกรณ์เสริม)
export const bookingTotal = b => (Number(b.price) || 0) - bookingDiscount(b) + bookingAccessories(b)

export function openReplan(b) {
  const total = bookingTotal(b), fmt = n => Number(n).toLocaleString('th-TH')
  let rate = bookingRate(b), rows = []
  const { el, close } = openModal({
    title: `💡 แผนผ่อนใหม่ — ${escHtml(b.custName || 'ลูกค้า')}`, size: 'sm',
    body: `<div style="font-size:0.78rem;color:var(--text-muted);margin-bottom:8px">ราคารวม ${fmt(total)} บาท · ดาวน์เดิม ${fmt(b.down || 0)} บาท. ดาวน์มากขึ้น = ยอดจัดน้อยลง มักช่วยให้ไฟแนนซ์พิจารณาง่ายขึ้น (หรือลองยื่นไฟแนนซ์เจ้าอื่น)</div>
      <div class="input-group"><label class="input-label" for="rp-rate">ดอกเบี้ย (% ต่อปี)</label><input class="input" id="rp-rate" type="number" min="0" max="15" step="0.01" inputmode="decimal" placeholder="ตามที่ไฟแนนซ์แจ้ง" value="${rate ?? ''}"><small id="rp-note" style="color:var(--text-muted);font-size:0.7rem"></small></div>
      <div id="rp-out"></div>`,
    footer: '<button class="btn btn-secondary" id="rp-close">ปิด</button><button class="btn btn-primary" id="rp-copy">📋 คัดลอกส่งลูกค้า</button>',
  })
  const inp = el.querySelector('#rp-rate'), note = el.querySelector('#rp-note'), copy = el.querySelector('#rp-copy')
  const draw = () => {
    rate = rateVal(inp.value); rows = replanOptions(total, b.down, rate); copy.disabled = !rows.length
    el.querySelector('#rp-out').innerHTML = rows.length ? `<div class="table-wrap"><table style="font-size:0.8rem"><thead><tr><th>ดาวน์</th><th>เพิ่มจากเดิม</th><th>72 งวด</th><th>84 งวด</th></tr></thead><tbody>
        ${rows.map(r => `<tr><td><b>${r.pct}%</b><div style="font-size:0.7rem;color:var(--text-muted)">${fmt(r.down)}</div></td><td>+${fmt(r.more)}</td><td>${fmt(r.m72)}</td><td>${fmt(r.m84)}</td></tr>`).join('')}
      </tbody></table></div>
      <div style="font-size:0.7rem;color:var(--text-muted);margin-top:6px">ตัวเลขประมาณการ ดอกเบี้ย ${rate}% ต่อปีแบบคงที่ อัตราจริงขึ้นกับไฟแนนซ์</div>` : `<div style="font-size:0.82rem">${rate == null ? 'ใส่ดอกเบี้ยก่อน แล้วจะคิดแผนให้' : 'ดาวน์เดิมสูงอยู่แล้ว ลองยื่นไฟแนนซ์เจ้าอื่นหรือเพิ่มผู้ค้ำ'}</div>`
  }
  inp.addEventListener('input', () => { note.textContent = ''; draw() })
  draw()
  // ใบจองไม่ได้บันทึกดอกเบี้ย → ใช้เรทที่ร้านตั้ง/แคมเปญ (v1.0.3274 เดิมใส่ 2.79 ให้เอง) · ไม่มี = ให้ใส่เอง
  if (rate == null) loadShopRates().then(s => {
    if (!inp.isConnected || inp.value) return
    const r = pickShopRate(s, { car: carLabel(b.brand, b.model, b.variant), months: 72, downPct: 25 })
    if (r) { inp.value = r.rate; draw() }
    note.textContent = r ? rateNoteText(r) : NO_RATE
  }).catch(() => {})
  el.querySelector('#rp-close').addEventListener('click', close)
  copy.addEventListener('click', async () => {
    if (await copyText(replanText(rows, rate), '📋 คัดลอกแล้ว', 'คัดลอกไม่สำเร็จ')) close()
  })
}
