import { UNKNOWN_STATUS } from '../../utils/unknownStatus.js'
import { carOf } from '../../utils/carLabel.js'
import { formatCurrency, formatDate, todayBangkok, toDateStr } from '../../utils/format.js'
import { exportToExcel } from '../../utils/importExport.js'
import { showToast } from '../../core/store.js'
import { getSoldData, getCommissionData, listDocs } from '../../core/db.js'
import { companyScopeFilters } from '../../core/companyScope.js'
import { knownGross, costEstimateNote } from '../../utils/saleCost.js'
import { escHtml as __escA } from '../../utils/escape.js'
import { escHtml } from '../../utils/escape.js'
import { kpi } from '../../utils/kpiCard.js'

const REPORT_CATEGORIES = {
  sales:    { label: '💰 ยอดขาย', icon: '💰', color: 'success' },
  service:  { label: '🔧 บริการ', icon: '🔧', color: 'warning' },
  crm:      { label: '👥 CRM', icon: '👥', color: 'primary' },
  hr:       { label: '👤 HR', icon: '👤', color: 'accent' },
  finance:  { label: '💳 การเงิน', icon: '💳', color: 'accent' },
  marketing:{ label: '📣 การตลาด', icon: '📣', color: 'danger' },
}

const REPORT_TEMPLATES = [
  { id:'R001', cat:'sales', name:'รายงานยอดขายรายเดือน', desc:'สรุปยอดขาย จำนวนคัน กำไร Commission แต่ละเดือน', fields:['เดือน','จำนวนคัน','ยอดขาย','ต้นทุน','กำไรรวม','Margin%'] },
  { id:'R002', cat:'sales', name:'ผลงานเซลส์รายคน', desc:'เปรียบเทียบผลงานเซลส์แต่ละคน', fields:['เซลส์','จำนวนคัน','ยอดขาย','Commission'] },
  { id:'R003', cat:'crm', name:'จากลูกค้าใหม่ถึงปิดการขาย', desc:'ลูกค้าหายไปที่ขั้นไหน', fields:[], go:'/analytics/funnel' },
  { id:'R004', cat:'service', name:'งานซ่อมและรายได้ศูนย์', desc:'งานที่ปิดแล้ว รายได้ และประวัติรถแต่ละคัน', fields:[], go:'/service/history' },
  { id:'R005', cat:'finance', name:'กระแสเงินสด', desc:'เงินเข้า เงินออก และยอดคงเหลือแต่ละเดือน', fields:[], go:'/finance/cashflow' },
  { id:'R006', cat:'hr', name:'รายงานการมาทำงาน', desc:'สรุปการมา-ขาด-สาย ของพนักงาน', fields:['พนักงาน','มา','ขาด','สาย','อัตรา%'] },
  { id:'R007', cat:'marketing', name:'ผลตอบแทนแคมเปญ', desc:'งบที่ใช้เทียบลูกค้าและยอดขายที่ได้', fields:[], go:'/marketing/lead-sources' },
  { id:'R008', cat:'sales', name:'ดีลที่เสียไป', desc:'ใบจองที่ถอน พร้อมสาเหตุ', fields:['วันที่','ลูกค้า','รุ่น','สาเหตุ','มูลค่า'] },
]

// Demo data for each report
// (2026-11-02) เอาตัวเลขสมมติออก — รายงานที่ยังไม่มีข้อมูลจริงจะว่าง
const REPORT_DATA = { R001: [], R002: [], R003: [], R004: [], R005: [], R006: [], R007: [], R008: [] }

const MONTHS_TH = ['ม.ค.','ก.พ.','มี.ค.','เม.ย.','พ.ค.','มิ.ย.','ก.ค.','ส.ค.','ก.ย.','ต.ค.','พ.ย.','ธ.ค.']

