/**
 * Corporate Quote — ใบเสนอราคา B2B
 * Route: /b2b/quotes
 */
import { modelOptionsHtml, modelStartPrice } from '../../utils/modelOptions.js'
import { formatCurrency, formatDate, timeAgo, todayBangkok } from '../../utils/format.js'
import { openModal } from '../../utils/modal.js'
import { showToast } from '../../core/store.js'
import { listDocs, createDoc, updateDocData, seedDemoData } from '../../core/db.js'
import { escHtml } from '../../utils/escape.js'
import { callLink } from '../../utils/callLink.js'
import { myName } from '../../utils/myName.js'
import { myEffectiveCompanyId } from '../../core/companyScope.js'
import { copyText } from '../../utils/copyText.js'
import { CORP_PREFILL_KEY, corpTotal, corpQuoteText, printCorpQuote } from '../../utils/corpQuote.js'
import { escHtml as esc } from '../../utils/escape.js'
import { kpi } from '../../utils/kpiCard.js'
import { addDaysBangkok as addDays } from '../../utils/format.js'

const QUOTE_STATUS = {
  draft:    { label: 'ร่าง', color: 'secondary' },
  sent:     { label: 'บันทึกส่งแล้ว (ในระบบ)', color: 'primary' },
  reviewed: { label: 'อยู่ระหว่างพิจารณา', color: 'warning' },
  won:      { label: 'ได้งาน', color: 'success' },
  lost:     { label: 'เสียงาน', color: 'danger' },
}

function calcTotal(q) {
  return corpTotal(q).net
}

