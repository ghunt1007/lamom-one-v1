// (v1.0.2817) ♻️ รายการที่ลบ — หน้าลูกค้า/ใบจอง (ข้อความตอนลบบอกว่า "กู้คืนได้" แต่เดิมไม่มีที่ให้กด)
import { listDocs, readDoc, updateDocData } from '../core/db.js'
import { companyScopeFilters } from '../core/companyScope.js'
import { showToast } from '../core/store.js'
import { openModal } from './modal.js'
import { escHtml } from './escape.js'
import { dmy, hm } from './format.js'
import { isCancelled, isDelivered } from './bookingStatus.js'
import { syncStockForBookings, markCustomerBooked, vinOwner } from './bookingSync.js'
import { CUSTOMER_DELETED_RESULT } from './afterDelete.js'
import { QUOTE_DELETED_RESULT } from './leadFollowups.js'

const ms = v => { const t = typeof v?.toMillis === 'function' ? v.toMillis() : v?.seconds ? v.seconds * 1000 : Date.parse(v || ''); return Number.isFinite(t) ? t : 0 }

/** รายการที่ลบ ใหม่สุดก่อน · เฉพาะที่คนนี้มีสิทธิ์เห็น */
export function trashRows(docs = [], canSee = () => true) {
  return (docs || []).filter(d => d?.deleted === true && canSee(d)).sort((a, b) => ms(b.deletedAt) - ms(a.deletedAt))
}

export async function restoreCustomer(c) {
  await updateDocData('customers', c.id, { deleted: false, deletedAt: null, deletedBy: null, mergedInto: null })
  // นัดโทรที่ระบบปิดให้ตอนลบ → เปิดกลับ (นัดที่คนปิดเองไม่แตะ)
  let calls = 0
  const rows = await listDocs('followups', [...companyScopeFilters(), ['customerId', '==', c.id]], 'dueDate', 'asc', 200).catch(() => [])
  for (const f of rows) if (f.customerId === c.id && !f.deleted && f.status === 'skipped' && f.result === CUSTOMER_DELETED_RESULT) { try { await updateDocData('followups', f.id, { status: 'pending', result: '' }); calls++ } catch { /* ข้าม */ } }
  return { calls }
}

export async function restoreBooking(b, live = []) {
  const clash = vinOwner(b.vin, live, b.id)
  // (v1.0.2856) ใบซ้ำที่ลบไปและเงินย้ายไปใบที่เหลือแล้ว (ใบนั้นยังอยู่) → กู้คืนโดยไม่เอาเงินกลับมานับซ้ำ
  const twin = b.carriedTo ? await readDoc('bookings', b.carriedTo).catch(() => null) : null
  const noMoney = twin && !twin.deleted ? { paymentVerifyStatus: '', paymentSlip: null, slipsWait: [], paidSlips: [] } : {}
  await updateDocData('bookings', b.id, { deleted: false, deletedAt: null, deletedBy: null, ...(b.carriedTo ? { carriedTo: null } : {}), ...noMoney, __fromSheet: true })
  const back = { ...b, ...noMoney, deleted: false }
  if (!isCancelled(b)) {
    if (!clash) await syncStockForBookings([back], undefined, live).catch(() => 0)
    if (b.customerId && !isDelivered(b)) await markCustomerBooked(b.customerId, b.id)
    // ใบเสนอที่ตอนลบถูกปล่อยกลับไปรอตาม → ผูกคืน (ถ้ายังไม่ไปผูกกับใบจองอื่น)
    if (b.quotationId) try { const q = await readDoc('quotations', b.quotationId); if (q && !q.deleted && !q.bookingId) await updateDocData('quotations', q.id, { status: 'accepted', bookingId: b.id }) } catch { /* ใบจองกลับมาแล้ว */ }
  }
  return { clash }
}

// (v1.0.2818) ใบเสนอ / ใบยื่นไฟแนนซ์ / รถในสต็อก
export async function restoreQuote(q) {
  await updateDocData('quotations', q.id, { deleted: false, deletedAt: null, deletedBy: null })
  let calls = 0
  const rows = await listDocs('followups', [...companyScopeFilters(), ['sourceQuotationId', '==', q.id]], 'dueDate', 'asc', 50).catch(() => [])
  for (const f of rows) if (f.sourceQuotationId === q.id && !f.deleted && f.status === 'done' && f.result === QUOTE_DELETED_RESULT) { try { await updateDocData('followups', f.id, { status: 'pending', result: '' }); calls++ } catch { /* ข้าม */ } }
  return { calls }
}
const restorePlain = col => async d => { await updateDocData(col, d.id, { deleted: false, deletedAt: null, deletedBy: null }); return {} }
const RESTORE = { customers: restoreCustomer, bookings: restoreBooking, quotations: restoreQuote, finance_applications: restorePlain('finance_applications'), vehicles: restorePlain('vehicles') }

