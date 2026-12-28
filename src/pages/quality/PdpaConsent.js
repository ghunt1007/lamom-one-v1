/**
 * ความยินยอมและคำขอเรื่องข้อมูลส่วนบุคคล (PDPA)
 * Route: /quality/pdpa · ความยินยอมรับข่าวสารเก็บที่แฟ้มลูกค้าที่เดียว ระบบส่งข้อความทุกช่องทางอ่านจากตรงนั้น
 */
import { formatDate, todayBangkok } from '../../utils/format.js'
import { confirmDialog } from '../../utils/modal.js'
import { showToast, getState } from '../../core/store.js'
import { listLive, updateDocData } from '../../core/db.js'
import { companyScopeFilters } from '../../core/companyScope.js'
import { escHtml } from '../../utils/escape.js'
import { kpi } from '../../utils/kpiCard.js'
import { callLink } from '../../utils/callLink.js'
import { myName } from '../../utils/myName.js'
import { phoneKey } from '../../utils/marketingOptOut.js'
import { openRecord } from '../../utils/recordForm.js'
import { DSR_TYPES, DSR_DAYS, dsrDeadline, dsrRows, consentBook } from '../../utils/pdpaBook.js'

const VIEWS = { no: '🔕 ไม่รับข่าว', yes: '📣 รับข่าว', '': 'ยังไม่ได้ถาม', all: 'ทุกคน' }
const STATUS = { pending: 'รอทำ', processing: 'กำลังทำ', done: 'เสร็จแล้ว', rejected: 'ปฏิเสธ (มีเหตุผล)' }

