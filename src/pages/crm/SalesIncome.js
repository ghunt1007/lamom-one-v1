import { carOf } from '../../utils/carLabel.js'
// สรุปรายได้รายเซลส์ — Route: /crm/sales-income
// รวมรายได้/คอมที่กรอกไว้ในใบจองของคันที่ส่งมอบในเดือนที่เลือก แยกตามเซลส์ (ดูสูตรใน utils/salesIncome.js)
// เซลส์ทั่วไปเห็นเฉพาะของตัวเอง/ลูกทีม ตามกติกาเดียวกับหน้าใบจอง (getVisibilityScope)
import { listAllDocs, listDocs, readDoc, setDocData } from '../../core/db.js'
import { companyScopeFilters } from '../../core/companyScope.js'
import { getVisibilityScope, scopeIncludesRecord } from '../../core/hierarchy.js'
import { showToast, getState } from '../../core/store.js'
import { openModal } from '../../utils/modal.js'
import { SALES_TARGETS_COLLECTION, targetFor, goalProgress } from '../../utils/salesTargets.js'
import { formatCurrency, formatDate, todayBangkok } from '../../utils/format.js'
import { exportToExcel } from '../../utils/importExport.js'
import { summarizeSalesIncome, lastMonths, undatedDeliveries } from '../../utils/salesIncome.js'
import { incomeForecast, incomeForecastNote } from '../../utils/incomeForecast.js'
import { askDeliveryIncome, needsIncome } from '../../utils/deliveryIncome.js'
import { followupDiscipline, monthRange } from '../../utils/followupDiscipline.js'
import { speedToLead } from '../../utils/speedToLead.js'
import { lostBySeller } from '../../utils/lostReason.js'
import { lineRegistrationStatus } from '../../utils/lineRegistration.js'
import { getSalesStaff } from '../../data/masterData.js'
import { escHtml as __escA } from '../../utils/escape.js'
import { escHtml } from '../../utils/escape.js'

const TH_MONTHS = ['มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน', 'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม']
const monthLabel = ym => { const [y, m] = ym.split('-').map(Number); return `${TH_MONTHS[m - 1]} ${y + 543}` }

