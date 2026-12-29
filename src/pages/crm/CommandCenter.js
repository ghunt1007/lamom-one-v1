// (v1.0.1701) 🛰️ ศูนย์บัญชาการ — ใบจองทุกใบที่ยังเดินอยู่ในหน้าจอเดียว: ค้างที่ฝ่ายไหน เลยกำหนดไหม
// ตรรกะทั้งหมดอยู่ใน utils/commandCenter.js · หน้านี้แค่โหลดข้อมูล กรอง และแสดง
import { UNKNOWN_STATUS } from '../../utils/unknownStatus.js'
import { listAllDocs, listDocs, updateDocData } from '../../core/db.js'
import { notifyTeam } from '../../utils/teamNotify.js'
import { getState } from '../../core/store.js'
import { navigate } from '../../core/router.js'
import { showToast } from '../../core/store.js'
import { openHandoffModal, handoffStatusText, ackHandoff, freshHandoff } from '../../utils/handoffModal.js'
import { companyScopeFilters } from '../../core/companyScope.js'
import { getVisibilityScope, scopeIncludesRecord, isProgramOwner } from '../../core/hierarchy.js'
import { openModal } from '../../utils/modal.js'
import { loadCommandSla, saveCommandSla } from '../../utils/commandSla.js'
import { PREP_STEPS, AFTER_STEPS } from '../../utils/deliveryPrep.js'
import { escHtml } from '../../utils/escape.js'
import { copyText } from '../../utils/copyText.js'
import { todayBangkok, formatCurrency, dmy } from '../../utils/format.js'
import { announceMessage, DEPTS, commandRows, deptCounts, deptBriefText, lastHandoffFor, commandExportRows, pendingHandoffs, stageDurations, prevDeptCounts, trendMark, CC_SLA_FIELDS, CC_SLA_DEFAULT, commandSla, PREP_DEFAULT_DUE, AFTER_DEFAULT_DUE, parseOwnerNames, bulkHandoffMessage, handoffTarget, appendHandoffLog, ackSpeedByDept, ACK_REMIND_DEFAULT, deliveryRisks, morningHuddleText, deptTrendSeries, ccGuideText, deptOwners, ccDailySeries, todayAgenda, AGENDA_KINDS } from '../../utils/commandCenter.js'
import { exportToExcel } from '../../utils/importExport.js'
import { onLeaveToday } from '../../utils/leaveNotice.js'
import { etaForBookings, etaLabel } from '../../utils/orderNeeds.js'

