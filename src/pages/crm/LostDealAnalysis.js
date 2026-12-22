import { bookingPhone } from '../../utils/bookingFields.js'
import { carOf } from '../../utils/carLabel.js'
import { formatCurrency, formatDate, toDateStr } from '../../utils/format.js'
import { exportToExcel } from '../../utils/importExport.js'
import { listDocs } from '../../core/db.js'
import { openModal } from '../../utils/modal.js'
import { companyScopeFilters } from '../../core/companyScope.js'
import { getVisibilityScope, scopeIncludesRecord } from '../../core/hierarchy.js'
import { classifyLostReason } from '../../utils/lostReason.js'
import { navigate } from '../../core/router.js'
import { escHtml } from '../../utils/escape.js'
import { kpi } from '../../utils/kpiCard.js'
import { callLink } from '../../utils/callLink.js'

const LOST_REASONS = {
  price:       { label: '💸 ราคาแพงเกินไป', color: 'danger' },
  competitor:  { label: '🏁 ไปซื้อคู่แข่ง', color: 'warning' },
  model:       { label: '🚗 ไม่มีรุ่นที่ต้องการ', color: 'primary' },
  finance:     { label: '💳 ไฟแนนซ์ไม่ผ่าน', color: 'accent' },
  timing:      { label: '⏰ ยังไม่พร้อมซื้อ', color: 'primary' },
  service:     { label: '🔧 ไม่พอใจบริการ', color: 'danger' },
  location:    { label: '📍 ไกลเกินไป', color: 'accent' },
  changed_mind:{ label: '🤔 เปลี่ยนใจ', color: 'primary' },
  no_contact:  { label: '📵 ติดต่อไม่ได้', color: 'warning' },
  other:       { label: '📋 อื่นๆ', color: 'primary' },
}

const BRANDS = ['BYD', 'MG', 'DEEPAL', 'Neta', 'อื่นๆ']

const DEMO_LOST_DEALS = [] // (2026-11-02) เอาข้อมูลสมมติออก — ไม่มีข้อมูลจริงให้โชว์ว่าง ไม่ใช่ตัวเลขปลอม

