/**
 * ลูกค้าซ้ำ — รวมแฟ้มที่เป็นคนเดียวกัน ย้ายประวัติตามไปให้ครบ
 * Route: /crm/duplicates
 */
import { sellerView } from '../../utils/sellerView.js'
import { formatDate } from '../../utils/format.js'
import { confirmDialog } from '../../utils/modal.js'
import { showToast } from '../../core/store.js'
import { listLive, createDoc, softDelete } from '../../core/db.js'
import { mergeCustomerRecords } from '../../utils/mergeCustomers.js'
import { companyScopeFilters, myEffectiveCompanyId } from '../../core/companyScope.js'
import { escHtml } from '../../utils/escape.js'
import { kpi } from '../../utils/kpiCard.js'
import { callLink } from '../../utils/callLink.js'
import { myName } from '../../utils/myName.js'
import { dupGroups } from '../../utils/dupGroups.js'

const WHY = { phone: '📞 เบอร์โทรเดียวกัน', name: '👤 ชื่อและนามสกุลเดียวกัน' }
const nameOf = c => [c.firstName, c.lastName].filter(Boolean).join(' ') || 'ไม่ระบุชื่อ'

export default async function DuplicateManagerPage(container) {
  const myGen = container.__routerGen, main = {}
  let groups = [], total = 0, skipped = [], failed = false, shown = 30
  async function load() {
    try {
      const f = companyScopeFilters(), [customers, nots, see] = await Promise.all([listLive('customers', f, 'createdAt', 'desc', 10000), listLive('not_duplicates', f, 'createdAt', 'desc', 3000).catch(() => []), sellerView()])
      total = customers.length; skipped = nots; failed = false
      groups = dupGroups(customers, new Set(nots.map(n => n.key))).filter(g => g.records.some(c => see(c.assignedTo, c))) // เซลส์เห็นเฉพาะกลุ่มที่มีลูกค้าของตัวเอง
    } catch { failed = true; showToast('โหลดลูกค้าไม่สำเร็จ', 'error') }
    if (container.__routerGen === myGen) render()
  }
  const pick = g => g.records.find(c => c.id === main[g.id]) || g.records[0]
  async function notDup(g) {
    try {
      await createDoc('not_duplicates', { key: g.id, ids: g.records.map(c => c.id), names: g.records.map(nameOf), by: myName() || '', companyId: myEffectiveCompanyId() })
      showToast('จำไว้แล้วว่าไม่ใช่คนเดียวกัน', 'success'); await load()
    } catch { showToast('บันทึกไม่สำเร็จ', 'error') }
  }
  async function merge(g, btn) {
    const keep = pick(g), rest = g.records.filter(c => c.id !== keep.id)
    if (!await confirmDialog({ title: '🔗 รวมเป็นแฟ้มเดียว', message: `รวม ${g.records.length} แฟ้มเป็น "${escHtml(nameOf(keep))}"? ใบจอง นัด และประวัติการคุยจะย้ายตามมา ช่องที่ว่างเติมจากแฟ้มอื่นให้ แฟ้มที่เหลือไปอยู่ถังขยะ กู้คืนได้`, confirmText: 'รวมเลย' })) return
    btn.disabled = true; btn.textContent = 'กำลังรวม...'
    try { const res = await mergeCustomerRecords(keep, rest); showToast(res.kept.length ? '⚠️ ย้ายประวัติไม่ครบ จึงยังไม่ลบแฟ้มที่ซ้ำ กดรวมอีกครั้ง หรือให้ผู้จัดการรวมให้' : `✅ รวมแล้ว${res.moved ? ` ย้ายประวัติมา ${res.moved} รายการ` : ''}`, res.kept.length ? 'warning' : 'success') } catch { showToast('รวมไม่สำเร็จ', 'error') }
    await load()
  }
  function render() {
    container.innerHTML = `
      <div class="page-content animate-slide fx-page">
        <section class="fx-hero fx-compact"><div class="page-header"><div><div class="page-title">👥 ลูกค้าซ้ำ</div><div class="page-subtitle">รวมแฟ้มที่เป็นคนเดียวกัน ประวัติย้ายตามมาครบ</div></div></div></section>
        <div class="kpi-grid" style="grid-template-columns:repeat(3,1fr);margin-bottom:14px">${kpi('👥 น่าจะซ้ำ', groups.length + ' กลุ่ม', groups.length ? 'warning' : 'success')}${kpi('📇 ลูกค้าทั้งหมด', total.toLocaleString('en-US'), 'primary')}${kpi('✋ บอกว่าไม่ซ้ำแล้ว', skipped.length, 'primary')}</div>
        ${groups.slice(0, shown).map((g, i) => { const m = pick(g); return `<div class="card" style="padding:14px 16px;margin-bottom:11px;--tone:var(--${g.why === 'phone' ? 'warning' : 'border'})"><b style="font-size:0.9rem">${WHY[g.why]}</b><div style="font-size:0.8rem;color:var(--text-muted)">แตะเลือกแฟ้มที่จะเก็บไว้</div>
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(230px,100%),1fr));gap:8px;margin:10px 0">${g.records.map(c => `<label style="display:flex;gap:10px;padding:11px 12px;border-radius:12px;cursor:pointer;background:var(--surface-2);border:2px solid ${c.id === m.id ? 'var(--primary)' : 'transparent'}"><input type="radio" class="dp-m" name="dp${i}" data-g="${i}" value="${escHtml(c.id)}" ${c.id === m.id ? 'checked' : ''} style="width:18px;height:18px;flex:none;margin-top:2px"><span style="min-width:0;overflow-wrap:anywhere"><b>${escHtml(nameOf(c))}</b>${c.bookingId ? ' <span style="font-size:0.78rem;color:var(--success);font-weight:700">มีใบจอง</span>' : ''}<span style="display:block;font-size:0.82rem;color:var(--text-muted)">${[callLink(c.phone, '', { icon: '' }) || 'ไม่มีเบอร์', c.interestedModel ? escHtml(c.interestedModel) : '', c.assignedTo ? 'ดูแลโดย ' + escHtml(c.assignedTo) : 'ยังไม่มีคนดูแล', c.createdAt ? 'เพิ่ม ' + formatDate(c.createdAt) : ''].filter(Boolean).join(' · ')}</span></span></label>`).join('')}</div>
          <div style="display:flex;gap:7px;flex-wrap:wrap"><button class="btn btn-sm btn-primary dp-g" data-g="${i}">🔗 รวมเป็นแฟ้มเดียว</button><button class="btn btn-sm btn-secondary dp-n" data-g="${i}">✋ คนละคน</button></div></div>` }).join('') || `<div class="card empty-state" style="padding:34px"><div class="empty-icon">${failed ? '⚠️' : '🎉'}</div><div class="empty-title">${failed ? 'โหลดไม่สำเร็จ ลองเปิดหน้านี้ใหม่' : 'ไม่มีลูกค้าซ้ำ'}</div></div>`}
        ${groups.length > shown ? `<div style="text-align:center"><button class="btn btn-secondary" id="dp-more">ดูเพิ่มอีก ${groups.length - shown} กลุ่ม</button></div>` : ''}
        ${skipped.length ? `<details style="margin-top:14px"><summary style="cursor:pointer;font-size:0.88rem">กลุ่มที่บอกว่าไม่ใช่คนเดียวกัน ${skipped.length}</summary>${skipped.slice(0, 100).map(n => `<div class="card" style="padding:10px 14px;margin-top:7px;display:flex;gap:10px;align-items:center"><span style="flex:1;min-width:0;font-size:0.86rem;overflow-wrap:anywhere">${escHtml((n.names || []).join(' กับ '))}</span><button class="btn btn-xs btn-secondary dp-u" data-id="${escHtml(n.id)}">ตรวจใหม่</button></div>`).join('')}</details>` : ''}
      </div>`
    const on = (s, fn, ev = 'click') => container.querySelectorAll(s).forEach(b => b.addEventListener(ev, () => fn(b)))
    on('.dp-m', b => { main[groups[b.dataset.g].id] = b.value; render() }, 'change'); on('.dp-g', b => merge(groups[b.dataset.g], b)); on('.dp-n', b => notDup(groups[b.dataset.g])); on('#dp-more', () => { shown += 30; render() })
    on('.dp-u', async b => { try { await softDelete('not_duplicates', b.dataset.id); await load() } catch { showToast('ไม่สำเร็จ', 'error') } })
  }
  container.innerHTML = '<div class="page-content"><div class="empty-state"><div class="empty-icon">⏳</div><div class="empty-title">กำลังโหลด...</div></div></div>'
  await load()
}
