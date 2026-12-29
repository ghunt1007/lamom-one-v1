/**
 * ผู้ขายและซัพพลายเออร์
 * Route: /dms/suppliers (รวมหน้า /finance/vendor เดิม)
 * (v1.0.3288) สมุดผู้ขายเล่มเดียว ยอดซื้อนับจากใบสั่งซื้อจริง · สั่งซื้อที่หน้าใบสั่งซื้อหน้าเดียว
 */
import { openModal, confirmDialog } from '../../utils/modal.js'
import { showToast } from '../../core/store.js'
import { listLive, createDoc, updateDocData, softDelete } from '../../core/db.js'
import { companyScopeFilters, myEffectiveCompanyId } from '../../core/companyScope.js'
import { navigate } from '../../core/router.js'
import { escHtml } from '../../utils/escape.js'
import { formatCurrency, formatDate, todayBangkok } from '../../utils/format.js'
import { exportToExcel } from '../../utils/importExport.js'
import { renderKeepFocus } from '../../utils/keepFocus.js'
import { kpi } from '../../utils/kpiCard.js'
import { callLink } from '../../utils/callLink.js'
import { BANKS } from '../../utils/refundPay.js'
import { accBad, accLog } from '../../utils/vendorPay.js'
import { myName } from '../../utils/myName.js'
import { VENDOR_CATS, vendorRows, allOrders, partsAsOrders, vendorKey } from '../../utils/vendorBook.js'
import { readStatement, checkStatement } from '../../utils/vendorStatement.js'

const ST = { active: ['ใช้งาน', 'success'], inactive: ['หยุดใช้', 'secondary'], blacklist: ['ไม่ซื้ออีก', 'danger'] }
const PO_ST = { draft: 'ร่าง', pending: 'รออนุมัติ', approved: 'อนุมัติแล้ว', ordered: 'สั่งแล้ว', received: 'รับแล้ว', cancelled: 'ยกเลิก' }
const catOf = v => VENDOR_CATS[v.cat] || v.cat
const field = (label, input) => `<div class="input-group" style="margin:0"><label class="input-label">${label}</label>${input}</div>`

