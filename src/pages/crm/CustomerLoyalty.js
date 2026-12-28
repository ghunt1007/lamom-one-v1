/**
 * สมาชิกลูกค้า — แต้ม ระดับ สิทธิ์ และการดูแลลูกค้าคนสำคัญ
 * Route: /crm/loyalty, /crm/loyalty-tiers, /crm/vip (v1.0.3269 รวม 3 หน้าที่เคยใช้คนละเกณฑ์)
 */
import { renameBuyers } from '../../utils/salesRows.js'
import { mineRows } from '../../utils/sellerView.js'
import { formatCurrency, formatDate, todayBangkok, addDaysBangkok } from '../../utils/format.js'
import { openModal } from '../../utils/modal.js'
import { showToast } from '../../core/store.js'
import { navigate } from '../../core/router.js'
import { exportToExcel } from '../../utils/importExport.js'
import { getSoldData, listDocs, createDoc, readDoc, setDocData } from '../../core/db.js'
import { companyScopeFilters } from '../../core/companyScope.js'
import { escHtml } from '../../utils/escape.js'
import { callLink } from '../../utils/callLink.js'
import { kpi } from '../../utils/kpiCard.js'
import { buyerValues } from '../../utils/buyerValue.js'
import { touchCustomerContact } from '../../utils/customerContact.js'
import { normClub, clubMembers } from '../../utils/club.js'

const pt = n => Number(n || 0).toLocaleString('th-TH')

