/**
 * (v1.0.3408) ฟรีแลนซ์ / ตัวแทนหาลูกค้า — คนนอกที่ช่วยหาลูกค้า ได้ค่าตอบแทนต่อคันที่ส่งมอบ
 * Route: /crm/freelance
 * เก็บใน referrers (kind: 'freelance') ลิงก์ ?ref=รหัส ของฟอร์มรับลีดใช้ได้ทันที · ลีดเข้าระบบพร้อมรหัส นับให้เอง
 */
import { formatCurrency, todayBangkok, monthBangkok, dmy } from '../../utils/format.js'
import { openModal, confirmDialog } from '../../utils/modal.js'
import { showToast, getState } from '../../core/store.js'
import { listLive, listDocs, createDoc, updateDocData } from '../../core/db.js'
import { companyScopeFilters, myEffectiveCompanyId } from '../../core/companyScope.js'
import { escHtml } from '../../utils/escape.js'
import { kpi } from '../../utils/kpiCard.js'
import { referralUrl } from '../../utils/publicLinks.js'
import { qrSvg, qrDownloadLink } from '../../utils/qr.js'
import { callLink } from '../../utils/callLink.js'
import { openRecord } from '../../utils/recordForm.js'
import { navigate } from '../../core/router.js'
import { newShareToken } from '../../utils/quoteShare.js'
import { FREELANCE, isFreelancer, agentInviteText, isPendingJoin, openClaims, joinUrl, joinInviteText, joinWelcomeText, newFreelanceCode, freelanceBoard, leadsOf, LEAD_STEP, findCustomersFor, maskAccount, freelanceShareText, payHistoryOf, payError, whtSplit, withBookings, freelancePromoText } from '../../utils/freelance.js'
import { normalizeProgram } from '../../utils/salesPrograms.js'
import { nextDocNo } from '../../utils/nextDocNo.js'
import { printWithholdingTaxCert } from '../../utils/taxDocs.js'

const PAY_ROLES = ['finance', 'manager', 'owner', 'admin']
const STATUS = { active: 'ทำงานอยู่', paused: 'พักไว้ (ลูกค้าใหม่จากลิงก์ไม่นับค่าตอบแทน)' }

const FL_FORM = {
  icon: '🧑‍💼', addText: 'เพิ่มฟรีแลนซ์', editText: 'แก้ข้อมูลฟรีแลนซ์', col: 'referrers', nameOf: r => r.name,
  fields: [
    { key: 'name', label: 'ชื่อ-นามสกุล', required: true },
    { key: 'phone', label: 'เบอร์โทร', type: 'tel' },
    { key: 'lineId', label: 'LINE ID' },
    { key: 'area', label: 'พื้นที่/กลุ่มลูกค้า', suggest: ['บางบัวทอง', 'นนทบุรี', 'ปทุมธานี', 'กลุ่มโรงงาน', 'ออนไลน์'] },
    { key: 'rate', label: 'ค่าตอบแทนต่อคันที่ส่งมอบ (บาท)', type: 'number' },
    { key: 'status', label: 'สถานะ', type: 'select', options: STATUS, required: true },
    { key: 'bankName', label: 'ธนาคาร', suggest: ['กสิกรไทย', 'ไทยพาณิชย์', 'กรุงเทพ', 'กรุงไทย', 'กรุงศรี', 'ttb', 'ออมสิน', 'พร้อมเพย์'] },
    { key: 'bankAccount', label: 'เลขบัญชี / พร้อมเพย์' },
    { key: 'taxId', label: 'เลขบัตรประชาชน (ไว้ออกใบหัก ณ ที่จ่าย)' },
    { key: 'address', label: 'ที่อยู่ (ไว้ออกใบหัก ณ ที่จ่าย)', type: 'textarea' },
    { key: 'note', label: 'หมายเหตุ', type: 'textarea' },
  ],
  defaults: () => ({ status: 'active' }),
  keep: r => (Number(r.commission) || 0) > (Number(r.paid) || 0) ? 'ยังมีค่าตอบแทนค้างจ่าย จึงลบไม่ได้' : '',
}