export default async function SupplierPage(container) {
  const myGen = container.__routerGen, year = todayBangkok().slice(0, 4)
  let rows = [], cat = 'all', q = ''

  async function load() {
    const f = companyScopeFilters()
    const [suppliers, vendors, pos, old, parts] = await Promise.all([listLive('suppliers', [], 'name', 'asc', 500).catch(() => []), listLive('vendors', f, 'name', 'asc', 500).catch(() => []),
      listLive('purchase_orders', f, 'requestDate', 'desc', 1000).catch(() => []), listLive('supplier_pos', [], 'date', 'desc', 500).catch(() => []), listLive('parts_orders', [], 'createdDate', 'desc', 2000).catch(() => [])])
    rows = vendorRows({ suppliers, vendors, orders: [...allOrders(pos, old), ...partsAsOrders(parts)].sort((a, b) => String(b.requestDate || '').localeCompare(String(a.requestDate || ''))), year })
    if (container.__routerGen === myGen) render()
  }

  // (v1.0.3383) ก่อนจ่ายตามใบวางบิล: เทียบกับบิลที่ลงไว้ให้เห็นว่าอะไรจ่ายได้ อะไรต้องถามผู้ขาย
  function statement(v) {
    const { el, close } = openModal({ title: `🧾 เทียบใบวางบิล ${escHtml(v.name)}`, width: 'min(560px,96vw)', body: `
      <p style="font-size:0.84rem;color:var(--text-secondary);margin:0 0 10px">วางรายการจากใบวางบิล บรรทัดละบิล มีเลขบิลกับยอดเงิน หรือถ่ายรูปให้ AI อ่านแล้วตรวจอีกที</p>
      <label class="btn btn-secondary" style="cursor:pointer;margin-bottom:10px"><span id="vs-pt">📷 ถ่ายหรือเลือกรูป</span><input type="file" id="vs-p" accept="image/*" hidden></label>
      <textarea class="input" id="vs-t" rows="6" placeholder="IV-6901 1,070.00&#10;IV-6902 2,500.00" aria-label="รายการในใบวางบิล"></textarea>
      <div id="vs-r" style="margin-top:12px"></div>`, footer: '<button class="btn btn-secondary" id="vs-x">ปิด</button><button class="btn btn-primary" id="vs-ok">เทียบ</button>' })
    const $ = s => el.querySelector(s), list = (title, tone, l, line) => l.length ? `<div class="card" style="padding:10px 12px;margin-bottom:8px;--tone:var(--${tone})"><b style="font-size:0.86rem;color:var(--${tone})">${title} ${l.length} ใบ</b>${l.map(r => `<div style="display:flex;justify-content:space-between;gap:10px;font-size:0.82rem;margin-top:4px"><span style="min-width:0;overflow-wrap:anywhere">${line(r)}</span><span style="white-space:nowrap">${formatCurrency(r.amt ?? r.billAmount)}</span></div>`).join('')}</div>` : ''
    const run = () => {
      const { rows: l, bad } = readStatement($('#vs-t').value)
      if (!l.length) return showToast('ยังไม่พบเลขบิลกับยอดเงินในรายการ', 'warning')
      const s = checkStatement(l, v.orders)
      $('#vs-r').innerHTML = `<div style="font-weight:700;margin-bottom:8px">จ่ายได้เลย ${formatCurrency(s.pay)} จากที่เรียกเก็บ ${formatCurrency(l.reduce((a, r) => a + r.amt, 0))}${s.cut ? `<div style="font-size:0.8rem;font-weight:400;color:var(--text-muted)">หักใบลดหนี้ที่ยังไม่ได้ใช้ ${formatCurrency(s.cut)} ให้แล้ว</div>` : ''}</div>`
        + list('จ่ายไปแล้ว อย่าจ่ายซ้ำ', 'danger', s.paid, r => `${escHtml(r.no)} จ่ายเมื่อ ${formatDate(r.po.paidDate)}`)
        + list('ซ้ำกันในใบวางบิล', 'danger', s.twice, r => escHtml(r.no))
        + list('ยอดไม่ตรงกับที่ลงไว้', 'warning', s.diff, r => `${escHtml(r.no)} ในระบบ ${formatCurrency(r.po.billAmount)}`)
        + list('ยังไม่มีในระบบ', 'warning', s.unknown, r => `${escHtml(r.no)}${r.guess ? ` ยอดเท่ากับใบสั่ง "${escHtml(r.guess.title || '')}" ที่ยังไม่ลงบิล` : ''}`)
        + list('ตรงกัน จ่ายได้', 'success', s.ok, r => escHtml(r.no))
        + list('ใบลดหนี้ที่ลงไว้แล้ว', 'success', s.credit, r => escHtml(r.no))
        + list('เราค้างจ่ายแต่ไม่อยู่ในใบนี้', 'info', s.ours, r => escHtml(r.billNo || r.title || ''))
        + (bad.length ? `<div style="font-size:0.8rem;color:var(--text-muted)">อ่านไม่ออก ${bad.length} บรรทัด: ${escHtml(bad.slice(0, 3).join(' / '))}</div>` : '')
    }
    $('#vs-x').addEventListener('click', close); $('#vs-ok').addEventListener('click', run)
    $('#vs-p').addEventListener('change', async e => {
      const f = e.target.files?.[0]; if (!f) return
      $('#vs-pt').textContent = '⏳ AI กำลังอ่าน...'
      const ai = await import('../../utils/ai.js')
      try {
        const [{ imageToJpegBase64 }, { tablePrompt, parseTables }] = await Promise.all([import('../../utils/idCardScan.js'), import('../../utils/docTable.js')])
        const { sheets } = parseTables(await ai.readDocumentAi({ file: { data: await imageToJpegBase64(f), mimeType: 'image/jpeg' }, prompt: tablePrompt() }))
        const text = sheets.flatMap(s => s.data.map(r => Object.values(r).join(' '))).join('\n')
        if (!el.isConnected) return
        if (!text) showToast('ไม่พบรายการบิลในรูป ลองถ่ายใหม่ให้เห็นทั้งใบ', 'warning')
        else { $('#vs-t').value = text; run() }
      } catch (err) { showToast(ai.aiErrorText(err), 'error') }
      if (el.isConnected) { $('#vs-pt').textContent = '📷 ถ่ายหรือเลือกรูป'; e.target.value = '' }
    })
  }

  function render() {
    const s = q.trim().toLowerCase(), used = Object.keys(VENDOR_CATS).filter(k => rows.some(v => v.cat === k))
    const list = rows.filter(v => (cat === 'all' || v.cat === cat) && (!s || [v.name, v.contact, v.phone].join(' ').toLowerCase().includes(s)))
    renderKeepFocus(container, `
      <div class="page-content animate-slide fx-page">
        <section class="fx-hero fx-compact"><div class="page-header">
          <div><div class="page-title">🤝 ผู้ขายและซัพพลายเออร์</div><div class="page-subtitle">${rows.length} ราย ยอดซื้อนับจากใบสั่งซื้อ</div></div>
          <div class="page-actions"><button class="btn btn-secondary" id="vd-xls">📥 ส่งออก</button><button class="btn btn-primary" id="vd-add">+ เพิ่มผู้ขาย</button></div>
        </div></section>
        <div class="kpi-grid" style="grid-template-columns:repeat(auto-fit,minmax(140px,1fr));margin-bottom:14px">
          ${kpi('ใช้งานอยู่', rows.filter(v => v.status === 'active').length + ' ราย', 'success')}
          ${kpi(`ซื้อปี ${Number(year) + 543}`, formatCurrency(rows.reduce((a, v) => a + v.yearTotal, 0)), 'primary')}
          ${kpi('ใบสั่งซื้อค้าง', rows.reduce((a, v) => a + v.open, 0) + ' ใบ', 'warning')}
        </div>
        <input class="input" id="vd-q" type="search" placeholder="🔍 ชื่อ ผู้ติดต่อ เบอร์" value="${escHtml(q)}" style="max-width:360px;margin-bottom:10px">
        ${used.length > 1 ? `<div style="display:flex;gap:6px;margin-bottom:14px;overflow-x:auto">${[['all', 'ทั้งหมด'], ...used.map(k => [k, VENDOR_CATS[k]])].map(([k, l]) => `<button class="btn btn-sm ${cat === k ? 'btn-primary' : 'btn-secondary'} vd-cat" data-c="${k}" aria-pressed="${cat === k}" style="flex:none">${l}</button>`).join('')}</div>` : ''}
        <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(min(320px,100%),1fr));gap:10px">
          ${list.map(v => `<div class="card" style="padding:14px">
            <div style="display:flex;gap:10px;align-items:flex-start"><b style="flex:1;min-width:0;overflow-wrap:anywhere">${escHtml(v.name)}</b>${v.status !== 'active' ? `<span class="badge badge-${(ST[v.status] || ST.inactive)[1]}" style="flex:none">${(ST[v.status] || [v.status])[0]}</span>` : ''}</div>
            <div style="font-size:0.8rem;color:var(--text-muted);margin:4px 0;overflow-wrap:anywhere">${[escHtml(catOf(v)), escHtml(v.contact), v.phone && callLink(v.phone), v.terms && `เครดิต ${escHtml(v.terms)}`].filter(Boolean).join(' · ')}</div>
            <div style="font-size:0.82rem">${v.orders.length ? `ปีนี้ซื้อ <b>${formatCurrency(v.yearTotal)}</b>${v.open ? ` · ค้าง ${v.open} ใบ` : ''}${v.last ? ` · ล่าสุด ${formatDate(v.last)}` : ''}` : '<span style="color:var(--text-muted)">ยังไม่เคยสั่งซื้อ</span>'}</div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:10px">${v.status === 'blacklist' ? '' : `<button class="btn btn-sm btn-primary" data-po="${escHtml(v.key)}">📄 สั่งซื้อ</button>`}<button class="btn btn-sm btn-secondary" data-open="${escHtml(v.key)}">ดูและแก้ไข</button>${v.orders.length ? `<button class="btn btn-sm btn-secondary" data-stm="${escHtml(v.key)}">🧾 เทียบใบวางบิล</button>` : ''}</div>
          </div>`).join('') || `<div class="empty-state" style="grid-column:1/-1"><div class="empty-icon">🤝</div><div class="empty-title">${rows.length ? 'ไม่พบผู้ขายที่ค้นหา' : 'ยังไม่มีผู้ขาย'}</div></div>`}
        </div>
      </div>`)
    const find = k => rows.find(v => v.key === k)
    container.querySelector('#vd-q').addEventListener('input', e => { q = e.target.value; render() })
    container.querySelectorAll('.vd-cat').forEach(b => b.addEventListener('click', () => { cat = b.dataset.c; render() }))
    container.querySelector('#vd-add').addEventListener('click', () => form())
    container.querySelector('#vd-xls').addEventListener('click', () => exportToExcel(list.map(v => ({ ชื่อ: v.name, หมวด: catOf(v), ผู้ติดต่อ: v.contact, โทร: v.phone, เครดิต: v.terms, ยอดซื้อปีนี้: v.yearTotal, ยอดซื้อรวม: v.total, สั่งล่าสุด: formatDate(v.last) })), 'suppliers'))
    container.querySelectorAll('[data-po]').forEach(b => b.addEventListener('click', () => navigate('/finance/po?supplier=' + encodeURIComponent(find(b.dataset.po).name))))
    container.querySelectorAll('[data-stm]').forEach(b => b.addEventListener('click', () => statement(find(b.dataset.stm))))
    container.querySelectorAll('[data-open]').forEach(b => b.addEventListener('click', () => form(find(b.dataset.open))))
  }

  function form(v = null) {
    const val = k => escHtml(v?.[k] || ''), cats = { ...VENDOR_CATS, ...(v && !VENDOR_CATS[v.cat] ? { [v.cat]: v.cat } : {}) }
    const { el, close } = openModal({
      title: v ? '🤝 ' + escHtml(v.name) : '🤝 เพิ่มผู้ขาย', size: 'md',
      body: `<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(200px,100%),1fr));gap:12px">
        <div style="grid-column:1/-1">${field('ชื่อบริษัทหรือร้าน *', `<input class="input" id="vf-name" value="${val('name')}">`)}</div>
        ${field('หมวด', `<select class="input" id="vf-cat">${Object.entries(cats).map(([k, l]) => `<option value="${escHtml(k)}" ${(v?.cat || 'parts') === k ? 'selected' : ''}>${escHtml(l)}</option>`).join('')}</select>`)}
        ${field('สถานะ', `<select class="input" id="vf-status">${Object.entries(ST).map(([k, l]) => `<option value="${k}" ${(v?.status || 'active') === k ? 'selected' : ''}>${l[0]}</option>`).join('')}</select>`)}
        ${field('ผู้ติดต่อ', `<input class="input" id="vf-contact" value="${val('contact')}">`)}
        ${field('โทร', `<input class="input" id="vf-phone" type="tel" value="${val('phone')}">`)}
        ${field('เครดิต (วัน)', `<input class="input" id="vf-terms" type="number" inputmode="numeric" min="0" value="${/\d+/.exec(v?.terms || '')?.[0] || ''}">`)}
        ${field('อีเมล', `<input class="input" id="vf-email" type="email" value="${val('email')}">`)}
        ${field('เลขผู้เสียภาษี', `<input class="input" id="vf-taxId" inputmode="numeric" value="${val('taxId')}">`)}
        ${field('ธนาคารที่รับเงิน', `<input class="input" id="vf-payBank" list="vf-banks" value="${val('payBank')}"><datalist id="vf-banks">${BANKS.map(b => `<option value="${b}">`).join('')}</datalist>`)}
        ${field('เลขบัญชีรับเงิน', `<input class="input" id="vf-payAccNo" inputmode="numeric" value="${val('payAccNo')}">`)}
        <div style="grid-column:1/-1">${field('ชื่อบัญชี', `<input class="input" id="vf-payAccName" value="${val('payAccName')}">`)}</div>
        <div style="grid-column:1/-1">${field('ที่อยู่', `<input class="input" id="vf-address" value="${val('address')}">`)}</div>
        <div style="grid-column:1/-1">${field('หมายเหตุ', `<input class="input" id="vf-notes" value="${val('notes')}">`)}</div></div>
        ${v?.orders.length ? `<h3 style="font-size:0.85rem;margin:16px 0 6px">ใบสั่งซื้อล่าสุด (รวม ${formatCurrency(v.total)})</h3>${v.orders.slice(0, 6).map(o => `<div style="display:flex;gap:10px;font-size:0.82rem;padding:6px 0;border-bottom:1px solid var(--border)"><span style="flex:1;min-width:0;overflow-wrap:anywhere">${formatDate(o.requestDate)} ${escHtml(o.title)}</span><span style="flex:none">${formatCurrency(o.amount)} · ${PO_ST[o.status] || escHtml(o.status || '-')}</span></div>`).join('')}` : ''}`,
      footer: `${v?.refs.length ? '<button class="btn btn-ghost" id="vf-del" style="color:var(--danger);margin-right:auto">ลบ</button>' : ''}<button class="btn btn-secondary" id="vf-x">ยกเลิก</button><button class="btn btn-primary" id="vf-ok">💾 บันทึก</button>`,
    })
    el.querySelector('#vf-x').addEventListener('click', close)
    el.querySelector('#vf-del')?.addEventListener('click', async () => {
      if (!await confirmDialog({ title: 'ลบผู้ขาย', message: `ลบ "${escHtml(v.name)}"? ใบสั่งซื้อเดิมยังอยู่`, confirmText: 'ลบ', danger: true })) return
      try { for (const r of v.refs) await softDelete(r.col, r.id); showToast('ลบแล้ว', 'success'); close(); await load() } catch { showToast('ลบไม่สำเร็จ', 'error') }
    })
    el.querySelector('#vf-ok').addEventListener('click', async e => {
      const g = k => el.querySelector('#vf-' + k).value.trim(), btn = e.currentTarget, name = g('name'), terms = g('terms')
      if (!vendorKey(name)) return showToast('❗ ใส่ชื่อผู้ขาย', 'error')
      if (rows.some(x => x !== v && x.refs.length && x.key === vendorKey(name))) return showToast('❗ มีผู้ขายชื่อนี้แล้ว', 'error')
      const acc = { payBank: g('payBank'), payAccNo: g('payAccNo'), payAccName: g('payAccName') }, bad = accBad(acc)
      if (bad) return showToast('❗ ' + bad, 'error')
      acc.payLog = accLog(v, acc, myName(), new Date().toISOString())
      if (v?.payAccNo && acc.payLog.length !== (v.payLog || []).length && !await confirmDialog({ title: '⚠️ เปลี่ยนเลขบัญชีผู้ขาย', message: `มิจฉาชีพชอบส่งข้อความหรืออีเมลมาแจ้งเปลี่ยนบัญชีก่อนวันจ่าย<br><br>โทรถามผู้ขายที่เบอร์เดิม${v.phone ? ` <b>${escHtml(v.phone)}</b>` : ''} ให้แน่ใจก่อน อย่าใช้เบอร์ที่มากับข้อความ`, confirmText: 'โทรถามแล้ว เปลี่ยนเลย' })) return
      btn.disabled = true
      const base = { name, category: g('cat'), status: g('status'), contact: g('contact'), phone: g('phone') }
      const full = { ...base, paymentTerms: terms ? Number(terms) : null, email: g('email'), taxId: g('taxId'), address: g('address'), notes: g('notes'), ...acc }
      // เปลี่ยนชื่อแล้วใบสั่งซื้อเก่ายังต้องนับเป็นรายเดิม
      if (v && v.key !== vendorKey(name)) full.aka = [...new Set([...(v.aka || []), v.name])]
      try {
        const main = v?.refs.find(r => r.col === 'suppliers')
        // รายที่มีแต่ในสมุดเดิม: เขียนลงสมุดหลัก แล้วเก็บของเดิมออก จะได้เหลือที่เดียว
        if (main) await updateDocData('suppliers', main.id, full)
        else await createDoc('suppliers', { ...full, companyId: myEffectiveCompanyId() })
        for (const r of v?.refs || []) if (r !== main) await softDelete(r.col, r.id)
        showToast('✅ บันทึกแล้ว', 'success'); close(); await load()
      } catch { btn.disabled = false; showToast('บันทึกไม่สำเร็จ', 'error') }
    })
  }

  await load()
}
