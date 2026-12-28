/**
 * Executive Summary — สรุปผู้บริหารหน้าเดียว
 * Route: /analytics/executive
 */
import { formatCurrency, formatDate, toDateStr, toDate, todayBangkok } from '../../utils/format.js'
import { showToast } from '../../core/store.js'
import { openModal } from '../../utils/modal.js'
import { getSoldData, getCommissionData, listLive } from '../../core/db.js'
import { exportToExcel } from '../../utils/importExport.js'
import { companyScopeFilters } from '../../core/companyScope.js'
import { saleCost, costEstimateNote } from '../../utils/saleCost.js'
import { escHtml } from '../../utils/escape.js'
import { PUBLIC_ORIGIN } from '../../utils/publicLinks.js'

const SUMMARY = {
  month: '',
  sales: { actual: 0, target: 0, revenue: 0, lastMonth: 0 },
  // (v1.0.1308) null = ยังไม่มีข้อมูลจริง → แสดง "-" (เดิมเป็น 0 + ป้าย "ตัวอย่าง")
  service: { jobs: null, revenue: null, csat: null },
  finance: { grossProfit: 0, netProfit: 0, margin: 0, cashflow: 0, ar: null },
  people: { headcount: null, attendance: null, topSales: '-', topTech: '-' },
}

// ตัวอย่างล้วน — ใช้เฉพาะตอนยังไม่มีข้อมูลจริงพอจะคำนวณ (บริษัทใหม่/ยังไม่มีข้อมูล) ก่อน v1.0.360 สามค่านี้
// เป็นข้อความแต่งขึ้นตายตัวเสมอแม้หน้าจะติด badge "● ข้อมูลจริง" แล้วก็ตาม (มีชื่อลูกค้า/รถ/วันที่สมมติปนอยู่
// ด้วย) — ตอนนี้คำนวณจากสัญญาณจริงข้ามหลายโมดูล (ดู computeRealSignals() ด้านล่าง) เหมือนวิธีที่
// LamiBrain.js's computeInsights() ใช้อยู่แล้ว ไม่มีสัญญาณจริงข้อไหนเจอก็ปล่อยว่าง ไม่เติมของปลอมมาแทน
// (v1.0.1307) เอาข้อความตัวอย่าง (ยอดขาย 41/39 คัน, หนี้ร้าน XYZ, สั่งรถ ฿13.1M ฯลฯ) ออก — เดิมโชว์เมื่อยังไม่มียอดขาย
// เดือนนี้ และไม่มีป้ายบอกว่าเป็นตัวอย่าง · ไม่มีสัญญาณจริง = ว่าง