const KIND = {
  quotations: { title: '♻️ ใบเสนอราคาที่ลบ', name: q => `${q.quoteNo || q.id} · ${q.customerName || 'ไม่มีชื่อ'}`, sub: q => [q.phone, [q.brand, q.model].filter(Boolean).join(' '), q.salesperson && `เซลส์ ${q.salesperson}`] },
  finance_applications: { title: '♻️ ใบยื่นไฟแนนซ์ที่ลบ', name: a => a.custName || 'ไม่มีชื่อ', sub: a => [a.phone, a.vehicle] },
  vehicles: { title: '♻️ รถที่ลบ', name: v => [v.brand, v.model, v.color].filter(Boolean).join(' ') || 'ไม่ระบุรุ่น', sub: v => [v.vin && `เลขถัง ${v.vin}`] },
  customers: { title: '♻️ ลูกค้าที่ลบ', name: c => [c.firstName, c.lastName].filter(Boolean).join(' ') || 'ไม่มีชื่อ', sub: c => [c.phone, c.interestedModel, c.assignedTo && `ผู้ดูแล ${c.assignedTo}`, c.mergedInto && 'รวมกับลูกค้าอีกรายการแล้ว'] },
  bookings: { title: '♻️ ใบจองที่ลบ', name: b => `${b.bookingNo || '-'} · ${b.custName || 'ไม่มีชื่อ'}`, sub: b => [b.model, b.salesName && `เซลส์ ${b.salesName}`, b.status] },
}

/** live = รายการที่ยังอยู่ (ใบจอง: เช็กเลขถังซ้ำ) */
export async function openTrash(col, { canSee, live = [], onDone } = {}) {
  const k = KIND[col]
  let rows
  try { rows = trashRows(await listDocs(col, [...companyScopeFilters(), ['deleted', '==', true]], 'deletedAt', 'desc', 1000), canSee) } catch { showToast('โหลดรายการที่ลบไม่สำเร็จ ลองใหม่อีกครั้ง', 'error'); return }
  if (!rows.length) { showToast('ยังไม่มีรายการที่ลบ', 'info'); return }
  let q = '', shown = 30
  const m = openModal({
    title: k.title, size: 'md',
    body: '<input class="input" id="tr-q" type="search" placeholder="🔍 ค้นชื่อ เบอร์ หรือเลขที่" aria-label="ค้นรายการที่ลบ" style="margin-bottom:12px"><div id="tr-list" style="display:grid;gap:8px"></div>',
    footer: '<button class="btn btn-secondary" id="tr-x">ปิด</button>',
  })
  const list = m.el.querySelector('#tr-list')
  const paint = () => {
    const hit = rows.filter(d => !q || [k.name(d), d.phone, d.bookingNo, d.vin].join(' ').toLowerCase().replace(/[\s-]/g, '').includes(q))
    list.innerHTML = hit.slice(0, shown).map(d => { const t = ms(d.deletedAt), at = t ? new Date(t).toISOString() : ''
      return `<div class="card" style="padding:10px 12px;display:flex;gap:10px;align-items:center;justify-content:space-between">
        <div style="min-width:0"><div style="font-weight:700;overflow-wrap:anywhere">${escHtml(k.name(d))}</div>
          <div style="font-size:0.75rem;color:var(--text-muted);overflow-wrap:anywhere">${k.sub(d).filter(Boolean).map(escHtml).join(' · ')}</div>
          ${at ? `<div style="font-size:0.72rem;color:var(--text-muted)">ลบเมื่อ ${escHtml(dmy(at))} ${escHtml(hm(at))} น.</div>` : ''}</div>
        <button class="btn btn-sm btn-secondary" data-r="${escHtml(d.id)}" style="min-height:40px;white-space:nowrap;flex-shrink:0">↩️ กู้คืน</button></div>` }).join('')
      + (hit.length > shown ? `<button class="btn btn-ghost" id="tr-more">ดูเพิ่ม (อีก ${hit.length - shown})</button>` : '') || '<div style="text-align:center;color:var(--text-muted);padding:20px">ไม่พบรายการที่ค้น</div>'
    list.querySelector('#tr-more')?.addEventListener('click', () => { shown += 30; paint() })
    list.querySelectorAll('[data-r]').forEach(b => b.addEventListener('click', async () => {
      const d = rows.find(x => x.id === b.dataset.r)
      b.disabled = true; b.textContent = '⏳ ...'
      try {
        const r = await RESTORE[col](d, live)
        rows = rows.filter(x => x !== d)
        if (r.clash) showToast(`⚠️ กู้คืนแล้ว แต่เลขถังนี้อยู่ในใบจอง ${r.clash.bookingNo || '-'} ของ ${r.clash.custName || '-'} ด้วย — ตรวจอีกครั้ง`, 'warning')
        else showToast(`↩️ กู้คืน ${k.name(d)} แล้ว${r.calls ? ` · นัดโทร ${r.calls} นัดกลับมาด้วย` : ''}`, 'success')
        onDone?.()
        if (rows.length) paint(); else m.close()
      } catch { b.disabled = false; b.textContent = '↩️ กู้คืน'; showToast('กู้คืนไม่สำเร็จ', 'error') }
    }))
  }
  m.el.querySelector('#tr-x').addEventListener('click', () => m.close())
  m.el.querySelector('#tr-q').addEventListener('input', e => { q = e.target.value.trim().toLowerCase().replace(/[\s-]/g, ''); shown = 30; paint() })
  paint()
}