export default async function PdpaConsentPage(container) {
  const myGen = container.__routerGen, today = todayBangkok()
  if (!['owner', 'admin', 'manager'].includes(getState('role') || getState('user')?.role)) { container.innerHTML = '<div class="page-content animate-slide"><div class="empty-state" style="padding:60px"><div class="empty-icon">🔒</div><div class="empty-title">หน้านี้สำหรับผู้จัดการ</div></div></div>'; return }
  let customers = [], book = { rows: [], loose: [] }, reqs = [], view = 'no', q = '', shown = 30
  async function load() {
    const f = companyScopeFilters()
    try { const [c, r, d] = await Promise.all([listLive('customers', f, 'createdAt', 'desc', 10000), listLive('pdpa_consents', f, 'updatedAt', 'desc', 5000).catch(() => []), listLive('pdpa_dsr_requests', f, 'deadline', 'asc', 1000).catch(() => [])]); customers = c; book = consentBook(c, r); reqs = dsrRows(d, today) } catch { showToast('โหลดข้อมูลไม่สำเร็จ', 'error') }
    if (container.__routerGen === myGen) render()
  }
  const FORM = {
    icon: '📨', addText: 'บันทึกคำขอ', editText: 'คำขอของลูกค้า', col: 'pdpa_dsr_requests', scoped: true, nameOf: r => `${r.customer} ${r.type}`,
    get fields() { return [{ key: 'customer', label: 'ลูกค้า', required: true, suggest: book.rows.slice(0, 3000).map(r => r.name) }, { key: 'phone', label: 'เบอร์โทร', type: 'tel' }, { key: 'type', label: 'ขอเรื่องอะไร', required: true, suggest: DSR_TYPES }, { key: 'received', label: 'วันที่รับเรื่อง', type: 'date', required: true }, { key: 'status', label: 'สถานะ', type: 'select', required: true, options: STATUS }, { key: 'result', label: 'ตอบลูกค้าว่าอะไร', type: 'textarea' }] },
    defaults: () => ({ received: today, status: 'pending' }), formValue: r => ({ ...r, received: String(r.received || '').slice(0, 10), status: r.status === 'completed' ? 'done' : r.status }),
    check: r => r.received > today ? 'วันที่รับเรื่องเป็นวันข้างหน้า' : r.status === 'rejected' && !r.result ? 'ปฏิเสธคำขอต้องบอกเหตุผล' : '',
    toSave: (r, old) => ({ ...r, deadline: dsrDeadline(r.received), ...(['done', 'rejected'].includes(r.status) && !old?.closedAt ? { closedAt: today } : {}) }),
  }
  async function setConsent(ids, v) {
    let n = 0
    for (const id of ids) try { await updateDocData('customers', id, { marketingConsent: v, marketingConsentAt: new Date().toISOString(), marketingConsentBy: myName() || '' }); n++ } catch { /* นับเฉพาะที่สำเร็จ */ }
    showToast(n === ids.length ? (v === 'no' ? `🔕 หยุดส่งข่าว ${n} คนแล้ว` : '📣 รับข่าวสารได้แล้ว') : `บันทึกได้ ${n} จาก ${ids.length} คน ลองอีกครั้ง`, n === ids.length ? 'success' : 'warning')
    await load()
  }
  const find = r => { const k = phoneKey(r.phone), hit = k ? book.rows.filter(c => phoneKey(c.phone) === k) : book.rows.filter(c => c.name === r.customer); return hit.length === 1 ? hit[0] : null }
  function render() {
    const rows = book.rows, open = reqs.filter(r => !r.done), late = open.filter(r => r.late).length, mis = rows.filter(r => r.mismatch), s = q.trim().toLowerCase(), digits = s.replace(/\D/g, ''), n = { no: 0, yes: 0, '': 0, all: rows.length }
    rows.forEach(r => n[r.state]++)
    const list = rows.filter(r => s ? r.name.toLowerCase().includes(s) || (digits.length > 3 && phoneKey(r.phone).includes(digits)) : view === 'all' || r.state === view)
    container.innerHTML = `
      <div class="page-content animate-slide fx-page">
        <section class="fx-hero fx-compact"><div class="page-header"><div><div class="page-title">🔒 ข้อมูลส่วนบุคคล (PDPA)</div><div class="page-subtitle">ใครไม่รับข่าว และคำขอที่ต้องตอบใน ${DSR_DAYS} วัน</div></div><div class="page-actions"><button class="btn btn-primary" id="pd-add">+ บันทึกคำขอ</button></div></div></section>
        <div class="kpi-grid" style="grid-template-columns:repeat(4,1fr);margin-bottom:14px">${kpi('📨 คำขอที่ค้าง', open.length, open.length ? 'warning' : 'success')}${kpi('⏰ เลยกำหนด', late, late ? 'danger' : 'success')}${kpi('🔕 ไม่รับข่าว', n.no, 'primary')}${kpi('📣 ยินยอมรับข่าว', n.yes, 'success')}</div>
        ${mis.length ? `<div class="card" style="padding:14px 16px;margin-bottom:14px;--tone:var(--warning)"><b>ทะเบียนเดิมบอกว่าไม่รับข่าว ${mis.length} คน แต่แฟ้มลูกค้ายังไม่ได้ตั้งไว้</b><div style="font-size:0.86rem;color:var(--text-muted);margin:4px 0 10px">${mis.slice(0, 6).map(r => escHtml(r.name)).join(', ')}${mis.length > 6 ? ' และคนอื่นๆ' : ''} ตอนนี้ยังได้รับข้อความการตลาดอยู่</div><button class="btn btn-sm btn-primary" id="pd-fix">🔕 หยุดส่งข่าวให้ทั้ง ${mis.length} คน</button></div>` : ''}
        <b style="display:block;margin:6px 0 9px">📨 คำขอของลูกค้า</b>
        ${reqs.slice(0, 30).map(r => { const c = find(r), stop = !r.done && /ถอน|การตลาด/.test(r.type || '') && c && c.state !== 'no'; return `<div class="card" style="padding:13px 16px;margin-bottom:9px;--tone:var(--${r.done ? 'border' : r.late ? 'danger' : r.soon ? 'warning' : 'primary'})"><div style="display:flex;justify-content:space-between;gap:10px"><b style="min-width:0;overflow-wrap:anywhere">${escHtml(r.customer)}</b><span style="flex:none;font-size:0.84rem;font-weight:700;color:var(--${r.done ? 'success' : r.late ? 'danger' : r.soon ? 'warning' : 'text-muted'})">${r.done ? STATUS[r.status] || 'เสร็จแล้ว' : r.late ? `เลยมา ${-r.left} วัน` : r.left === 0 ? 'ครบกำหนดวันนี้' : r.left != null ? `เหลือ ${r.left} วัน` : ''}</span></div><div style="font-size:0.86rem;color:var(--text-muted);margin-top:3px">${escHtml(r.type || '')} · รับเรื่อง ${formatDate(String(r.received || '').slice(0, 10))}${r.done ? '' : ` · ตอบภายใน ${formatDate(r.due)}`}</div>${r.result ? `<div style="font-size:0.86rem;margin-top:5px;overflow-wrap:anywhere">${escHtml(r.result)}</div>` : ''}<div style="display:flex;gap:7px;flex-wrap:wrap;margin-top:10px">${stop ? `<button class="btn btn-sm btn-primary pd-stop" data-id="${escHtml(c.id)}">🔕 หยุดส่งข่าวให้คนนี้</button>` : ''}${c ? `<a class="btn btn-sm btn-secondary" href="/crm/customers?id=${encodeURIComponent(c.id)}">👤 แฟ้มลูกค้า</a>` : ''}<button class="btn btn-sm btn-secondary pd-e" data-id="${escHtml(r.id)}">${r.done ? 'ดูหรือแก้' : '✏️ อัปเดต'}</button></div></div>` }).join('') || '<div class="card" style="padding:14px 16px;font-size:0.88rem;color:var(--text-muted)">ยังไม่มีคำขอ</div>'}
        <b style="display:block;margin:20px 0 9px">📣 รับข่าวสารและโปรโมชัน</b>
        <input class="input" id="pd-q" type="search" placeholder="ค้นหาชื่อหรือเบอร์" value="${escHtml(q)}" style="margin-bottom:9px">
        <div style="display:flex;gap:7px;flex-wrap:wrap;margin-bottom:10px">${Object.entries(VIEWS).map(([k, l]) => `<button class="btn btn-sm ${!s && view === k ? 'btn-primary' : 'btn-secondary'} pd-v" data-v="${k}">${l} ${n[k].toLocaleString('en-US')}</button>`).join('')}</div>
        <div class="card" style="padding:4px 16px">${list.slice(0, shown).map(r => `<div style="display:flex;align-items:center;gap:10px;padding:11px 0;border-bottom:1px solid var(--border)"><div style="min-width:0;flex:1"><a href="/crm/customers?id=${encodeURIComponent(r.id)}" style="color:inherit;font-weight:700;overflow-wrap:anywhere">${escHtml(r.name)}</a><div style="font-size:0.8rem;color:var(--text-muted)">${callLink(r.phone, '', { icon: '' }) || 'ไม่มีเบอร์'}${r.at ? ` · ${r.state === 'no' ? 'ไม่รับ' : 'รับ'}ตั้งแต่ ${formatDate(r.at)}` : ''}${r.by ? ` (${escHtml(r.by)})` : ''}${r.lineOut ? ' · ปิดรับทางไลน์' : ''}</div></div><button class="btn btn-sm btn-secondary pd-c" data-id="${escHtml(r.id)}" data-v="${r.state === 'no' ? 'yes' : 'no'}" style="flex:none">${r.state === 'no' ? '📣 กลับมารับ' : '🔕 ไม่รับข่าว'}</button></div>`).join('') || `<div style="padding:14px 0;font-size:0.88rem;color:var(--text-muted)">${s ? 'ไม่เจอลูกค้าที่ค้นหา' : 'ไม่มีลูกค้าในกลุ่มนี้'}</div>`}</div>
        ${list.length > shown ? `<div style="text-align:center;margin-top:10px"><button class="btn btn-secondary" id="pd-m">ดูเพิ่ม (อีก ${(list.length - shown).toLocaleString('en-US')} คน)</button></div>` : ''}
        ${book.loose.length ? `<details style="margin-top:16px"><summary style="cursor:pointer;font-size:0.88rem">ทะเบียนเดิมที่ยังหาแฟ้มลูกค้าไม่เจอ ${book.loose.length} ราย</summary><div class="card" style="padding:6px 16px;margin-top:8px">${book.loose.slice(0, 100).map(r => `<div style="padding:8px 0;border-bottom:1px solid var(--border);font-size:0.86rem">${escHtml(r.customer || '')} ${escHtml(r.phone || '')} · ${r.consents?.marketing ? 'รับข่าว' : 'ไม่รับข่าว'}</div>`).join('')}</div></details>` : ''}
      </div>`
    const on = (sel, fn) => container.querySelectorAll(sel).forEach(b => b.addEventListener('click', () => fn(b.dataset)))
    on('#pd-add', () => openRecord(FORM, null, { rows: reqs, reload: load })); on('.pd-e', d => openRecord(FORM, reqs.find(r => r.id === d.id), { rows: reqs, reload: load }))
    on('#pd-fix', () => setConsent(mis.map(r => r.id), 'no')); on('.pd-stop', d => setConsent([d.id], 'no')); on('.pd-v', d => { view = d.v; q = ''; shown = 30; render() }); on('#pd-m', () => { shown += 60; render() })
    on('.pd-c', async d => { const r = rows.find(x => x.id === d.id); if (d.v === 'yes' && !await confirmDialog({ title: 'กลับมารับข่าวสาร', message: `${escHtml(r.name)} แจ้งเองว่ากลับมารับข่าวสารได้?`, confirmText: 'ยืนยัน' })) return; setConsent([d.id], d.v) })
    container.querySelector('#pd-q').addEventListener('input', e => { q = e.target.value; shown = 30; render(); const i = container.querySelector('#pd-q'); i.focus(); i.setSelectionRange(q.length, q.length) })
  }
  container.innerHTML = '<div class="page-content"><div class="empty-state"><div class="empty-icon">⏳</div><div class="empty-title">กำลังโหลด...</div></div></div>'
  await load()
}