// คำนวณ Highlights/Concerns/Decisions จริงข้ามหลายโมดูล (สต็อกรถค้าง, งานซ่อมค้าง, หนี้ค้าง 60+ วัน, PO
// รออนุมัติ, ประกันใกล้หมด, CSAT เดือนนี้, รุ่นขายดีสุด) — คืนค่าเป็น [] ถ้าไม่พบสัญญาณจริงข้อนั้นๆ (ไม่เติม
// ของปลอมมาแทนที่ว่าง) ตามเกณฑ์เดียวกับ LamiBrain.js's computeInsights()
async function computeRealSignals(currSales, growth) {
  const highlights = [], concerns = [], decisions = []
  const now = new Date()

  if (growth > 0) highlights.push({ icon: '📈', text: `ยอดขายเดือนนี้โต ${growth}% จากช่วงเดียวกันเดือนก่อน` })
  if (currSales.length) {
    const byModel = {}
    currSales.forEach(s => { const k = ((s.brand||'')+' '+(s.model||'')).trim() || '-'; byModel[k] = (byModel[k]||0) + 1 })
    const [topModel, topUnits] = Object.entries(byModel).sort((a,b) => b[1]-a[1])[0] || []
    if (topModel && topUnits >= 2) highlights.push({ icon: '🏆', text: `${escHtml(topModel)} ขายดีสุดเดือนนี้ (${topUnits} คัน)` })
  }

  try {
    const csat = await listLive('csat', [], 'createdAt', 'desc', 500)
    const thisMo = `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}`
    const moCsat = csat.filter(f => !f.deleted && toDateStr(f.createdAt).startsWith(thisMo) && Number(f.csat || f.csatScore) >= 1) // ไม่มีคะแนน = ไม่นับ
    if (moCsat.length >= 3) {
      const avg = Math.round(moCsat.reduce((a,f) => a + Number(f.csat || f.csatScore), 0) / moCsat.length / 5 * 100)
      if (avg >= 85) highlights.push({ icon: '⭐', text: `CSAT เดือนนี้ ${avg}% จาก ${moCsat.length} รีวิว` })
      else if (avg < 70) concerns.push({ icon: '⭐', text: `CSAT เดือนนี้ ${avg}% ต่ำกว่าปกติ (${moCsat.length} รีวิว)`, action: 'ตรวจสอบรีวิวล่าสุดที่หน้า CSAT / NPS' })
    }
  } catch {}

  try {
    const vehicles = await listLive('vehicles', companyScopeFilters(), 'arrivedAt', 'asc', 500)
    const aging = vehicles.filter(v => !v.deleted && (v.status === 'available' || v.status === 'demo') && v.arrivedAt && (now - new Date(v.arrivedAt)) / 86400000 > 90)
    if (aging.length) {
      const value = aging.reduce((a,v) => a + (v.price || 0), 0)
      concerns.push({ icon: '📦', text: `รถค้างสต็อกเกิน 90 วัน ${aging.length} คัน มูลค่า ${formatCurrency(value)}`, action: 'พิจารณาโปรโมชั่นระบายสต็อก' })
    }
  } catch {}

  try {
    const jobs = await listLive('job_cards', companyScopeFilters(), 'createdAt', 'desc', 500)
    // j.createdAt คือ Firestore serverTimestamp() object — new Date() ตรงๆ ได้ Invalid Date เงียบๆ (ไม่ throw)
    // ทำให้เงื่อนไขนี้เป็น false เสมอ (เทียบกับ NaN ได้ false ทุกครั้ง) งานค้างนานแค่ไหนก็ไม่เคยถูกนับว่า "เกิน 5 วัน"
    const overdue = jobs.filter(j => {
      if (j.status === 'done' || j.status === 'closed') return false
      const d = toDate(j.createdAt)
      return d && (now - d) / 86400000 > 5
    })
    if (overdue.length) concerns.push({ icon: '🔧', text: `งานซ่อมค้างเกิน 5 วัน ${overdue.length} งาน`, action: 'ติดตามความคืบหน้ากับหัวหน้าช่าง' })
  } catch {}

  try {
    const debts = await listLive('debts', companyScopeFilters(), 'dueDate', 'asc', 500)
    const critical = debts.filter(d => d.status === 'overdue90')
    if (critical.length) {
      const amt = critical.reduce((a,d) => a + (d.amount || 0), 0)
      concerns.push({ icon: '💳', text: `หนี้ค้างเกิน 60 วัน ${critical.length} ราย รวม ${formatCurrency(amt)}`, action: 'ผู้จัดการติดตามเอง / พิจารณาแนวทางกฎหมาย' })
    }
  } catch {}

  try {
    const orders = await listLive('purchase_orders', companyScopeFilters(), 'requestDate', 'desc', 200)
    const pending = orders.filter(o => o.status === 'pending')
    if (pending.length) {
      const amt = pending.reduce((a,o) => a + (o.amount || 0), 0)
      decisions.push({ title: `อนุมัติ PO ที่รออยู่ ${pending.length} รายการ`, detail: `รวม ${formatCurrency(amt)}`, deadline: 'เร็วที่สุด' })
    }
  } catch {}

  try {
    const policies = await listLive('insurance_policies', [], 'endDate', 'asc', 200)
    const soon = policies.filter(p => p.status !== 'cancelled' && p.endDate && (new Date(p.endDate) - now) / 86400000 <= 30 && (new Date(p.endDate) - now) / 86400000 >= 0)
    if (soon.length) decisions.push({ title: `ต่อประกันที่ใกล้หมดอายุ ${soon.length} กรมธรรม์`, detail: soon.slice(0,3).map(p => escHtml(p.vehiclePlate || p.policyNo || '-')).join(', '), deadline: 'ภายใน 30 วัน' })
  } catch {}

  return { highlights, concerns, decisions }
}

