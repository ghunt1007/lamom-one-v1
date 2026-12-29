/**
 * ลูกหนี้ — ยอดค้าง ติดตาม รับชำระ ในหน้าเดียว (รวมหน้าควบคุมเครดิตเดิม v1.0.3283)
 * Route: /finance/debt
 */
import { toMoney } from '../../utils/money.js'
import { formatCurrency, formatDate, todayBangkok, addDaysBangkok } from '../../utils/format.js'
import { openModal } from '../../utils/modal.js'
import { showToast, getState } from '../../core/store.js'
import { createDoc, updateDocData } from '../../core/db.js'
import { navigate } from '../../core/router.js'
import { brokenPromises } from '../../utils/owedToUs.js'
import { loadOwed } from '../../utils/owedLoad.js'
import { myEffectiveCompanyId } from '../../core/companyScope.js'
import { escHtml } from '../../utils/escape.js'
import { kpi } from '../../utils/kpiCard.js'
import { callLink } from '../../utils/callLink.js'
import { copyText } from '../../utils/copyText.js'
import { printDocument, docHeader, docFooter, esc } from '../../utils/print.js'
import { statementOf, statementHtml, writeOffCheck, writeOffPatch, undoWriteOff } from '../../utils/debtPaper.js'
import { loadDebts } from '../../utils/debtLoad.js'
import { DEBT_STATUS, debtSummary, toChase, payPatch, editPatch, debtMessage } from '../../utils/debtRows.js'

const RESULTS = ['สัญญาจะจ่าย', 'ขอเลื่อน', 'ไม่รับสาย', 'ติดต่อไม่ได้', 'ส่งข้อความแล้ว']
const TYPES = ['ค่าซ่อม', 'ค่าอะไหล่', 'ค่ารถ', 'รายย่อย', 'บริษัท', 'ราชการ', 'อื่นๆ']
const field = (label, input, full) => `<div class="input-group" style="margin:0${full ? ';grid-column:1/-1' : ''}"><label class="input-label">${label}</label>${input}</div>`
const shut = d => d.status === 'paid' || d.status === 'written'
const grid = inner => `<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(190px,100%),1fr));gap:12px">${inner}</div>`

