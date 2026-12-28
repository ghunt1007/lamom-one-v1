// (v1.0.3281) ใส่ต้นทุนรถทีเดียวหลายคัน — เปิดจากปุ่ม "✏️ ใส่ต้นทุน" ในหมายเหตุหน้ากำไร (data-cost-fill) หรือจาก LAMI
import { isCancelled, isDelivered } from './bookingStatus.js'
import { withStockCost } from './salesRows.js'
import { escHtml } from './escape.js'

const soldOn = b => String(b.cutDate || b.actualDeliveryDate || b.deliveryDate || b.bookingDate || '').slice(0, 10)

/** คันที่ขายแล้ว มีราคา แต่ยังไม่มีต้นทุนทั้งในใบจองและในสต็อก ใหม่สุดก่อน */
export const missingCost = (bookings = [], vehicles = []) => withStockCost(bookings.filter(b => b && !b.deleted && !isCancelled(b) && isDelivered(b) && Number(b.price) > 0), vehicles)
  .filter(b => !(Number(b.cost) > 0)).sort((a, b) => soldOn(b).localeCompare(soldOn(a)))

/** ค่าที่พิมพ์ → { cost } | { bad } | null (เว้นว่าง) */
export function checkCost(v, price) {
  const s = String(v ?? '').replace(/[,\s฿]/g, '')
  if (!s) return null
  const n = Number(s), r = n / Number(price)
  if (!(n > 0)) return { bad: 'ใส่เป็นตัวเลข' }
  if (r < 0.5) return { bad: 'ต่ำกว่าครึ่งของราคาขาย ตัวเลขตกหลักไหม' }
  if (r > 1.3) return { bad: 'สูงกว่าราคาขายมาก ตัวเลขเกินหลักไหม' }
  return { cost: Math.round(n) }
}

export async function openCostFill(onSaved) {
  const [{ showToast }, { isFinanceRole }] = await Promise.all([import('../core/store.js'), import('./managerRole.js')])
  if (!isFinanceRole()) return showToast('🔒 ต้นทุนรถแก้ได้เฉพาะเจ้าของ ผู้จัดการ หรือการเงิน', 'warning')
  const [{ listDocs, listAllDocs, updateDocData }, { companyScopeFilters }, { openModal }, { formatDate, formatCurrency }] = await Promise.all([import('../core/db.js'), import('../core/companyScope.js'), import('./modal.js'), import('./format.js')])
  const f = companyScopeFilters()
  let all
  try { all = missingCost(...await Promise.all([listAllDocs('bookings', f, 'createdAt', 'desc'), listDocs('vehicles', f, 'arrivedAt', 'desc', 1000)])) } catch { return showToast('โหลดใบจองไม่สำเร็จ', 'error') }
  if (!all.length) return showToast('✅ รถที่ขายแล้วใส่ต้นทุนครบทุกคัน', 'success')
  const rows = all.slice(0, 40)
  const { el, close } = openModal({
    title: `💰 ใส่ต้นทุนรถ ${all.length} คัน`, size: 'md',
    body: `<div style="font-size:0.78rem;color:var(--text-muted);margin-bottom:10px">ใส่ราคาทุนรวม VAT เฉพาะคันที่รู้ คันที่เว้นว่างไม่เปลี่ยน${all.length > rows.length ? ` · แสดง ${rows.length} คันล่าสุดก่อน` : ''} · มีใบกำกับภาษีจากแบรนด์ โยนให้ AI อ่านได้ที่หน้า <a href="/ai/doc-reader" data-link>โยนเอกสารให้ AI</a></div>
      ${rows.map((b, i) => `<div style="display:flex;flex-wrap:wrap;gap:8px 12px;align-items:center;padding:9px 0;border-bottom:1px solid var(--border)">
        <div style="flex:1 1 170px;min-width:0"><div style="font-weight:700;font-size:0.84rem">${escHtml([b.brand, b.model, b.variant].filter(Boolean).join(' ') || 'รถ')}</div>
          <div style="font-size:0.74rem;color:var(--text-muted)">${escHtml(b.custName || b.bookingNo || '-')} · ${soldOn(b) ? formatDate(soldOn(b)) : '-'}${b.vin ? ` · …${escHtml(String(b.vin).slice(-6))}` : ''}</div></div>
        <div style="flex:0 1 170px"><input class="input cf-in" data-i="${i}" inputmode="numeric" placeholder="ทุน (ขาย ${formatCurrency(b.price)})" aria-label="ต้นทุน ${escHtml(b.custName || '')}"><div class="cf-e" style="font-size:0.7rem;color:var(--danger)"></div></div></div>`).join('')}`,
    footer: '<button class="btn btn-secondary" id="cf-c">ยกเลิก</button><button class="btn btn-primary" id="cf-s">💾 บันทึก</button>',
  })
  el.querySelector('#cf-c').addEventListener('click', close)
  el.querySelector('#cf-s').addEventListener('click', async e => {
    const got = [...el.querySelectorAll('.cf-in')].map(x => { const b = rows[x.dataset.i], r = checkCost(x.value, b.price); x.nextElementSibling.textContent = r?.bad || ''; return { b, r } }).filter(x => x.r)
    if (got.some(x => x.r.bad)) return showToast('❗ มีตัวเลขที่ต้องดูอีกที', 'error')
    if (!got.length) return showToast('ยังไม่ได้ใส่ต้นทุนคันไหน', 'warning')
    e.target.disabled = true
    const done = await Promise.allSettled(got.map(x => updateDocData('bookings', x.b.id, { cost: x.r.cost }))), ok = done.filter(x => x.status === 'fulfilled').length
    if (ok < got.length) { e.target.disabled = false; showToast(`บันทึกได้ ${ok} จาก ${got.length} คัน ลองกดบันทึกอีกครั้ง`, 'error'); return }
    close(); showToast(`✅ ใส่ต้นทุนแล้ว ${ok} คัน`, 'success'); onSaved?.()
  })
}

let on = false
export function initCostFill() {
  if (on) return
  on = true
  document.addEventListener('click', e => {
    if (!e.target.closest?.('[data-cost-fill]')) return
    openCostFill(() => import('../core/router.js').then(m => m.refreshPage())).catch(() => {})
  })
}