export default async function FreelancePage(container) {
  const myGen = container.__routerGen
  const me = getState('user') || {}
  const canPay = PAY_ROLES.includes(getState('role') || me.role || 'staff')
  const month = monthBangkok()
  let all = [], customers = [], claims = [], custOk = true, loading = true, q = ''

  async function loadData() {
    loading = true
    try { all = (await listLive('referrers', companyScopeFilters(), 'createdAt', 'desc', 500)).filter(f => isFreelancer(f) && f.status !== 'rejected') } catch { all = [] }
    // ลูกค้าที่ติดรหัสของฟรีแลนซ์ (อ่านทีละ 30 รหัส ตามข้อจำกัดของฐานข้อมูล)
    custOk = true; customers = []
    const codes = [...new Set(all.map(f => String(f.code || '').toUpperCase()).filter(Boolean))]
    try {
      for (let i = 0; i < codes.length; i += 30) customers.push(...await listLive('customers', [...companyScopeFilters(), ['referralCode', 'in', codes.slice(i, i + 30)]], 'createdAt', 'desc', 2000))
    } catch { custOk = false; customers = [] }
    // (v1.0.3423) ใบจองจริงยืนยันว่าจอง/ส่งมอบแล้ว (ใบจองจาก Sheet มักไม่ได้ผูกแฟ้มลูกค้า)
    if (customers.length) { try { customers = withBookings(customers, await listLive('bookings', companyScopeFilters(), 'createdAt', 'desc', 3000)) } catch { /* ใช้ขั้นในแฟ้มลูกค้า */ } }
    claims = []
    try {
      for (let i = 0; i < codes.length; i += 30) claims.push(...await listLive('customers', [...companyScopeFilters(), ['referralClaimCode', 'in', codes.slice(i, i + 30)]], 'createdAt', 'desc', 200))
      claims = openClaims(claims)
    } catch { claims = [] }
    loading = false
    if (container.__routerGen === myGen) render()
  }

  const reload = () => loadData()
  const fmt = v => formatCurrency(Math.round(v || 0))

  function render() {
    if (loading) { container.innerHTML = '<div class="page-content"><div class="empty-state"><div class="empty-icon">⏳</div><div class="empty-title">กำลังโหลด...</div></div></div>'; return }
    const board = freelanceBoard(all, customers, month)
    const pending = all.filter(isPendingJoin)
    const s = q.trim().toLowerCase()
    const rows = board.rows.filter(({ fl }) => !s || `${fl.name || ''} ${fl.phone || ''} ${fl.code || ''} ${fl.area || ''}`.toLowerCase().includes(s))
    container.innerHTML = `
      <div class="page-content animate-slide fx-page">
        <section class="fx-hero fx-compact"><div class="page-header">
          <div><div class="page-title">🧑‍💼 ฟรีแลนซ์ / ตัวแทนหาลูกค้า</div>
            <div class="page-subtitle">คนนอกช่วยหาลูกค้า ได้ลิงก์และ QR ของตัวเอง ลูกค้าที่ฝากชื่อผ่านลิงก์เข้าระบบพร้อมชื่อฟรีแลนซ์ นับยอดและค่าตอบแทนให้เอง</div></div>
          <div class="page-actions">
            <button class="btn btn-secondary" id="fl-promo" title="คัดลอกโปรที่บอกลูกค้าได้ ส่งกลุ่ม LINE ฟรีแลนซ์">📣 โปรส่งฟรีแลนซ์</button>
            <button class="btn btn-secondary" id="fl-join" title="ส่งให้คนที่อยากเป็นฟรีแลนซ์ กรอกสมัครเอง ร้านอนุมัติก่อนใช้งาน">📝 ลิงก์รับสมัคร</button>
            <button class="btn btn-secondary" id="fl-link">🔗 ผูกลูกค้าที่พามาเอง</button>
            <button class="btn btn-primary" id="fl-add">+ เพิ่มฟรีแลนซ์</button>
          </div>
        </div></section>
        <div class="kpi-grid" style="margin-bottom:14px">
          ${kpi('🧑‍💼 ทำงานอยู่', board.active + ' คน', 'primary')}
          ${kpi('🧲 ลูกค้าเข้าเดือนนี้', board.leadsMonth + ' คน', 'info')}
          ${kpi('🚗 ส่งมอบเดือนนี้', board.soldMonth + ' คัน', 'success')}
          ${kpi('💸 ค้างจ่าย', fmt(board.owed), board.owed > 0 ? 'danger' : 'secondary')}
        </div>
        ${!custOk ? '<div class="alert alert-warning" style="margin-bottom:12px">อ่านข้อมูลลูกค้าไม่ได้ในสิทธิ์นี้ ตัวเลขลูกค้า/ยอดขายจึงยังไม่แสดง</div>' : ''}
        ${board.noRate ? `<div class="alert alert-warning" style="margin-bottom:12px">⚠️ ${board.noRate} คนขายได้แล้วแต่ยังไม่ได้ตั้งค่าตอบแทนต่อคัน ระบบจึงยังไม่คิดเงินให้ กด ✏️ แก้ไข แล้วใส่ "ค่าตอบแทนต่อคัน"</div>` : ''}
        ${pending.length ? `<div class="card" style="padding:12px;margin-bottom:14px;border:1.5px solid var(--warning)">
          <div style="font-weight:800;margin-bottom:8px">📝 สมัครเข้ามาเอง รออนุมัติ ${pending.length} คน</div>
          <div style="display:flex;flex-direction:column;gap:8px">${pending.map(f => `<div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;align-items:center;border-top:1px solid var(--border);padding-top:8px">
            <div style="min-width:0;flex:1 1 200px;font-size:0.78rem"><b style="font-size:0.88rem">${escHtml(f.name || '-')}</b> ${f.phone ? callLink(f.phone, '', { icon: '' }) : ''}${f.lineId ? ' · LINE ' + escHtml(f.lineId) : ''}${f.area ? ' · ' + escHtml(f.area) : ''}
              <div style="color:var(--text-muted);overflow-wrap:anywhere">${escHtml(f.note || '')}${f.joinedAt ? ' · สมัคร ' + dmy(f.joinedAt) : ''}</div></div>
            ${canPay ? `<div style="display:flex;gap:6px"><button class="btn btn-xs btn-primary" data-join="ok" data-id="${escHtml(f.id)}">✅ อนุมัติ</button><button class="btn btn-xs btn-ghost" data-join="no" data-id="${escHtml(f.id)}">✗ ไม่รับ</button></div>` : '<span style="font-size:0.72rem;color:var(--text-muted)">ผู้จัดการหรือการเงินเป็นคนอนุมัติ</span>'}
          </div>`).join('')}</div></div>` : ''}
        ${claims.length ? `<div class="card" style="padding:12px;margin-bottom:14px;border:1.5px solid var(--info,#2563eb)">
          <div style="font-weight:800">🤔 ฟรีแลนซ์ส่งชื่อลูกค้าที่มีในระบบอยู่แล้ว ${claims.length} คน</div>
          <div style="font-size:0.72rem;color:var(--text-muted);margin-bottom:8px">ระบบไม่นับให้เอง ดูว่าใครดูแลอยู่และขั้นไหนแล้ว แล้วเลือกว่าจะนับให้ฟรีแลนซ์หรือไม่</div>
          <div style="display:flex;flex-direction:column;gap:8px">${claims.map(c => { const stp = LEAD_STEP(c); return `<div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;align-items:center;border-top:1px solid var(--border);padding-top:8px">
            <div style="min-width:0;flex:1 1 200px;font-size:0.78rem"><b style="font-size:0.88rem">${escHtml(`${c.firstName || ''} ${c.lastName || ''}`.trim() || '-')}</b> <span class="badge badge-${stp.tone}">${stp.label}</span>
              <div style="color:var(--text-muted);overflow-wrap:anywhere">ส่งโดย 🧑‍💼 ${escHtml(c.referralClaimName || c.referralClaimCode)} · ${dmy(c.referralClaimAt) || '-'} · อยู่ในระบบตั้งแต่ ${dmy(c.createdAt) || '-'}${c.assignedTo ? ' · เซลส์ ' + escHtml(c.assignedTo) : ''}${c.referralCode ? ' · มีรหัส ' + escHtml(c.referralCode) + ' อยู่แล้ว' : ''}</div></div>
            ${canPay ? `<div style="display:flex;gap:6px"><button class="btn btn-xs btn-primary" data-claim="ok" data-id="${escHtml(c.id)}">🔗 นับให้</button><button class="btn btn-xs btn-ghost" data-claim="no" data-id="${escHtml(c.id)}">ไม่นับ</button></div>` : ''}
          </div>` }).join('')}</div></div>` : ''}
        <div style="display:flex;gap:8px;margin-bottom:12px;flex-wrap:wrap">
          <input class="input" id="fl-q" placeholder="🔍 ค้นชื่อ เบอร์ รหัส พื้นที่" value="${escHtml(q)}" style="flex:1;min-width:200px">
        </div>
        ${rows.length ? `<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(min(320px,100%),1fr));gap:12px">${rows.map(card).join('')}</div>`
          : `<div class="empty-state"><div class="empty-icon">🧑‍💼</div><div class="empty-title">${all.length ? 'ไม่พบตามที่ค้น' : 'ยังไม่มีฟรีแลนซ์'}</div><div class="empty-desc">กด "+ เพิ่มฟรีแลนซ์" ระบบจะสร้างรหัส ลิงก์ และ QR ให้ส่งต่อได้ทันที</div></div>`}
      </div>`
    container.querySelector('#fl-add')?.addEventListener('click', () => openRecord({
      ...FL_FORM,
      toSave: row => {
        const code = newFreelanceCode(Math.random, all.map(f => f.code))
        return { ...row, kind: FREELANCE, code, portalToken: newShareToken(), qrUrl: referralUrl(code), leads: 0, sales: 0, commission: 0, paid: 0, createdAt: todayBangkok(), companyId: myEffectiveCompanyId() }
      },
      after: (_r, d) => showToast(`✅ เพิ่ม ${d.name} แล้ว · รหัส ${d.code} ส่งลิงก์ให้ได้เลย`, 'success'),
    }, null, { rows: all, reload }))
    container.querySelector('#fl-link')?.addEventListener('click', () => linkCustomer())
    container.querySelector('#fl-promo')?.addEventListener('click', async () => {
      try {
        const progs = (await listLive('sales_programs', [], 'dateFrom', 'desc', 1000)).filter(p => p && !p.deleted).map(p => ({ ...normalizeProgram(p), id: p.id }))
        const { customerPromoText } = await import('../../utils/docReader.js')
        const t = freelancePromoText(customerPromoText(progs, { today: todayBangkok() }))
        t ? copy(t, 'ข้อความโปร') : showToast('ยังไม่มีโปรที่บอกลูกค้าได้ (แบรนด์/โชว์รูม/ไฟแนนซ์) ที่ยังไม่หมดเขต', 'warning')
      } catch { showToast('อ่านแคมเปญไม่ได้', 'error') }
    })
    container.querySelector('#fl-join')?.addEventListener('click', () => copy(joinInviteText('', joinUrl(myEffectiveCompanyId())), 'ข้อความรับสมัครพร้อมลิงก์'))
    container.querySelectorAll('[data-claim]').forEach(b => b.addEventListener('click', async () => {
      const c = claims.find(x => x.id === b.dataset.id)
      if (!c) return
      b.disabled = true
      const fl = all.find(f => String(f.code || '').toUpperCase() === String(c.referralClaimCode).toUpperCase())
      const patch = b.dataset.claim === 'ok' ? { referralCode: c.referralClaimCode, referredByName: fl?.name || c.referralClaimName || '', referredByFreelance: true, referralClaimCode: '', referralClaimDecision: 'counted' } : { referralClaimCode: '', referralClaimDecision: 'not-counted' }
      try { await updateDocData('customers', c.id, patch); showToast(b.dataset.claim === 'ok' ? `🔗 นับ ${c.firstName || 'ลูกค้า'} ให้ ${fl?.name || c.referralClaimName || ''} แล้ว` : 'บันทึกว่าไม่นับแล้ว', 'success'); await reload() } catch { b.disabled = false; showToast('บันทึกไม่สำเร็จ', 'error') }
    }))
    container.querySelectorAll('[data-join]').forEach(b => b.addEventListener('click', () => {
      const f = pending.find(x => x.id === b.dataset.id)
      if (f) b.dataset.join === 'ok' ? approve(f) : reject(f)
    }))
    const qi = container.querySelector('#fl-q')
    qi?.addEventListener('input', () => { q = qi.value; const pos = qi.selectionStart; render(); const n = container.querySelector('#fl-q'); n?.focus(); try { n?.setSelectionRange(pos, pos) } catch {} })
    container.querySelectorAll('[data-act]').forEach(b => b.addEventListener('click', e => {
      e.stopPropagation()
      const r = board.rows.find(x => x.fl.id === b.dataset.id)
      if (!r) return
      const act = b.dataset.act
      if (act === 'copy') copy(referralUrl(r.fl.code), 'ลิงก์')
      else if (act === 'msg') copy(freelanceShareText(r.fl, referralUrl(r.fl.code)), 'ข้อความชวน')
      else if (act === 'qr') showQr(r.fl)
      else if (act === 'leads') showLeads(r.fl)
      else if (act === 'pay') pay(r)
      else if (act === 'edit') openRecord(FL_FORM, r.fl, { rows: all, reload })
      else if (act === 'hist') showHistory(r.fl)
      else if (act === 'portal') portal(r.fl)
    }))
  }

  function card({ fl, st }) {
    const paused = fl.status === 'paused'
    return `<div class="card" style="padding:14px;${paused ? 'opacity:.7' : ''}">
      <div style="display:flex;justify-content:space-between;gap:8px;align-items:flex-start">
        <div style="min-width:0"><div style="font-weight:800;font-size:0.92rem;overflow-wrap:anywhere">${escHtml(fl.name || '-')}${paused ? ' <span class="badge badge-secondary">พักไว้</span>' : ''}</div>
          <div style="font-size:0.72rem;color:var(--text-muted);overflow-wrap:anywhere">${fl.phone ? callLink(fl.phone, '', { icon: '' }) + ' · ' : ''}รหัส <code>${escHtml(fl.code || '-')}</code>${fl.area ? ' · ' + escHtml(fl.area) : ''}</div></div>
        <div style="text-align:right;flex-shrink:0"><div style="font-weight:800;color:var(--primary)">${st.rate ? fmt(st.rate) + '/คัน' : '<span style="color:var(--warning)">ยังไม่ตั้งอัตรา</span>'}</div>
          ${st.owed > 0 ? `<div style="font-size:0.7rem;color:var(--danger)">ค้าง ${fmt(st.owed)}</div>` : st.earned ? '<div style="font-size:0.7rem;color:var(--success)">✅ จ่ายครบ</div>' : ''}</div>
      </div>
      ${custOk ? `<div style="display:grid;grid-template-columns:repeat(4,1fr);gap:6px;margin:10px 0;text-align:center;font-size:0.7rem">
        ${[['🧲 ลูกค้า', st.leads], ['⏳ กำลังคุย', st.open], ['📝 จอง', st.booked], ['🚗 ส่งมอบ', st.sold]].map(([k, v]) => `<div style="background:var(--surface-2,rgba(127,127,127,.08));border-radius:8px;padding:6px 2px"><div style="font-weight:800;font-size:0.95rem">${v}</div><div style="color:var(--text-muted)">${k}</div></div>`).join('')}
      </div>
      <div style="font-size:0.7rem;color:var(--text-muted);margin-bottom:8px">เดือนนี้: ลูกค้าเข้า ${st.leadsMonth} · ส่งมอบ ${st.soldMonth} คัน${st.leads ? ` · ปิดได้ ${st.closeRate}%` : ''}${st.earned ? ` · ได้แล้วรวม ${fmt(st.earned)}` : ''}</div>` : ''}
      <div style="display:flex;gap:6px;flex-wrap:wrap">
        <button class="btn btn-xs btn-secondary" data-act="copy" data-id="${escHtml(fl.id)}">📋 ลิงก์</button>
        <button class="btn btn-xs btn-secondary" data-act="msg" data-id="${escHtml(fl.id)}">💬 ข้อความชวน</button>
        <button class="btn btn-xs btn-secondary" data-act="qr" data-id="${escHtml(fl.id)}">🔳 QR</button>
        <button class="btn btn-xs btn-secondary" data-act="portal" data-id="${escHtml(fl.id)}" title="ส่งให้ฟรีแลนซ์ไว้ดูผลงานตัวเอง">📱 ลิงก์ดูผลงาน</button>
        ${custOk ? `<button class="btn btn-xs btn-secondary" data-act="leads" data-id="${escHtml(fl.id)}">👥 ลูกค้า ${st.leads}</button>` : ''}
        ${payHistoryOf(fl).length ? `<button class="btn btn-xs btn-secondary" data-act="hist" data-id="${escHtml(fl.id)}">🧾 ประวัติจ่าย</button>` : ''}
        ${canPay && st.owed > 0 ? `<button class="btn btn-xs btn-primary" data-act="pay" data-id="${escHtml(fl.id)}">💸 จ่าย ${fmt(st.owed)}</button>` : ''}
        ${canPay ? `<button class="btn btn-xs btn-ghost" data-act="edit" data-id="${escHtml(fl.id)}">✏️ แก้ไข</button>` : ''}
      </div>
    </div>`
  }

  function copy(text, what) {
    navigator.clipboard?.writeText(text).then(() => showToast(`📋 คัดลอก${what}แล้ว`, 'success')).catch(() => showToast(text, 'info'))
  }

  function showQr(fl) {
    const url = referralUrl(fl.code)
    openModal({ title: `🔳 QR ของ ${escHtml(fl.name || '')}`, size: 'sm', body: `<div style="text-align:center">
      <div style="font-size:1.5rem;font-weight:900;letter-spacing:.08em;color:var(--primary)">${escHtml(fl.code)}</div>
      <div style="display:flex;justify-content:center;margin:8px 0"><div style="width:min(220px,100%);background:#fff;border-radius:8px;line-height:0">${qrSvg(url, { size: '100%' })}</div></div>
      <div style="font-size:0.72rem;color:var(--primary);overflow-wrap:anywhere;margin-bottom:8px">${escHtml(url)}</div>
      <div style="font-size:0.72rem;color:var(--text-muted);margin-bottom:10px">ลูกค้าสแกนแล้วฝากชื่อ-เบอร์ ลีดเข้าระบบพร้อมชื่อ ${escHtml(fl.name || '')} ทันที (ฟอร์มรับลีดต้องเปิดอยู่)</div>
      ${qrDownloadLink(url, 'QR-ฟรีแลนซ์-' + fl.code)}</div>` })
  }

  function showLeads(fl) {
    const rows = leadsOf(fl, customers)
    const { el, close } = openModal({ title: `👥 ลูกค้าที่ ${escHtml(fl.name || '')} พามา`, size: 'md', body: rows.length ? `<div style="display:flex;flex-direction:column;gap:6px">${rows.map(c => {
      const stp = LEAD_STEP(c)
      return `<button class="card fl-cust" data-id="${escHtml(c.id)}" style="padding:10px;text-align:left;display:flex;justify-content:space-between;gap:8px;cursor:pointer;width:100%">
        <span style="min-width:0"><b>${escHtml(`${c.firstName || ''} ${c.lastName || ''}`.trim() || '-')}</b><br><span style="font-size:0.72rem;color:var(--text-muted)">${escHtml(c.interestedModel || '')}${c.assignedTo ? ' · เซลส์ ' + escHtml(c.assignedTo) : ' · ยังไม่มีเซลส์ดูแล'} · เข้า ${dmy(c.createdAt) || '-'}</span></span>
        <span class="badge badge-${stp.tone}" style="flex-shrink:0;align-self:center">${stp.label}</span></button>`
    }).join('')}</div>` : '<div class="empty-state"><div class="empty-title">ยังไม่มีลูกค้าจากคนนี้</div><div class="empty-desc">ส่งลิงก์/QR ให้เขา หรือกด "🔗 ผูกลูกค้าที่พามาเอง" ถ้าเขาพาลูกค้ามาที่โชว์รูม</div></div>' })
    el.querySelectorAll('.fl-cust').forEach(b => b.addEventListener('click', () => { close(); navigate('/crm/customers?id=' + encodeURIComponent(b.dataset.id)) }))
  }

  // (v1.0.3409) ลิงก์ให้ฟรีแลนซ์ดูผลงานตัวเอง — คนที่ยังไม่มีรหัส ผู้จัดการ/การเงินกดสร้างได้ (สิทธิ์แก้ referrers)
  async function portal(fl) {
    let token = fl.portalToken
    if (!token) {
      if (!canPay) return showToast('ยังไม่มีลิงก์ดูผลงาน ให้ผู้จัดการหรือการเงินกดสร้างครั้งแรก', 'warning')
      token = newShareToken()
      try { await updateDocData('referrers', fl.id, { portalToken: token }); fl.portalToken = token } catch { return showToast('สร้างลิงก์ไม่สำเร็จ', 'error') }
    }
    copy(agentInviteText(fl, token), 'ข้อความพร้อมลิงก์ดูผลงาน')
  }

  function showHistory(fl) {
    const h = payHistoryOf(fl)
    openModal({ title: `🧾 ประวัติจ่าย ${escHtml(fl.name || '')}`, size: 'sm', body: `<table class="table" style="width:100%;font-size:0.78rem"><thead><tr><th>วันที่</th><th style="text-align:right">ยอด</th><th>วิธี</th></tr></thead><tbody>
      ${h.map(p => `<tr><td>${dmy(p.at)}</td><td style="text-align:right">${fmt(p.amount)}</td><td>${escHtml(p.method || '')}${p.note ? ' · ' + escHtml(p.note) : ''}</td></tr>`).join('')}</tbody></table>` })
  }

  function pay({ fl, st }) {
    const { el, close } = openModal({
      title: `💸 จ่ายค่าตอบแทน ${escHtml(fl.name || '')}`, size: 'sm',
      body: `<div style="font-size:0.8rem;display:flex;flex-direction:column;gap:10px">
        <div>ส่งมอบแล้ว ${st.sold} คัน × ${fmt(st.rate)} = <b>${fmt(st.earned)}</b> · จ่ายแล้ว ${fmt(st.paid)} · <b style="color:var(--danger)">ค้าง ${fmt(st.owed)}</b></div>
        ${fl.bankAccount ? `<div>🏦 ${escHtml(fl.bankName || '')} ${escHtml(fl.bankAccount)}</div>` : '<div style="color:var(--warning)">ยังไม่มีเลขบัญชี ใส่ได้ที่ ✏️ แก้ไข</div>'}
        <label>ยอดที่จ่ายครั้งนี้ (บาท)<input class="input" id="fp-amt" type="number" inputmode="decimal" min="0" value="${st.owed}" style="width:100%;margin-top:4px"></label>
        <label>วิธีจ่าย<select class="input" id="fp-m" style="width:100%;margin-top:4px"><option>โอนธนาคาร</option><option>พร้อมเพย์</option><option>เงินสด</option></select></label>
        <label>หมายเหตุ<input class="input" id="fp-n" placeholder="เช่น เลขที่สลิป" style="width:100%;margin-top:4px"></label>
        <label style="display:flex;gap:8px;align-items:center"><input type="checkbox" id="fp-wht"> หักภาษี ณ ที่จ่าย และออกใบ 50 ทวิ</label>
        <div id="fp-whtbox" style="display:none;flex-direction:column;gap:6px">
          <label>อัตราหัก (%)<input class="input" id="fp-rate" type="number" inputmode="decimal" min="0" max="100" step="0.5" value="3" style="width:100%;margin-top:4px"></label>
          ${fl.taxId ? '' : '<div style="color:var(--warning)">ยังไม่มีเลขบัตรประชาชน ใส่ได้ที่ ✏️ แก้ไข (ใบ 50 ทวิ ต้องมีเลขนี้ตอนยื่น ภ.ง.ด.3)</div>'}
          <div id="fp-net" style="font-weight:700"></div></div></div>`,
      footer: '<button class="btn btn-secondary" id="fp-x">ยกเลิก</button><button class="btn btn-primary" id="fp-ok">💸 บันทึกว่าจ่ายแล้ว</button>',
    })
    el.querySelector('#fp-x').addEventListener('click', close)
    const whtOn = () => el.querySelector('#fp-wht').checked
    const showNet = () => {
      el.querySelector('#fp-whtbox').style.display = whtOn() ? 'flex' : 'none'
      const w = whtSplit(el.querySelector('#fp-amt').value, el.querySelector('#fp-rate').value)
      el.querySelector('#fp-net').textContent = `หักภาษี ${fmt(w.tax)} · โอนจริง ${fmt(w.net)}`
    }
    ;['#fp-wht', '#fp-amt', '#fp-rate'].forEach(k => el.querySelector(k).addEventListener('input', showNet))
    el.querySelector('#fp-wht').addEventListener('change', showNet)
    el.querySelector('#fp-ok').addEventListener('click', async e => {
      const amount = Number(el.querySelector('#fp-amt').value), bad = payError(amount, st.owed)
      if (bad) return showToast('❗ ' + bad, 'error')
      const w = whtSplit(amount, whtOn() ? el.querySelector('#fp-rate').value : 0)
      if (whtOn() && !w.tax) return showToast('❗ ใส่อัตราหักภาษี หรือเอาติ๊กหักภาษีออก', 'error')
      const btn = e.currentTarget
      btn.disabled = true
      const at = new Date().toISOString()
      const rec = { at, amount: w.gross, method: el.querySelector('#fp-m').value, note: el.querySelector('#fp-n').value.trim().slice(0, 100), by: me.displayName || me.email || '' }
      let cert = null
      try {
        // (v1.0.3419) ออกใบ 50 ทวิ ก่อน — ถ้าออกไม่ได้ ยังไม่บันทึกจ่าย (กันยอดไม่ตรงกับ ภ.ง.ด.3)
        if (w.tax) {
          const nos = (await listDocs('withholding_tax_certs', companyScopeFilters()).catch(() => [])).map(c => c.certNo)
          cert = { certNo: nextDocNo('WHT', nos, { pad: 4 }), payeeName: fl.name || '', payeeTaxId: fl.taxId || '', payeeAddress: fl.address || '',
            incomeType: 'fee', incomeTypeLabel: 'ค่าธรรมเนียม ค่านายหน้า (มาตรา 40(2))', paymentDate: todayBangkok(), amountPaid: w.gross, taxRate: w.rate, taxWithheld: w.tax,
            issuedBy: me.displayName || me.email || '', referrerId: fl.id, companyId: fl.companyId || myEffectiveCompanyId() }
          await createDoc('withholding_tax_certs', cert)
          Object.assign(rec, { wht: w.tax, net: w.net, certNo: cert.certNo })
        }
        await updateDocData('referrers', fl.id, { paid: st.paid + rec.amount, commission: st.earned, sales: st.sold, payHistory: [...payHistoryOf(fl), rec] })
        close(); showToast(`💸 บันทึกจ่าย ${fl.name} ${fmt(rec.amount)}${w.tax ? ` (โอนจริง ${fmt(w.net)})` : ''} แล้ว`, 'success')
        if (cert) {
          const m = openModal({ title: '🧾 ออกใบ 50 ทวิ แล้ว', size: 'sm', body: `<div style="font-size:0.85rem">เลขที่ ${escHtml(cert.certNo)} · ${escHtml(cert.payeeName)} · จ่าย ${fmt(cert.amountPaid)} หักภาษี ${fmt(cert.taxWithheld)}<br><span style="color:var(--text-muted)">อยู่ในหน้าหนังสือรับรองหัก ณ ที่จ่าย และนับใน ภ.ง.ด.3 เดือนนี้แล้ว</span></div>`, footer: '<button class="btn btn-primary" id="wc-print">🖨️ พิมพ์ใบ 50 ทวิ</button>' })
          m.el.querySelector('#wc-print').addEventListener('click', () => printWithholdingTaxCert(cert))
        }
        await reload()
      } catch { btn.disabled = false; showToast(cert && !rec.certNo ? 'ออกใบหัก ณ ที่จ่ายไม่สำเร็จ (ต้องเป็นการเงินหรือผู้จัดการ) ยังไม่ได้บันทึกจ่าย' : 'บันทึกไม่สำเร็จ (ต้องเป็นการเงินหรือผู้จัดการ)', 'error') }
    })
  }

  // (v1.0.3415) อนุมัติใบสมัคร — ตั้งค่าตอบแทน/บัญชีได้ในขั้นเดียว แล้วคัดลอกข้อความพร้อมลิงก์ส่งให้เขา
  function approve(f) {
    const { el, close } = openModal({
      title: `✅ อนุมัติ ${escHtml(f.name || '')}`, size: 'sm',
      body: `<div style="display:flex;flex-direction:column;gap:10px;font-size:0.8rem">
        <label>ค่าตอบแทนต่อคันที่ส่งมอบ (บาท)<input class="input" id="ap-rate" type="number" inputmode="numeric" min="0" placeholder="ยังไม่ตั้ง = ยังไม่คิดเงิน" style="width:100%;margin-top:4px"></label>
        <label>ธนาคาร<input class="input" id="ap-bank" style="width:100%;margin-top:4px"></label>
        <label>เลขบัญชี / พร้อมเพย์<input class="input" id="ap-acc" style="width:100%;margin-top:4px"></label>
        <div style="color:var(--text-muted)">กดแล้วจะได้รหัส ${escHtml(f.code || '')} ใช้งานทันที และคัดลอกข้อความพร้อมลิงก์ส่งให้เขาทาง LINE</div></div>`,
      footer: '<button class="btn btn-secondary" id="ap-x">ยกเลิก</button><button class="btn btn-primary" id="ap-ok">✅ อนุมัติ</button>',
    })
    el.querySelector('#ap-x').addEventListener('click', close)
    el.querySelector('#ap-ok').addEventListener('click', async e => {
      const rate = Math.max(0, Math.round(Number(el.querySelector('#ap-rate').value) || 0))
      const patch = { status: 'active', approvedAt: todayBangkok(), approvedBy: me.displayName || me.email || '', ...(rate ? { rate } : {}) }
      const bank = el.querySelector('#ap-bank').value.trim().slice(0, 40), acc = el.querySelector('#ap-acc').value.trim().slice(0, 40)
      if (bank) patch.bankName = bank
      if (acc) patch.bankAccount = acc
      if (!f.portalToken) patch.portalToken = newShareToken()
      e.currentTarget.disabled = true
      try {
        await updateDocData('referrers', f.id, patch)
        const fl = { ...f, ...patch }
        copy(joinWelcomeText({ ...fl, qrUrl: referralUrl(fl.code) }), 'ข้อความต้อนรับพร้อมลิงก์')
        close(); showToast(`✅ อนุมัติ ${f.name} แล้ว · รหัส ${f.code}`, 'success'); await reload()
      } catch { e.currentTarget.disabled = false; showToast('บันทึกไม่สำเร็จ (ต้องเป็นการเงินหรือผู้จัดการ)', 'error') }
    })
  }

  async function reject(f) {
    if (!await confirmDialog({ title: 'ไม่รับใบสมัคร?', message: `ไม่รับ ${escHtml(f.name || '')} ใบสมัครจะหายจากรายการ` })) return
    try { await updateDocData('referrers', f.id, { status: 'rejected', deleted: true }); showToast('ไม่รับใบสมัครแล้ว', 'success'); await reload() } catch { showToast('บันทึกไม่สำเร็จ (ต้องเป็นการเงินหรือผู้จัดการ)', 'error') }
  }

  function linkCustomer() {
    const live = all.filter(f => f.status !== 'paused' && f.status !== 'pending')
    if (!live.length) return showToast('เพิ่มฟรีแลนซ์ก่อน แล้วค่อยผูกลูกค้า', 'warning')
    let pool = null, pick = null
    const { el, close } = openModal({
      title: '🔗 ผูกลูกค้าที่ฟรีแลนซ์พามาเอง', size: 'sm',
      body: `<div style="display:flex;flex-direction:column;gap:10px;font-size:0.8rem">
        <div style="color:var(--text-muted)">ใช้เมื่อฟรีแลนซ์พาลูกค้ามาที่โชว์รูมหรือโทรบอกชื่อ โดยลูกค้าไม่ได้กรอกผ่านลิงก์</div>
        <label>ฟรีแลนซ์<select class="input" id="lk-f" style="width:100%;margin-top:4px">${live.map(f => `<option value="${escHtml(f.id)}">${escHtml(f.name)} (${escHtml(f.code)})</option>`).join('')}</select></label>
        <label>ค้นลูกค้า (ชื่อหรือเบอร์)<input class="input" id="lk-q" placeholder="พิมพ์อย่างน้อย 2 ตัว" style="width:100%;margin-top:4px"></label>
        <div id="lk-r" style="display:flex;flex-direction:column;gap:6px"></div></div>`,
      footer: '<button class="btn btn-secondary" id="lk-x">ยกเลิก</button><button class="btn btn-primary" id="lk-ok" disabled>🔗 ผูก</button>',
    })
    const out = el.querySelector('#lk-r'), ok = el.querySelector('#lk-ok')
    el.querySelector('#lk-x').addEventListener('click', close)
    el.querySelector('#lk-q').addEventListener('input', async e => {
      const v = e.target.value
      if (!pool) { out.innerHTML = '<div style="color:var(--text-muted)">กำลังโหลดรายชื่อ...</div>'; try { pool = await listLive('customers', companyScopeFilters(), 'createdAt', 'desc', 3000) } catch { pool = []; out.innerHTML = '<div style="color:var(--danger)">อ่านรายชื่อลูกค้าไม่ได้</div>'; return } }
      const hits = findCustomersFor(v, pool)
      pick = null; ok.disabled = true
      out.innerHTML = hits.map(c => `<label style="display:flex;gap:8px;align-items:center;padding:6px;border:1px solid var(--border);border-radius:8px"><input type="radio" name="lk-c" value="${escHtml(c.id)}"><span><b>${escHtml(`${c.firstName || ''} ${c.lastName || ''}`.trim())}</b> <span style="color:var(--text-muted)">${escHtml(c.phone || '')}${c.referralCode ? ' · มีรหัส ' + escHtml(c.referralCode) + ' อยู่แล้ว' : ''}</span></span></label>`).join('') || (v.trim().length >= 2 ? '<div style="color:var(--text-muted)">ไม่พบ ถ้ายังไม่มีในระบบ ให้ลูกค้ากรอกผ่านลิงก์ของฟรีแลนซ์</div>' : '')
      out.querySelectorAll('input[name=lk-c]').forEach(r => r.addEventListener('change', () => { pick = pool.find(c => c.id === r.value); ok.disabled = !pick }))
    })
    ok.addEventListener('click', async () => {
      const fl = live.find(f => f.id === el.querySelector('#lk-f').value)
      if (!fl || !pick) return
      if (pick.referralCode && pick.referralCode !== fl.code && !await confirmDialog({ title: 'เปลี่ยนผู้พามา?', message: `ลูกค้านี้ติดรหัส ${escHtml(pick.referralCode)} อยู่แล้ว เปลี่ยนเป็นของ ${escHtml(fl.name)}?` })) return
      ok.disabled = true
      try {
        await updateDocData('customers', pick.id, { referralCode: fl.code, referredByName: fl.name, referredByFreelance: true })
        close(); showToast(`🔗 ผูก ${pick.firstName || 'ลูกค้า'} กับ ${fl.name} แล้ว`, 'success'); await reload()
      } catch { ok.disabled = false; showToast('บันทึกไม่สำเร็จ', 'error') }
    })
  }

  render()
  await loadData()
}