export default async function CommandCenterPage(container) {
  let rows = []
  let durations = null
  let prev = null
  let ackSpeed = {}
  let showDur = false
  let mineAll = []
  let eta = new Map()
  let trend = null
  try { showDur = localStorage.getItem('cc-dur') === '1' } catch {}
  let dept = ''
  let lateOnly = false
  let q = ''
  let seller = ''
  let pendingOnly = false
  let urgentOnly = false
  let approvals = []
  let apprOldest = 0 // (v1.0.1825) วันที่ค้างนานสุด
  let agenda = null // (v1.0.1807) ตารางวันนี้ทั้งร้าน
  let tdPend = 0 // (v1.0.1877) ทดลองขับ 7 วันล่าสุดที่ยังไม่บันทึกผล
  let apprData = {} // (v1.0.1803) เอกสารรออนุมัติจริง สำหรับอนุมัติในหน้านี้
  try { dept = localStorage.getItem('cc-dept') || '' } catch {}
  // (v1.0.1723) ลิงก์ /crm/command?dept=finance เปิดที่ฝ่ายนั้นเลย
  try { const qd = new URLSearchParams(window.location.search).get('dept'); if (qd != null && (qd === '' || DEPTS[qd])) dept = qd } catch {}
  const today = todayBangkok()

  async function load() {
    try {
      const vis = await getVisibilityScope()
      const isMine = b => vis.unrestricted || vis.companyOnly || scopeIncludesRecord(vis, b.salesName, b)
      const all = await listAllDocs('bookings', companyScopeFilters(), 'createdAt', 'desc', 500)
      rows = commandRows(all, { today, isMine })
      mineAll = all.filter(isMine)
      // (v1.0.1745) ใบที่ค้างฝ่ายสต็อก (ผูกรถ) → บอกว่าได้รถคันไหน/เมื่อไหร่ (จองก่อนได้ก่อน: รถว่าง → กำลังขนส่ง → ใบสั่งรถ)
      eta = new Map()
      if (rows.some(r => r.dept === 'stock')) {
        try {
          const f = companyScopeFilters()
          const [vehicles, orders] = await Promise.all([listDocs('vehicles', f, 'arrivedAt', 'desc', 3000).catch(() => []), listDocs('vehicle_orders', f, 'createdAt', 'desc', 1000).catch(() => [])])
          if (vehicles.length || orders.length) eta = etaForBookings({ bookings: all, vehicles, orders, today })
        } catch { eta = new Map() }
      }
      durations = stageDurations(all.filter(isMine), today)
      // (v1.0.1807) ตารางวันนี้: นัดที่เป็นของคนที่เห็นได้เท่านั้น (เซลส์เห็นของตัวเอง) · อ่านไม่ได้ = ไม่แสดงส่วนนั้น
      try {
        const f = companyScopeFilters()
        const [td, ap, sv] = await Promise.all([
          listDocs('test_drives', f, 'date', 'desc', 200).catch(() => []),
          listDocs('appointments', f, 'date', 'desc', 200).catch(() => []),
          listDocs('service_appointments', f, 'date', 'desc', 200).catch(() => []),
        ])
        { const from = new Date(Date.parse(today + 'T00:00:00Z') - 7 * 864e5).toISOString().slice(0, 10)
          tdPend = td.filter(x => !x.deleted && !x.result && ['scheduled', 'confirmed', 'in_progress'].includes(x.status || 'scheduled') && String(x.date || '').slice(0, 10) >= from && String(x.date || '').slice(0, 10) < today && (vis.unrestricted || vis.companyOnly || scopeIncludesRecord(vis, x.staff, x))).length }
        agenda = todayAgenda({ bookings: all.filter(isMine), testDrives: td.filter(x => vis.unrestricted || vis.companyOnly || scopeIncludesRecord(vis, x.staff, x)), appointments: ap.filter(x => vis.unrestricted || vis.companyOnly || scopeIncludesRecord(vis, x.salesperson, x)), serviceAppts: vis.unrestricted || vis.companyOnly ? sv : [] }, today)
      } catch { agenda = null }
      try { ackSpeed = ackSpeedByDept(all.filter(isMine)) } catch { ackSpeed = {} }
      // (v1.0.1721) ▲▼ เทียบสัปดาห์ก่อน — ภาพที่เก็บไว้เป็นของทั้งร้าน จึงแสดงเฉพาะคนที่เห็นทั้งร้าน
      const logs = vis.unrestricted && !companyScopeFilters().length ? await listDocs('delivery_forecast_log', [], 'date', 'desc', 20).catch(() => []) : []
      // (v1.0.1786) ผู้จัดการ/เจ้าของ: 📥 รออนุมัติทุกเรื่อง (ส่วนลด/ลา/OT/เบิกเงิน/ค่าใช้จ่าย/คืนเงิน/เงินสดย่อย) — แหล่งไหนอ่านไม่ได้ข้ามไป
      if (['manager', 'owner', 'admin'].includes(getState('role') || getState('user')?.role)) {
        try {
          const { APPROVAL_SOURCES, approvalCounts, oldestDays } = await import('../../utils/approvals.js')
          const f = companyScopeFilters()
          const got = await Promise.all(APPROVAL_SOURCES.map(src => listDocs(src.col, f, src.order, 'desc', 200).catch(() => [])))
          apprData = Object.fromEntries(APPROVAL_SOURCES.map((src, i) => [src.key, got[i]]))
          approvals = approvalCounts(apprData)
          apprOldest = oldestDays(approvals)
        } catch { approvals = []; apprData = {} }
      }
      prev = logs.length ? prevDeptCounts(logs, today) : null
      trend = logs.length ? deptTrendSeries(logs, today) : null
    } catch (e) {
      rows = []
      durations = null
      showToast('โหลดใบจองไม่สำเร็จ: ' + (e?.message || e), 'error')
    }
  }

  const when = iso => { const t = Date.parse(iso || ''); return isNaN(t) ? '' : new Date(t).toLocaleString('th-TH', { timeZone: 'Asia/Bangkok', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) }
  const dot = s => {
    const c = s.done ? 'var(--success)' : s.late ? 'var(--danger)' : 'var(--text-muted)'
    const sym = s.done ? '✓' : s.late ? '!' : '•'
    return `<span title="${escHtml(DEPTS[s.dept]?.label + ': ' + s.label + (s.note ? ' — ' + s.note : ''))}" style="display:inline-flex;align-items:center;justify-content:center;width:22px;height:22px;border-radius:50%;font-size:0.7rem;font-weight:800;color:${s.done ? '#fff' : c};background:${s.done ? c : 'transparent'};border:2px solid ${c}">${sym}</span>`
  }

  function visibleRows() {
    const nq = q.trim().toLowerCase()
    return rows.filter(r => (!dept || r.dept === dept) && (!lateOnly || r.current.late) && (!seller || String(r.b.salesName || '').trim() === seller) && (!pendingOnly || pendingHandoffs([r]).length > 0) && (!urgentOnly || !!r.b.ccUrgent) &&
      (!nq || [r.b.bookingNo, r.b.custName, r.b.model, r.b.salesName, r.b.dealerPortalNo].some(v => String(v || '').toLowerCase().includes(nq))))
  }

  // (v1.0.1720) ⏱️ แต่ละช่วงงานใช้เวลากี่วัน (ค่ากลาง จากรถที่ส่งมอบแล้ว 90 วันล่าสุด) — ช่วงที่ช้าสุดเป็นสีแดง
  function durationCard() {
    const d = durations
    if (!d || !d.phases.some(p => p.n)) return ''
    const maxMed = Math.max(1, ...d.phases.map(p => p.median || 0))
    const bar = p => `<div style="display:grid;grid-template-columns:minmax(0,1fr) auto;gap:2px 10px;align-items:center;margin:6px 0">
        <div style="font-size:0.8rem;min-width:0;overflow-wrap:anywhere">${(DEPTS[p.dept] || UNKNOWN_STATUS).icon} ${escHtml(p.label)}</div>
        <div style="font-size:0.8rem;font-weight:700;white-space:nowrap;color:${d.slowest?.key === p.key ? 'var(--danger)' : 'var(--text-primary)'}">${p.n ? '~' + p.median + ' วัน' : '-'}</div>
        <div style="grid-column:1/-1;height:6px;border-radius:3px;background:var(--border);overflow:hidden"><div style="height:100%;width:${p.n ? Math.max(4, Math.round(p.median / maxMed * 100)) : 0}%;background:${d.slowest?.key === p.key ? 'var(--danger)' : 'var(--primary)'}"></div></div>
        <div style="grid-column:1/-1;font-size:0.7rem;color:var(--text-muted)">${p.n ? `จาก ${p.n} คัน · เฉลี่ย ${p.avg} · นานสุด ${p.max} วัน` : 'ยังไม่มีวันที่ครบพอให้คำนวณ'}</div>
      </div>`
    return `<div class="card" style="padding:10px 14px;margin-bottom:12px">
        <button class="btn btn-ghost btn-sm" id="cc-dur-toggle" style="width:100%;white-space:normal;display:flex;align-items:flex-start;justify-content:space-between;gap:8px;padding:4px 0;text-align:left">
          <span style="font-weight:700;min-width:0">⏱️ แต่ละช่วงใช้เวลากี่วัน <span style="font-weight:400;color:var(--text-muted);font-size:0.78rem">· ส่งมอบ ${d.delivered} คันใน ${d.days} วัน${d.total.n ? ` · จองถึงส่งมอบ ~${d.total.median} วัน` : ''}${d.slowest ? ` · 🐢 ช้าสุด: ${escHtml(DEPTS[d.slowest.dept].label)}` : ''}</span></span>
          <span>${showDur ? '▲' : '▼'}</span></button>
        ${showDur ? `<div style="margin-top:6px">${d.phases.map(bar).join('')}<div style="font-size:0.7rem;color:var(--text-muted);margin-top:6px">ค่ากลางจากวันที่ในใบจอง (วันจอง · วันที่ส่งเคส · วันที่ผ่าน · วันตัดตัวเลข · วันส่งมอบจริง) — ช่องไหนว่างจะไม่นับคันนั้นในช่วงนั้น</div></div>` : ''}
      </div>`
  }

  const etaLine = r => { if (r.dept !== 'stock') return ''; const e = eta.get(r.b.id); return e ? `<div style="font-size:0.72rem;overflow-wrap:anywhere;color:${e.kind === 'ready' ? 'var(--success)' : e.kind === 'none' ? 'var(--warning)' : 'var(--text-muted)'}">${escHtml(etaLabel(e, dmy))}</div>` : '' }

  // (v1.0.1736) 🚨 นัดส่งมอบภายใน 3 วัน แต่ขั้นก่อนส่งมอบยังไม่ครบ
  function agendaCard() {
    // (v1.0.1830) 🏖 ใครลาวันนี้ (จากใบลาที่โหลดไว้สำหรับอนุมัติ — ผู้จัดการ/เจ้าของ/แอดมิน)
    let off = []
    try { off = onLeaveToday(apprData.leave || [], today) } catch { off = [] }
    if ((!agenda || !agenda.items.length) && !off.length && !tdPend) return ''
    const it = agenda?.items || []
    const offLine = off.length ? `<div id="cc-off" style="font-size:0.78rem;margin-bottom:6px;overflow-wrap:anywhere">🏖 <b>ลาวันนี้ ${off.length} คน:</b> ${off.map(o => `${escHtml(o.staff)} <span style="color:var(--text-muted)">(${escHtml(o.label)}${o.pending ? ' · รออนุมัติ' : ''})</span>`).join(', ')}</div>` : ''
    return `<div class="card" id="cc-agenda" style="padding:10px 14px;margin-bottom:12px;--tone:var(--primary)">${offLine}
      <div style="display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin-bottom:6px"><b>📅 วันนี้ทั้งร้าน ${it.length} นัด</b>${(agenda?.counts || []).filter(c => c.n).map(c => `<button class="btn btn-ghost btn-sm cc-appr" data-path="${escHtml(c.path)}" style="padding:2px 8px;font-size:0.74rem">${c.icon} ${escHtml(c.label)} <b>${c.n}</b></button>`).join('')}${tdPend ? `<button id="cc-tdpend" class="btn btn-ghost btn-sm cc-appr" data-path="/crm/testdrive?filter=nores" title="ทดลองขับ 7 วันล่าสุดที่ยังไม่บันทึกผล — บันทึกแล้วระบบนัดโทรตามให้" style="padding:2px 8px;font-size:0.74rem;color:var(--warning)">📝 ยังไม่บันทึกผลลองขับ <b>${tdPend}</b></button>` : ''}</div>
      ${it.slice(0, 10).map(x => `<div${x.id ? ` class="cc-row" data-id="${escHtml(x.id)}"` : ''} style="${x.id ? 'cursor:pointer;' : ''}display:flex;gap:8px;padding:4px 0;border-top:1px dashed var(--border);font-size:0.8rem"><span style="width:40px;flex-shrink:0;color:var(--text-muted)">${escHtml(x.time || '—')}</span><span style="min-width:0;overflow-wrap:anywhere">${(AGENDA_KINDS[x.kind] || UNKNOWN_STATUS).icon} ${escHtml(x.text)}${x.who ? ` <span style="color:var(--text-muted);font-size:0.74rem">· ${escHtml(x.who)}</span>` : ''}</span></div>`).join('')}
      ${it.length > 10 ? `<div style="font-size:0.74rem;color:var(--text-muted);margin-top:4px">…และอีก ${it.length - 10} นัด</div>` : ''}
    </div>`
  }
  function riskCard() {
    const list = deliveryRisks(rows, today)
    if (!list.length) return ''
    const when = x => x.inDays === 0 ? 'วันนี้' : x.inDays === 1 ? 'พรุ่งนี้' : dmy(x.b.deliveryDate)
    return `<div class="card" style="padding:10px 14px;margin-bottom:12px;--tone:var(--danger)">
      <div class="dash-h" style="font-weight:700;margin-bottom:6px"><span class="fx-chip fx-chip-sm">🚨</span> นัดส่งมอบใน 3 วัน แต่ยังไม่พร้อม ${list.length} คัน</div>
      ${list.slice(0, 8).map(x => `<div class="cc-row" data-id="${escHtml(x.b.id)}" style="cursor:pointer;padding:5px 0;border-top:1px dashed var(--border);font-size:0.82rem;overflow-wrap:anywhere">
        <b>${escHtml(x.b.bookingNo || '-')}</b> ${escHtml(String(x.b.custName || '').trim().split(/\s+/)[0])} · ${escHtml(x.b.model || '')}${x.b.salesName ? ' · ' + escHtml(x.b.salesName) : ''} <span style="color:var(--danger);font-weight:700;white-space:nowrap">ส่งมอบ${escHtml(when(x))}</span>
        <div style="font-size:0.74rem;color:var(--text-muted)">ขาด: ${x.missing.map(s => `${DEPTS[s.dept]?.icon || ''} ${escHtml(s.label)}${s.note ? ' (' + escHtml(s.note.replace(/^ขาด:\s*/, '')) + ')' : ''}`).join(' · ')}</div></div>`).join('')}
      ${list.length > 8 ? `<div style="font-size:0.74rem;color:var(--text-muted);margin-top:4px">…และอีก ${list.length - 8} คัน</div>` : ''}
    </div>`
  }

  // (v1.0.1750) เส้นแนวโน้มงานค้าง 14 วัน (ภาพ 18:00) ในแต่ละชิปฝ่าย — ชี้ดูตัวเลขรายวัน
  function spark(key, active) {
    const s = trend?.[key]
    if (!s) return ''
    const W = 96, H = 18, max = Math.max(1, ...s.map(p => p.n))
    const x = i => 2 + i * (W - 4) / (s.length - 1), y = n => H - 2 - (n / max) * (H - 4)
    const pts = s.map((p, i) => `${x(i).toFixed(1)},${y(p.n).toFixed(1)}`).join(' ')
    const ink = active ? '#fff' : 'var(--primary)'
    const tip = `แนวโน้ม ${s.length} วัน (ภาพ 18:00): ` + s.map(p => `${dmy(p.date).slice(0, 5)} ${p.n}`).join(' · ')
    return `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${escHtml(tip)}" style="display:block;margin-top:2px;overflow:visible"><title>${escHtml(tip)}</title><polyline points="${pts}" fill="none" stroke="${ink}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" opacity="0.85"/><circle cx="${x(s.length - 1).toFixed(1)}" cy="${y(s[s.length - 1].n).toFixed(1)}" r="2.5" fill="${ink}"/></svg>`
  }

  function render() {
    const counts = deptCounts(rows)
    const lateAll = rows.filter(r => r.current.late).length
    const list = visibleRows()
    const tr = key => { if (!prev) return ''; const m = trendMark(key ? counts[key].n : rows.length, key ? prev.counts[key] : prev.counts.total); return m && m !== '=' ? ` <span style="font-size:0.7rem;font-weight:600;color:${dept === key ? '#fff' : m[0] === '▲' ? 'var(--danger)' : 'var(--success)'}">${m}</span>` : '' }
    const chip = (key, label, n, late) => `<button class="btn btn-sm ${dept === key ? 'btn-primary' : 'btn-secondary'} cc-dept" data-d="${key}" style="display:flex;flex-direction:column;align-items:flex-start;min-width:120px;padding:8px 12px;text-align:left">
        <span style="font-size:0.78rem">${label}</span>
        <span style="font-size:1.2rem;font-weight:800">${n}${tr(key)}${late ? ` <span style="font-size:0.72rem;color:${dept === key ? '#fff' : 'var(--danger)'}">⚠️ ${late}</span>` : ''}</span>${spark(key || 'total', dept === key)}</button>`
    container.innerHTML = `
      <div class="page-content animate-slide fx-page">
        <section class="fx-hero fx-compact">
        <div class="page-header">
          <div>
            <div class="page-title">🛰️ ศูนย์บัญชาการ</div>
            <div class="page-subtitle">ใบจองทุกใบที่ยังเดินอยู่ ค้างที่ฝ่ายไหน และเลยกำหนดหรือยัง · ${rows.length} ใบ${lateAll ? ` · <b style="color:var(--danger)">⚠️ เลยกำหนด ${lateAll}</b>` : ''}</div>
          </div>
          <div class="page-actions">
            <button class="btn btn-ghost btn-sm" id="cc-refresh">🔄 รีเฟรช</button>
            <button class="btn btn-ghost btn-sm" id="cc-tv" title="เปิดค้างบนจอใหญ่ในห้องหลังบ้าน: เต็มจอ + อัปเดตเองทุก 3 นาที">${tvTimer ? '⏹ ปิดจอใหญ่' : '📺 จอใหญ่'}</button>
            ${['manager', 'owner', 'admin'].includes(getState('role') || getState('user')?.role) ? '<button class="btn btn-ghost btn-sm" id="cc-announce" title="ส่งข้อความถึงฝ่าย/ทุกคน ในแอป + LINE">📢 ประกาศ</button>' : ''}
            <button class="btn btn-ghost btn-sm" id="cc-guide" title="คู่มือย่อ: แจ้งฝ่าย · รับเรื่อง · คำสั่ง LINE — คัดลอกส่งกลุ่มทีมได้">📖 วิธีใช้</button>
            <button class="btn btn-ghost btn-sm" id="cc-huddle" title="สรุปเดียวสำหรับประชุมเช้า: ยอด · นัดส่งมอบ · ส่งมอบไม่ทัน · งานค้างรายฝ่าย">🗓️ ประชุมเช้า</button>
            ${isProgramOwner() ? '<button class="btn btn-ghost btn-sm" id="cc-sla" title="ตั้งผู้รับผิดชอบแต่ละฝ่าย และแต่ละขั้นควรเสร็จภายในกี่วัน">⚙️ ตั้งค่าฝ่าย</button>' : ''}
            <button class="btn btn-ghost btn-sm" id="cc-xlsx">📥 Excel</button>
            ${dept && dept !== 'sales' && list.length ? `<button class="btn btn-primary btn-sm" id="cc-bulk" title="ส่งรายการที่เห็นอยู่ทั้งหมดไปให้ฝ่ายนี้ในข้อความเดียว">📣 แจ้งทั้งฝ่าย (${list.length})</button>` : ''}
            <button class="btn btn-secondary btn-sm" id="cc-copy">📋 คัดลอกสรุปส่ง LINE ${dept ? 'ฝ่ายนี้' : 'ทุกฝ่าย'}</button>
          </div>
        </div>
        </section>

        ${approvals.length ? `<div id="cc-appr" style="display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin:-4px 0 12px;padding:8px 12px;border-radius:10px;border:1px solid var(--warning);font-size:0.8rem"><b style="color:var(--warning)">📥 รออนุมัติ ${approvals.reduce((a, c) => a + c.n, 0)}</b>${apprOldest ? `<span style="font-size:0.72rem;color:var(--text-muted)">⏳ ค้างนานสุด ${apprOldest} วัน</span>` : ''}${approvals.map(c => `<button class="btn btn-ghost btn-sm cc-appr" data-path="${escHtml(c.path)}" style="padding:2px 10px;font-size:0.76rem">${c.icon} ${escHtml(c.label)} <b>${c.n}</b></button>`).join('')}<button class="btn btn-primary btn-sm" id="cc-appr-open" style="padding:2px 12px;font-size:0.76rem;margin-left:auto">✅ อนุมัติที่นี่</button></div>` : ''}
        ${((miss) => isProgramOwner() && miss.length ? `<div id="cc-setup-hint" style="cursor:pointer;margin:-4px 0 12px;padding:8px 12px;border-radius:10px;border:1px dashed var(--warning);font-size:0.8rem;color:var(--warning);overflow-wrap:anywhere">⚠️ ฝ่าย${miss.map(k => escHtml(DEPTS[k].label)).join(', ')} ยังไม่มีชื่อผู้รับแจ้ง — กดตรงนี้แล้วแตะชื่อพนักงานใส่ (ครั้งเดียว)</div>` : '')(['admin', 'prep', 'registration'].filter(k => !(deptOwners()[k] || []).length))}
        <div class="cc-depts" style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px">
          ${chip('', '🛰️ ทุกฝ่าย', rows.length, lateAll)}
          ${Object.entries(DEPTS).map(([k, d]) => chip(k, d.icon + ' ' + d.label, counts[k].n, counts[k].late)).join('')}
        </div>
        ${prev ? `<div style="font-size:0.72rem;color:var(--text-muted);margin:-6px 0 10px">▲▼ เทียบกับ${prev.weekAgo ? 'สัปดาห์ก่อน' : 'ภาพล่าสุด'} (${dmy(prev.date)} 18:00) · ▲ งานค้างเพิ่ม ▼ ลดลง</div>` : ''}

        <div class="cc-filter" style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:10px">
          <input id="cc-q" class="input" placeholder="🔍 ค้นหา เลขจอง ชื่อ รุ่น เซลส์" aria-label="ค้นหาเลขใบจอง ชื่อลูกค้า รุ่น หรือเซลส์" value="${escHtml(q)}" style="flex:1;min-width:200px">
          ${((names) => names.length > 1 ? `<select id="cc-seller" class="input" style="max-width:200px"><option value="">👥 ทุกเซลส์</option>${names.map(n => `<option value="${escHtml(n)}"${n === seller ? ' selected' : ''}>${escHtml(n)} (${rows.filter(r => String(r.b.salesName || '').trim() === n).length})</option>`).join('')}</select>` : '')([...new Set(rows.map(r => String(r.b.salesName || '').trim()).filter(Boolean))].sort())}
          ${((n) => n ? `<label style="font-size:0.82rem;display:flex;gap:6px;align-items:center;color:var(--warning)"><input type="checkbox" id="cc-pending" ${pendingOnly ? 'checked' : ''}> ⏳ แจ้งแล้วยังไม่มีคนรับ (${n})</label>` : '')(pendingHandoffs(rows).length)}
          ${((n) => n ? `<label style="font-size:0.82rem;display:flex;gap:6px;align-items:center;color:var(--danger)"><input type="checkbox" id="cc-urgent" ${urgentOnly ? 'checked' : ''}> 🔥 งานด่วน (${n})</label>` : '')(rows.filter(r => r.b.ccUrgent).length)}
          <label style="font-size:0.82rem;display:flex;gap:6px;align-items:center"><input type="checkbox" id="cc-late" ${lateOnly ? 'checked' : ''}> เฉพาะที่เลยกำหนด</label>
        </div>

        ${((e) => e.length ? `<div style="font-size:0.76rem;color:var(--text-muted);margin:-4px 0 10px;overflow-wrap:anywhere">✋ รับเรื่องแจ้งฝ่าย (30 วัน): ${e.map(([k, v]) => `${DEPTS[k].icon} ${escHtml(DEPTS[k].label)} ${v.medianHours != null ? `<b style="color:${v.medianHours > 24 ? 'var(--danger)' : v.medianHours > 8 ? 'var(--warning)' : 'var(--success)'}">~${v.medianHours} ชม.</b>` : ''}${v.pending ? ` <span style="color:var(--warning)">ยังไม่รับ ${v.pending}</span>` : ''}`).join(' · ')}</div>` : '')(Object.entries(ackSpeed).filter(([k, v]) => DEPTS[k] && (v.medianHours != null || v.pending)))}
        ${((ser) => { const tot = ser.reduce((a, x) => a + x.sent, 0); if (!tot) return ''; const acked = ser.reduce((a, x) => a + x.acked, 0); const max = Math.max(1, ...ser.map(x => x.sent)); const W = 14 * ser.length, H = 28
          const bars = ser.map((x, i) => { const h = x.sent ? Math.max(3, Math.round(x.sent / max * (H - 2))) : 0; const tip = `${dmy(x.date).slice(0, 5)}: แจ้ง ${x.sent} · รับ ${x.acked}`; return `<g><title>${escHtml(tip)}</title><rect x="${i * 14}" y="0" width="14" height="${H}" fill="transparent"/>${h ? `<rect x="${i * 14 + 3}" y="${H - h}" width="8" height="${h}" rx="2" fill="var(--primary)"/>` : `<rect x="${i * 14 + 3}" y="${H - 1}" width="8" height="1" fill="var(--border)"/>`}</g>` }).join('')
          return `<div style="display:flex;gap:10px;align-items:flex-end;flex-wrap:wrap;margin:-4px 0 10px;font-size:0.76rem;color:var(--text-muted)"><svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="แจ้งฝ่ายต่อวัน 14 วัน" style="display:block;max-width:100%">${bars}</svg><span>📣 แจ้งฝ่าย 14 วัน <b style="color:var(--text-primary)">${tot}</b> ครั้ง · ✋ รับแล้ว <b style="color:var(--text-primary)">${acked}</b></span></div>` })(ccDailySeries(mineAll, today))}
        ${agendaCard()}
        ${riskCard()}
        ${durationCard()}

        <div style="font-size:0.74rem;color:var(--text-muted);margin-bottom:6px">ลำดับงาน: ข้อมูลครบ → คีย์ระบบแบรนด์ → ไฟแนนซ์/ซื้อสด → ผูกรถ → เตรียมส่งมอบ → ส่งมอบ → ทะเบียน · ✓ เสร็จ · ! เลยกำหนด · • ยังไม่ถึง (ชี้ที่วงกลมเพื่อดูรายละเอียด)</div>

        <div class="card" style="padding:0;overflow:auto">
          ${list.length ? `<style>.cc-cards{display:none}@media (max-width:900px){.cc-table,.cc-cards + .tt-toolbar{display:none}.cc-cards{display:block}}@media (min-width:641px) and (max-width:900px){.cc-cards{display:grid;grid-template-columns:1fr 1fr}.cc-cards .cc-row:nth-child(odd){border-right:1px solid var(--border)}}</style>
          <div class="cc-cards">${list.map(r => `
            <div class="cc-row" data-id="${escHtml(r.b.id)}" style="padding:10px 12px;border-bottom:1px solid var(--border);cursor:pointer${r.current.late ? ';background:color-mix(in srgb, var(--danger) 6%, transparent)' : ''}">
              <div style="display:flex;justify-content:space-between;gap:8px;align-items:flex-start">
                <div style="min-width:0">${r.b.ccUrgent ? '<span title="ด่วน">🔥</span> ' : ''}<b>${escHtml(r.b.bookingNo || '-')}</b> <span style="font-size:0.72rem;color:var(--text-muted)">${escHtml(r.b.status || '')}</span>
                  <div style="font-size:0.82rem;overflow-wrap:anywhere">${escHtml(r.b.custName || '-')}</div>
                  <div style="font-size:0.72rem;color:var(--text-muted)">${escHtml(r.b.model || '')}${r.b.salesName ? ' · ' + escHtml(r.b.salesName) : ''}</div></div>
                <div style="text-align:right;white-space:nowrap;flex-shrink:0"><b style="color:${(r.stuck || 0) >= 7 ? 'var(--danger)' : (r.stuck || 0) >= 3 ? 'var(--warning)' : 'var(--text-primary)'}">${r.stuck != null ? 'ค้าง ' + r.stuck + ' วัน' : '-'}</b><div style="font-size:0.7rem;color:var(--text-muted)">จอง ${r.age != null ? r.age + ' วัน' : '-'}</div></div>
              </div>
              <div style="display:flex;gap:3px;margin:6px 0;flex-wrap:wrap">${r.stages.map(dot).join('')}</div>
              <div style="font-size:0.8rem"><span style="font-weight:700;color:${r.current.late ? 'var(--danger)' : 'var(--text-primary)'}">${(DEPTS[r.dept] || UNKNOWN_STATUS).icon} ${escHtml((DEPTS[r.dept] || UNKNOWN_STATUS).label)}</span> · ${escHtml(r.current.label)}${r.current.note ? ' — ' + escHtml(r.current.note) : ''}</div>${etaLine(r)}
              ${((h) => h ? `<div style="font-size:0.7rem;color:${h.ackAt ? 'var(--success)' : 'var(--text-muted)'}">${escHtml(handoffStatusText(h))}</div>` : '')(lastHandoffFor(r))}
              <button class="btn btn-ghost btn-sm cc-handoff" data-id="${escHtml(r.b.id)}" style="margin-top:4px;padding:2px 8px;font-size:0.74rem">📣 แจ้งฝ่าย</button>${((h) => h && !h.ackAt ? ` <button class="btn btn-ghost btn-sm cc-ack" data-id="${escHtml(r.b.id)}" title="บันทึกว่าฝ่ายนี้รับเรื่องแล้ว (คนที่แจ้งได้รับแจ้งกลับ)" style="margin-top:4px;padding:2px 8px;font-size:0.74rem;color:var(--success)">✋ รับเรื่อง</button>` : '')(lastHandoffFor(r))}
            </div>`).join('')}</div>
          <table class="table cc-table" style="width:100%;min-width:760px;font-size:0.82rem">
            <thead><tr><th>ใบจอง</th><th>ลูกค้า / รถ</th><th>ขั้นงาน</th><th>ค้างที่</th><th style="text-align:right">ค้างขั้นนี้ / จองมา</th></tr></thead>
            <tbody>${list.map(r => `
              <tr class="cc-row" data-id="${escHtml(r.b.id)}" style="cursor:pointer${r.current.late ? ';background:color-mix(in srgb, var(--danger) 6%, transparent)' : ''}">
                <td>${r.b.ccUrgent ? '<span title="ด่วน">🔥</span> ' : ''}<b>${escHtml(r.b.bookingNo || '-')}</b><div style="font-size:0.72rem;color:var(--text-muted)">${escHtml(r.b.status || '')}</div></td>
                <td>${escHtml(r.b.custName || '-')}<div style="font-size:0.72rem;color:var(--text-muted)">${escHtml(r.b.model || '')}${r.b.salesName ? ' · ' + escHtml(r.b.salesName) : ''} · ${formatCurrency(r.b.price || 0)}</div></td>
                <td style="white-space:nowrap">${r.stages.map(dot).join('<span style="display:inline-block;width:6px;height:2px;background:var(--border);vertical-align:middle"></span>')}</td>
                <td><span style="font-weight:700;color:${r.current.late ? 'var(--danger)' : 'var(--text-primary)'}">${(DEPTS[r.dept] || UNKNOWN_STATUS).icon} ${escHtml((DEPTS[r.dept] || UNKNOWN_STATUS).label)}</span>
                  <div style="font-size:0.74rem">${escHtml(r.current.label)}${r.current.note ? ' — ' + escHtml(r.current.note) : ''}</div>${etaLine(r)}
                  ${((h) => h ? `<div style="font-size:0.7rem;color:${h.ackAt ? 'var(--success)' : 'var(--text-muted)'}">${escHtml(handoffStatusText(h))}</div>` : '')(lastHandoffFor(r))}
                  <button class="btn btn-ghost btn-sm cc-handoff" data-id="${escHtml(r.b.id)}" style="margin-top:4px;padding:2px 8px;font-size:0.74rem">📣 แจ้งฝ่าย</button>${((h) => h && !h.ackAt ? ` <button class="btn btn-ghost btn-sm cc-ack" data-id="${escHtml(r.b.id)}" title="บันทึกว่าฝ่ายนี้รับเรื่องแล้ว (คนที่แจ้งได้รับแจ้งกลับ)" style="margin-top:4px;padding:2px 8px;font-size:0.74rem;color:var(--success)">✋ รับเรื่อง</button>` : '')(lastHandoffFor(r))}</td>
                <td style="text-align:right;white-space:nowrap"><b style="color:${(r.stuck || 0) >= 7 ? 'var(--danger)' : (r.stuck || 0) >= 3 ? 'var(--warning)' : 'var(--text-primary)'}">${r.stuck != null ? r.stuck + ' วัน' : '-'}</b><div style="font-size:0.7rem;color:var(--text-muted)">จอง ${r.age != null ? r.age + ' วัน' : '-'}</div></td>
              </tr>`).join('')}</tbody></table>`
          : `<div style="padding:24px;text-align:center;color:var(--success)">✅ ไม่มีงานค้าง${dept ? 'ที่ฝ่าย' + escHtml(DEPTS[dept].label) : ''}${lateOnly ? ' ที่เลยกำหนด' : ''}</div>`}
        </div>
      </div>`

    container.querySelectorAll('.cc-dept').forEach(b => b.addEventListener('click', () => {
      dept = b.dataset.d; try { localStorage.setItem('cc-dept', dept) } catch {}; render()
    }))
    container.querySelector('#cc-dur-toggle')?.addEventListener('click', () => { showDur = !showDur; try { localStorage.setItem('cc-dur', showDur ? '1' : '') } catch {}; render() })
    container.querySelector('#cc-late').addEventListener('change', e => { lateOnly = e.target.checked; render() })
    container.querySelector('#cc-pending')?.addEventListener('change', e => { pendingOnly = e.target.checked; render() })
    container.querySelector('#cc-urgent')?.addEventListener('change', e => { urgentOnly = e.target.checked; render() })
    container.querySelector('#cc-seller')?.addEventListener('change', e => { seller = e.target.value; render() })
    const qi = container.querySelector('#cc-q')
    let t
    qi.addEventListener('input', () => { clearTimeout(t); t = setTimeout(() => { q = qi.value; render(); const n = container.querySelector('#cc-q'); n.focus(); n.setSelectionRange(n.value.length, n.value.length) }, 250) })
    container.querySelectorAll('.cc-row').forEach(tr => tr.addEventListener('click', () => navigate('/crm/bookings?id=' + encodeURIComponent(tr.dataset.id))))
    container.querySelectorAll('.cc-ack').forEach(btn => btn.addEventListener('click', async e => {
      e.stopPropagation(); btn.disabled = true
      const r = rows.find(x => x.b.id === btn.dataset.id)
      try { if (r && await ackHandoff(r.b)) render(); else btn.disabled = false } catch { btn.disabled = false; showToast('บันทึกไม่สำเร็จ ลองใหม่อีกครั้ง', 'error') }
    }))
    // (v1.0.2172) มือถือ: แสดง 15 ใบแรก (เรียงด่วน/ค้างนานก่อน) + ปุ่มดูเพิ่ม
    if (globalThis.document?.documentElement?.dataset?.device === 'mobile') import('../../utils/showMore.js').then(m => m.limitChildren(container.querySelector('.cc-cards'), 15)).catch(() => {})
    container.querySelectorAll('.cc-handoff').forEach(btn => btn.addEventListener('click', e => { e.stopPropagation(); openHandoff(rows.find(r => r.b.id === btn.dataset.id)) }))
    container.querySelector('#cc-refresh').addEventListener('click', async () => { await load(); render() })
    container.querySelector('#cc-tv')?.addEventListener('click', toggleTv)
    container.querySelector('#cc-sla')?.addEventListener('click', openSla)
    container.querySelector('#cc-setup-hint')?.addEventListener('click', openSla)
    container.querySelector('#cc-announce')?.addEventListener('click', openAnnounce)
    container.querySelector('#cc-appr-open')?.addEventListener('click', openApprovals)
    container.querySelectorAll('.cc-appr').forEach(b => b.addEventListener('click', () => navigate(b.dataset.path)))
    container.querySelector('#cc-huddle')?.addEventListener('click', () => {
      const text = morningHuddleText(mineAll, today)
      openModal({
        title: '🗓️ สรุปประชุมเช้า', size: 'md',
        body: `<div style="white-space:pre-wrap;overflow-wrap:anywhere;font-size:0.85rem;line-height:1.6;background:var(--surface-2);border-radius:10px;padding:10px 12px">${escHtml(text)}</div><div style="font-size:0.74rem;color:var(--text-muted);margin-top:6px">ชื่อต้นลูกค้าเท่านั้น ไม่มีเบอร์โทร — วางในกลุ่ม LINE ทีมได้</div>`,
        confirmText: '📋 คัดลอกส่ง LINE',
        onConfirm: () => { copyText(text, '📋 คัดลอกแล้ว — วางในกลุ่ม LINE ทีมได้เลย'); return true },
      })
    })
    container.querySelector('#cc-guide')?.addEventListener('click', () => {
      const text = ccGuideText(location.origin)
      openModal({
        title: '📖 วิธีใช้ศูนย์ประสานงาน', size: 'md',
        body: `<div style="white-space:pre-wrap;overflow-wrap:anywhere;font-size:0.85rem;line-height:1.6;background:var(--surface-2);border-radius:10px;padding:10px 12px">${escHtml(text)}</div>`,
        confirmText: '📋 คัดลอกส่งกลุ่มทีม',
        onConfirm: () => { copyText(text, '📋 คัดลอกแล้ว — วางในกลุ่ม LINE ทีมได้เลย'); return true },
      })
    })
    container.querySelector('#cc-bulk')?.addEventListener('click', openBulk)
    container.querySelector('#cc-xlsx').addEventListener('click', () => {
      const vr = visibleRows()
      if (!vr.length) { showToast('ไม่มีรายการให้ส่งออก', 'warning'); return }
      exportToExcel(commandExportRows(vr), 'ศูนย์บัญชาการ-' + (dept ? DEPTS[dept].label.replace(/\//g, '-') + '-' : '') + today + '.xlsx', 'งานค้าง')
    })
    container.querySelector('#cc-copy').addEventListener('click', () => copyText(deptBriefText(visibleRows(), dept, { today }), '📋 คัดลอกแล้ว — วางในกลุ่ม LINE ทีมได้เลย'))
  }

  // (v1.0.1725) ⚙️ กำหนดเวลาแต่ละขั้น (เจ้าของโปรแกรม) — ช่องว่าง = ค่าเริ่มต้น · มีผลกับศูนย์บัญชาการ เตรียมส่งมอบ และ LINE 09:00
  // (v1.0.1795) 📢 ประกาศถึงฝ่าย/ทุกคน — ในแอป + LINE (คนที่ลงทะเบียน LINE กับ LAMOM แล้ว)
  // (v1.0.1803) ✅ อนุมัติทุกเรื่องในที่เดียว — บันทึกฟิลด์เดียวกับหน้าต้นทาง แล้วแจ้งคนยื่น (ในแอป + LINE)
  async function openApprovals() {
    const { approvalItems, decisionFields, approvalDecisionNotice, waitLabel } = await import('../../utils/approvals.js')
    const { myName } = await import('../../utils/myName.js')
    const meName = String(myName() || '').trim()
    const items = approvalItems(apprData).sort((a, b) => (a.since || '9').localeCompare(b.since || '9')) // ค้างนานสุดขึ้นก่อน
    let changed = false
    const { okToDecide, TOP_ROLES } = await import('../../utils/ownRequest.js'), isTop = TOP_ROLES.includes(getState('role') || getState('user')?.role || '')
    const rowHtml = (x, i) => `<div class="cc-ap-row" data-i="${i}" style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;padding:8px 0;border-bottom:1px solid var(--border)">
        <div style="flex:1 1 180px;min-width:0;font-size:0.82rem"><b>${x.icon} ${escHtml(x.what)}</b>${((w) => w ? ` <span style="white-space:nowrap;font-size:0.7rem;color:${/วัน/.test(w) ? 'var(--warning)' : 'var(--text-muted)'}">⏳ ${w}</span>` : '')(waitLabel(x.since))}<div style="font-size:0.74rem;color:var(--text-muted);overflow-wrap:anywhere">${escHtml(x.who || 'ไม่ระบุชื่อ')}${x.detail ? ' · ' + escHtml(x.detail) : ''}</div><div class="cc-ap-dup" data-k="${escHtml(x.col + '/' + x.id)}"></div></div>
        ${x.who && x.who === meName && !isTop ? '<span style="font-size:0.72rem;color:var(--text-muted)">คำขอของคุณเอง</span>' : `<span style="display:flex;gap:6px"><button class="btn btn-success btn-xs cc-ap-ok" data-i="${i}">✅ อนุมัติ</button><button class="btn btn-ghost btn-xs cc-ap-no" data-i="${i}" style="color:var(--danger)">❌</button></span>`}
      </div>`
    const { el } = openModal({
      title: `📥 รออนุมัติ ${items.length} รายการ`, size: 'md',
      body: items.length ? `<div style="font-size:0.74rem;color:var(--text-muted);margin-bottom:4px">กดแล้วบันทึกทันที และแจ้งคนยื่นในแอป + LINE</div>${items.map(rowHtml).join('')}` : '<div style="padding:12px 0;color:var(--text-muted)">✅ ไม่มีเรื่องรออนุมัติ</div>',
      confirmText: 'ปิด',
      onConfirm: () => { if (changed) load().then(render); return true },
      onClose: () => { if (changed) load().then(render) },
    })
    // (v1.0.3332) ใบเบิกที่ยอดซ้ำกับที่จ่ายไปแล้ว ขึ้นเตือนก่อนกดอนุมัติ
    if (items.some(x => ['expense_claims', 'petty_cash', 'expense_approvals'].includes(x.col))) Promise.all([import('../../utils/moneyLoad.js'), import('../../utils/moneyReview.js'), import('../../utils/moneyGuard.js')])
      .then(async ([{ loadMoney }, { pendingDoubles, spendItems }, { budgetGuard }]) => {
        const raw = await loadMoney(['claims', 'petty', 'approvals', 'manual']), w = pendingDoubles(raw), all = spendItems(raw), years = {}
        for (const n of el.querySelectorAll('.cc-ap-dup')) {
          const it = all.find(x => `${x.col}/${x.id}` === n.dataset.k), y = it?.date.slice(0, 4), o = it ? (await (years[y] ||= budgetGuard(y).catch(() => () => null)))(it) : null
          const t = [w[n.dataset.k], o && `จะเกินงบ${o.label}ของเดือน ${Math.round(o.over).toLocaleString('en-US')} บาท`].filter(Boolean)
          if (t.length) { n.textContent = '⚠️ ' + t.join(' · '); n.style.cssText = 'font-size:0.75rem;color:var(--warning);overflow-wrap:anywhere' }
        }
      }).catch(() => {})
    const decide = async (btn, ok) => {
      const x = items[+btn.dataset.i]; if (!x || (ok && !await okToDecide(x.who))) return
      btn.disabled = true
      const by = meName || 'ผู้จัดการ'
      const fields = decisionFields(x.key, ok, by)
      if (x.key === 'mgr' && ok) {
        try {
          const out = await (await import('../../utils/askManager.js')).performRequest(x.doc)
          if (!out.done) {
            await updateDocData(x.col, x.id, { status: 'cancelled', approvedBy: by }); changed = true
            el.querySelector(`.cc-ap-row[data-i="${btn.dataset.i}"]`).innerHTML = `<div style="font-size:0.8rem;color:var(--text-muted)">${escHtml(out.line)}</div>`
            return
          }
        } catch { btn.disabled = false; showToast('บันทึกไม่สำเร็จ ลองใหม่อีกครั้ง', 'error'); return }
      }
      try { await updateDocData(x.col, x.id, fields) } catch { btn.disabled = false; showToast('บันทึกไม่สำเร็จ — ลองอนุมัติที่หน้า' + x.label, 'error'); return }
      changed = true
      const msg = approvalDecisionNotice(x.key, x.doc, ok, by)
      if (msg) notifyTeam(msg).catch(() => {})
      const row = el.querySelector(`.cc-ap-row[data-i="${btn.dataset.i}"]`)
      if (row) row.innerHTML = `<div style="font-size:0.8rem;color:${ok ? 'var(--success)' : 'var(--danger)'}">${ok ? '✅ อนุมัติ' : '❌ ไม่อนุมัติ'} · ${escHtml(x.what)} · ${escHtml(x.who || '')} — แจ้งแล้ว</div>`
    }
    el.querySelectorAll('.cc-ap-ok').forEach(b => b.addEventListener('click', () => decide(b, true)))
    el.querySelectorAll('.cc-ap-no').forEach(b => b.addEventListener('click', () => decide(b, false)))
  }

  function openAnnounce() {
    const quick = ['ประชุมทีม 10:00 น.', 'ช่วยอัปเดตสถานะใบจองให้ครบภายในวันนี้', 'พรุ่งนี้มีส่งมอบหลายคัน เตรียมรถให้พร้อม', 'โปรใหม่เริ่มวันนี้ ดูในแอป']
    const { el, close } = openModal({
      title: '📢 ประกาศถึงทีม', size: 'sm',
      body: `<div style="display:flex;flex-direction:column;gap:10px">
        <select class="input" id="an-dept"><option value="all">👥 ทุกคน</option>${Object.entries(DEPTS).map(([k, d]) => `<option value="${k}">${d.icon} ฝ่าย${escHtml(d.label)}</option>`).join('')}</select>
        <textarea class="input" id="an-note" rows="3" placeholder="ข้อความประกาศ" maxlength="500"></textarea>
        <div style="display:flex;flex-wrap:wrap;gap:6px">${quick.map(q => `<button type="button" class="btn btn-ghost btn-xs an-quick" style="padding:2px 8px;font-size:0.74rem;border:1px solid var(--border);border-radius:999px;white-space:normal;text-align:left">${escHtml(q)}</button>`).join('')}</div>
        <div style="font-size:0.74rem;color:var(--text-muted)">ส่งในแอป (กระดิ่ง) และ LINE ของคนที่ลงทะเบียนไว้ · ไม่ส่งถึงลูกค้า</div>
      </div>`,
      footer: '<button class="btn btn-secondary" id="an-cancel">ยกเลิก</button><button class="btn btn-primary" id="an-send">📢 ส่งประกาศ</button>',
    })
    el.querySelectorAll('.an-quick').forEach(b => b.addEventListener('click', () => { const t = el.querySelector('#an-note'); t.value = b.textContent; t.focus() }))
    el.querySelector('#an-cancel').addEventListener('click', close)
    el.querySelector('#an-send').addEventListener('click', async () => {
      const note = el.querySelector('#an-note').value.trim()
      if (note.length < 2) { showToast('พิมพ์ข้อความก่อน', 'warning'); return }
      const dept = el.querySelector('#an-dept').value
      const me = getState('user') || {}
      const m = announceMessage(dept, note, me.displayName || '')
      try { await notifyTeam({ type: 'announce', title: m.title, body: m.body, link: m.link, roles: m.roles, names: m.names }); showToast('📢 ส่งประกาศแล้ว', 'success'); close() }
      catch { showToast('ส่งไม่สำเร็จ ลองใหม่อีกครั้ง', 'error') }
    })
  }

  async function openSla() {
    const cfg = await loadCommandSla(true)
    const cur = commandSla()
    // (v1.0.1756) รายชื่อพนักงานในแอป ให้แตะเพิ่มเป็นผู้รับผิดชอบได้ (ไม่ต้องพิมพ์)
    const activeUsers = await listDocs('users', [], 'createdAt', 'desc', 500).then(us => us.filter(u => u && !u.deleted && u.active !== false && u.role !== 'pending')).catch(() => [])
    const staffNames = [...new Set(activeUsers.map(u => String(u.displayName || '').trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'th'))
    // (v1.0.1775) ใครได้รับแจ้งอยู่แล้วตามตำแหน่ง (การเงิน = ตำแหน่ง finance · สต็อก = ผู้จัดการ) — ฝ่ายที่ไม่มีใครเลยเตือนให้ใส่ชื่อ
    const byRole = k => { const roles = handoffTarget(k, {}).roles; return activeUsers.filter(u => roles.includes(u.role)).map(u => String(u.displayName || '').trim()).filter(Boolean) }
    const num = (id, val, def) => `<input type="number" min="0" max="365" inputmode="numeric" class="input cc-sla-in" id="${id}" value="${val ?? ''}" placeholder="${def ?? '-'}" style="width:80px;text-align:right">`
    const row = (label, input) => `<div style="display:flex;gap:10px;align-items:center;justify-content:space-between;padding:5px 0;border-bottom:1px dashed var(--border)"><span style="min-width:0;flex:1;font-size:0.82rem">${escHtml(label)}</span>${input}</div>`
    const { el } = openModal({
      title: '⚙️ ผู้รับผิดชอบ & กำหนดเวลา', size: 'md',
      body: `
        <label style="display:flex;gap:10px;align-items:flex-start;padding:8px 10px;border-radius:10px;background:var(--surface-2);margin-bottom:10px;cursor:pointer"><input type="checkbox" id="cc-auto" ${cfg?.autoHandoff ? 'checked' : ''} style="margin-top:3px">
          <span style="font-size:0.82rem"><b>🔁 ส่งต่อฝ่ายถัดไปอัตโนมัติ</b><br><span style="color:var(--text-muted);font-size:0.76rem">เมื่อใบจองผ่านขั้นหนึ่งแล้วไปค้างที่ฝ่ายใหม่ (เช่น ไฟแนนซ์ผ่าน → สต็อกผูกรถ) ระบบแจ้งคนในฝ่ายนั้นเอง และบอกเซลส์เจ้าของใบว่าลูกค้าขยับขั้นแล้ว ทั้งในแอปและ LINE (รวม 1 ข้อความต่อฝ่าย, ตรวจทุก 30 นาที ช่วง 08:00–20:00) · ใช้โควตาข้อความ LINE</span></span></label>
        <div style="display:flex;gap:10px;align-items:center;padding:8px 10px;border-radius:10px;background:var(--surface-2);margin-bottom:10px;flex-wrap:wrap"><span style="font-size:0.82rem;flex:1 1 200px;min-width:0"><b>⏰ เตือนซ้ำเมื่อยังไม่มีคนรับเรื่อง</b><br><span style="color:var(--text-muted);font-size:0.76rem">แจ้งฝ่ายแล้วไม่มีใครกด ✋ เกินกี่ชั่วโมง ระบบเตือนฝ่ายนั้นอีก 1 ครั้ง (คนที่แจ้งได้รู้ด้วย) · 0 = ปิด</span></span><span style="display:flex;gap:6px;align-items:center">${`<input type="number" min="0" max="72" inputmode="numeric" class="input" id="cc-remind" value="${cfg?.ackRemindHours ?? ''}" placeholder="${ACK_REMIND_DEFAULT}" style="width:70px;text-align:right">`}<span style="font-size:0.8rem">ชม.</span></span></div>
        <div class="dash-h" style="font-weight:700;margin:6px 0 2px"><span class="fx-chip fx-chip-sm">👥</span> ผู้รับผิดชอบแต่ละฝ่าย</div>
        <div style="font-size:0.74rem;color:var(--text-muted);margin-bottom:4px">ชื่อพนักงาน (คั่นด้วย ,) ให้ตรงกับชื่อในแอป/ที่ลงทะเบียน LINE — ได้รับ 📣 แจ้งฝ่าย (ในแอป + LINE) และคิวงานฝ่ายใน LINE 09:00 · การเงิน/ผู้จัดการได้ตามตำแหน่งอยู่แล้ว</div>
        ${staffNames.length ? `<div style="font-size:0.74rem;color:var(--text-muted);margin:2px 0 4px">แตะชื่อเพื่อเพิ่มในช่องที่เลือกอยู่ (ช่องที่กดล่าสุด):</div><div style="display:flex;flex-wrap:wrap;gap:4px;margin-bottom:6px">${staffNames.slice(0, 40).map(n => `<button type="button" class="btn btn-ghost btn-xs cc-own-pick" data-n="${escHtml(n)}" style="padding:2px 8px;font-size:0.74rem;border:1px solid var(--border)">${escHtml(n)}</button>`).join('')}</div>` : ''}
        ${Object.entries(DEPTS).filter(([k]) => k !== 'sales').map(([k, d]) => `<div style="display:flex;gap:10px;align-items:center;padding:5px 0;border-bottom:1px dashed var(--border);flex-wrap:wrap"><span style="flex:0 0 150px;font-size:0.82rem">${d.icon} ${escHtml(d.label)}</span><input class="input" id="own-${k}" value="${escHtml(parseOwnerNames(cfg?.owners?.[k]).join(', '))}" placeholder="เช่น ${k === 'admin' ? 'น้องเอ' : k === 'registration' ? 'พี่บี' : 'ชื่อพนักงาน'}" style="flex:1 1 160px;min-width:0">${((r, own) => `<div style="flex:1 1 100%;font-size:0.72rem;color:${r.length || own.length ? 'var(--text-muted)' : 'var(--warning)'}">${r.length ? '✅ ได้รับแจ้งอยู่แล้วตามตำแหน่ง: ' + escHtml(r.slice(0, 6).join(', ')) : own.length ? '' : '⚠️ ยังไม่มีใครรับแจ้งฝ่ายนี้ (นอกจากเซลส์เจ้าของใบ) — แตะชื่อด้านบนเพื่อเพิ่ม'}</div>`)(byRole(k), parseOwnerNames(cfg?.owners?.[k]))}</div>`).join('')}
        <div class="dash-h" style="font-weight:700;margin:12px 0 2px"><span class="fx-chip fx-chip-sm">🛰️</span> ขั้นงานหลัก</div>
        <div style="font-size:0.78rem;color:var(--text-muted);margin-bottom:4px">ใส่จำนวนวัน · เว้นว่าง = ใช้ค่าเริ่มต้น (ตัวเลขจาง) · ใบที่เกินกำหนดจะขึ้นสีแดงในศูนย์บัญชาการ หน้าเตรียมส่งมอบ และ LINE 09:00</div>
        ${CC_SLA_FIELDS.map(f => row(f.label, num('sla-' + f.k, cfg?.sla?.[f.k] ?? (cur[f.k] !== CC_SLA_DEFAULT[f.k] ? cur[f.k] : ''), CC_SLA_DEFAULT[f.k]))).join('')}
        <div class="dash-h" style="font-weight:700;margin:10px 0 2px"><span class="fx-chip fx-chip-sm">🧰</span> เตรียมส่งมอบ — ต้องเสร็จก่อนวันส่งมอบกี่วัน</div>
        ${PREP_STEPS.map(st => row(st.label, num('prep-' + st.f, cfg?.prep?.[st.f] ?? '', PREP_DEFAULT_DUE[st.f]))).join('')}
        <div class="dash-h" style="font-weight:700;margin:10px 0 2px"><span class="fx-chip fx-chip-sm">🪪</span> หลังส่งมอบ — ต้องเสร็จภายในกี่วันหลังส่งมอบ</div>
        ${AFTER_STEPS.map(st => row(st.label, num('after-' + st.f, cfg?.after?.[st.f] ?? '', AFTER_DEFAULT_DUE[st.f]))).join('')}`,
      confirmText: '💾 บันทึก',
      onConfirm: async () => {
        const v = id => { const x = el.querySelector('#' + id)?.value.trim(); return x === '' || x == null ? '' : Math.max(0, Math.min(365, Math.round(Number(x)) || 0)) }
        const next = {
          sla: Object.fromEntries(CC_SLA_FIELDS.map(f => [f.k, v('sla-' + f.k)])),
          prep: Object.fromEntries(PREP_STEPS.map(st => [st.f, v('prep-' + st.f)])),
          after: Object.fromEntries(AFTER_STEPS.map(st => [st.f, v('after-' + st.f)])),
          autoHandoff: !!el.querySelector('#cc-auto')?.checked,
          ackRemindHours: (x => x === '' ? '' : Math.max(0, Math.min(72, Math.round(Number(x)) || 0)))(el.querySelector('#cc-remind')?.value.trim() ?? ''),
          owners: Object.fromEntries(Object.keys(DEPTS).filter(k => k !== 'sales').map(k => [k, parseOwnerNames(el.querySelector('#own-' + k)?.value || '')])),
        }
        try { await saveCommandSla(next) } catch (e) { showToast('บันทึกไม่สำเร็จ: ' + (e?.message || e), 'error'); return false }
        showToast('💾 บันทึกกำหนดเวลาแล้ว', 'success')
        await load(); render()
        return true
      },
    })
    let ownFocus = el.querySelector('[id^="own-"]')
    el.querySelectorAll('[id^="own-"]').forEach(i => i.addEventListener('focus', () => { ownFocus = i }))
    el.querySelectorAll('.cc-own-pick').forEach(btn => btn.addEventListener('click', () => {
      if (!ownFocus) return
      const list = parseOwnerNames(ownFocus.value)
      if (!list.includes(btn.dataset.n)) ownFocus.value = [...list, btn.dataset.n].join(', ')
      ownFocus.focus()
    }))
  }

  // (v1.0.1729) 📣 แจ้งทั้งฝ่าย — ข้อความเดียวรวมทุกใบที่เห็นอยู่ (ตามตัวกรอง) + จดว่าแจ้งแล้วในแต่ละใบ
  function openBulk() {
    const vr = visibleRows().filter(r => r.dept === dept)
    if (!vr.length) return
    const d = DEPTS[dept]
    const preview = bulkHandoffMessage(vr, dept)
    const { el } = openModal({
      title: `📣 แจ้งทั้งฝ่าย${escHtml(d.label)}`, size: 'sm',
      body: `<div style="font-size:0.82rem;line-height:1.6"><div style="font-weight:700">${escHtml(preview.title)}</div>
        <div style="white-space:pre-wrap;max-height:220px;overflow:auto;color:var(--text-muted);font-size:0.78rem;margin:6px 0;padding:6px 8px;border-radius:8px;background:var(--surface-2)">${escHtml(preview.body)}</div>
        <label class="input-label">ข้อความเพิ่มเติม (ไม่บังคับ)</label>
        <textarea id="cc-bulk-note" class="input" rows="2" placeholder="เช่น ช่วยเร่งให้ทันส่งมอบสิ้นเดือน"></textarea>
        <div style="font-size:0.74rem;color:var(--text-muted);margin-top:6px">ส่งข้อความเดียวถึงฝ่าย${escHtml(d.label)} (ในแอป + LINE ของผู้รับผิดชอบ) และจดว่า "แจ้งแล้ว" ในทุกใบ — คนในฝ่ายกด ✋ รับเรื่องทีละใบได้</div></div>`,
      confirmText: `📣 ส่ง ${vr.length} ใบ`,
      onConfirm: async () => {
        const note = (el.querySelector('#cc-bulk-note')?.value || '').trim().slice(0, 300)
        const msg = bulkHandoffMessage(vr, dept, note)
        const me = getState('user')
        const by = me?.displayName || me?.email?.split('@')[0] || ''
        try {
          const t = handoffTarget(dept, {})
          await notifyTeam({ type: 'handoff', title: msg.title, body: msg.body, link: msg.link, roles: t.roles, names: t.names })
        } catch (e) { showToast('ส่งแจ้งไม่สำเร็จ: ' + (e?.message || e), 'error'); return false }
        const at = new Date().toISOString()
        let ok = 0
        for (const r of vr) {
          const lastHandoff = { dept, at, by, byUid: me?.uid || '', note, bulk: true }
          const handoffLog = appendHandoffLog((await freshHandoff(r.b)).log, { t: 'send', dept, at, by, note })
          try { await updateDocData('bookings', r.b.id, { lastHandoff, handoffLog }); r.b.lastHandoff = lastHandoff; r.b.handoffLog = handoffLog; ok++ } catch {}
        }
        showToast(`📣 แจ้งฝ่าย${d.label}แล้ว ${ok} ใบ`, 'success')
        render()
        return true
      },
    })
  }

  const openHandoff = r => openHandoffModal(r, { onDone: render })

  // (v1.0.1815) 📺 จอใหญ่: เต็มจอ + อัปเดตเองทุก 3 นาที (เฉพาะตอนเปิดโหมดนี้ — ประหยัดการอ่านข้อมูล) · ออกจากหน้า = หยุดเอง
  let tvTimer = null
  function stopTv() { if (tvTimer) { clearInterval(tvTimer); tvTimer = null } }
  function toggleTv() {
    if (tvTimer) { stopTv(); try { if (document.fullscreenElement) document.exitFullscreen?.() } catch {} render(); return }
    const gen = container.__routerGen
    tvTimer = setInterval(async () => {
      if (!container.isConnected || container.__routerGen !== gen) { stopTv(); return }
      if (document.hidden) return
      await load(); if (tvTimer) render()
    }, 180000)
    try { document.documentElement.requestFullscreen?.().catch?.(() => {}) } catch {}
    render()
  }

  container.innerHTML = '<div class="page-content"><div class="skeleton" style="height:160px;border-radius:12px"></div></div>'
  await load()
  render()
  return () => stopTv()
}