export default async function LostDealAnalysisPage(container) {
  const myGen = container.__routerGen
  let deals = DEMO_LOST_DEALS.map(d => ({ ...d }))
  let dealsLive = false
  let reasonFilter = 'all'
  let salespersonFilter = 'all'
  let dateRange = '30' // days

  // Load real lost deals: 'ถอนจอง' bookings + 'lost' leads
  try {
    // เซลส์เห็นเฉพาะดีลของตัวเอง/ลูกทีม (นโยบายเดียวกับหน้าลูกค้าและใบจอง)
    const [bookings, leads, visScope, quotes] = await Promise.all([
      listDocs('bookings', companyScopeFilters(), 'createdAt', 'desc', 1000).catch(() => []),
      listDocs('customers', companyScopeFilters(), 'createdAt', 'desc', 1000).catch(() => []),
      getVisibilityScope().catch(() => null),
      listDocs('quotations', companyScopeFilters(), 'createdDate', 'desc', 1000).catch(() => []),
    ])
    if (container.__routerGen !== myGen) return

    const fromBookings = bookings
      .filter(b => !b.deleted && b.status === 'ถอนจอง' && scopeIncludesRecord(visScope, b.salesName, b))
      .map(b => ({
        id: b.bookingNo || b.id,
        custName: b.custName || '',
        phone: bookingPhone(b),
        interestedIn: carOf(b),
        budget: b.price || 0,
        // เหตุผลเป็นข้อความที่พิมพ์เอง → จัดกลุ่ม ส่วนข้อความเต็มไปอยู่ในหมายเหตุ
        lostReason: classifyLostReason(b.cancelReason),
        lostTo: b.cancelLostTo || null,
        lostDate: b.cancelDate || b.bookingDate || toDateStr(b.updatedAt || b.createdAt),
        salesperson: b.salesName || '',
        stage: 'booking',
        note: b.cancelReason || b.cancelNote || b.notes || '',
        _source: 'booking',
      }))

    const fromLeads = leads
      .filter(l => !l.deleted && l.isLost === true && scopeIncludesRecord(visScope, l.assignedTo, l))
      .map(l => ({
        id: l.id,
        custName: [l.firstName, l.lastName].filter(Boolean).join(' ') || l.custName || l.name || '',
        phone: l.phone || '',
        interestedIn: l.interestedModel || carOf(l) || l.interest || '',
        budget: l.budget || 0,
        lostReason: classifyLostReason(l.lostReason),
        lostTo: l.lostTo || null,
        lostDate: toDateStr(l.lostAt || l.updatedAt || l.createdAt),
        salesperson: l.assignedTo || l.salesName || '',
        stage: l.stage || 'lead',
        note: l.lostReason || l.notes || '',
        _source: 'lead',
      }))

    // (v1.0.1899) ใบเสนอราคาที่ลูกค้าไม่เอา (ปุ่ม ✗ / LINE "ใบเสนอ <ชื่อ> ไม่เอา") — ข้ามลูกค้าที่นับเป็นเสียดีลแล้ว
    const lostIds = new Set(fromLeads.map(d => d.id))
    // (v1.0.1984) ใบเสนอที่ผูกด้วยเบอร์ (ไม่มี customerId) ของลูกค้าที่เสียดีลแล้ว ก็ไม่นับซ้ำ (เสียดีลตอนนี้ปิดใบเสนอให้อัตโนมัติ)
    const ph9 = x => { const d = String(x || '').replace(/\D/g, ''); return d.length >= 9 ? d.slice(-9) : '' }
    const lostPhones = new Set(fromLeads.map(d => ph9(d.phone)).filter(Boolean))
    const fromQuotes = (quotes || [])
      .filter(q => q && !q.deleted && q.status === 'rejected' && !(q.customerId && lostIds.has(q.customerId)) && !(ph9(q.phone) && lostPhones.has(ph9(q.phone))) && scopeIncludesRecord(visScope, q.salesperson, q))
      .map(q => ({
        id: q.id,
        custName: q.customerName || '',
        phone: q.phone || '',
        interestedIn: q.vehicleLabel || q.model || '',
        budget: q.finalPrice || 0,
        lostReason: classifyLostReason(q.rejectReason),
        lostTo: null,
        lostDate: String(q.rejectedAt || q.sentDate || q.createdDate || '').slice(0, 10),
        salesperson: q.salesperson || '',
        stage: 'quote',
        note: ['ใบเสนอราคา: ' + (q.rejectReason || ''), q.rejectNote].filter(Boolean).join(' · '),
        _source: 'quote',
      }))

    const live = [...fromBookings, ...fromLeads, ...fromQuotes]
    // เดิมต่อข้อมูลตัวอย่างเข้ากับของจริงเสมอทุกครั้งที่มีข้อมูลจริงอย่างน้อย 1 รายการ (ไม่ใช่ fallback
    // เฉพาะตอนไม่มีข้อมูลจริงเลย) ทำให้ดีลปลอมปนกับดีลจริงถาวรตั้งแต่มีข้อมูลจริงรายการแรก
    if (live.length) { deals = live; dealsLive = true }
  } catch {}

  function getFiltered() {
    let list = deals
    if (reasonFilter !== 'all') list = list.filter(d => d.lostReason === reasonFilter)
    if (salespersonFilter !== 'all') list = list.filter(d => d.salesperson === salespersonFilter)
    if (dateRange !== 'all') {
      const cutoff = new Date(); cutoff.setDate(cutoff.getDate() - +dateRange)
      list = list.filter(d => new Date(d.lostDate) >= cutoff)
    }
    return list
  }

  function getAnalytics(list) {
    const totalLost = list.reduce((a, d) => a + d.budget, 0)
    const byReason = {}
    const bySales = {}
    const byCompetitor = {}
    list.forEach(d => {
      byReason[d.lostReason] = (byReason[d.lostReason] || 0) + 1
      bySales[d.salesperson] = (bySales[d.salesperson] || 0) + 1
      if (d.lostTo) byCompetitor[d.lostTo] = (byCompetitor[d.lostTo] || 0) + 1
    })
    return { totalLost, byReason, bySales, byCompetitor, count: list.length }
  }

  function renderPage() {
    const filtered = getFiltered()
    const analytics = getAnalytics(filtered)
    const allSalespeople = [...new Set(deals.map(d => d.salesperson))]
    const topReason = Object.entries(analytics.byReason).sort(([,a],[,b])=>b-a)[0]
    const topCompetitor = Object.entries(analytics.byCompetitor).sort(([,a],[,b])=>b-a)[0]

    container.innerHTML = `
      <div class="page-content animate-slide fx-page">
        <section class="fx-hero fx-compact">
        <div class="page-header">
          <div>
            <div class="page-title">📉 วิเคราะห์ดีลที่เสีย</div>
            <div class="page-subtitle">วิเคราะห์สาเหตุที่เสียดีล</div>
          </div>
          <div class="page-actions">
            <button class="btn btn-primary" id="ld-ask-lami" title="ให้ LAMI วิเคราะห์ว่าควรแก้อะไรก่อน">🤖 ถาม LAMI ควรแก้อะไร</button>
            <button class="btn btn-secondary" id="ld-export">📥 ส่งออก</button>
          </div>
        </div>
        </section>

        <div style="font-size:0.72rem;color:${dealsLive?'var(--success)':'var(--text-muted)'};margin-bottom:8px">${dealsLive?'● ข้อมูลจริง':'● ยังไม่มีดีลที่เสียจริงในระบบ'}</div>

        <!-- KPI -->
        <div class="kpi-grid" style="grid-template-columns:repeat(4,1fr);margin-bottom:20px">
          ${kpi('💸 มูลค่าดีลที่เสีย', formatCurrency(analytics.totalLost), 'danger')}
          ${kpi('📋 จำนวนดีล', analytics.count + ' ดีล', 'warning')}
          ${topReason ? kpi('❌ เหตุผลหลัก', LOST_REASONS[topReason[0]]?.label.replace(/^[^\s]+ /,'') || topReason[0], 'danger') : kpi('❌ เหตุผลหลัก', '-', 'secondary')}
          ${topCompetitor ? kpi('🏁 คู่แข่งหลัก', escHtml(topCompetitor[0]), 'warning') : kpi('🏁 คู่แข่งหลัก', '-', 'secondary')}
        </div>

        <!-- Filters -->
        <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:16px;align-items:center">
          <select class="input" id="date-range-sel" style="width:140px">
            <option value="7">7 วันล่าสุด</option>
            <option value="30" selected>30 วันล่าสุด</option>
            <option value="90">90 วันล่าสุด</option>
            <option value="all">ทั้งหมด</option>
          </select>
          <select class="input" id="sales-sel" style="width:160px">
            <option value="all">ทุกเซลส์</option>
            ${allSalespeople.map(s => `<option value="${escHtml(s)}">${escHtml(s)}</option>`).join('')}
          </select>
          <div class="chip-scroll" style="display:flex;gap:4px;flex-wrap:wrap;overflow-x:auto">
            <button class="btn btn-sm ${reasonFilter==='all'?'btn-primary':'btn-secondary'} rf-btn" data-r="all">ทั้งหมด</button>
            ${Object.entries(LOST_REASONS).slice(0,5).map(([k,v]) => `<button class="btn btn-sm ${reasonFilter===k?'btn-primary':'btn-secondary'} rf-btn" data-r="${k}">${v.label}</button>`).join('')}
          </div>
        </div>

        <!-- Charts + Table -->
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:16px;margin-bottom:16px">
          <!-- Reason breakdown -->
          <div class="card" style="padding:16px">
            <div class="dash-h" style="font-weight:700;margin-bottom:12px"><span class="fx-chip fx-chip-sm">📊</span> สาเหตุที่เสียดีล</div>
            ${Object.entries(analytics.byReason).sort(([,a],[,b])=>b-a).map(([k, count]) => {
              const r = LOST_REASONS[k]; const pct = Math.round(count / analytics.count * 100)
              return `<div style="margin-bottom:8px">
                <div style="display:flex;justify-content:space-between;font-size:0.78rem;margin-bottom:3px">
                  <span>${r?.label||k}</span><span style="font-weight:700">${count} (${pct}%)</span>
                </div>
                <div style="height:6px;background:var(--surface-3);border-radius:99px;overflow:hidden">
                  <div style="height:100%;width:${pct}%;background:var(--${r?.color||'secondary'});border-radius:99px"></div>
                </div>
              </div>`
            }).join('') || '<div style="color:var(--text-muted);font-size:0.83rem">ไม่มีข้อมูล</div>'}
          </div>

          <!-- Competitor breakdown -->
          <div class="card" style="padding:16px">
            <div class="dash-h" style="font-weight:700;margin-bottom:12px"><span class="fx-chip fx-chip-sm">🏁</span> คู่แข่งที่ชนะ</div>
            ${Object.entries(analytics.byCompetitor).sort(([,a],[,b])=>b-a).length ? Object.entries(analytics.byCompetitor).sort(([,a],[,b])=>b-a).map(([comp, count]) => {
              const pct = Math.round(count / analytics.count * 100)
              return `<div style="margin-bottom:8px">
                <div style="display:flex;justify-content:space-between;font-size:0.78rem;margin-bottom:3px">
                  <span>🚗 ${escHtml(comp)}</span><span style="font-weight:700">${count} ดีล</span>
                </div>
                <div style="height:6px;background:var(--surface-3);border-radius:99px;overflow:hidden">
                  <div style="height:100%;width:${pct}%;background:var(--danger);border-radius:99px"></div>
                </div>
              </div>`
            }).join('') : '<div style="color:var(--text-muted);font-size:0.83rem">ยังไม่มีข้อมูลคู่แข่ง</div>'}

            <div style="margin-top:14px;padding-top:12px;border-top:1px solid var(--border)">
              <div class="dash-h" style="font-weight:700;font-size:0.82rem;margin-bottom:8px"><span class="fx-chip fx-chip-sm">📊</span> ดีลที่เสียแยกตามเซลส์</div>
              ${Object.entries(analytics.bySales).sort(([,a],[,b])=>b-a).map(([name, count]) => `
                <div style="display:flex;justify-content:space-between;font-size:0.78rem;padding:3px 0">
                  <span>${escHtml(name)}</span><span class="badge badge-warning">${count} ดีล</span>
                </div>
              `).join('')}
            </div>
          </div>
        </div>

        <!-- Deal List -->
        <div class="card" style="padding:0;overflow:hidden">
          <div class="table-wrap"><table class="table">
            <thead><tr><th>ลูกค้า</th><th>สนใจรุ่น</th><th>งบ</th><th>เซลส์</th><th>สาเหตุ</th><th>ไปซื้อที่ไหน</th><th>วันที่เสีย</th></tr></thead>
            <tbody>
              ${filtered.map(d => {
                const r = LOST_REASONS[d.lostReason]
                return `<tr style="cursor:pointer" class="ld-row" data-id="${d.id}">
                  <td>
                    <div style="font-weight:600;font-size:0.85rem">${escHtml(d.custName)}</div>
                    <div style="font-size:0.72rem;color:var(--text-muted)">${callLink(d.phone, '', { icon: '' })}</div>
                  </td>
                  <td style="font-size:0.83rem">${escHtml(d.interestedIn)}</td>
                  <td style="font-weight:700;font-size:0.83rem">${formatCurrency(d.budget)}</td>
                  <td style="font-size:0.8rem">${escHtml(d.salesperson)}</td>
                  <td><span class="badge badge-${r?.color||'secondary'}" style="font-size:0.67rem">${r?.label||escHtml(d.lostReason)}</span></td>
                  <td style="font-size:0.8rem">${escHtml(d.lostTo || '—')}</td>
                  <td style="font-size:0.78rem;color:var(--text-muted)">${formatDate(d.lostDate)}</td>
                </tr>`
              }).join('')}
              ${!filtered.length ? `<tr><td colspan="7" style="text-align:center;padding:32px;color:var(--text-muted)">ไม่มีข้อมูล</td></tr>` : ''}
            </tbody>
          </table></div>
        </div>

        <!-- Insights box -->
        <div style="margin-top:16px;background:var(--primary-dim);border:1px solid var(--primary);border-radius:var(--radius-md);padding:14px 16px">
          <div class="dash-h" style="font-weight:700;color:var(--primary);margin-bottom:8px"><span class="fx-chip fx-chip-sm">💡</span> ข้อค้นพบและคำแนะนำ</div>
          <div style="display:flex;flex-direction:column;gap:6px;font-size:0.83rem">
            ${topReason?.[0] === 'price' ? '<div>🎯 เสียดีลเพราะราคาเยอะ — พิจารณา Special Price Package หรือ Bundle Offer ให้มีความน่าสนใจมากขึ้น</div>' : ''}
            ${topReason?.[0] === 'competitor' ? '<div>🏁 แพ้คู่แข่งบ่อย — ควรทำ Competitive Analysis และเตรียม Counter-offer ที่ชัดเจน</div>' : ''}
            ${topReason?.[0] === 'service' ? '<div>⚠️ เสียดีลเพราะบริการ — ต้องปรับปรุงด้านการติดตาม Follow-up และ Response Time ของทีมขาย</div>' : ''}
            ${topReason?.[0] === 'finance' ? '<div>💳 ไฟแนนซ์เป็นปัญหาหลัก — ควรมีตัวเลือกธนาคารหลายแห่งและ Balloon Payment ช่วย</div>' : ''}
            ${analytics.count > 5 ? `<div>📊 มีดีลเสีย ${analytics.count} รายในช่วงนี้ มูลค่ารวม ${formatCurrency(analytics.totalLost)} — ควรประชุมทีมขายเพื่อวางแผนป้องกัน</div>` : ''}
          </div>
        </div>
      </div>
    `

    document.getElementById('ld-ask-lami')?.addEventListener('click', () => navigate('/ai/ask?q=' + encodeURIComponent('ช่วง 3 เดือนที่ผ่านมาเราเสียดีลเพราะอะไรมากที่สุด และควรแก้อะไรเป็นอันดับแรก?')))
    document.getElementById('date-range-sel')?.addEventListener('change', e => { dateRange = e.target.value; renderPage() })
    document.getElementById('sales-sel')?.addEventListener('change', e => { salespersonFilter = e.target.value; renderPage() })
    document.querySelectorAll('.rf-btn').forEach(b => b.addEventListener('click', () => { reasonFilter = b.dataset.r; renderPage() }))
    document.getElementById('ld-export')?.addEventListener('click', () => exportToExcel(filtered.map(d => ({ วันที่:d.lostDate, ลูกค้า:d.custName, รุ่น:d.interestedIn, งบ:d.budget, เซลส์:d.salesperson, สาเหตุ:LOST_REASONS[d.lostReason]?.label||d.lostReason, คู่แข่ง:d.lostTo||'', หมายเหตุ:d.note })), 'LostDeals'))
    // เดิม <tr class="ld-row" data-id> มี cursor:pointer เหมือนกดได้ แต่ไม่มี listener ผูกไว้เลย — เพิ่ม
    // click handler เปิดโมดัลรายละเอียดจริง (รวม note ที่ไม่มีคอลัมน์แสดงในตารางหลัก)
    document.querySelectorAll('.ld-row').forEach(row => row.addEventListener('click', () => {
      const d = filtered.find(x => x.id === row.dataset.id)
      if (d) openDealDetail(d)
    }))
  }

  function openDealDetail(d) {
    const r = LOST_REASONS[d.lostReason]
    openModal({
      title: '📋 ' + escHtml(d.custName),
      size: 'sm',
      body: `<div style="display:flex;flex-direction:column;gap:8px;font-size:0.83rem">
        <div><span style="color:var(--text-muted)">โทรศัพท์:</span> ${escHtml(d.phone || '-')}</div>
        <div><span style="color:var(--text-muted)">สนใจรุ่น:</span> ${escHtml(d.interestedIn || '-')}</div>
        <div><span style="color:var(--text-muted)">งบประมาณ:</span> <strong>${formatCurrency(d.budget)}</strong></div>
        <div><span style="color:var(--text-muted)">เซลส์:</span> ${escHtml(d.salesperson || '-')}</div>
        <div><span style="color:var(--text-muted)">สาเหตุ:</span> <span class="badge badge-${r?.color||'secondary'}">${r?.label||escHtml(d.lostReason)}</span></div>
        <div><span style="color:var(--text-muted)">ไปซื้อที่:</span> ${escHtml(d.lostTo || '—')}</div>
        <div><span style="color:var(--text-muted)">วันที่เสียดีล:</span> ${formatDate(d.lostDate)}</div>
        ${d.note ? `<div style="margin-top:6px;padding:8px 10px;background:var(--surface-2);border-radius:var(--radius-sm);color:var(--text-muted)">💬 ${escHtml(d.note)}</div>` : ''}
      </div>`,
      footer: '<button class="btn btn-secondary" onclick="this.closest(\'.modal-overlay\').remove()">ปิด</button>'
    })
  }

  renderPage()
}