export default async function ReportCenterPage(container) {
  const myGen = container.__routerGen
  // (v1.0.2467) ปีตามเวลาไทย · เดือน ม.ค. เริ่มช่วงตั้งแต่ต้นปีที่แล้ว (ต้นปีจะได้ไม่เห็นแค่ไม่กี่วัน)
  const YEAR = Number(todayBangkok().slice(0, 4)) || new Date().getFullYear()
  let catFilter = 'all'
  let activeReport = null
  let dateFrom = todayBangkok().slice(5, 7) === '01' ? `${YEAR - 1}-01-01` : `${YEAR}-01-01`
  // เดิม new Date().toISOString().slice(0,10) คืนวันที่ตาม UTC เสมอ ทำให้ "วันนี้" ผิดไป 1 วันทุกครั้งที่
  // เวลาไทยยังไม่ถึง 07:00 น. (เที่ยงคืน UTC ตรงกับเวลาไทย 07:00 น.) — แก้ให้ยึดวันที่ไทยจริงจาก todayBangkok()
  let dateTo = todayBangkok()

  // Live report data — start with demo, overlay real data when available
  const reportData = JSON.parse(JSON.stringify(REPORT_DATA))
  let liveR001 = false, liveR002 = false, liveR006 = false, liveR008 = false
  let salesData = []

  // (v1.0.3281) ตามช่วงวันที่ที่เลือก (นับเป็นเดือน) และ "ยอดขาย" = ราคารถที่ขาย — เดิมรวมทุกเดือนและเอารายได้รวมของเซลส์มาแสดงเป็นยอดขาย
  let comRows = []
  function rebuildR002() {
    const byName = {}
    comRows.filter(c => c.salesName && c.month >= dateFrom.slice(0, 7) && c.month <= dateTo.slice(0, 7)).forEach(c => {
      const r = byName[c.salesName] ||= { เซลส์: c.salesName, จำนวนคัน: 0, ยอดขาย: 0, Commission: 0 }
      r.จำนวนคัน += c.carsSold || 0
      r.ยอดขาย += c.salePriceTotal || 0
      // ค่าคอมจริง = com70 + คอมไฟแนนซ์ (สูตรเดียวกับหน้า Payroll/Analytics)
      r.Commission += (c.com70Total || 0) + (c.comFinanceTotal || 0)
    })
    reportData.R002 = Object.values(byName).sort((a, b) => b.จำนวนคัน - a.จำนวนคัน)
    liveR002 = reportData.R002.length > 0
  }

  function rebuildR001() {
    const inRange = salesData.filter(s => s.date >= dateFrom && s.date <= dateTo)
    if (!inRange.length) { liveR001 = false; reportData.R001 = []; return } // (v1.0.3281) เดิมช่วงที่ขาย 1 คันขึ้นว่าง และช่วงที่ไม่มียอดค้างตัวเลขของช่วงก่อน
    const byMonth = {}, sameYear = dateFrom.slice(0, 4) === dateTo.slice(0, 4)
    inRange.forEach(s => { const mo = String(s.date || '').slice(0, 7); if (/^\d{4}-(0[1-9]|1[0-2])$/.test(mo)) (byMonth[mo] ||= []).push(s) })
    // แยกปีด้วย: เลือกช่วงข้ามปีแล้วเดือนเดียวกันคนละปีต้องไม่รวมกัน · ต้นทุน/กำไรนับเฉพาะคันที่รู้ต้นทุน (saleCost.js)
    const r001 = Object.keys(byMonth).sort().map(mo => {
      const rows = byMonth[mo], g = knownGross(rows), name = MONTHS_TH[Number(mo.slice(5)) - 1]
      return { เดือน: sameYear ? name : `${name} ${(Number(mo.slice(0, 4)) + 543) % 100}`, จำนวนคัน: rows.length, ยอดขาย: rows.reduce((a, s) => a + (s.salePrice || 0), 0),
        ต้นทุน: g.cost ?? '-', กำไรรวม: g.gross ?? '-', 'Margin%': g.pct == null ? '-' : g.pct.toFixed(1) + '%' }
    })
    if (r001.length) { reportData.R001 = r001; liveR001 = true } else { liveR001 = false }
  }

  try {
    const [sales, coms] = await Promise.all([
      getSoldData().catch(() => []),
      getCommissionData().catch(() => []),
    ])
    if (container.__routerGen !== myGen) return
    salesData = sales
    rebuildR001()

    comRows = coms
    rebuildR002()
  } catch {}

  // R006 รายงานการมาทำงาน — สรุปจริงจาก attendance ต่อพนักงาน (มา/ขาด/สาย) ไม่ผูกช่วงวันที่จาก
  // dateFrom/dateTo ของหน้านี้ (เอาข้อมูลทั้งหมดที่มี) เพราะ attendance ยังไม่มีตัวกรองช่วงวันในหน้านี้
  try {
    const attendance = await listDocs('attendance', [], 'date', 'desc', 2000).catch(() => [])
    if (container.__routerGen !== myGen) return
    if (attendance.length) {
      const byStaff = {}
      attendance.forEach(a => {
        const name = a.staffName; if (!name) return
        if (!byStaff[name]) byStaff[name] = { พนักงาน: name, มา: 0, ขาด: 0, สาย: 0, total: 0 }
        byStaff[name].total++
        if (a.status === 'present') byStaff[name].มา++
        else if (a.status === 'late') { byStaff[name].มา++; byStaff[name].สาย++ }
        else if (a.status === 'absent') byStaff[name].ขาด++
      })
      const r006 = Object.values(byStaff).map(s => {
        const { total, ...row } = s
        row['อัตรา%'] = total ? Math.round(row.มา / total * 100) + '%' : '0%'
        return row
      })
      if (r006.length) { reportData.R006 = r006; liveR006 = true }
    }
  } catch {}

  // R008 รายงาน Lost Deal — ใบจองสถานะ "ถอนจอง" จริง (schema เดียวกับ LostDealAnalysis.js) แปลงเป็นแถวรายงาน
  const LOST_REASON_LABELS = {
    price: 'ราคาแพงเกินไป', competitor: 'ไปซื้อคู่แข่ง', model: 'ไม่มีรุ่นที่ต้องการ', finance: 'ไฟแนนซ์ไม่ผ่าน',
    timing: 'ยังไม่พร้อมซื้อ', service: 'ไม่พอใจบริการ', location: 'ไกลเกินไป', changed_mind: 'เปลี่ยนใจ',
    no_contact: 'ติดต่อไม่ได้', other: 'อื่นๆ',
  }
  try {
    const bookings = await listDocs('bookings', companyScopeFilters(), 'createdAt', 'desc', 500).catch(() => [])
    if (container.__routerGen !== myGen) return
    const r008 = bookings
      .filter(b => !b.deleted && b.status === 'ถอนจอง')
      .map(b => ({
        // b.updatedAt/createdAt คือ Firestore serverTimestamp() object เสมอ ไม่ใช่ string — .slice() ตรงๆ
        // จะพัง (เงียบๆ เพราะ block นี้อยู่ใน try/catch) ทำให้รายงานนี้ไม่เคยโชว์ข้อมูลจริงเลยสักครั้ง
        วันที่: b.cutDate || b.bookingDate || toDateStr(b.updatedAt || b.createdAt),
        ลูกค้า: b.custName || '',
        รุ่น: carOf(b),
        สาเหตุ: LOST_REASON_LABELS[b.cancelReason] || 'ไม่ระบุ',
        มูลค่า: b.price || 0,
      }))
    if (r008.length) { reportData.R008 = r008; liveR008 = true }
  } catch {}

  function getFiltered() {
    if (catFilter === 'all') return REPORT_TEMPLATES
    return REPORT_TEMPLATES.filter(r => r.cat === catFilter)
  }

  function renderPage() {
    const filtered = getFiltered()

    container.innerHTML = `
      <div class="page-content animate-slide fx-page">
        <section class="fx-hero fx-compact">
        <div class="page-header">
          <div>
            <div class="page-title">📊 ศูนย์รายงาน</div>
            <div class="page-subtitle">สร้างและ Export รายงาน</div>
          </div>
          <div class="page-actions">
            ${activeReport ? `<button class="btn btn-secondary" id="back-btn">← กลับ</button><button class="btn btn-primary" id="export-report-btn">📥 ส่งออก Excel</button>` : ''}
          </div>
        </div>
        </section>

        ${activeReport ? renderReportView() : renderReportList(filtered)}
      </div>
    `

    document.querySelectorAll('.cat-btn').forEach(b => b.addEventListener('click', () => { catFilter = b.dataset.c; renderPage() }))
    document.querySelectorAll('.open-report-btn').forEach(btn => {
      btn.addEventListener('click', () => { activeReport = REPORT_TEMPLATES.find(r => r.id === btn.dataset.id); renderPage() })
    })
    document.getElementById('back-btn')?.addEventListener('click', () => { activeReport = null; renderPage() })
    document.getElementById('export-report-btn')?.addEventListener('click', () => {
      const data = reportData[activeReport.id] || []
      if (!data.length) return showToast('❗ ไม่มีข้อมูล', 'warning')
      exportToExcel(data, activeReport.name)
      showToast('📥 Export แล้ว!', 'success')
    })
    document.getElementById('date-from')?.addEventListener('change', e => { dateFrom = e.target.value; rebuildR001(); rebuildR002(); renderPage() })
    document.getElementById('date-to')?.addEventListener('change', e => { dateTo = e.target.value; rebuildR001(); rebuildR002(); renderPage() })
  }

  function renderReportList(filtered) {
    return `
      <!-- Category filter -->
      <div class="chip-scroll" style="display:flex;gap:4px;flex-wrap:wrap;margin-bottom:16px;overflow-x:auto">
        <button class="btn btn-sm ${catFilter==='all'?'btn-primary':'btn-secondary'} cat-btn" data-c="all">ทั้งหมด</button>
        ${Object.entries(REPORT_CATEGORIES).map(([k,v]) => `<button class="btn btn-sm ${catFilter===k?'btn-primary':'btn-secondary'} cat-btn" data-c="${k}">${v.label}</button>`).join('')}
      </div>

      <!-- Report cards grid -->
      <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(min(280px, 100%),1fr));gap:12px">
        ${filtered.map(r => {
          const cat = REPORT_CATEGORIES[r.cat] || UNKNOWN_STATUS
          return `<div class="card" style="padding:16px">
            <div style="display:flex;align-items:flex-start;gap:10px;margin-bottom:10px">
              <div style="width:36px;height:36px;border-radius:var(--radius-sm);background:var(--${cat.color}-dim);display:flex;align-items:center;justify-content:center;font-size:1.1rem;flex-shrink:0">${cat.icon}</div>
              <div>
                <div style="font-weight:700;font-size:0.88rem">${escHtml(r.name)}</div>
                <span class="badge badge-${cat.color}" style="font-size:0.62rem">${cat.label}</span>
              </div>
            </div>
            <div style="font-size:0.78rem;color:var(--text-muted);margin-bottom:12px;line-height:1.4">${r.desc}</div>
            ${r.fields.length ? `<div style="font-size:0.72rem;color:var(--text-muted);margin-bottom:10px">${r.fields.join(' · ')}</div>` : ''}
            ${r.go ? `<a class="btn btn-sm btn-primary" href="${r.go}" data-link style="width:100%">📊 เปิดหน้ารายงาน</a>` : `<button class="btn btn-sm btn-primary open-report-btn" data-id="${r.id}" style="width:100%">📊 ดูรายงาน</button>`}
          </div>`
        }).join('')}
      </div>
    `
  }

  function renderReportView() {
    const r = activeReport
    const cat = REPORT_CATEGORIES[r.cat] || UNKNOWN_STATUS
    const data = reportData[r.id] || []
    const isLive = (r.id === 'R001' && liveR001) || (r.id === 'R002' && liveR002) || (r.id === 'R006' && liveR006) || (r.id === 'R008' && liveR008)

    return `
      <div>
        <!-- Report header -->
        <div style="display:flex;align-items:center;gap:12px;margin-bottom:16px;padding:14px 16px;background:var(--surface);border:1px solid var(--border);border-radius:var(--radius-md)">
          <div style="font-size:1.5rem">${cat.icon}</div>
          <div>
            <div style="font-weight:700;font-size:1rem">${escHtml(r.name)}</div>
            <div style="font-size:0.78rem;color:var(--text-muted)">${r.desc}
              ${isLive ? ' <span style="color:var(--success);font-size:0.7rem">● ข้อมูลจริง</span>' : ' <span style="color:var(--text-muted);font-size:0.7rem">● รายงานนี้ยังไม่เชื่อมข้อมูลจริง</span>'}
            </div>
          </div>
          <!-- Date range — มีผลเฉพาะรายงานที่นับตามวันที่ -->
          ${['R001', 'R002'].includes(r.id) ? `
          <div style="margin-left:auto;display:flex;flex-wrap:wrap;align-items:center;gap:8px">
            <input type="date" class="input" id="date-from" value="${__escA(dateFrom)}" style="width:140px">
            <span style="font-size:0.82rem;color:var(--text-muted)">ถึง</span>
            <input type="date" class="input" id="date-to" value="${__escA(dateTo)}" style="width:140px">
          </div>` : ''}
        </div>

        <!-- Summary KPIs (based on data) -->
        ${data.length > 0 ? renderReportKpis(r, data, isLive) : ''}

        <!-- Data table -->
        <div class="card" style="padding:0;overflow:hidden;overflow-x:auto">
          <div class="table-wrap"><table class="table">
            <thead>
              <tr>${r.fields.map(f => `<th>${f}</th>`).join('')}</tr>
            </thead>
            <tbody>
              ${data.map(row => `<tr>${r.fields.map(f => {
                const val = row[f]
                const isNum = typeof val === 'number' && val > 999
                return `<td class="${isNum?'text-right':''}" style="font-size:0.83rem">${isNum ? formatCurrency(val) : (val ?? '-')}</td>`
              }).join('')}</tr>`).join('')}
              ${!data.length ? `<tr><td colspan="${r.fields.length}" style="text-align:center;padding:32px;color:var(--text-muted)">ไม่มีข้อมูลในช่วงที่เลือก</td></tr>` : ''}
            </tbody>
          </table></div>
        </div>

        <!-- Bar chart (simple HTML) -->
        ${data.length > 0 ? renderSimpleChart(r, data) : ''}
      </div>
    `
  }

  function renderReportKpis(r, data, isLive) {
    if (r.id === 'R001') {
      const totSales = data.reduce((a, d) => a + (d.ยอดขาย || 0), 0)
      const totUnits = data.reduce((a, d) => a + (d.จำนวนคัน || 0), 0)
      const shown = salesData.filter(s => s.date >= dateFrom && s.date <= dateTo), g = knownGross(shown)
      return `<div class="kpi-grid" style="grid-template-columns:repeat(4,1fr);margin-bottom:16px">
        ${kpi('🚗 รวมคัน', totUnits + (isLive ? ' ●' : ''), 'primary')}
        ${kpi('💰 ยอดขายรวม', formatCurrency(totSales), 'success')}
        ${kpi('📊 กำไรรวม', g.gross == null ? 'ยังไม่มีต้นทุน' : formatCurrency(g.gross), 'success')}
        ${kpi('📈 กำไรเฉลี่ย', g.pct == null ? '—' : g.pct + '%', 'primary')}
      </div>${costEstimateNote(shown)}`
    }
    if (r.id === 'R002') {
      const totUnits = data.reduce((a, d) => a + (d.จำนวนคัน || 0), 0)
      const totSales = data.reduce((a, d) => a + (d.ยอดขาย || 0), 0)
      const totCom = data.reduce((a, d) => a + (d.Commission || 0), 0)
      return `<div class="kpi-grid" style="grid-template-columns:repeat(3,1fr);margin-bottom:16px">
        ${kpi('🚗 รวมคัน', totUnits + (isLive ? ' ●' : ''), 'primary')}
        ${kpi('💰 ยอดขายรวม', formatCurrency(totSales), 'success')}
        ${kpi('🎯 Commission รวม', formatCurrency(totCom), 'warning')}
      </div>`
    }
    return ''
  }

  function renderSimpleChart(r, data) {
    if (!['R001'].includes(r.id)) return ''
    const maxVal = Math.max(...data.map(d => d.ยอดขาย || 0))
    return `
      <div class="card" style="padding:16px;margin-top:12px">
        <div class="dash-h" style="font-weight:700;margin-bottom:12px"><span class="fx-chip fx-chip-sm">📊</span> Bar Chart — ยอดขายรายเดือน</div>
        <div style="display:flex;align-items:flex-end;gap:6px;height:120px;border-bottom:1px solid var(--border);padding-bottom:8px">
          ${data.map(d => {
            const h = Math.max(4, Math.round((d.ยอดขาย||0) / maxVal * 100))
            return `<div style="flex:1;display:flex;flex-direction:column;align-items:center;gap:3px">
              <div style="font-size:0.58rem;color:var(--text-muted)">${d.ยอดขาย ? (d.ยอดขาย/1000000).toFixed(1) + 'M' : ''}</div>
              <div style="width:100%;height:${h}px;background:var(--primary);border-radius:3px 3px 0 0;opacity:0.8"></div>
            </div>`
          }).join('')}
        </div>
        <div style="display:flex;gap:6px;margin-top:6px">
          ${data.map(d => `<div style="flex:1;text-align:center;font-size:0.65rem;color:var(--text-muted)">${d.เดือน||''}</div>`).join('')}
        </div>
      </div>
    `
  }

  renderPage()
}