export default async function ExecutiveSummaryPage(container) {
  const myGen = container.__routerGen
  let summary = JSON.parse(JSON.stringify(SUMMARY))
  let dataSource = 'demo'
  let real = { highlights: [], concerns: [], decisions: [] }

  // (v1.0.1308) ชื่อเดือนตามเวลาไทยเสมอ (เดิม hardcode "มิถุนายน 2569" ถ้ายอดขายยังไม่ถึง 2 คัน)
  const THAI_MO = ['','ม.ค.','ก.พ.','มี.ค.','เม.ย.','พ.ค.','มิ.ย.','ก.ค.','ส.ค.','ก.ย.','ต.ค.','พ.ย.','ธ.ค.']
  const ym = todayBangkok().slice(0, 7)
  summary.month = `${THAI_MO[+ym.slice(5)]} ${+ym.slice(0, 4) + 543}`
  // ศูนย์บริการ/ทีมงาน/ลูกหนี้ จากข้อมูลจริง (อ่านไม่ได้ = คงเป็น "-")
  await Promise.all([
    listLive('job_cards', companyScopeFilters(), 'createdAt', 'desc', 500).then(jobs => {
      summary.service.jobs = jobs.filter(j => !j.deleted && toDateStr(j.createdAt).startsWith(ym)).length
    }).catch(() => {}),
    listLive('csat', [], 'createdAt', 'desc', 500).then(rows => {
      const sc = rows.filter(f => !f.deleted && toDateStr(f.createdAt).startsWith(ym)).map(f => Number(f.csat || f.csatScore)).filter(n => n >= 1 && n <= 5)
      if (sc.length) summary.service.csat = (sc.reduce((a, n) => a + n, 0) / sc.length).toFixed(1)
    }).catch(() => {}),
    listLive('staff', companyScopeFilters(), 'createdAt', 'desc', 500).then(st => {
      const live = st.filter(x => !x.deleted && x.status !== 'resigned' && x.status !== 'inactive')
      if (live.length) summary.people.headcount = live.length
    }).catch(() => {}),
    listLive('debts', companyScopeFilters(), 'dueDate', 'asc', 500).then(ds => {
      summary.finance.ar = ds.filter(d => !d.deleted && d.status !== 'paid').reduce((a, d) => a + (Number(d.amount) || 0), 0)
    }).catch(() => {}),
  ])
  if (container.__routerGen !== myGen) return

  let costNote = ''
  try {
    const [sales, coms] = await Promise.all([
      getSoldData().catch(() => []),
      getCommissionData().catch(() => []),
    ])
    if (container.__routerGen !== myGen) return
    if (sales.length >= 1) {
      const now = new Date()
      const thisMonth = `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}`
      const lastMonth = (() => { const d = new Date(now); d.setMonth(d.getMonth()-1); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}` })()
      const currSales = sales.filter(s => (s.date||'').startsWith(thisMonth))
      // เทียบช่วงเดียวกันของเดือนก่อน (วันที่ 1 ถึงวันนี้) — ต้นเดือนจะได้ไม่ขึ้น -100% ทุกครั้ง
      const dayNow = String(now.getDate()).padStart(2, '0')
      const prevSales = sales.filter(s => (s.date||'').startsWith(lastMonth) && (s.date||'').slice(8, 10) <= dayNow)
      costNote = costEstimateNote(currSales)
      const totalRevenue = currSales.reduce((a, s) => a + (s.salePrice || 0), 0)
      // (v1.0.xxx) เดิมประมาณ Gross Profit ที่ 12% ของรายได้เสมอ ทั้งที่ getSalesData() มี field cost จริง
      // ต่อใบจอง (b.cost) — เปลี่ยนมาคำนวณจาก salePrice - cost จริงต่อคัน เหมือน pattern เดียวกับ
      // CashFlow.js/VatReport.js (ใช้ cost จริงถ้ามี ไม่มีค่อย fallback ประมาณ 82% ของราคาขาย)
      const grossProfit = currSales.reduce((a, s) => a + ((s.salePrice || 0) - saleCost(s)), 0)
      const topSales = coms.length ? [...coms].sort((a,b)=>b.carsSold-a.carsSold)[0] : null
      summary.sales.actual = currSales.length
      summary.sales.revenue = totalRevenue
      summary.sales.lastMonth = prevSales.length
      summary.finance.grossProfit = grossProfit
      summary.finance.cashflow = totalRevenue
      if (topSales) summary.people.topSales = `${topSales.salesName} (${topSales.carsSold} คัน)`
      dataSource = 'live'
      const growth = prevSales.length ? Math.round((currSales.length - prevSales.length) / prevSales.length * 100) : 0
      real = await computeRealSignals(currSales, growth).catch(() => real)
      if (container.__routerGen !== myGen) return
    }
  } catch {}

  function renderPage() {
    const s = summary
    const salesPct = s.sales.target ? Math.round(s.sales.actual / s.sales.target * 100) : 0
    const growth = s.sales.lastMonth ? Math.round((s.sales.actual - s.sales.lastMonth) / s.sales.lastMonth * 100) : 0
    // (v1.0.360) HIGHLIGHTS/CONCERNS/DECISIONS_NEEDED คำนวณจากสัญญาณจริงแล้ว (ดู computeRealSignals ด้านบน)
    // ส่วนที่ยังปลอมอยู่ตอนนี้เหลือแค่ service.jobs/csat, finance.netProfit/margin/ar, people.headcount/
    // attendance/topTech (ต้องดึงข้อมูล HR/attendance เพิ่ม เป็นขอบเขตแยกจากรอบแก้นี้) — คงป้ายกำกับไว้เฉพาะ
    // ตัวเลขกลุ่มนั้นต่อไป ไม่ให้ badge "● ข้อมูลจริง" ระดับหน้าคลุมเนื้อหาที่ยังแต่งขึ้นเองแบบเงียบๆ
    const useRealSections = dataSource === 'live'
    const HIGHLIGHTS = useRealSections ? real.highlights : []
    const CONCERNS = useRealSections ? real.concerns : []
    const DECISIONS_NEEDED = useRealSections ? real.decisions : []
    const sectionNote = ''

    container.innerHTML = `
      <div class="page-content animate-slide fx-page">
        <section class="fx-hero fx-compact">
        <div class="page-header">
          <div>
            <div class="page-title">📋 สรุปผู้บริหาร</div>
            <div class="page-subtitle">สรุปผู้บริหารหน้าเดียว — ${s.month}${dataSource === 'live' ? ' <span style="color:var(--success);font-size:0.75rem">● ข้อมูลจริง</span>' : ''}</div>${costNote}
          </div>
          <div class="page-actions">
            <button class="btn btn-secondary" id="share-btn">📤 ส่งให้เจ้าของ</button>
            <button class="btn btn-primary" id="pdf-btn">📄 ส่งออก PDF</button>
          </div>
        </div>
        </section>

        <!-- Big numbers -->
        <div class="kpi-grid" style="grid-template-columns:repeat(4,1fr);margin-bottom:16px">
          ${kpi('🚗 ยอดขาย', s.sales.actual + ' คัน' + (s.sales.target ? ' (' + salesPct + '% เป้า)' : ''), 'success')}
          ${kpi('💰 รายได้รวม', formatCurrency(s.sales.revenue + (s.service.revenue || 0)), 'primary')}
          ${kpi('📊 กำไรขั้นต้น', formatCurrency(s.finance.grossProfit) + (s.sales.revenue ? ' (' + Math.round(s.finance.grossProfit / s.sales.revenue * 100) + '%)' : ''), 'success')}
          ${kpi('📈 เทียบเดือนก่อน', (growth>0?'+':'') + growth + '%', growth >= 0 ? 'success' : 'danger', '<span style="font-size:0.62rem;color:var(--text-muted)">วันที่ 1–' + new Date().getDate() + ' เท่ากัน</span>')}
        </div>

        <div style="display:grid;grid-template-columns:1fr 1fr;gap:14px;margin-bottom:14px">
          <!-- Highlights -->
          <div class="card" style="padding:14px">
            <div style="font-size:0.8rem;font-weight:700;color:var(--success);margin-bottom:10px">✅ จุดเด่นเดือนนี้${sectionNote}</div>
            ${HIGHLIGHTS.length ? HIGHLIGHTS.map(h => `
              <div style="display:flex;gap:8px;padding:6px 0;border-bottom:1px solid var(--border);font-size:0.78rem">
                <span>${h.icon}</span><span>${h.text}</span>
              </div>
            `).join('') : `<div style="font-size:0.76rem;color:var(--text-muted);padding:6px 0">ยังไม่มีจุดเด่นที่ตรวจพบเดือนนี้</div>`}
          </div>

          <!-- Concerns -->
          <div class="card" style="padding:14px">
            <div style="font-size:0.8rem;font-weight:700;color:var(--danger);margin-bottom:10px">⚠️ จุดที่ต้องจับตา${sectionNote}</div>
            ${CONCERNS.length ? CONCERNS.map(c => `
              <div style="padding:6px 0;border-bottom:1px solid var(--border)">
                <div style="display:flex;gap:8px;font-size:0.78rem"><span>${c.icon}</span><span>${c.text}</span></div>
                <div style="font-size:0.7rem;color:var(--primary);padding-left:24px">→ ${c.action}</div>
              </div>
            `).join('') : `<div style="font-size:0.76rem;color:var(--success);padding:6px 0">✅ ไม่มีเรื่องด่วนตอนนี้</div>`}
          </div>
        </div>

        <!-- Decisions needed -->
        <div class="card" style="padding:14px;margin-bottom:14px;--tone:var(--warning)">
          <div style="font-size:0.8rem;font-weight:700;color:var(--warning);margin-bottom:10px">🖊 รอเจ้าของตัดสินใจ (${DECISIONS_NEEDED.length} เรื่อง)${sectionNote}</div>
          ${DECISIONS_NEEDED.length ? DECISIONS_NEEDED.map((d, i) => `
            <div style="display:flex;justify-content:space-between;align-items:center;padding:8px 0;border-bottom:1px solid var(--border)">
              <div>
                <div style="font-weight:600;font-size:0.82rem">${i+1}. ${d.title}</div>
                <div style="font-size:0.72rem;color:var(--text-muted)">${d.detail}</div>
              </div>
              <span class="badge badge-warning" style="font-size:0.62rem;white-space:nowrap">⏰ ${d.deadline}</span>
            </div>
          `).join('') : `<div style="font-size:0.76rem;color:var(--text-muted);padding:6px 0">ไม่มีเรื่องรอตัดสินใจตอนนี้</div>`}
        </div>

        <!-- Department snapshot -->
        <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:10px">
          <div class="card" style="padding:12px 14px">
            <div style="font-size:0.75rem;font-weight:700;color:var(--text-muted);margin-bottom:8px">🔧 ศูนย์บริการ</div>
            ${row('ใบงานเดือนนี้', s.service.jobs == null ? '-' : s.service.jobs + ' งาน')}
            ${row('CSAT', s.service.csat == null ? '-' : '⭐ ' + s.service.csat + '/5')}
          </div>
          <div class="card" style="padding:12px 14px">
            <div style="font-size:0.75rem;font-weight:700;color:var(--text-muted);margin-bottom:8px">💰 การเงิน</div>
            ${row('Gross Profit', formatCurrency(s.finance.grossProfit))}
            ${row('Cash Flow', formatCurrency(s.finance.cashflow))}
            ${row('ลูกหนี้ค้าง', s.finance.ar == null ? '-' : formatCurrency(s.finance.ar))}
          </div>
          <div class="card" style="padding:12px 14px">
            <div style="font-size:0.75rem;font-weight:700;color:var(--text-muted);margin-bottom:8px">👥 ทีมงาน</div>
            ${row('พนักงาน', s.people.headcount == null ? '-' : s.people.headcount + ' คน')}
            ${row('🏆 Top Sales', escHtml(s.people.topSales))}
          </div>
        </div>
      </div>
    `

    document.getElementById('pdf-btn')?.addEventListener('click', () => {
      const s = summary
      exportToExcel([
        { 'หัวข้อ': 'เดือน', 'ข้อมูล': s.month },
        { 'หัวข้อ': 'ยอดขาย (คัน)', 'ข้อมูล': s.sales.actual },
        { 'หัวข้อ': 'เป้าหมาย (คัน)', 'ข้อมูล': s.sales.target },
        { 'หัวข้อ': 'รายได้ยอดขาย (บาท)', 'ข้อมูล': s.sales.revenue },
        { 'หัวข้อ': 'ใบงานบริการเดือนนี้', 'ข้อมูล': s.service.jobs ?? '-' },
        { 'หัวข้อ': 'CSAT (เต็ม 5)', 'ข้อมูล': s.service.csat ?? '-' },
        { 'หัวข้อ': 'ลูกหนี้ค้าง (บาท)', 'ข้อมูล': s.finance.ar ?? '-' },
        { 'หัวข้อ': 'พนักงาน (คน)', 'ข้อมูล': s.people.headcount ?? '-' },
        { 'หัวข้อ': 'Gross Profit (บาท)', 'ข้อมูล': s.finance.grossProfit },
        { 'หัวข้อ': 'Cashflow (บาท)', 'ข้อมูล': s.finance.cashflow },
        { 'หัวข้อ': 'Top Sales', 'ข้อมูล': s.people.topSales },
      ], `Executive_Summary_${s.month.replace(' ', '_')}.xlsx`, 'Summary')
      showToast('📥 Export Executive Summary แล้ว', 'success')
    })
    document.getElementById('share-btn')?.addEventListener('click', () => {
      const text = `📊 LAMOM ONE — Executive Summary ${s.month}\n\n🚗 ยอดขาย: ${s.sales.actual}${s.sales.target ? `/${s.sales.target} คัน (${Math.round(s.sales.actual/s.sales.target*100)}%)` : ' คัน'}\n💰 รายได้: ${formatCurrency(s.sales.revenue)}\n🔧 ใบงานบริการ: ${s.service.jobs ?? '-'} งาน${s.service.csat != null ? ` · CSAT ⭐${s.service.csat}/5` : ''}\n📈 Gross Profit: ${formatCurrency(s.finance.grossProfit)}\n👑 Top Sales: ${s.people.topSales}`
      const lineUrl = `https://social-plugins.line.me/lineit/share?url=${encodeURIComponent(PUBLIC_ORIGIN + '/analytics/executive')}&text=${encodeURIComponent(text)}`
      openModal({
        title: '📤 แชร์ Executive Summary',
        size: 'sm',
        body: `
          <div style="font-size:0.78rem">
            <div style="background:var(--surface-2);border-radius:8px;padding:10px;white-space:pre-line;font-size:0.72rem;margin-bottom:12px;color:var(--text-muted)">${text}</div>
            <div style="display:flex;gap:8px;justify-content:center">
              <button class="btn" id="exec-share-line" style="background:#06C755;color:#fff;border-color:#06C755">💚 แชร์ LINE</button>
              <button class="btn btn-secondary" id="exec-copy-text">📋 คัดลอกข้อความ</button>
            </div>
          </div>
        `
      })
      document.getElementById('exec-share-line')?.addEventListener('click', () => {
        window.open(lineUrl, '_blank', 'noopener,noreferrer')
        showToast('เปิด LINE Share แล้ว', 'success')
      })
      document.getElementById('exec-copy-text')?.addEventListener('click', () => {
        navigator.clipboard?.writeText(text).then(() => showToast('📋 Copy ข้อความสรุปแล้ว', 'success'))
          .catch(() => showToast('📋 Copy ไม่ได้ — ลอง Select + Copy เอง', 'warning'))
      })
    })
  }

  renderPage()
}

function kpi(t, v, c, note) { return `<div class="kpi-card"><div class="kpi-title">${t}</div><div class="kpi-value" style="color:var(--${c})">${v}</div>${note ? `<div style="margin-top:2px">${note}</div>` : ''}</div>` }
function row(l, v) { return `<div style="display:flex;justify-content:space-between;font-size:0.73rem;padding:3px 0"><span style="color:var(--text-muted)">${l}</span><span style="font-weight:600">${v}</span></div>` }