export default async function DebtCollectionPage(container) {
  const myGen = container.__routerGen
  const today = todayBangkok()
  const boss = ['owner', 'admin', 'manager'].includes(getState('role') || getState('user')?.role)
  let rows = [], filter = 'open', q = '', failed = false, other = { rows: [], total: 0, missing: [] }

  async function load() {
    try { rows = await loadDebts(); failed = false } catch { rows = []; failed = true }
    if (container.__routerGen === myGen) render()
  }
  // (v1.0.3355) เงินก้อนอื่นที่ยังไม่เข้าร้าน ดูรวมที่นี่ ไปจัดการที่หน้าของเรื่องนั้น
  async function loadOther() {
    if (!['owner', 'admin', 'manager', 'finance'].includes(getState('role') || getState('user')?.role)) return
    other = await loadOwed()
    if (container.__routerGen === myGen) paintOther()
  }
  function paintOther() {
    const box = container.querySelector('#debt-other')
    if (!box) return
    box.innerHTML = !other.rows.length ? '' : `<div class="card" style="padding:14px 16px;margin-bottom:16px"><div style="font-weight:800">💰 เงินอื่นที่ยังไม่เข้าร้าน ${formatCurrency(other.total)}</div>
      ${other.rows.map(r => `<button type="button" class="owe-row" data-go="${r.link}"><span>${r.icon}</span><span style="flex:1;min-width:0"><b>${r.label}</b><br><small style="color:var(--${r.late ? 'danger' : 'text-muted'})">${r.n} ${r.unit}${r.days ? ` · ${r.key === 'invoice' ? 'เลยกำหนด' : 'รอ'}นานสุด ${r.days} วัน` : ''}</small></span><b style="white-space:nowrap">${formatCurrency(r.sum)} ›</b></button>`).join('')}${other.missing.length ? `<div style="font-size:0.76rem;color:var(--warning)">⚠️ เปิดอ่าน${other.missing.join(' ')}ไม่ได้ ยอดนี้จึงอาจไม่ครบ</div>` : ''}</div>`
    box.querySelectorAll('[data-go]').forEach(b => b.addEventListener('click', () => navigate(b.dataset.go)))
  }
  async function save(d, patch, ok) {
    try { await updateDocData(d.col, d.id, patch) } catch { showToast('บันทึกไม่ได้ ต้องใช้สิทธิ์บัญชีหรือผู้บริหาร', 'error'); return false }
    showToast(ok, 'success')
    await load()
  }

  const FILTERS = { open: ['ค้างอยู่', d => !shut(d)], chase: ['ควรตามวันนี้', null], ...Object.fromEntries(Object.entries(DEBT_STATUS).map(([k, v]) => [k, [v.label, d => d.status === k]])) }

  function render() {
    const s = debtSummary(rows, today), chase = toChase(rows, today), pick = k => k === 'chase' ? chase : rows.filter(FILTERS[k][1])
    container.innerHTML = `
      <div class="page-content animate-slide fx-page">
        <section class="fx-hero fx-compact">
          <div class="page-header">
            <div>
              <div class="page-title">💳 ลูกหนี้</div>
              <div class="page-subtitle">${failed ? 'โหลดข้อมูลไม่ได้ ลองเปิดใหม่อีกครั้ง' : s.n ? `ค้าง ${s.n} ราย${chase.length ? ` · ควรตามวันนี้ ${chase.length} ราย` : ' · วันนี้ไม่มีรายที่ต้องตาม'}` : 'ไม่มียอดค้างชำระ'}</div>
            </div>
            <div class="page-actions"><button class="btn btn-primary" id="debt-add">+ บันทึกหนี้</button></div>
          </div>
        </section>
        <div class="kpi-grid" style="grid-template-columns:repeat(auto-fit,minmax(140px,1fr));margin-bottom:16px">
          ${kpi('ค้างทั้งหมด', formatCurrency(s.total), 'primary')}
          ${kpi('เลยกำหนด', formatCurrency(s.lateSum), s.lateSum ? 'warning' : 'success')}
          ${kpi('ค้างเกิน 60 วัน', formatCurrency(s.oldSum), s.oldSum ? 'danger' : 'success')}
          ${kpi('เก็บได้เดือนนี้', formatCurrency(s.collected), 'success')}
        </div>
        <div id="debt-other"></div>
        <div style="display:flex;gap:6px;margin-bottom:12px;flex-wrap:wrap">
          ${Object.entries(FILTERS).map(([k, [label]]) => { const n = pick(k).length; return n || k === filter || k === 'open' ? `<button class="btn btn-sm ${filter === k ? 'btn-primary' : 'btn-secondary'}" data-f="${k}" aria-pressed="${filter === k}">${label} ${n}</button>` : '' }).join('')}
        </div>
        ${rows.length > 8 ? `<input class="input" id="debt-q" type="search" placeholder="ค้นหาชื่อหรือเบอร์โทร" value="${escHtml(q)}" style="margin-bottom:12px;max-width:360px">` : ''}
        <div id="debt-list" style="display:grid;grid-template-columns:repeat(auto-fill,minmax(min(360px,100%),1fr));gap:10px"></div>
      </div>`
    const paint = () => {
      const w = q.trim().toLowerCase(), wn = w.replace(/\D/g, '')
      const list = pick(filter).filter(d => !w || String(d.customer || '').toLowerCase().includes(w) || (wn.length > 2 && String(d.phone).replace(/\D/g, '').includes(wn)))
      if (filter !== 'chase') list.sort((a, b) => b.days - a.days || String(a.dueDate || '9').localeCompare(String(b.dueDate || '9')))
      container.querySelector('#debt-list').innerHTML = list.map(card).join('') || `<div class="empty-state" style="grid-column:1/-1;padding:32px"><div class="empty-icon">💳</div><div class="empty-title">${rows.length ? 'ไม่มีรายการในกลุ่มนี้' : 'ยังไม่ได้บันทึกลูกหนี้'}</div><div class="empty-desc">${rows.length ? '' : 'กด "+ บันทึกหนี้" เมื่อมีลูกค้าค้างชำระ ระบบจะนับวันค้างและเตือนให้ตามเอง'}</div></div>`
    }
    paint(); paintOther()
    container.querySelector('#debt-q')?.addEventListener('input', e => { q = e.target.value; paint() })
    container.querySelectorAll('[data-f]').forEach(b => b.addEventListener('click', () => { filter = b.dataset.f; render() }))
    container.querySelector('#debt-add').addEventListener('click', () => askDebt())
    container.querySelector('#debt-list').addEventListener('click', e => {
      const b = e.target.closest('[data-act]'), d = b && rows.find(x => x.id === b.dataset.id && x.col === b.dataset.col)
      if (d) ({ paper: openPaper, off: askWriteOff, back: d => save(d, undoWriteOff(), '↩ กลับมาอยู่ในรายการที่ต้องตามแล้ว'), pay: askPay, log: askLog, edit: askDebt, copy: () => copyText(debtMessage(d), 'คัดลอกข้อความแล้ว วางส่งในแชทได้เลย') })[b.dataset.act](d)
    })
  }

  function card(d) {
    const st = DEBT_STATUS[d.status], broke = shut(d) ? 0 : brokenPromises(d, today), lastLog = (d.contactLog || []).at(-1), over = d.creditLimit && d.amount > d.creditLimit
    const btn = (act, label, cls) => `<button class="btn btn-sm ${cls}" data-act="${act}" data-id="${escHtml(d.id)}" data-col="${d.col}">${label}</button>`
    const line = t => `<div style="font-size:0.76rem;color:var(--text-muted);margin-top:3px">${t}</div>`
    return `<div class="card" style="padding:14px;--tone:var(--${st.color})">
      <div style="display:grid;grid-template-columns:minmax(0,1fr) auto;gap:10px;align-items:start">
        <div style="min-width:0">
          <div style="font-weight:700;overflow-wrap:anywhere">${escHtml(d.customer || 'ไม่ระบุชื่อ')}</div>
          ${line([escHtml(d.type), d.dueDate ? `ครบกำหนด ${formatDate(d.dueDate)}` : 'ยังไม่ได้ใส่วันครบกำหนด'].filter(Boolean).join(' · '))}
          ${d.phone ? `<div style="margin-top:5px">${callLink(d.phone, d.customer)}</div>` : ''}
        </div>
        <div style="text-align:right;flex-shrink:0">
          ${d.status === 'paid' ? '' : `<div style="font-size:1.1rem;font-weight:800">${formatCurrency(d.amount)}</div>`}
          <span class="badge badge-${st.color}" style="margin-top:4px">${st.icon} ${d.days && !shut(d) ? `ค้าง ${d.days} วัน` : st.label}</span>
        </div>
      </div>
      ${d.status === 'written' ? line(`ตัดเมื่อ ${formatDate(d.writtenDate)}${d.writtenBy ? ` โดย ${escHtml(d.writtenBy)}` : ''} · ${escHtml(d.writtenReason || '')}`) : ''}
      ${d.promise && !shut(d) ? `<div style="font-size:0.8rem;margin-top:8px;font-weight:600;color:var(--${d.promise <= today ? 'danger' : 'accent'})">🤝 นัดจ่าย ${formatDate(d.promise)}${d.promise < today ? ' เลยนัดแล้ว' : d.promise === today ? ' วันนี้' : ''}</div>` : ''}
      ${d.contacts > 0 || d.lastContact ? line(`ตามแล้ว ${d.contacts || 1} ครั้ง ล่าสุด ${formatDate(d.lastContact)}${lastLog?.result ? ` · ${escHtml(lastLog.result)}` : ''}`) : ''}
      ${broke ? `<div style="font-size:0.76rem;margin-top:3px;color:var(--danger)">ผิดนัดจ่ายมาแล้ว ${broke} ครั้ง</div>` : ''}
      ${d.payments?.length ? line(`รับแล้ว ${formatCurrency(d.payments.reduce((a, p) => a + (Number(p.amount) || 0), 0))} ล่าสุด ${formatDate(d.payments.at(-1).date)}`) : ''}
      ${d.creditLimit ? line(`วงเงินเครดิต ${formatCurrency(d.creditLimit)}${over ? ' <b style="color:var(--danger)">เกินวงเงิน</b>' : ''}`) : ''}
      ${d.note ? line(`📌 ${escHtml(d.note)}`) : ''}
      <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:10px">
        ${d.status === 'written' ? (boss ? btn('back', '↩ เอากลับมาตาม', 'btn-secondary') : '') : d.status === 'paid' ? '' : btn('pay', '✅ รับชำระ', 'btn-primary') + btn('log', '📞 บันทึกการตาม', 'btn-secondary') + btn('copy', '📋 ข้อความแจ้งยอด', 'btn-secondary') + btn('paper', '📄 ใบแจ้งยอด', 'btn-secondary')}${d.status === 'written' ? '' : btn('edit', '✏️ แก้ไข', 'btn-ghost')}${boss && !shut(d) && d.late ? btn('off', 'ตัดหนี้สูญ', 'btn-ghost') : ''}
      </div>
    </div>`
  }

  // (v1.0.3365) รวมทุกยอดของลูกค้าคนเดียวกันเป็นใบเดียว
  function openPaper(d) {
    const s = statementOf(rows, d)
    printDocument(docHeader('ใบแจ้งยอดค้างชำระ', '', formatDate(today)) + statementHtml(s, esc) + docFooter(), { title: `ใบแจ้งยอด ${esc(s.who)}` })
  }

  function askWriteOff(d) {
    const c = writeOffCheck(rows, d)
    openModal({
      title: '🗂 ตัดหนี้สูญ: ' + escHtml(d.customer), size: 'sm', confirmText: 'ตัดหนี้สูญ',
      body: `<div style="font-size:1.3rem;font-weight:800">${formatCurrency(d.amount)}</div>
        ${c.warn.length ? `<div style="color:var(--warning);font-size:0.85rem;margin-top:8px">⚠️ ${c.warn.map(escHtml).join('<br>⚠️ ')}</div>` : ''}
        <div style="font-size:0.8rem;color:var(--text-muted);margin:10px 0">เกณฑ์ให้นับเป็นรายจ่ายทางภาษี: ${c.rule} เก็บหลักฐานไว้และให้นักบัญชีดูก่อนยื่นภาษี</div>
        ${field('เหตุผลที่ตัด *', '<textarea class="input" id="off-why" rows="2"></textarea>')}
        <div style="font-size:0.78rem;color:var(--text-muted);margin-top:8px">ยอดนี้จะออกจากรายการที่ต้องตาม แต่ประวัติยังอยู่ และเอากลับมาตามได้</div>`,
      async onConfirm() {
        const reason = document.getElementById('off-why').value.trim()
        if (!reason) { showToast('❗ ใส่เหตุผลที่ตัด', 'error'); return false }
        return save(d, writeOffPatch(d, { today, reason, by: getState('user')?.displayName || '' }), '🗂 ตัดหนี้สูญแล้ว')
      },
    })
  }

  function askPay(d) {
    openModal({
      title: '✅ รับชำระ: ' + escHtml(d.customer), size: 'sm', confirmText: 'บันทึกรับเงิน',
      body: `<div style="font-size:0.85rem;margin-bottom:10px">ค้างอยู่ <b>${formatCurrency(d.amount)}</b></div>
        ${field('รับเงินมา (บาท)', `<input class="input" type="number" inputmode="decimal" id="pay-amt" min="0" step="any" value="${d.amount}">`)}
        <div id="pay-left" style="font-size:0.8rem;color:var(--text-muted);margin-top:8px">รับครบ ปิดยอดนี้</div>`,
      async onConfirm() {
        const amt = toMoney(document.getElementById('pay-amt').value)
        if (!(amt > 0 && amt <= d.amount)) { showToast(`❗ ใส่ยอดมากกว่า 0 และไม่เกิน ${formatCurrency(d.amount)}`, 'error'); return false }
        return save(d, payPatch(d, amt, today, getState('user')?.displayName || ''), amt === d.amount ? '✅ รับครบแล้ว' : `✅ รับ ${formatCurrency(amt)} เหลือ ${formatCurrency(d.amount - amt)}`)
      },
    })
    const inp = document.getElementById('pay-amt')
    inp.addEventListener('input', () => { const a = toMoney(inp.value); document.getElementById('pay-left').textContent = a > d.amount ? 'เกินยอดที่ค้าง' : a === d.amount ? 'รับครบ ปิดยอดนี้' : `เหลือค้าง ${formatCurrency(d.amount - a)}` })
  }

  function askLog(d) {
    const log = (d.contactLog || []).slice(-5).reverse()
    openModal({
      title: '📞 บันทึกการตาม: ' + escHtml(d.customer), size: 'sm',
      body: grid(field('ผลการติดต่อ', `<select class="input" id="log-r">${RESULTS.map(r => `<option>${r}</option>`).join('')}</select>`)
        + field('นัดจ่ายวันที่ (ถ้ามี)', `<input class="input" type="date" id="log-p" min="${today}" value="${d.promise >= today ? d.promise : ''}">`)
        + field('หมายเหตุ', `<input class="input" id="log-n" value="${escHtml(d.note)}">`, true))
        + (log.length ? `<div style="font-size:0.78rem;color:var(--text-muted);margin-top:12px">${log.map(l => `<div style="padding:4px 0;border-top:1px solid var(--border)">${formatDate(l.date)} · ${escHtml(l.result)}${l.promise ? ` · นัดจ่าย ${formatDate(l.promise)}` : ''}</div>`).join('')}</div>` : ''),
      async onConfirm() {
        const v = id => document.getElementById(id).value, result = v('log-r'), promise = v('log-p'), note = v('log-n').trim()
        return save(d, { contacts: (d.contacts || 0) + 1, lastContact: today, promiseDate: promise, note, ...(d.col === 'debt_settlements' ? { notes: note } : {}), contactLog: [...(d.contactLog || []), { date: today, result, promise }].slice(-30) }, promise ? `📞 บันทึกแล้ว จะขึ้นในรายที่ควรตามวันที่ ${formatDate(promise)}` : '📞 บันทึกการตามแล้ว')
      },
    })
  }

  function askDebt(d) {
    const types = d?.type && !TYPES.includes(d.type) ? [d.type, ...TYPES] : TYPES
    openModal({
      title: d ? '✏️ แก้ไขยอดค้าง' : '+ บันทึกหนี้', size: 'md',
      body: grid(field('ชื่อลูกค้า *', `<input class="input" id="debt-customer" value="${escHtml(d?.customer || '')}">`)
        + field('เบอร์โทร', `<input class="input" type="tel" id="debt-phone" value="${escHtml(d?.phone || '')}">`)
        + field('ยอดค้าง (บาท) *', `<input class="input" type="number" inputmode="decimal" min="0" step="any" id="debt-amt" value="${d ? d.amount : ''}">`)
        + field('ครบกำหนดวันที่ *', `<input class="input" type="date" id="debt-due" value="${d ? d.dueDate : addDaysBangkok(30)}">`)
        + (d?.col === 'debt_settlements' ? '' : field('ค่าอะไร', `<select class="input" id="debt-type">${types.map(t => `<option ${t === d?.type ? 'selected' : ''}>${escHtml(t)}</option>`).join('')}</select>`))
        + field('วงเงินเครดิต (ถ้ามี)', `<input class="input" type="number" inputmode="decimal" min="0" step="any" id="debt-limit" value="${d?.creditLimit || ''}">`)
        + field('หมายเหตุ', `<input class="input" id="debt-note" value="${escHtml(d?.note || '')}">`, true)),
      async onConfirm() {
        const v = id => document.getElementById(id)?.value?.trim() || ''
        const f = { customer: v('debt-customer'), phone: v('debt-phone'), amount: toMoney(v('debt-amt')), dueDate: v('debt-due'), type: v('debt-type') || 'อื่นๆ', creditLimit: toMoney(v('debt-limit')) || 0, note: v('debt-note') }
        const miss = !f.customer ? 'ใส่ชื่อลูกค้า' : !(f.amount > 0) && d?.status !== 'paid' ? 'ใส่ยอดค้างมากกว่า 0' : !f.dueDate ? 'ใส่วันครบกำหนด' : ''
        if (miss) { showToast('❗ ' + miss, 'error'); return false }
        if (d) return save(d, editPatch(d, f), '✅ แก้ไขแล้ว')
        try { await createDoc('debts', { ...f, status: 'current', contacts: 0, lastContact: null, companyId: myEffectiveCompanyId() }) } catch { showToast('บันทึกไม่สำเร็จ', 'error'); return false }
        showToast('✅ บันทึกหนี้แล้ว', 'success')
        await load()
      },
    })
  }

  await load()
  loadOther().catch(() => {})
}