export default async function CorporateQuotePage(container) {
  const myGen = container.__routerGen
  seedDemoData()
  let quotes = []
  let statusFilter = 'all'
  let loading = true

  async function loadData() {
    loading = true
    try { quotes = (await listDocs('corporate_quotes', [], 'createDate', 'desc', 2000)).filter(q => !q.deleted) } catch (e) { quotes = [] }
    loading = false
    if (container.__routerGen === myGen) renderPage()
  }

  function renderPage() {
    if (loading) {
      container.innerHTML = `<div class="page-content"><div class="empty-state"><div class="empty-icon">⏳</div><div class="empty-title">กำลังโหลด...</div></div></div>`
      return
    }
    const list = quotes.filter(q => statusFilter === 'all' || q.status === statusFilter)
    const totalValue = quotes.filter(q => q.status !== 'lost').reduce((a, q) => a + calcTotal(q), 0)
    const wonValue = quotes.filter(q => q.status === 'won').reduce((a, q) => a + calcTotal(q), 0)
    const wonRate = Math.round(quotes.filter(q => q.status === 'won').length / quotes.filter(q => ['won','lost'].includes(q.status)).length * 100) || 0

    container.innerHTML = `
      <div class="page-content animate-slide fx-page">
        <section class="fx-hero fx-compact">
        <div class="page-header">
          <div>
            <div class="page-title">📄 ใบเสนอราคาองค์กร</div>
            <div class="page-subtitle">ซื้อหลายคันในนามบริษัท</div>
          </div>
          <div class="page-actions">
            <button class="btn btn-primary" id="create-quote-btn">+ สร้างใบ</button>
          </div>
        </div>
        </section>

        <div class="kpi-grid" style="grid-template-columns:repeat(4,1fr);margin-bottom:16px">
          ${kpi('📄 ทั้งหมด', quotes.length, 'primary')}
          ${kpi('💰 มูลค่ารวม', formatCurrency(totalValue), 'primary')}
          ${kpi('✅ ได้งานรวม', formatCurrency(wonValue), 'success')}
          ${kpi('🎯 อัตราได้งาน', quotes.some(q => ['won', 'lost'].includes(q.status)) ? wonRate + '%' : '—', wonRate >= 50 ? 'success' : 'warning')}
        </div>

        <div style="display:flex;gap:4px;margin-bottom:12px;flex-wrap:wrap">
          <button class="btn btn-xs ${statusFilter==='all'?'btn-primary':'btn-secondary'} sf-btn" data-s="all">ทั้งหมด</button>
          ${Object.entries(QUOTE_STATUS).map(([k,v]) => `<button class="btn btn-xs ${statusFilter===k?'btn-'+v.color:'btn-secondary'} sf-btn" data-s="${k}">${v.label}</button>`).join('')}
        </div>

        <div class="card" style="overflow-x:auto">
          <table style="width:100%;border-collapse:collapse">
            <thead>
              <tr style="border-bottom:1px solid var(--border);font-size:0.75rem;color:var(--text-muted)">
                <th style="padding:10px 14px;text-align:left">บริษัท</th>
                <th style="padding:10px 10px;text-align:center">รุ่น/จำนวน</th>
                <th style="padding:10px 10px;text-align:right">ส่วนลด</th>
                <th style="padding:10px 10px;text-align:right">มูลค่ารวม</th>
                <th style="padding:10px 14px;text-align:center">สถานะ</th>
                <th style="padding:10px 14px;text-align:center">หมดอายุ</th>
                <th style="padding:10px 14px;text-align:center">จัดการ</th>
              </tr>
            </thead>
            <tbody>
              ${list.map(q => {
                const st = QUOTE_STATUS[q.status]
                const total = calcTotal(q)
                const expired = !['won', 'lost'].includes(q.status) && !!q.validUntil && q.validUntil < todayBangkok()
                return `<tr style="border-bottom:1px solid var(--border)">
                  <td style="padding:10px 14px">
                    <div style="font-weight:600;font-size:0.85rem">${escHtml(q.company)}</div>
                    <div style="font-size:0.7rem;color:var(--text-muted)">${escHtml(q.quoteNo || q.id)} · ${escHtml(q.contact)}</div>
                  </td>
                  <td style="padding:10px 10px;text-align:center;font-size:0.8rem">🚗 ${escHtml(q.model)}<br><span style="font-size:0.72rem">${q.qty} คัน</span></td>
                  <td style="padding:10px 10px;text-align:right;font-size:0.82rem;color:var(--danger)">${q.discount > 0 ? '-' + q.discount + '%' : '-'}</td>
                  <td style="padding:10px 10px;text-align:right;font-weight:700;font-size:0.85rem;color:var(--success)">${formatCurrency(total)}</td>
                  <td style="padding:10px 14px;text-align:center"><span class="badge badge-${st?.color ?? 'secondary'}" style="font-size:0.62rem">${st?.label ?? '-'}</span></td>
                  <td style="padding:10px 14px;text-align:center;font-size:0.75rem;color:${expired?'var(--danger)':'var(--text-muted)'}">${formatDate(q.validUntil)}${expired?' ⚠️':''}</td>
                  <td style="padding:10px 14px;text-align:center">
                    <div style="display:flex;gap:4px;justify-content:center">
                      <button class="btn btn-xs btn-secondary view-btn" data-id="${q.id}">ดู</button>
                      ${q.status === 'draft' ? `<button class="btn btn-xs btn-primary send-btn" data-id="${q.id}" title="บันทึกสถานะในระบบเท่านั้น ไม่ได้ส่งอีเมล/เอกสารจริง">บันทึกส่ง</button>` : ''}
                      ${q.status === 'sent' || q.status === 'reviewed' ? `<button class="btn btn-xs btn-success won-btn" data-id="${q.id}">ได้</button>` : ''}
                    </div>
                  </td>
                </tr>`
              }).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `

    container.querySelectorAll('.sf-btn').forEach(b => b.addEventListener('click', () => { statusFilter = b.dataset.s; renderPage() }))
    document.getElementById('create-quote-btn')?.addEventListener('click', () => openCreateForm())
    container.querySelectorAll('.view-btn').forEach(b => b.addEventListener('click', () => {
      const q = quotes.find(x => x.id === b.dataset.id); if (q) openDetail(q)
    }))
    for (const [cls, st] of [['send', 'sent'], ['won', 'won']]) container.querySelectorAll(`.${cls}-btn`).forEach(b => b.addEventListener('click', () => { const q = quotes.find(x => x.id === b.dataset.id); if (q) setStatus(q, st) }))
  }

  function openDetail(q) {
    const st = QUOTE_STATUS[q.status]
    const total = calcTotal(q)
    openModal({
      title: `📄 ${escHtml(q.quoteNo || q.id)} — ${escHtml(q.company)}`,
      size: 'sm',
      body: `
        <span class="badge badge-${st?.color ?? 'secondary'}" style="margin-bottom:12px">${st?.label ?? '-'}</span>
        ${row('ผู้ติดต่อ', escHtml(q.contact))}
        ${row('รุ่นรถ', '🚗 ' + escHtml(q.model))}
        ${row('จำนวน', q.qty + ' คัน')}
        ${row('ราคาต่อคัน', formatCurrency(q.unitPrice))}
        ${row('ส่วนลด', q.discount + '%')}
        ${row('มูลค่ารวม', `<strong style="color:var(--success)">${formatCurrency(total)}</strong>`)}
        ${row('ยืนราคาถึง', formatDate(q.validUntil))}
        ${q.phone ? row('โทร', callLink(q.phone)) : ''}
        ${q.note ? `<div style="font-size:0.8rem;margin-top:8px;color:var(--text-muted)">📝 ${escHtml(q.note)}</div>` : ''}
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:8px;margin-top:14px">
          <button class="btn btn-primary btn-sm" data-cq="print">🖨 พิมพ์ / PDF</button>
          <button class="btn btn-secondary btn-sm" data-cq="copy">📋 ข้อความส่งลูกค้า</button>
          ${['won', 'lost'].includes(q.status) ? '' : `<button class="btn btn-secondary btn-sm" data-cq="edit">✏️ แก้ใบนี้</button>
          ${q.status === 'draft' ? '<button class="btn btn-secondary btn-sm" data-cq="sent">✅ ส่งให้ลูกค้าแล้ว</button>' : ''}
          <button class="btn btn-secondary btn-sm" data-cq="won">🎉 ได้งาน</button>
          <button class="btn btn-secondary btn-sm" data-cq="lost">❌ ไม่ได้งาน</button>`}
        </div>
      `
    })
    const box = [...document.querySelectorAll('.modal-overlay')].pop()
    box?.querySelectorAll('[data-cq]').forEach(b => b.addEventListener('click', async () => {
      const a = b.dataset.cq
      if (a === 'print') return printCorpQuote(q)
      if (a === 'copy') return copyText(corpQuoteText(q), '📋 คัดลอกแล้ว — วางส่งลูกค้าพร้อมไฟล์ PDF')
      box.querySelector('.modal-close-btn')?.click()
      if (a === 'edit') return setTimeout(() => openCreateForm(null, q), 60)
      setStatus(q, a)
    }))
  }

  // pre = เติมจากดีลฟลีต/เอกสารขอราคา · edit = แก้ใบเดิมที่ยังไม่ปิด
  function openCreateForm(pre = null, edit = null) {
    const q = edit || pre || {}
    openModal({
      title: edit ? '✏️ แก้ใบเสนอราคา' : '+ สร้างใบเสนอราคาองค์กร',
      size: 'md',
      confirmText: edit ? '💾 บันทึก' : '💾 บันทึก + เปิดใบ',
      body: `
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,190px),1fr));gap:12px">
          <div class="input-group"><label class="input-label">บริษัท *</label><input class="input" id="cq-company" value="${esc(q.company || '')}"></div>
          <div class="input-group"><label class="input-label">ผู้ติดต่อ *</label><input class="input" id="cq-contact" value="${esc(q.contact || '')}"></div>
          <div class="input-group"><label class="input-label">เบอร์โทร</label><input class="input" id="cq-phone" inputmode="tel" value="${esc(q.phone || '')}"></div>
          <div class="input-group"><label class="input-label">รุ่นรถ</label><select class="input" id="cq-model">${modelOptionsHtml(q.model || '')}</select></div>
          <div class="input-group"><label class="input-label">จำนวน (คัน)</label><input type="number" class="input" id="cq-qty" value="${Number(q.qty) || 1}" min="1"></div>
          <div class="input-group"><label class="input-label">ราคาต่อคัน (บาท รวม VAT)</label><input type="number" class="input" id="cq-price" value="${Number(q.unitPrice) || ''}" placeholder="ราคาเริ่มต้นของรุ่น"></div>
          <div class="input-group"><label class="input-label">ส่วนลด (%)</label><input type="number" class="input" id="cq-disc" value="${Number(q.discount) || 0}" min="0" max="30" step="0.1"></div>
          <div class="input-group"><label class="input-label">ยืนราคาถึง</label><input type="date" class="input" id="cq-valid" value="${esc(q.validUntil || addDays(30))}"></div>
          <div class="input-group"><label class="input-label">กำหนดส่งมอบ</label><input type="date" class="input" id="cq-delivery" value="${esc(q.delivery || '')}"></div>
        </div>
        <div class="input-group" style="margin-top:12px"><label class="input-label">เงื่อนไข / ของแถม (พิมพ์ลงในใบ)</label><textarea class="input" id="cq-note" rows="2">${esc(q.note || '')}</textarea></div>
        <div id="cq-total" style="margin-top:10px;font-weight:700;color:var(--success)"></div>
      `,
      async onConfirm() {
        const d = readForm()
        if (!d.company || !d.contact) { showToast('❗ กรุณาใส่บริษัทและผู้ติดต่อ', 'error'); return false }
        if (!d.unitPrice) { showToast('❗ รุ่นนี้ยังไม่มีราคาในระบบ — ใส่ราคาต่อคันก่อน', 'error'); return false }
        try {
          let id = edit?.id
          if (edit) await updateDocData('corporate_quotes', id, d)
          else id = await createDoc('corporate_quotes', { ...d, quoteNo: `CQ-${todayBangkok().replace(/-/g, '').slice(2)}-${String(Date.now()).slice(-4)}`, dealId: pre?.dealId || '', status: 'draft', createDate: new Date().toISOString() })
          showToast('✅ บันทึกใบเสนอราคาแล้ว', 'success')
          await loadData()
          const saved = quotes.find(x => x.id === id)
          if (saved && !edit) setTimeout(() => openDetail(saved), 60)
        } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error'); return false }
      }
    })
    const show = () => { const el = document.getElementById('cq-total'); if (el) el.textContent = `รวมทั้งสิ้น ${formatCurrency(corpTotal(readForm()).net)}` }
    document.getElementById('cq-model')?.addEventListener('change', () => { const p = modelStartPrice(val('cq-model')); if (p) document.getElementById('cq-price').value = p; show() })
    ;['cq-qty', 'cq-price', 'cq-disc'].forEach(i => document.getElementById(i)?.addEventListener('input', show))
    show()
  }
  const val = id => document.getElementById(id)?.value?.trim() || ''
  const readForm = () => ({
    company: val('cq-company'), contact: val('cq-contact'), phone: val('cq-phone'), model: val('cq-model'), qty: Math.max(1, +val('cq-qty') || 1),
    unitPrice: +val('cq-price') || modelStartPrice(val('cq-model')), discount: Math.min(100, Math.max(0, +val('cq-disc') || 0)),
    validUntil: val('cq-valid') || addDays(30), delivery: val('cq-delivery'), note: val('cq-note'),
  })
  // เปลี่ยนสถานะใบ → ดีลฟลีตที่ออกใบนี้เปลี่ยนตาม + ส่งแล้วลงงานโทรตาม 3 วัน (จบดีลแล้วปิดงานให้)
  async function setStatus(q, status) {
    try {
      const patch = { status }
      if (status === 'sent') {
        const due = [addDays(3), q.validUntil].filter(Boolean).sort()[0]
        try { patch.followTaskId = await createDoc('tasks', { title: `📌 โทรตามใบเสนอราคา ${q.company} (${q.model} ${q.qty} คัน)`, desc: [q.contact, q.phone, `รวม ${formatCurrency(calcTotal(q))}`, q.validUntil && `ยืนราคาถึง ${formatDate(q.validUntil)}`].filter(Boolean).join(' · '), priority: 'high', status: 'todo', dueDate: due < todayBangkok() ? todayBangkok() : due, assignedTo: myName('') || '', department: '', originDept: '', createdAt: new Date().toISOString(), companyId: myEffectiveCompanyId() || null }) } catch { /* ใบยังบันทึกได้ */ }
      } else if (q.followTaskId) { try { await updateDocData('tasks', q.followTaskId, { status: 'done' }) } catch { /* ปิดเองได้ */ } }
      await updateDocData('corporate_quotes', q.id, patch)
      if (q.dealId) { try { await updateDocData('fleet_deals', q.dealId, { status: { sent: 'proposal', won: 'won', lost: 'lost' }[status] }) } catch { /* ใบเสนอราคาบันทึกแล้ว */ } }
      showToast({ sent: `✅ บันทึกว่าส่งแล้ว${patch.followTaskId ? ' · ลงปฏิทินให้โทรตามแล้ว' : ''}`, won: `🎉 ได้งาน ${q.company}! ${formatCurrency(calcTotal(q))}`, lost: 'บันทึกว่าไม่ได้งานแล้ว' }[status], 'success')
      await loadData()
    } catch { showToast('บันทึกไม่สำเร็จ', 'error') }
  }

  await loadData()
  if (new URLSearchParams(location.search).get('new') === '1' && container.__routerGen === myGen) {
    let pre = null
    try { pre = JSON.parse(sessionStorage.getItem(CORP_PREFILL_KEY) || 'null'); sessionStorage.removeItem(CORP_PREFILL_KEY) } catch { /* ฟอร์มเปล่า */ }
    history.replaceState(history.state, '', '/b2b/quotes')
    openCreateForm(pre)
  }
}

function row(l, v) { return `<div style="display:flex;justify-content:space-between;padding:6px 0;border-bottom:1px solid var(--border);font-size:0.83rem"><span style="color:var(--text-muted)">${l}</span><span>${v}</span></div>` }