export default async function SalesIncomePage(container) {
  const myGen = container.__routerGen
  let month = todayBangkok().slice(0, 7)
  let bookings = []
  const open = new Set()
  let targets = {}
  let prevTargets = {}
  const role = getState('role') || getState('user')?.role || 'staff'
  const canSetTarget = ['owner', 'admin', 'manager'].includes(role)
  let monthFollowups = null // null = โหลดไม่ได้ (ไม่แสดงส่วนวินัยการติดตาม)
  let recentCustomers = null // ลูกค้าล่าสุด (ใช้วัดความเร็วติดต่อ Lead ใหม่) — null = โหลดไม่ได้
  async function loadTargets() {
    try { targets = (await readDoc(SALES_TARGETS_COLLECTION, month))?.targets || {} } catch { targets = {} }
    // (v1.0.2422) เดือนนี้ยังไม่ตั้งเป้ารายคน → เสนอ "ใช้เป้าเดือนก่อน" กดเดียว (ขึ้นเดือน/ปีใหม่เป้าว่างทุกครั้ง)
    prevTargets = {}
    if (canSetTarget && !Object.values(targets).some(v => Number(v) > 0)) {
      const [y, m] = month.split('-').map(Number), pm = m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`
      try { prevTargets = Object.fromEntries(Object.entries((await readDoc(SALES_TARGETS_COLLECTION, pm))?.targets || {}).filter(([, v]) => Number(v) > 0)) } catch { prevTargets = {} }
    }
    // นัดติดตามที่ครบกำหนดในเดือนที่เลือก (กรองช่วงบน dueDate ใช้ index เดิม companyId+dueDate)
    try {
      const [from, to] = monthRange(month)
      monthFollowups = (await listDocs('followups', [...companyScopeFilters(), ['dueDate', '>=', from], ['dueDate', '<=', to]], 'dueDate', 'asc', 5000))
        .filter(f => scopeIncludesRecord(scope, f.salesperson, f))
    } catch { monthFollowups = null }
  }

  container.innerHTML = `<div class="page-content"><div class="empty-state"><div class="empty-icon">⏳</div><div class="empty-title">กำลังโหลด...</div></div></div>`
  const scope = await getVisibilityScope()
  // ใครลงทะเบียนรับงานทาง LINE แล้วบ้าง (เฉพาะหัวหน้า/เจ้าของ — ใช้ตามให้เซลส์ลงทะเบียนให้ครบ)
  let lineRegs = null
  if (canSetTarget) { try { lineRegs = await listDocs('line_sales_targets', [], 'registeredAt', 'desc', 500) } catch { lineRegs = null } }
  try {
    recentCustomers = (await listDocs('customers', companyScopeFilters(), 'createdAt', 'desc', 1000))
      .filter(c => !c.deleted && scopeIncludesRecord(scope, c.assignedTo, c))
  } catch { recentCustomers = null }
  try {
    bookings = (await listAllDocs('bookings', companyScopeFilters(), 'createdAt', 'desc', 500))
      .filter(b => !b.deleted && scopeIncludesRecord(scope, b.salesName, b))
  } catch { showToast('โหลดใบจองไม่สำเร็จ', 'error') }
  await loadTargets()
  if (container.__routerGen !== myGen) return

  function render() {
    const { rows, total } = summarizeSalesIncome(bookings, month)
    // เซลส์ที่ตั้งเป้าไว้แต่ยังไม่มีจอง/ส่งมอบในเดือนนี้ ให้ขึ้นแถวด้วย (เห็นว่ายังเป็น 0)
    Object.entries(targets).forEach(([n, v]) => {
      if (Number(v) > 0 && !rows.some(r => targetFor({ [n]: 1 }, r.name)) && scopeIncludesRecord(scope, n, {})) {
        rows.push({ name: n, booked: 0, cancelled: 0, delivered: 0, missing: 0, marginLeft: 0, com70: 0, comFinance: 0, income: 0, cars: [] })
      }
    })
    // เทียบเดือนก่อน (รายได้และจำนวนคันส่งมอบ) — ช่วยดูว่าใครกำลังขึ้น/ลง
    const prevMonth = lastMonths(month, 2)[1]
    const prev = summarizeSalesIncome(bookings, prevMonth)
    const prevOf = name => prev.rows.find(p => targetFor({ [p.name]: 1 }, name)) || { income: 0, delivered: 0 }
    const delta = (cur, old, money) => {
      if (cur === old) return ''
      const up = cur > old
      return `<div style="font-size:0.66rem;font-weight:600;color:var(--${up ? 'success' : 'danger'})">${up ? '▲' : '▼'} ${money ? formatCurrency(Math.abs(cur - old)) : Math.abs(cur - old)}</div>`
    }
    const teamTarget = rows.reduce((t, r) => t + targetFor(targets, r.name), 0)
    // 🔮 คาดรายได้สิ้นเดือน — เฉพาะเดือนปัจจุบัน และเมื่อมีประวัติรายได้พอ (ไม่พอ = ไม่แสดง)
    let ifc = null
    if (month === todayBangkok().slice(0, 7)) { try { ifc = incomeForecast({ bookings, today: todayBangkok() }) } catch { ifc = null } }
    const goalCell = r => {
      const t = targetFor(targets, r.name)
      const g = goalProgress(r.delivered, t)
      const edit = canSetTarget && !r.name.startsWith('(') ? ` <button class="btn btn-ghost btn-xs si-target" data-n="${escHtml(r.name)}" title="ตั้งเป้า">✏️</button>` : ''
      if (!t) return `<span style="color:var(--text-muted)">—</span>${edit}`
      return `<div style="display:flex;align-items:center;gap:6px;justify-content:flex-end"><span style="font-weight:700;color:var(--${g.color})">${r.delivered}/${t}</span><div style="width:50px;height:6px;background:var(--surface-2);border-radius:3px"><div style="height:100%;width:${Math.min(100, g.pct)}%;background:var(--${g.color});border-radius:3px"></div></div>${edit}</div>`
    }
    const undatedCard = () => {
      const list = undatedDeliveries(bookings)
      if (!list.length) return ''
      return `<div class="card" style="padding:12px 16px;margin-top:16px;--tone:var(--warning);font-size:0.8rem">
        <div class="dash-h" style="font-weight:700;margin-bottom:4px"><span class="fx-chip fx-chip-sm">⚠️</span> ส่งมอบแล้ว ${list.length} คัน แต่ไม่มีวันตัดตัวเลข/วันส่งมอบจริง — ยังไม่ถูกนับในยอดของเดือนไหน</div>
        <div style="color:var(--text-2)">${list.slice(0, 10).map(b => `${escHtml(b.custName || 'ลูกค้า')}${b.bookingNo ? ` (${escHtml(b.bookingNo)})` : ''} · ${escHtml(b.salesName || '—')}`).join(' · ')}${list.length > 10 ? ` · …และอีก ${list.length - 10} คัน` : ''}</div>
        <div style="color:var(--text-muted);margin-top:4px">แก้ได้ที่หน้าใบจอง → แก้ไข → ใส่ "วันตัดรถ" หรือ "วันส่งมอบจริง"</div></div>`
    }
    const disciplineCard = () => {
      if (!monthFollowups) return ''
      const list = followupDiscipline(monthFollowups, month, todayBangkok())
      if (!list.length) return ''
      return `<div class="card" style="padding:0;overflow:hidden;margin-top:16px">
        <div style="padding:12px 16px;font-weight:700">📞 การติดตามลูกค้า${escHtml(monthLabel(month))} <span style="font-weight:400;font-size:0.75rem;color:var(--text-muted)">นัดที่ครบกำหนดแล้ว — ทำแล้วกี่ % (นัดที่ระบบปิดเองไม่นับ)</span></div>
        <div class="table-wrap"><table>
          <thead><tr><th>เซลส์</th><th style="text-align:right">ครบกำหนด</th><th style="text-align:right">ทำแล้ว</th><th style="text-align:right">ค้าง (เลยกำหนด)</th><th style="text-align:right">ทำแล้ว %</th></tr></thead>
          <tbody>${list.map(r => `<tr>
            <td style="font-weight:600">${escHtml(r.name)}</td><td style="text-align:right">${r.due}</td><td style="text-align:right">${r.done}</td>
            <td style="text-align:right;${r.overdue ? 'color:var(--danger);font-weight:700' : ''}">${r.overdue}</td>
            <td style="text-align:right;font-weight:800;color:var(--${r.rate === null ? 'text-muted' : r.rate >= 80 ? 'success' : r.rate >= 50 ? 'warning' : 'danger'})">${r.rate === null ? '—' : r.rate + '%'}</td>
          </tr>`).join('')}</tbody></table></div></div>`
    }
    const speedCard = () => {
      if (!recentCustomers) return ''
      const list = speedToLead(recentCustomers, month)
      if (!list.length) return ''
      return `<div class="card" style="padding:0;overflow:hidden;margin-top:16px">
        <div style="padding:12px 16px;font-weight:700">⚡ ความเร็วติดต่อ Lead ใหม่${escHtml(monthLabel(month))} <span style="font-weight:400;font-size:0.75rem;color:var(--text-muted)">ติดต่อครั้งแรก (ทำนัดเสร็จ/บันทึกการคุย/กด "ติดต่อแล้ว") ภายใน 24 ชม. หลังเพิ่ม Lead</span></div>
        <div class="table-wrap"><table>
          <thead><tr><th>เซลส์</th><th style="text-align:right">Lead ใหม่</th><th style="text-align:right">ภายใน 24 ชม.</th><th style="text-align:right">ช้ากว่า</th><th style="text-align:right">ยังไม่ติดต่อ</th><th style="text-align:right">%</th></tr></thead>
          <tbody>${list.map(r => `<tr>
            <td style="font-weight:600">${escHtml(r.name)}</td><td style="text-align:right">${r.total}</td><td style="text-align:right">${r.fast}</td><td style="text-align:right">${r.slow}</td>
            <td style="text-align:right;${r.none ? 'color:var(--danger);font-weight:700' : ''}">${r.none}</td>
            <td style="text-align:right;font-weight:800;color:var(--${r.rate >= 80 ? 'success' : r.rate >= 50 ? 'warning' : 'danger'})">${r.rate}%</td>
          </tr>`).join('')}</tbody></table></div></div>`
    }
    const lostCard = () => {
      if (!recentCustomers) return ''
      const list = lostBySeller(recentCustomers, month)
      if (!list.length) return ''
      return `<div class="card" style="padding:0;overflow:hidden;margin-top:16px">
        <div style="padding:12px 16px;font-weight:700">💔 เสียดีล${escHtml(monthLabel(month))} <span style="font-weight:400;font-size:0.75rem;color:var(--text-muted)">ลูกค้า Lead/Prospect ที่กดเสียดีล แยกตามผู้ดูแล · ดูรายละเอียดที่หน้า Lost Deal</span></div>
        <div class="table-wrap"><table>
          <thead><tr><th>ผู้ดูแล</th><th style="text-align:right">เสียดีล</th><th>เหตุผลหลัก</th></tr></thead>
          <tbody>${list.map(r => `<tr>
            <td style="font-weight:600">${escHtml(r.name)}</td><td style="text-align:right;font-weight:700;color:var(--danger)">${r.total}</td>
            <td style="font-size:0.8rem">${r.top.map(t => `${escHtml(t.label)} ${t.count}`).join(' · ')}</td>
          </tr>`).join('')}</tbody></table></div></div>`
    }
    const lineCard = () => {
      if (!lineRegs) return ''
      const st = lineRegistrationStatus(getSalesStaff().filter(n => scopeIncludesRecord(scope, n, {})), lineRegs)
      // ชื่อที่ไม่ตรงกับใครเลยต้องเทียบกับเซลส์ทุกคน (หัวหน้าทีมเห็นแค่ลูกทีม — คนทีมอื่นไม่ใช่ "ชื่อผิด")
      st.unknown = lineRegistrationStatus(getSalesStaff(), lineRegs).unknown
      const names = list => list.map(n => escHtml(n)).join(', ')
      return `<div style="margin-top:8px">
        <div>✅ ลงทะเบียนแล้ว ${st.registered.length} คน${st.registered.length ? `: ${names(st.registered)}` : ''}</div>
        ${st.missing.length ? `<div style="color:var(--warning)">⏳ ยังไม่ลงทะเบียน ${st.missing.length} คน: ${names(st.missing)}</div>` : ''}
        ${st.unknown.length ? `<div style="color:var(--danger)">⚠️ ชื่อที่ลงทะเบียนไม่ตรงกับเซลส์คนไหน (จะไม่ได้รับงาน ให้พิมพ์ "ยกเลิก" แล้วลงทะเบียนใหม่ด้วยชื่อที่ถูก): ${names(st.unknown)}</div>` : ''}
      </div>`
    }
    const card = (icon, label, value, color, sub = '') => `<div class="card" style="padding:14px 16px">
      <div style="font-size:0.75rem;color:var(--text-muted)">${icon} ${label}</div>
      <div class="kpi-num" style="font-size:1.35rem;font-weight:800;color:var(--${color})">${value}</div>${sub ? `<div style="font-size:0.7rem;color:var(--text-muted)">${sub}</div>` : ''}</div>`
    container.innerHTML = `
      <div class="page-content animate-slide fx-page">
        <section class="fx-hero fx-compact">
        <div class="page-header">
          <div><div class="page-title">💰 รายได้รายเซลส์</div><div class="page-subtitle">ตัวเลขจากใบจองที่ส่งมอบใน${escHtml(monthLabel(month))}</div></div>
          <div class="page-actions">
            <select class="input" id="si-month" style="width:auto">${lastMonths(todayBangkok().slice(0, 7)).map(m => `<option value="${__escA(m)}" ${m === month ? 'selected' : ''}>${monthLabel(m)}</option>`).join('')}</select>
            ${canSetTarget ? `<button class="btn btn-secondary btn-sm si-target" data-n="">🎯 ตั้งเป้า</button>` : ''}
            <button class="btn btn-secondary btn-sm" id="si-export">📥 ส่งออก</button>
          </div>
        </div>
        </section>
        ${Object.keys(prevTargets).length ? `<div class="card" style="padding:12px 16px;margin-bottom:14px;display:flex;gap:10px;align-items:center;flex-wrap:wrap;--tone:var(--primary)">
          <div style="flex:1;min-width:200px"><div style="font-weight:700">🎯 ${escHtml(monthLabel(month))} ยังไม่ได้ตั้งเป้ารายคน</div>
          <div style="font-size:0.8rem;color:var(--text-muted)">เดือนก่อน: ${Object.entries(prevTargets).map(([n, v]) => `${escHtml(n)} ${v}`).join(' · ')} คัน</div></div>
          <button class="btn btn-primary btn-sm" id="si-copy-prev">📋 ใช้เป้าเดือนก่อน</button></div>` : ''}
        <div class="kpi-grid" style="grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:12px;margin-bottom:16px">
          ${card('💰', 'รายได้รวม', formatCurrency(total.income), 'accent', `เดือนก่อน ${formatCurrency(prev.total.income)}`)}
          ${ifc ? `<div class="card" id="si-ifc" style="padding:14px 16px" title="${__escA(incomeForecastNote(ifc))}">
            <div style="font-size:0.75rem;color:var(--text-muted)">🔮 คาดรายได้สิ้นเดือน</div>
            <div class="kpi-num" style="font-size:1.35rem;font-weight:800;color:var(--accent)">≈ ${formatCurrency(ifc.expected)}</div>
            <div style="font-size:0.7rem;color:var(--text-muted)">ช่วง ${formatCurrency(ifc.low)}–${formatCurrency(ifc.high)} · คอมเซลส์ ≈ ${formatCurrency(ifc.com70)}</div></div>` : ''}
          ${card('🚗', 'ส่งมอบ', total.delivered + ' คัน', 'success', `จองใหม่ ${total.booked} คัน${total.cancelled ? ` · ถอนจอง ${total.cancelled} คัน` : ''}${teamTarget ? ` · เป้ารวม ${teamTarget} คัน (${goalProgress(total.delivered, teamTarget).pct}%)` : ''}`)}
          ${card('👤', 'คอมเซลส์', formatCurrency(total.com70), 'primary')}
          ${card('🏦', 'คอมไฟแนนซ์', formatCurrency(total.comFinance), 'primary')}
          ${card('📈', 'มาร์จิ้นคงเหลือ', formatCurrency(total.marginLeft), 'warning')}
          ${total.missing ? card('⚠️', 'ยังไม่กรอกรายได้', total.missing + ' คัน', 'danger', 'กดชื่อเซลส์เพื่อกรอก') : ''}
        </div>
        ${rows.length ? `<div class="card tbl-cards-wrap" style="padding:0;overflow:hidden"><div class="table-wrap"><table class="tbl-cards">
          <thead><tr><th>เซลส์</th><th style="text-align:right">จอง</th><th style="text-align:right">ถอนจอง</th><th style="text-align:right">ส่งมอบ</th><th style="text-align:right">เป้า (คัน)</th><th style="text-align:right">มาร์จิ้นคงเหลือ</th><th style="text-align:right">คอมเซลส์</th><th style="text-align:right">คอมไฟแนนซ์</th><th style="text-align:right">รายได้รวม</th></tr></thead>
          <tbody>${rows.map(r => `
            <tr class="si-row" data-n="${escHtml(r.name)}" style="cursor:pointer">
              <td style="font-weight:700">${open.has(r.name) ? '▾' : '▸'} ${escHtml(r.name)}${r.missing ? ` <span class="badge badge-danger" style="font-size:0.62rem">ยังไม่กรอก ${r.missing}</span>` : ''}</td>
              <td style="text-align:right" data-l="จอง">${r.booked}</td><td style="text-align:right;${r.cancelled ? 'color:var(--danger)' : 'color:var(--text-muted)'}" data-l="ถอน">${r.cancelled}</td><td style="text-align:right" data-l="ส่งมอบ">${r.delivered}${delta(r.delivered, prevOf(r.name).delivered)}</td><td class="si-goal" style="text-align:right" data-l="เป้า">${goalCell(r)}</td>
              <td style="text-align:right" data-l="มาร์จิ้น">${formatCurrency(r.marginLeft)}</td><td style="text-align:right" data-l="คอม">${formatCurrency(r.com70)}</td>
              <td style="text-align:right" data-l="คอมไฟแนนซ์">${formatCurrency(r.comFinance)}</td><td style="text-align:right;font-weight:800;color:var(--accent)" data-l="รวม">${formatCurrency(r.income)}${delta(r.income, prevOf(r.name).income, true)}</td>
            </tr>
            ${open.has(r.name) ? r.cars.map(b => `<tr style="background:var(--surface-2);font-size:0.78rem">
              <td style="padding-left:28px">${escHtml(b.custName || '—')} · ${escHtml(carOf(b) || '—')}<div style="font-size:0.68rem;color:var(--text-muted)">${escHtml(b.bookingNo || '')} · ส่งมอบ ${formatDate(b.cutDate || b.actualDeliveryDate)}</div></td>
              <td><span class="tbl-empty"></span></td><td><span class="tbl-empty"></span></td><td><span class="tbl-empty"></span></td><td><span class="tbl-empty"></span></td>
              <td style="text-align:right" data-l="มาร์จิ้น">${formatCurrency(b.marginLeft || 0)}</td><td style="text-align:right" data-l="คอม">${formatCurrency(b.com70 || 0)}</td><td style="text-align:right" data-l="คอมไฟแนนซ์">${formatCurrency(b.comFinance || 0)}</td>
              <td style="text-align:right">${needsIncome(b) ? `<button class="btn btn-warning btn-xs si-income" data-id="${escHtml(b.id)}">💰 กรอกรายได้</button>` : formatCurrency(b.totalIncome || 0)}</td>
            </tr>`).join('') : ''}`).join('')}
          </tbody></table></div></div>`
        : `<div class="empty-state" style="padding:48px"><div class="empty-icon">💰</div><div class="empty-title">ยังไม่มีรถส่งมอบใน${escHtml(monthLabel(month))}</div></div>`}
        ${undatedCard()}
        ${disciplineCard()}
        ${speedCard()}
        ${lostCard()}
        <div class="card" style="padding:12px 16px;margin-top:16px;font-size:0.8rem;color:var(--text-2)">
          <div class="dash-h" style="font-weight:700;color:var(--text);margin-bottom:6px"><span class="fx-chip fx-chip-sm">📲</span> ให้เซลส์รับเตือนงานค้างทาง LINE ของตัวเองทุก 9 โมงเช้า</div>
          <div style="margin-bottom:8px"><b>เริ่มใช้:</b> ทัก LINE OA ของบริษัท แล้วพิมพ์ <code>ลงทะเบียน ชื่อเซลส์</code> (ชื่อต้องตรงกับชื่อในช่องเซลส์/ผู้ดูแลของแอป เช่น <code>ลงทะเบียน ${escHtml(rows[0]?.name && !rows[0].name.startsWith('(') ? rows[0].name : 'สมชาย')}</code>)</div>
          <div class="si-cmds"><div><code>งาน</code> ดูงานค้างได้ทุกเวลา</div><div><code>พรุ่งนี้</code> งานพรุ่งนี้</div><div><code>ยอด</code> ยอดของตัวเองเดือนนี้</div><div><code>ลีด</code> ลีดที่ยังไม่มีใครติดต่อ</div><div><code>รอรถ</code> ลูกค้ารอรถ</div><div><code>ไฟแนนซ์</code> ใบจองรอไฟแนนซ์</div><div><code>ส่งมอบ</code> นัดส่งมอบ 7 วัน</div><div><code>สต็อก</code> รถพร้อมขายแยกรุ่น/สี</div><div><code>โปร</code> โปรที่ใช้ได้วันนี้</div><div><code>วันหยุด</code> วันหยุด/ธนาคารปิด 60 วัน</div><div><code>งานซ่อม</code> / <code>ครบระยะ</code> งานศูนย์บริการ</div><div><code>หา 08xxxxxxxx</code> ค้นหาลูกค้า</div><div><code>โทรแล้ว 08xxxxxxxx</code> บันทึกว่าติดต่อแล้ว</div><div><code>นัด 08xxxxxxxx พรุ่งนี้</code> นัดติดตาม</div><div><code>เสียดีล 08xxxxxxxx ราคา</code> บันทึกเสียดีล</div><div><code>ร้อน 08xxxxxxxx</code> ตั้งเป็นลูกค้า Hot</div><div><code>คำสั่ง</code> ดูคำสั่งทั้งหมด</div><div><code>ยกเลิก</code> หยุดรับ</div></div>
          ${lineCard()}
        </div>
      </div>`

    container.querySelector('#si-month').addEventListener('change', async e => { month = e.target.value; open.clear(); await loadTargets(); render() })
    container.querySelector('#si-copy-prev')?.addEventListener('click', async e => {
      e.currentTarget.disabled = true
      try {
        await setDocData(SALES_TARGETS_COLLECTION, month, { month, targets: { ...prevTargets } })
        targets = { ...prevTargets }; prevTargets = {}
        showToast('🎯 ใช้เป้าเดือนก่อนแล้ว — แก้รายคนได้ที่ ✏️', 'success'); render()
      } catch { e.currentTarget.disabled = false; showToast('บันทึกไม่สำเร็จ', 'error') }
    })
    container.querySelectorAll('.si-target').forEach(btn => btn.addEventListener('click', e => {
      e.stopPropagation()
      const fixed = btn.dataset.n
      const known = [...new Set(bookings.map(b => (b.salesName || '').trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'th'))
      openModal({
        title: `🎯 เป้าส่งมอบ · ${escHtml(monthLabel(month))}`, size: 'sm',
        body: `<div class="input-group"><label class="input-label">เซลส์</label>${fixed ? `<div style="font-weight:700">${escHtml(fixed)}</div>` : `<input class="input" id="si-target-name" list="si-target-names" placeholder="พิมพ์หรือเลือกชื่อเซลส์" autocomplete="off"><datalist id="si-target-names">${known.map(n => `<option value="${escHtml(n)}">`).join('')}</datalist>`}</div>
          <div class="input-group" style="margin-top:10px"><label class="input-label">จำนวนคันที่ต้องส่งมอบเดือนนี้ (ใส่ 0 = ไม่ตั้งเป้า)</label><input type="number" min="0" class="input" id="si-target-val" value="${fixed ? targetFor(targets, fixed) || '' : ''}"></div>`,
        async onConfirm() {
          const name = fixed || document.getElementById('si-target-name')?.value?.trim()
          if (!name) { showToast('❗ กรุณาใส่ชื่อเซลส์', 'error'); return false }
          const key = Object.keys(targets).find(n => targetFor({ [n]: 1 }, name)) || name
          const v = Math.max(0, parseInt(document.getElementById('si-target-val')?.value, 10) || 0)
          try {
            await setDocData(SALES_TARGETS_COLLECTION, month, { month, targets: { [key]: v } })
            targets = { ...targets, [key]: v }
            showToast('🎯 บันทึกเป้าแล้ว', 'success'); render()
          } catch { showToast('บันทึกไม่สำเร็จ', 'error'); return false }
        },
      })
      setTimeout(() => document.getElementById(fixed ? 'si-target-val' : 'si-target-name')?.focus(), 50)
    }))
    container.querySelector('#si-export').addEventListener('click', () => {
      const out = rows.flatMap(r => r.cars.map(b => ({
        เดือน: month, เซลส์: r.name, เป้า: targetFor(targets, r.name) || '', ลูกค้า: b.custName, รุ่น: carOf(b), เลขจอง: b.bookingNo,
        วันส่งมอบ: b.cutDate || b.actualDeliveryDate, มาร์จิ้นคงเหลือ: b.marginLeft || 0, คอมเซลส์: b.com70 || 0, คอมไฟแนนซ์: b.comFinance || 0, รายได้รวม: b.totalIncome || 0,
      })))
      if (!out.length) { showToast('ยังไม่มีข้อมูลให้ส่งออก', 'warning'); return }
      exportToExcel(out, `sales-income-${month}.xlsx`, 'รายได้รายเซลส์')
    })
    container.querySelectorAll('.si-row').forEach(tr => tr.addEventListener('click', () => {
      const n = tr.dataset.n
      if (open.has(n)) open.delete(n); else open.add(n)
      render()
    }))
    container.querySelectorAll('.si-income').forEach(btn => btn.addEventListener('click', async e => {
      e.stopPropagation()
      const b = bookings.find(x => x.id === btn.dataset.id)
      if (b && await askDeliveryIncome(b)) { showToast('💰 บันทึกรายได้แล้ว', 'success'); render() }
    }))
  }
  render()
}