export default async function CustomerLoyaltyPage(container) {
  const myGen = container.__routerGen
  container.innerHTML = '<div class="page-content"><div class="skeleton" style="height:120px;border-radius:12px"></div></div>'
  let tab = 'members', tier = 'all', q = '', club = normClub(null), values = [], ledger = [], care = [], members = []

  const [sales, jobs, refs, l1, l2, cl, cfg] = await Promise.all([
    mineRows(getSoldData().catch(() => []), 'salesName'),
    listDocs('job_cards', companyScopeFilters(), 'createdAt', 'desc', 3000).catch(() => null),
    listDocs('referrals', companyScopeFilters(), 'submitDate', 'desc', 1000).catch(() => null),
    listDocs('loyalty_ledger', [], 'createdAt', 'desc', 2000).catch(() => []),
    listDocs('loyalty_tier_ledger', [], 'createdAt', 'desc', 2000).catch(() => []),
    listDocs('vip_care_log', [], 'createdAt', 'desc', 2000).catch(() => []),
    readDoc('service_settings', 'club').catch(() => null),
  ])
  if (container.__routerGen !== myGen) return
  club = normClub(cfg); values = buyerValues(sales, jobs, refs)
  ledger = renameBuyers([...l1, ...l2].filter(e => !e.deleted), sales); care = renameBuyers(cl.filter(e => !e.deleted), sales)
  const calc = () => { members = clubMembers(values, ledger, care, club) }
  const stale = m => !m.lastContact || m.lastContact < addDaysBangkok(-30)
  calc()

  function shown() {
    const s = q.trim().toLowerCase()
    return members.filter(m => (tier === 'all' || (tier === '__stale' ? stale(m) : m.tier?.name === tier)) && (!s || m.name.toLowerCase().includes(s) || String(m.phone || '').includes(s)))
  }

  const setupCard = () => club.ready ? '' : `<div class="card" style="padding:16px;margin-bottom:14px;--tone:var(--primary)">
    <div style="font-weight:700;margin-bottom:4px">ยังไม่ได้ตั้งกติกาแต้ม</div>
    <div style="font-size:0.85rem;color:var(--text-muted);margin-bottom:10px;line-height:1.6">ตอนนี้แสดงยอดซื้อจริงของลูกค้าให้ก่อน ตั้งว่ากี่บาทได้ 1 แต้ม มีกี่ระดับ และได้สิทธิ์อะไร แล้วระบบจะคิดให้ทุกคนทันที</div>
    <button class="btn btn-primary btn-sm" data-rules>⚙ ตั้งกติกา</button></div>`

  function listHtml() {
    const rows = shown()
    return rows.slice(0, 200).map(m => `<button type="button" class="est-row club-row" data-m="${escHtml(m.name)}">
      <span style="font-size:1.4rem;width:32px;text-align:center">${m.tier?.icon || '👤'}</span>
      <span style="flex:1;min-width:0"><b style="overflow-wrap:anywhere">${escHtml(m.name)}</b>
        <small>${[m.cars ? `${m.cars} คัน` : 'เพิ่มเอง', m.referrals ? `แนะนำ ${m.referrals} ราย` : '', m.lastContact ? `ดูแลล่าสุด ${formatDate(m.lastContact)}` : 'ยังไม่มีบันทึกการดูแล'].filter(Boolean).join(' · ')}</small></span>
      <span style="text-align:right;flex-shrink:0"><b>${club.ready ? pt(m.balance) + ' แต้ม' : formatCurrency(m.spend)}</b>
        <small>${club.ready ? formatCurrency(m.spend) : ''}${club.ready && m.next ? `<br>อีก ${pt(m.next.min - m.earned)} ถึง ${escHtml(m.next.name)}` : ''}</small></span></button>`).join('')
      + (rows.length > 200 ? `<div style="padding:10px 0;font-size:0.8rem;color:var(--text-muted)">แสดง 200 จาก ${rows.length} คน พิมพ์ชื่อเพื่อค้นหา</div>` : '')
      || `<div class="empty-state" style="padding:28px"><div class="empty-icon">👑</div><div class="empty-title">${members.length ? 'ไม่พบลูกค้าตามที่เลือก' : 'ยังไม่มีลูกค้าที่รับรถแล้ว'}</div></div>`
  }
  const chips = () => [['all', `ทั้งหมด ${members.length}`], ...(club.ready ? club.tiers.map(t => [t.name, `${t.icon} ${escHtml(t.name)} ${members.filter(m => m.tier?.name === t.name).length}`]) : []), ['__stale', `📞 ควรโทรหา ${members.filter(stale).length}`]]
    .map(([k, l]) => `<button class="btn btn-sm ${tier === k ? 'btn-primary' : 'btn-secondary'}" data-tier="${escHtml(k)}">${l}</button>`).join('')

  const rulesHtml = () => club.ready ? `<div class="est-grid"><div class="card" style="padding:16px"><b>กติกาแต้ม</b>
      <div style="margin:8px 0 14px;font-size:0.9rem">ซื้อรถหรือเข้าศูนย์ทุก ${pt(club.bahtPer)} บาท ได้ 1 แต้ม</div>
      ${club.tiers.map(t => `<div class="est-row"><span style="font-size:1.3rem">${t.icon}</span><div style="flex:1"><b>${escHtml(t.name)}</b><div style="font-size:0.8rem;color:var(--text-muted)">${escHtml(t.benefit || 'ยังไม่ได้ใส่สิทธิ์')}</div></div><span>${pt(t.min)} แต้มขึ้นไป</span></div>`).join('') || '<div style="color:var(--text-muted);font-size:0.85rem">ยังไม่ได้ตั้งระดับ</div>'}</div>
      <div class="card" style="padding:16px"><b>ของรางวัล</b>${club.rewards.map(r => `<div class="est-row"><span style="flex:1">🎁 ${escHtml(r.name)}</span><b>${pt(r.points)} แต้ม</b></div>`).join('') || '<div style="color:var(--text-muted);font-size:0.85rem;margin-top:8px">ยังไม่ได้ตั้งของรางวัล</div>'}</div></div>
      <button class="btn btn-secondary" data-rules style="margin-top:12px">⚙ แก้กติกา</button>` : setupCard()

  function render() {
    const spend = members.reduce((a, m) => a + m.spend, 0), repeat = members.filter(m => m.cars > 1).length
    container.innerHTML = `<div class="page-content animate-slide fx-page">
      <section class="fx-hero fx-compact"><div class="page-header">
        <div><div class="page-title">👑 สมาชิกลูกค้า</div><div class="page-subtitle">แต้ม ระดับ สิทธิ์ และการดูแลลูกค้าที่ซื้อกับเรา</div></div>
        <div class="page-actions"><button class="btn btn-primary" id="cb-add">+ เพิ่มคะแนน</button><button class="btn btn-secondary" id="cb-new">👤 เพิ่มลูกค้าเอง</button><button class="btn btn-secondary" id="cb-xls">📥 ส่งออก</button></div>
      </div></section>
      <div class="chip-scroll" style="display:flex;gap:6px;margin-bottom:12px">${[['members', '👥 สมาชิก'], ['rules', '📜 กติกาและของรางวัล']].map(([k, l]) => `<button class="btn btn-sm ${tab === k ? 'btn-primary' : 'btn-secondary'}" data-tab="${k}">${l}</button>`).join('')}</div>
      ${tab === 'rules' ? rulesHtml() : `${setupCard()}
      <div class="kpi-grid" style="margin-bottom:14px">
        ${kpi('👥 ลูกค้าที่ซื้อแล้ว', `${members.length} คน`, 'primary')}${kpi('💰 ยอดซื้อรวม', formatCurrency(spend), 'success')}
        ${kpi('🔁 ซื้อมากกว่า 1 คัน', `${repeat} คน`, 'primary')}${kpi('📞 ไม่ได้ดูแลเกิน 30 วัน', `${members.filter(stale).length} คน`, 'warning')}</div>
      <input class="input" id="cb-q" type="search" placeholder="🔍 ค้นหาชื่อหรือเบอร์" value="${escHtml(q)}" style="margin-bottom:10px">
      <div class="chip-scroll" style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:10px">${chips()}</div>
      <div class="card" id="cb-list" style="padding:4px 14px">${listHtml()}</div>`}
    </div>`
    const $ = i => container.querySelector('#' + i)
    container.querySelectorAll('[data-tab]').forEach(b => b.addEventListener('click', () => { tab = b.dataset.tab; render() }))
    container.querySelectorAll('[data-tier]').forEach(b => b.addEventListener('click', () => { tier = b.dataset.tier; render() }))
    container.querySelectorAll('[data-rules]').forEach(b => b.addEventListener('click', openRules))
    $('cb-q')?.addEventListener('input', e => { q = e.target.value; $('cb-list').innerHTML = listHtml() })
    $('cb-list')?.addEventListener('click', e => { const m = members.find(x => x.name === e.target.closest('[data-m]')?.dataset.m); if (m) openMember(m) })
    $('cb-add').addEventListener('click', () => openPoints())
    $('cb-new').addEventListener('click', openManual)
    $('cb-xls').addEventListener('click', () => exportToExcel(members.map(m => ({ ชื่อ: m.name, โทร: m.phone || '', ระดับ: m.tier?.name || '', แต้มคงเหลือ: club.ready ? m.balance : '', แต้มสะสมทั้งหมด: club.ready ? m.earned : '', จำนวนรถ: m.cars, ยอดซื้อรวม: m.spend, ดูแลล่าสุด: m.lastContact })), 'สมาชิกลูกค้า.xlsx', 'สมาชิก'))
  }
  const refresh = () => { calc(); if (container.__routerGen === myGen) render() }
  async function write(col, entry, msg) {
    try { const id = await createDoc(col, entry); (col === 'vip_care_log' ? care : ledger).unshift({ ...entry, id }) } catch { showToast('บันทึกไม่สำเร็จ', 'error'); return false }
    showToast(msg, 'success'); refresh(); return true
  }

  function openMember(m) {
    const pct = m.next ? Math.round((m.earned - (m.tier?.min || 0)) / (m.next.min - (m.tier?.min || 0)) * 100) : 100
    const can = club.rewards.filter(r => r.points <= m.balance)
    const { el, close } = openModal({
      title: `${m.tier?.icon || '👤'} ${escHtml(m.name)}`, size: 'md',
      body: `${club.ready ? `<div class="card" style="padding:14px;text-align:center;margin-bottom:12px"><div style="font-size:2rem;font-weight:800">${pt(m.balance)}</div><div style="font-size:0.8rem;color:var(--text-muted)">แต้มที่ใช้ได้${m.tier ? ` · ระดับ ${escHtml(m.tier.name)}` : ''}</div>
          ${m.next ? `<div style="height:7px;background:var(--surface-2);border-radius:4px;margin:10px 0 4px"><div style="height:7px;width:${Math.max(0, Math.min(100, pct))}%;background:var(--primary);border-radius:4px"></div></div><div style="font-size:0.78rem;color:var(--text-muted)">อีก ${pt(m.next.min - m.earned)} แต้ม ถึง ${escHtml(m.next.name)}</div>` : ''}
          ${m.tier?.benefit ? `<div style="font-size:0.85rem;margin-top:8px">สิทธิ์: ${escHtml(m.tier.benefit)}</div>` : ''}</div>` : ''}
        <div style="font-size:0.88rem;line-height:1.9">ยอดซื้อรวม <b>${formatCurrency(m.spend)}</b>${m.service ? ` (ค่าซ่อม ${formatCurrency(m.service)})` : ''}<br>${m.cars ? `ซื้อ ${m.cars} คัน${m.lastModel ? ' ล่าสุด ' + escHtml(m.lastModel) : ''}${m.last ? ' · ' + formatDate(m.last) : ''}<br>` : ''}${m.phone ? 'โทร ' + callLink(m.phone, '', { icon: '' }) : ''}</div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin:14px 0">
          <button class="btn btn-sm btn-primary" id="mb-call">📞 บันทึกว่าโทรแล้ว</button><button class="btn btn-sm btn-secondary" id="mb-perk">🎁 มอบสิทธิ์</button>
          ${club.ready ? '<button class="btn btn-sm btn-secondary" id="mb-pt">+ คะแนน</button>' : ''}${m.customerId ? '<button class="btn btn-sm btn-secondary" id="mb-file">👤 แฟ้มลูกค้า</button>' : ''}</div>
        ${can.length ? `<div style="font-weight:700;font-size:0.85rem;margin-bottom:4px">แลกได้ตอนนี้</div>${can.map(r => `<div class="est-row"><span style="flex:1">🎁 ${escHtml(r.name)}</span><span>${pt(r.points)} แต้ม</span><button class="btn btn-sm btn-primary" data-rd="${escHtml(r.name)}">แลก</button></div>`).join('')}` : ''}
        ${m.history.length ? `<div style="font-weight:700;font-size:0.85rem;margin:12px 0 4px">ประวัติ</div>${m.history.slice(0, 20).map(h => `<div class="est-row" style="padding:6px 0;font-size:0.82rem"><span style="flex:1">${formatDate(h.date)} · ${escHtml(h.desc)}</span>${h.points ? `<b style="color:var(--${h.points > 0 ? 'success' : 'danger'})">${h.points > 0 ? '+' : ''}${pt(h.points)}</b>` : ''}</div>`).join('')}` : ''}`,
      footer: '<button class="btn btn-secondary" id="mb-x">ปิด</button>',
    })
    const on = (i, f) => el.querySelector(i)?.addEventListener('click', f)
    on('#mb-x', close)
    on('#mb-call', async () => { close(); if (await write('vip_care_log', { custName: m.name, type: 'contact', date: todayBangkok() }, `📞 บันทึกว่าโทรหา ${m.name} แล้ว`)) touchCustomerContact(m.customerId) })
    on('#mb-perk', () => { close(); openPerk(m) })
    on('#mb-pt', () => { close(); openPoints(m) })
    on('#mb-file', () => { close(); navigate('/crm/customers?id=' + encodeURIComponent(m.customerId)) })
    el.querySelectorAll('[data-rd]').forEach(b => b.addEventListener('click', () => {
      const r = club.rewards.find(x => x.name === b.dataset.rd)
      b.disabled = true; close()
      write('loyalty_ledger', { custName: m.name, date: todayBangkok(), type: 'redeem', points: -r.points, desc: `แลก ${r.name}`, balance: m.balance - r.points }, `🎁 แลก ${r.name} ให้ ${m.name} แล้ว`)
    }))
  }

  function openPerk(m) {
    openModal({ title: `🎁 มอบสิทธิ์ให้ ${escHtml(m.name)}`, size: 'sm', confirmText: 'บันทึก',
      body: '<div class="input-group"><label class="input-label" for="pk-v">มอบอะไร *</label><input class="input" id="pk-v" placeholder="เช่น ล้างรถฟรี 1 ครั้ง"><div style="font-size:0.75rem;color:var(--text-muted);margin-top:6px">ระบบจดไว้ในประวัติ แจ้งลูกค้าเองได้เลย</div></div>',
      onConfirm() {
        const v = document.getElementById('pk-v')?.value.trim()
        if (!v) { showToast('❗ ใส่สิทธิ์ที่มอบ', 'error'); return false }
        return write('vip_care_log', { custName: m.name, type: 'perk', desc: v, date: todayBangkok() }, `🎁 บันทึกแล้ว`).then(ok => ok ? undefined : false)
      } })
  }

  function openPoints(m) {
    if (!club.ready) { showToast('ตั้งกติกาแต้มก่อน', 'info'); openRules(); return }
    openModal({ title: '+ เพิ่มคะแนน', size: 'sm', confirmText: 'บันทึก',
      body: `<div style="display:grid;gap:12px"><div class="input-group"><label class="input-label" for="ap-m">ลูกค้า *</label><input class="input" id="ap-m" list="ap-l" value="${escHtml(m?.name || '')}" placeholder="พิมพ์ชื่อ"><datalist id="ap-l">${members.map(x => `<option value="${escHtml(x.name)}">`).join('')}</datalist></div>
        <div class="input-group"><label class="input-label" for="ap-p">คะแนน *</label><input class="input" id="ap-p" type="number" min="1" inputmode="numeric"></div>
        <div class="input-group"><label class="input-label" for="ap-n">เหตุผล</label><input class="input" id="ap-n" placeholder="เช่น แนะนำเพื่อน รีวิว วันเกิด"></div></div>`,
      onConfirm() {
        const v = i => document.getElementById(i)?.value.trim() || '', x = members.find(y => y.name === v('ap-m')), p = Math.floor(Number(v('ap-p')))
        if (!x) { showToast('❗ เลือกลูกค้าจากรายชื่อ', 'error'); return false }
        if (!(p > 0)) { showToast('❗ ใส่จำนวนคะแนน', 'error'); return false }
        return write('loyalty_ledger', { custName: x.name, date: todayBangkok(), type: 'earn', points: p, desc: v('ap-n') || 'เพิ่มคะแนน', balance: x.balance + p }, `✅ เพิ่ม ${pt(p)} แต้มให้ ${x.name} แล้ว`).then(ok => ok ? undefined : false)
      } })
  }

  function openManual() {
    openModal({ title: '👤 เพิ่มลูกค้าคนสำคัญ', size: 'sm', confirmText: 'บันทึก',
      body: '<div style="display:grid;gap:12px"><div style="font-size:0.82rem;color:var(--text-muted)">คนที่ซื้อและรับรถแล้วขึ้นให้เอง ใช้ช่องนี้กับลูกค้าที่ไม่มีใบจองในระบบ</div><div class="input-group"><label class="input-label" for="vp-n">ชื่อ *</label><input class="input" id="vp-n"></div><div class="input-group"><label class="input-label" for="vp-s">ยอดซื้อที่ผ่านมา (บาท)</label><input class="input" id="vp-s" type="number" min="0" inputmode="numeric"></div></div>',
      onConfirm() {
        const name = document.getElementById('vp-n')?.value.trim()
        if (!name) { showToast('❗ ใส่ชื่อ', 'error'); return false }
        if (members.some(m => m.name === name)) { showToast('มีชื่อนี้แล้ว', 'info'); return false }
        return write('vip_care_log', { custName: name, type: 'manual_add', totalSpend: Number(document.getElementById('vp-s')?.value) || 0 }, `✅ เพิ่ม ${name} แล้ว`).then(ok => ok ? undefined : false)
      } })
  }

  function openRules() {
    const tiers = club.tiers.length ? club.tiers : [{}, {}, {}], rewards = club.rewards.length ? club.rewards : [{}, {}]
    const tRow = t => `<div class="club-t"><input class="input" data-k="name" placeholder="ชื่อระดับ" aria-label="ชื่อระดับ" value="${escHtml(t.name || '')}"><input class="input" data-k="min" type="number" min="0" inputmode="numeric" placeholder="เริ่มที่กี่แต้ม" aria-label="เริ่มที่กี่แต้ม" value="${t.min ?? ''}"><input class="input" data-k="benefit" placeholder="ได้สิทธิ์อะไร" aria-label="ได้สิทธิ์อะไร" value="${escHtml(t.benefit || '')}"></div>`
    const rRow = r => `<div class="club-r"><input class="input" data-k="name" placeholder="ของรางวัล" aria-label="ของรางวัล" value="${escHtml(r.name || '')}"><input class="input" data-k="points" type="number" min="1" inputmode="numeric" placeholder="กี่แต้ม" aria-label="กี่แต้ม" value="${r.points ?? ''}"></div>`
    const { el, close } = openModal({ title: '⚙ กติกาสมาชิก', size: 'md',
      body: `<div class="input-group"><label class="input-label" for="cr-b">ลูกค้าจ่ายกี่บาท ได้ 1 แต้ม *</label><input class="input" id="cr-b" type="number" min="1" inputmode="numeric" value="${club.bahtPer || ''}"><div id="cr-ex" style="font-size:0.78rem;color:var(--text-muted);margin-top:4px"></div></div>
        <div style="font-weight:700;font-size:0.88rem;margin:14px 0 6px">ระดับสมาชิก</div><div id="cr-t">${tiers.map(tRow).join('')}</div><button type="button" class="btn btn-sm btn-ghost" id="cr-ta">+ เพิ่มระดับ</button>
        <div style="font-weight:700;font-size:0.88rem;margin:14px 0 6px">ของรางวัลที่แลกได้</div><div id="cr-r">${rewards.map(rRow).join('')}</div><button type="button" class="btn btn-sm btn-ghost" id="cr-ra">+ เพิ่มของรางวัล</button>
        <div style="font-size:0.75rem;color:var(--text-muted);margin-top:8px">แถวที่เว้นว่างจะไม่ถูกบันทึก · ระดับคิดจากแต้มที่เคยได้ทั้งหมด แลกของแล้วระดับไม่ตก</div>`,
      footer: '<button class="btn btn-secondary" id="cr-c">ยกเลิก</button><button class="btn btn-primary" id="cr-s">💾 บันทึก</button>' })
    const $ = i => el.querySelector(i), b = $('#cr-b')
    const ex = () => { const n = Number(b.value); $('#cr-ex').textContent = n > 0 ? `ตัวอย่าง: ซื้อรถ 1,000,000 บาท ได้ ${pt(Math.floor(1e6 / n))} แต้ม` : '' }
    b.addEventListener('input', ex); ex()
    $('#cr-ta').addEventListener('click', () => $('#cr-t').insertAdjacentHTML('beforeend', tRow({})))
    $('#cr-ra').addEventListener('click', () => $('#cr-r').insertAdjacentHTML('beforeend', rRow({})))
    $('#cr-c').addEventListener('click', close)
    const read = sel => [...el.querySelectorAll(sel)].map(r => Object.fromEntries([...r.querySelectorAll('[data-k]')].map(i => [i.dataset.k, i.value.trim()])))
    $('#cr-s').addEventListener('click', async () => {
      const t = read('.club-t'), r = read('.club-r')
      if (!(Number(b.value) > 0)) { showToast('❗ ใส่ว่ากี่บาทได้ 1 แต้ม', 'error'); return }
      if (t.some(x => !!x.name !== (x.min !== ''))) { showToast('❗ ระดับต้องมีทั้งชื่อและแต้มเริ่มต้น', 'error'); return }
      if (r.some(x => !!x.name !== Number(x.points) > 0)) { showToast('❗ ของรางวัลต้องมีทั้งชื่อและแต้ม', 'error'); return }
      const n = normClub({ bahtPer: b.value, tiers: t, rewards: r })
      if (new Set(n.tiers.map(x => x.name)).size !== n.tiers.length) { showToast('❗ ชื่อระดับซ้ำกัน', 'error'); return }
      try { await setDocData('service_settings', 'club', { bahtPer: n.bahtPer, tiers: n.tiers.map(({ name, min, benefit }) => ({ name, min, benefit })), rewards: n.rewards }) } catch { showToast('บันทึกไม่สำเร็จ', 'error'); return }
      club = n; tier = 'all'; close(); showToast('✅ ตั้งกติกาแล้ว ระบบคิดแต้มให้ทุกคนแล้ว', 'success'); refresh()
    })
  }
  render()
}
