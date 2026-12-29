import { loadPartnerPays } from '../../utils/partnerPays.js'
import { openRecord } from '../../utils/recordForm.js'
import { assetCosts, assetGains } from '../../utils/bookValue.js'
import { listDocs, seedDemoData, getSalesData, listLive } from '../../core/db.js'
import { companyScopeFilters } from '../../core/companyScope.js'
import { formatCurrency, todayBangkok } from '../../utils/format.js'
import { saleCost, knowsCost, costEstimateNote } from '../../utils/saleCost.js'
import { exportToExcel } from '../../utils/importExport.js'
import { commIncome } from '../../utils/partnerIncome.js'
import { listInsurance } from '../../utils/insuranceLoad.js'
import { closedIn, serviceSplit, serviceCover } from '../../utils/serviceRev.js'
import { escHtml } from '../../utils/escape.js'
import { navigate } from '../../core/router.js'
import { opexEntries, payrollOpexEntries, otherIncome } from '../../utils/opex.js'

const MONTHS = ['ม.ค.','ก.พ.','มี.ค.','เม.ย.','พ.ค.','มิ.ย.','ก.ค.','ส.ค.','ก.ย.','ต.ค.','พ.ย.','ธ.ค.']

// (v1.0.950) เดิมหลังเอาตัวเลขตัวอย่างออก (v1.0.907) ตารางเดือนกลายเป็นว่าง → ยอดขายจริงไม่มีเดือนให้ "ทับ" เลย
// หน้า P&L จึงเป็น 0 ตลอดแม้มีใบจองจริง ตอนนี้เริ่มจาก 12 เดือนของปีที่เลือก (ค่า 0) แล้วเติมยอดจริง
function emptyYear(year) {
  return MONTHS.map((label, i) => ({ month: `${year}-${String(i + 1).padStart(2, '0')}`, label, revenue: 0, cogs: 0, opex: 0, other: 0, cars: 0, gap: 0 }))
}


// (v1.0.3362) หนี้หรือของที่ไม่มีหน้าไหนเก็บ เก็บรวมกับรายการปิดงบเพราะเห็นเฉพาะบัญชีและผู้จัดการ
const POS_FORM = {
  icon: '🏦', addText: 'เพิ่มเงินกู้หรือรายการอื่น', editText: 'แก้รายการ', col: 'monthly_close_items', scoped: true, nameOf: r => r.name, extra: { period: 'position' },
  defaults: () => ({ side: 'owe', asOf: todayBangkok() }),
  fields: [
    { key: 'side', label: 'เป็นอะไร', type: 'select', options: { owe: 'หนี้ที่ร้านต้องจ่าย', have: 'ของหรือเงินที่ร้านมี' }, required: true }, { key: 'name', label: 'รายการ', required: true, suggest: ['เงินกู้ธนาคาร', 'เงินกู้กรรมการ', 'เงินประกันค่าเช่า'] },
    { key: 'amount', label: 'ยอดคงเหลือ (บาท)', type: 'number', required: true }, { key: 'asOf', label: 'เป็นยอดของวันที่', type: 'date' },
  ],
}

export default async function PLPage(container) {
  const myGen = container.__routerGen
  seedDemoData()

  // (v1.0.2462) เลือกปีได้ (ปีนี้/ปีที่แล้ว) — ต้นปียังไม่มียอดเปิดปีที่แล้วให้เอง · เดิมดูงบปีก่อนไม่ได้เลยหลังขึ้นปีใหม่
  const thisYear = String(Number(todayBangkok().slice(0, 4)) || new Date().getFullYear())
  let selectedYear = thisYear
  let plData = emptyYear(selectedYear)
  let opexCats = []
  let costNote = '', svc = null
  let viewMode = 'month' // month | quarter | year
  let tab = new URLSearchParams(location.search).get('view') === 'position' ? 'pos' : 'pl', pos = null


  function getQuarterData() {
    const y = selectedYear
    const quarters = [
      { label: 'Q1', months: [`${y}-01`,`${y}-02`,`${y}-03`] },
      { label: 'Q2', months: [`${y}-04`,`${y}-05`,`${y}-06`] },
      { label: 'Q3', months: [`${y}-07`,`${y}-08`,`${y}-09`] },
      { label: 'Q4', months: [`${y}-10`,`${y}-11`,`${y}-12`] },
    ]
    return quarters.map(q => {
      const rows = plData.filter(r => q.months.includes(r.month))
      return {
        label: q.label,
        revenue: rows.reduce((s,r) => s + r.revenue, 0),
        cogs: rows.reduce((s,r) => s + r.cogs, 0),
        opex: rows.reduce((s,r) => s + r.opex, 0),
        other: rows.reduce((s,r) => s + (r.other || 0), 0),
        cars: rows.reduce((s,r) => s + (r.cars || 0), 0),
        gap: rows.reduce((s,r) => s + (r.gap || 0), 0),
      }
    })
  }

  function getDisplayData() {
    if (viewMode === 'quarter') return getQuarterData()
    if (viewMode === 'year') {
      const t = plData.reduce((a,r) => ({ label:`ทั้งปี ${Number(selectedYear) + 543}`, revenue: a.revenue+r.revenue, cogs: a.cogs+r.cogs, opex: a.opex+r.opex, other: a.other+(r.other||0), cars: a.cars+(r.cars||0), gap: a.gap+(r.gap||0) }), { revenue:0,cogs:0,opex:0,cars:0,gap:0 })
      return [t]
    }
    return plData
  }

  function calc(r) {
    const gross = r.revenue - r.cogs
    const grossPct = r.revenue > 0 ? (gross / r.revenue * 100).toFixed(1) : 0
    const net = gross + (r.other || 0) - r.opex // other = รายได้อื่นที่กรอกในหน้ากระแสเงินสด
    const netPct = r.revenue > 0 ? (net / r.revenue * 100).toFixed(1) : 0
    // (v1.0.3282) gap = คันที่ไม่รู้ต้นทุน · ไม่รู้สักคัน = ยังบอกกำไรไม่ได้ (เดิมขึ้นเป็นขาดทุนเท่าค่าใช้จ่าย)
    return { gross, grossPct, net, netPct, blind: r.gap > 0 && r.gap >= r.cars, gap: r.gap || 0 }
  }

  // (v1.0.3340) กำไรขั้นต้นแยกแผนก: แผนกไหนเลี้ยงร้านจริง
  function deptCard(totals, tc) {
    const rows = [['🚗 ขายรถ', `${totals.cars} คัน`, totals.revenue, tc.blind ? null : tc.gross, tc.gap && !tc.blind ? `ยังขาดต้นทุน ${tc.gap} คัน` : ''],
      ['🔧 ค่าแรงศูนย์บริการ', `${svc.jobs} งาน`, svc.labor, svc.labor, 'ยังไม่หักค่าจ้างช่าง'],
      ['🔩 อะไหล่ในงานซ่อม', '', svc.parts, svc.parts && svc.blind >= svc.parts ? null : svc.partsGross, svc.blind ? `อะไหล่ ${formatCurrency(svc.blind)} ยังไม่มีต้นทุน จึงไม่นับกำไร` : '']].filter(r => r[2] > 0)
    const all = rows.some(r => r[3] == null) ? 0 : rows.reduce((a, r) => a + Math.max(0, r[3]), 0) // ยังไม่รู้กำไรบางแผนก = ไม่บอกสัดส่วน
    return `<div class="card" id="pl-dept" style="padding:18px 20px;margin-bottom:16px">
      <div class="dash-h" style="font-weight:700;margin-bottom:10px"><span class="fx-chip fx-chip-sm">🏢</span> กำไรขั้นต้นแยกแผนก</div>
      ${rows.map(([name, count, rev, gross, note]) => { const pct = all > 0 && gross > 0 ? Math.round(gross / all * 100) : 0
        return `<div style="padding:9px 0;border-top:1px solid var(--border)"><div style="display:flex;flex-wrap:wrap;gap:4px 12px;justify-content:space-between;font-size:0.88rem"><span><b>${name}</b> <small style="color:var(--text-muted)">${count}</small></span><b style="color:var(--${gross == null ? 'text-muted' : gross >= 0 ? 'success' : 'danger'})">${gross == null ? 'รอต้นทุน' : formatCurrency(gross)}</b></div>
          ${pct ? `<div style="background:var(--surface-3);border-radius:99px;height:6px;overflow:hidden;margin:6px 0"><div style="height:100%;width:${pct}%;background:var(--success);border-radius:99px"></div></div>` : ''}
          <div style="font-size:0.75rem;color:var(--text-muted)">รายได้ ${formatCurrency(rev)}${pct ? ` · ${pct}% ของกำไรขั้นต้นทุกแผนก` : ''}${note ? ` · ${note}` : ''}</div></div>` }).join('')}
      ${(c => c ? `<div style="padding:12px 0;border-top:1px solid var(--border);font-size:0.88rem"><div style="display:flex;justify-content:space-between;gap:12px"><b>🛡 งานซ่อมจ่ายค่าใช้จ่ายร้านได้</b><b style="white-space:nowrap">${c.atLeast ? 'อย่างน้อย ' : ''}${c.pct}%</b></div><div style="background:var(--surface-3);border-radius:99px;height:6px;overflow:hidden;margin:6px 0"><div style="height:100%;width:${Math.min(100, c.pct)}%;background:var(--primary);border-radius:99px"></div></div><div style="font-size:0.75rem;color:var(--text-muted)">${formatCurrency(c.got)} จากค่าใช้จ่าย ${formatCurrency(c.opex)} · ยิ่งใกล้ 100% ร้านยิ่งอยู่ได้แม้เดือนที่ขายรถได้น้อย</div></div>` : '')(serviceCover(svc, totals.opex))}
      <div style="font-size:0.75rem;color:var(--text-muted);margin-top:8px">รวมในกำไรสุทธิด้านบนแล้ว อะไหล่ที่ยังไม่ใส่ต้นทุนไม่นับเป็นกำไร</div></div>`
  }

  // (v1.0.3362) ฐานะร้านวันนี้: มีอะไร เป็นหนี้อะไร
  const tabs = () => `<div style="display:flex;gap:6px;margin-bottom:14px"><button class="btn btn-sm ${tab === 'pl' ? 'btn-primary' : 'btn-secondary'}" data-tab="pl">📉 กำไรขาดทุน</button><button class="btn btn-sm ${tab === 'pos' ? 'btn-primary' : 'btn-secondary'}" data-tab="pos">🏦 ฐานะร้านวันนี้</button></div>`
  const bindTabs = () => container.querySelectorAll('[data-tab]').forEach(b => b.addEventListener('click', () => { tab = b.dataset.tab; renderPage() }))
  const again = () => { pos = null; renderPosition() }
  function renderPosition() {
    const p = pos, list = (title, rows, total, tone) => `<div class="card" style="padding:18px 20px"><div style="display:flex;justify-content:space-between;gap:12px;align-items:baseline;margin-bottom:8px"><b>${title}</b><b style="font-size:1.15rem;color:var(--${tone})">${formatCurrency(total)}</b></div>
      ${rows.map(r => `<a href="${r.link || '#'}" ${r.extra ? `data-extra="${escHtml(r.extra)}"` : `data-go="${r.link}"`} style="display:flex;justify-content:space-between;gap:12px;padding:10px 0;border-top:1px solid var(--border);color:inherit;text-decoration:none;font-size:0.88rem"><span style="min-width:0">${r.icon} ${escHtml(r.label)}${r.note ? `<br><small style="color:var(--text-muted)">${r.note}</small>` : ''}</span><b style="white-space:nowrap">${formatCurrency(r.amt)}</b></a>`).join('') || '<div style="color:var(--text-muted);font-size:0.85rem">ไม่มีรายการ</div>'}</div>`
    container.innerHTML = `<div class="page-content animate-slide fx-page">
      <section class="fx-hero fx-compact"><div class="page-header"><div><div class="page-title">🏦 ฐานะร้านวันนี้</div><div class="page-subtitle">ร้านมีอะไร เป็นหนี้อะไร เหลือเป็นของร้านเท่าไหร่</div></div>${p && p !== 'bad' ? '<div class="page-actions"><button class="btn btn-secondary" id="pos-add">+ เงินกู้หรือรายการอื่น</button></div>' : ''}</div></section>${tabs()}
      ${!p ? '<div class="card" style="padding:24px;text-align:center;color:var(--text-muted)">กำลังรวมข้อมูลจากทุกแผนก...</div>' : p === 'bad' ? '<div class="card" style="padding:24px">รวมข้อมูลไม่สำเร็จ ลองเปิดหน้านี้ใหม่</div>' : `
      <div class="kpi-grid" style="margin-bottom:16px">
        ${kpiCard('🏆 เป็นของร้านโดยประมาณ', p.net == null ? 'ยังบอกไม่ได้' : formatCurrency(p.net), p.net == null ? 'text-muted' : p.net >= 0 ? 'success' : 'danger', 'ของที่มี ลบ หนี้ทั้งหมด')}
        ${kpiCard('💵 เงินในบัญชีที่ใช้ได้จริง', p.own == null ? 'ยังบอกไม่ได้' : formatCurrency(p.own), p.own == null ? 'text-muted' : p.own >= 0 ? 'primary' : 'danger', p.theirs ? `กันเงินลูกค้า ${formatCurrency(p.theirs)} ออกแล้ว` : 'ไม่มีเงินลูกค้าค้างอยู่')}
      </div>
      ${p.gaps.length ? `<div class="card" style="padding:14px 16px;margin-bottom:16px;--tone:var(--warning);font-size:0.85rem"><b>ตัวเลขยังไม่ครบ</b>${p.gaps.map(g => `<div>• ${escHtml(g)}</div>`).join('')}</div>` : ''}
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(320px,100%),1fr));gap:16px">${list('ของที่ร้านมี', p.have, p.haveSum, 'success')}${list('ที่ร้านเป็นหนี้', p.owe, p.oweSum, 'danger')}</div>
      <p style="font-size:0.78rem;color:var(--text-muted);margin-top:12px">ประมาณการจากข้อมูลในโปรแกรม ยังไม่รวมภาษีที่รอนำส่ง ถ้ามีเงินกู้ธนาคารหรือเงินประกันค่าเช่า กดเพิ่มเองได้ งบจริงให้ผู้ทำบัญชีเป็นคนออก</p>`}</div>`
    bindTabs()
    container.querySelectorAll('[data-go]').forEach(a => a.addEventListener('click', e => { e.preventDefault(); navigate(a.dataset.go) }))
    container.querySelector('#pos-add')?.addEventListener('click', () => openRecord(POS_FORM, null, { rows: p.extra, reload: again }))
    container.querySelectorAll('[data-extra]').forEach(a => a.addEventListener('click', e => { e.preventDefault(); openRecord(POS_FORM, p.extra.find(x => x.id === a.dataset.extra), { rows: p.extra, reload: again }) }))
    if (!p) import('../../utils/positionLoad.js').then(m => m.loadPosition()).catch(() => 'bad').then(r => { pos = r; if (container.__routerGen === myGen && tab === 'pos') renderPosition() })
  }

  function renderPage() {
    if (tab === 'pos') return renderPosition()
    const data = getDisplayData()
    const totals = data.reduce((a, r) => ({
      revenue: a.revenue + r.revenue,
      cogs: a.cogs + r.cogs,
      opex: a.opex + r.opex,
      other: a.other + (r.other || 0),
      cars: a.cars + (r.cars || 0),
      gap: a.gap + (r.gap || 0),
    }), { revenue: 0, cogs: 0, opex: 0, other: 0, cars: 0, gap: 0 })
    const tc = calc(totals)
    const money = (c, v) => c.blind ? '<span style="color:var(--text-muted);font-weight:400">รอต้นทุน</span>' : formatCurrency(v)
    const badge = (c, v, p) => c.blind || !Number(p) ? '<span class="badge badge-secondary">—</span>' : `<span class="badge badge-${v>=0?'success':'danger'}">${p}%</span>`
    const part = p => tc.gap ? `ยังขาดต้นทุน ${tc.gap} จาก ${totals.cars} คัน` : `${p}% ของรายได้`

    const maxRev = Math.max(...data.map(r => r.revenue))

    container.innerHTML = `
      <div class="page-content animate-slide fx-page">
        <section class="fx-hero fx-compact">
        <div class="page-header">
          <div>
            <div class="page-title">📉 กำไร-ขาดทุน (P&L)</div>
            <div class="pl-years" role="group" aria-label="เลือกปี" style="display:flex;gap:6px;flex-wrap:wrap;margin:4px 0 6px">${[String(+thisYear - 1), thisYear].map(y => `<button class="btn btn-sm ${y === selectedYear ? 'btn-primary' : 'btn-secondary'}" data-ply="${y}">ปี ${+y + 543}</button>`).join('')}</div>
            <div class="page-subtitle">ปี ${Number(selectedYear) + 543}
              <span style="font-size:0.72rem;color:var(--text-muted);margin-left:6px">· รายได้/ต้นทุนจากใบจองจริง · ค่าใช้จ่ายจากใบเบิก เงินสดย่อย และเงินเดือนที่กดจ่ายแล้ว · รวมกำไรงานซ่อมและรายได้อื่น</span>
            </div>${costNote}
          </div>
          <div class="page-actions">
            <div style="display:flex;gap:4px">
              <button class="btn btn-sm ${viewMode==='month'?'btn-primary':'btn-secondary'}" data-vm="month">รายเดือน</button>
              <button class="btn btn-sm ${viewMode==='quarter'?'btn-primary':'btn-secondary'}" data-vm="quarter">ราย Q</button>
              <button class="btn btn-sm ${viewMode==='year'?'btn-primary':'btn-secondary'}" data-vm="year">ทั้งปี</button>
            </div>
            <button class="btn btn-secondary" id="pl-export">📥 ส่งออก</button>
          </div>
        </div>
        </section>

        ${tabs()}
        <!-- Summary KPI -->
        <div class="kpi-grid" style="grid-template-columns:repeat(4,1fr);margin-bottom:20px">
          ${kpiCard('💰 รายได้ขายรถ', formatCurrency(totals.revenue), 'primary')}
          ${kpiCard('📦 ต้นทุนสินค้า', tc.blind ? 'ยังไม่กรอก' : formatCurrency(totals.cogs), 'warning', part(totals.revenue>0?(totals.cogs/totals.revenue*100).toFixed(1):0))}
          ${kpiCard('✅ กำไรขั้นต้น', tc.blind ? 'รอต้นทุน' : formatCurrency(tc.gross), tc.blind?'text-muted':tc.gross>=0?'success':'danger', part(tc.grossPct))}
          ${kpiCard('🏆 กำไรสุทธิ', tc.blind ? 'รอต้นทุน' : formatCurrency(tc.net), tc.blind?'text-muted':tc.net>=0?'success':'danger', part(tc.netPct))}
        </div>

        ${totals.other ? `<div class="card" style="padding:12px 16px;margin-bottom:16px;font-size:0.85rem">💰 กำไรสุทธิรวมรายได้อื่น <b>${formatCurrency(totals.other)}</b> (ค่าคอมไฟแนนซ์และประกันที่รับแล้ว กำไรงานซ่อม ของแต่ง รถมือสอง ค่าคอมรถฝากขาย และที่กรอกในหน้า <a href="/finance/cashflow">กระแสเงินสด</a>) แล้ว</div>` : ''}
        ${svc && svc.labor + svc.parts > 0 ? deptCard(totals, tc) : ''}
        <!-- Chart + OPEX breakdown -->
        <div style="display:grid;grid-template-columns:2fr 1fr;gap:16px;margin-bottom:20px">
          <!-- Bar Chart -->
          <div class="card" style="padding:20px">
            <div class="dash-h" style="font-weight:700;margin-bottom:16px"><span class="fx-chip fx-chip-sm">📊</span> รายได้เทียบกำไรขั้นต้น</div>
            <div style="display:flex;align-items:flex-end;gap:${viewMode==='month'?4:12}px;height:180px;border-bottom:1px solid var(--border);padding-bottom:8px">
              ${data.map(r => {
                const c = calc(r)
                const rh = maxRev > 0 ? Math.round(r.revenue / maxRev * 160) : 0
                const gh = maxRev > 0 ? Math.round(c.gross / maxRev * 160) : 0
                return `
                  <div style="display:flex;flex-direction:column;align-items:center;justify-content:flex-end;gap:2px;flex:1;min-width:0">
                    <div style="display:flex;align-items:flex-end;justify-content:center;gap:2px;height:160px;width:100%">
                      <div style="width:40%;max-width:12px;flex-shrink:0;align-self:flex-end;height:${rh}px;background:var(--primary);border-radius:2px 2px 0 0" title="รายได้: ${formatCurrency(r.revenue)}"></div>
                      <div style="width:40%;max-width:12px;flex-shrink:0;align-self:flex-end;height:${Math.max(gh,1)}px;background:${c.gross>=0?'var(--success)':'var(--danger)'};border-radius:2px 2px 0 0" title="กำไรขั้นต้น: ${formatCurrency(c.gross)}"></div>
                    </div>
                    <div style="font-size:0.6rem;color:var(--text-muted);white-space:nowrap;overflow:hidden;max-width:100%">${r.label}</div>
                  </div>`
              }).join('')}
            </div>
            <div style="display:flex;gap:16px;margin-top:10px;font-size:0.75rem">
              <span style="display:flex;align-items:center;gap:4px"><span style="width:10px;height:10px;background:var(--primary);display:inline-block;border-radius:2px"></span>รายได้</span>
              <span style="display:flex;align-items:center;gap:4px"><span style="width:10px;height:10px;background:var(--success);display:inline-block;border-radius:2px"></span>กำไรขั้นต้น</span>
            </div>
          </div>

          <!-- OPEX Breakdown -->
          <div class="card" style="padding:20px">
            <div class="dash-h" style="font-weight:700;margin-bottom:4px"><span class="fx-chip fx-chip-sm">💸</span> แยกค่าใช้จ่ายดำเนินงาน</div>
            <div style="font-size:0.7rem;color:var(--text-muted);margin-bottom:10px">จากใบเบิกพนักงานที่อนุมัติแล้ว + เงินสดย่อยที่จ่ายออก + เงินเดือนที่กดจ่ายแล้ว (ยังไม่รวมค่าเช่า/ค่าใช้จ่ายนอกระบบ)</div>
            <div style="font-size:0.88rem;font-weight:700;color:var(--warning);margin-bottom:12px">${formatCurrency(totals.opex)} / ปี</div>
            ${opexCats.length ? opexCats.map(o => `
              <div style="margin-bottom:10px">
                <div style="display:flex;justify-content:space-between;gap:8px;font-size:0.78rem;margin-bottom:3px">
                  <span>${o.label}</span><span style="color:var(--text-muted);white-space:nowrap">${formatCurrency(o.amt)} · ${o.pct}%</span>
                </div>
                <div style="background:var(--surface-3);border-radius:99px;height:6px;overflow:hidden">
                  <div style="height:100%;width:${o.pct}%;background:var(--warning);border-radius:99px"></div>
                </div>
              </div>
            `).join('') : '<div style="padding:12px;text-align:center;font-size:0.76rem;color:var(--text-muted)">ยังไม่มีค่าใช้จ่ายที่เบิกผ่านระบบปีนี้</div>'}
          </div>
        </div>

        <!-- Detail Table -->
        <div class="card" style="padding:0;overflow:hidden">
          <div class="table-wrap"><table class="table">
            <thead>
              <tr>
                <th>ช่วงเวลา</th>
                <th class="text-right">รายได้</th>
                <th class="text-right">ต้นทุนขาย</th>
                <th class="text-right">กำไรขั้นต้น</th>
                <th class="text-right">ขั้นต้น%</th>
                <th class="text-right">ค่าใช้จ่าย</th>
                <th class="text-right">กำไรสุทธิ</th>
                <th class="text-right">สุทธิ%</th>
              </tr>
            </thead>
            <tbody>
              ${data.map(r => {
                const c = calc(r)
                return `<tr>
                  <td style="font-weight:600">${r.label}${r.actual ? ' <span title="รายได้และต้นทุนจากใบจองจริง" style="color:var(--success);font-weight:400;font-size:0.7rem">✓ จริง</span>' : ''}</td>
                  <td class="text-right">${formatCurrency(r.revenue)}</td>
                  <td class="text-right" style="color:var(--text-muted)">${c.blind ? '—' : formatCurrency(r.cogs)}</td>
                  <td class="text-right" style="color:var(--${c.gross>=0?'success':'danger'})">${money(c, c.gross)}</td>
                  <td class="text-right">${badge(c, c.gross, c.grossPct)}</td>
                  <td class="text-right" style="color:var(--text-muted)">${formatCurrency(r.opex)}${r.opexActual ? ' <span title="รวมค่าใช้จ่ายที่เบิกผ่านระบบจริง (Petty Cash + เบิกพนักงานที่อนุมัติแล้ว + เงินเดือนที่กดจ่ายแล้ว) — ค่าใช้จ่ายอื่นนอกระบบยังไม่รวม" style="color:var(--success);font-weight:400;font-size:0.62rem">✓ บางส่วน</span>' : ''}</td>
                  <td class="text-right" style="color:var(--${c.net>=0?'success':'danger'});font-weight:700">${money(c, c.net)}</td>
                  <td class="text-right">${badge(c, c.net, c.netPct)}</td>
                </tr>`
              }).join('')}
            </tbody>
            <tfoot>
              <tr style="background:var(--surface-2);font-weight:700">
                <td>รวม</td>
                <td class="text-right">${formatCurrency(totals.revenue)}</td>
                <td class="text-right">${tc.blind ? '—' : formatCurrency(totals.cogs)}</td>
                <td class="text-right" style="color:var(--${tc.gross>=0?'success':'danger'})">${money(tc, tc.gross)}</td>
                <td class="text-right">${badge(tc, tc.gross, tc.grossPct)}</td>
                <td class="text-right">${formatCurrency(totals.opex)}</td>
                <td class="text-right" style="color:var(--${tc.net>=0?'success':'danger'})">${money(tc, tc.net)}</td>
                <td class="text-right">${badge(tc, tc.net, tc.netPct)}</td>
              </tr>
            </tfoot>
          </table></div>
        </div>
      </div>
    `

    bindTabs()
    document.querySelectorAll('[data-ply]').forEach(btn => btn.addEventListener('click', () => { if (btn.dataset.ply !== selectedYear) { selectedYear = btn.dataset.ply; loadYear() } }))
    document.querySelectorAll('[data-vm]').forEach(btn => {
      btn.addEventListener('click', () => { viewMode = btn.dataset.vm; renderPage() })
    })

    document.getElementById('pl-export')?.addEventListener('click', () => {
      exportToExcel(data.map(r => {
        const c = calc(r)
        return { 'ช่วงเวลา': r.label, 'รายได้': r.revenue, 'ต้นทุนรถ': c.blind ? '' : r.cogs, 'กำไรขั้นต้น': c.blind ? '' : c.gross, 'กำไรขั้นต้น %': c.blind ? '' : c.grossPct, 'ค่าใช้จ่าย': r.opex, 'กำไรสุทธิ': c.blind ? '' : c.net, 'กำไรสุทธิ %': c.blind ? '' : c.netPct, 'คันที่ยังไม่กรอกต้นทุน': c.gap }
      }), `PL_${selectedYear}`)
    })
  }

  if (container.__routerGen !== myGen) return
  renderPage()

  let salesP = null, opexP = null, jobsP = null
  async function loadYear() {
  plData = emptyYear(selectedYear); opexCats = []; costNote = ''; svc = null
  renderPage()
  // overlay ยอดขายจริงจากใบจอง (แหล่งกลาง) ทับเดือนที่มีข้อมูลจริง
  try {
    const sales = await (salesP ||= getSalesData())
    if (container.__routerGen !== myGen) return
    const byMonth = {}
    // (v1.0.3250) รายได้ = คันที่ส่งมอบ/ตัดตัวเลขแล้วเท่านั้น (เดิมนับใบจองที่ยังไม่ส่งมอบเป็นรายได้ตั้งแต่วันจอง)
    const yearSales = sales.filter(s => s.delivered && String(s.date || '').startsWith(selectedYear + '-'))
    costNote = costEstimateNote(yearSales)
    yearSales.forEach(s => {
      const m = (s.date || '').slice(0, 7); if (!m) return
      if (!byMonth[m]) byMonth[m] = { revenue: 0, cogs: 0, cars: 0, gap: 0 }
      byMonth[m].revenue += s.salePrice || 0; byMonth[m].cogs += saleCost(s); byMonth[m].cars++; if (!knowsCost(s)) byMonth[m].gap++
    })
    svc = serviceSplit(closedIn(await (jobsP ||= listLive('job_cards', companyScopeFilters(), 'createdAt', 'desc', 3000).catch(() => [])), selectedYear + '-'))
    if (container.__routerGen !== myGen) return
    let changed = svc.jobs > 0
    plData = plData.map(r => {
      if (byMonth[r.month]) { changed = true; return { ...r, ...byMonth[r.month], actual: true } }
      return r
    })
    if (changed) renderPage()
  } catch (e) {}

  // overlay OPEX จริงบางส่วน — รวมค่าใช้จ่ายที่เบิกผ่านระบบแล้วจริง (Petty Cash จ่ายออก + เบิกพนักงานที่
  // อนุมัติ/จ่ายแล้ว) ทับตัวเลขประมาณการเฉพาะเดือนที่มียอดจริง > 0 — ไม่รวมเงินเดือน (ยังไม่มีแหล่งข้อมูล
  // เงินเดือนต่อเดือนที่ดึงมารวมได้ตรงๆ) จึงติดป้าย "✓ บางส่วน" ไม่ใช่ "✓ จริง" เหมือน revenue/cogs — กัน
  // เข้าใจผิดว่าเป็นต้นทุนดำเนินงานที่ครบถ้วนแล้ว
  try {
    const [claims, petty, partners, bills, approvals, manual, consign, used, policies, shop, assets] = await (opexP ||= Promise.all([
      listLive('expense_claims', companyScopeFilters(), 'date', 'desc', 2000),
      listDocs('petty_cash', companyScopeFilters(), 'time', 'desc', 2000),
      loadPartnerPays(companyScopeFilters()).catch(() => []),
      listLive('energy_readings', companyScopeFilters(), 'createdAt', 'desc', 500).catch(() => []),
      listLive('expense_approvals', companyScopeFilters(), 'submitDate', 'desc', 1000).catch(() => []),
      listLive('cash_flow', companyScopeFilters(), 'date', 'desc', 2000).catch(() => []),
      listLive('consignments', companyScopeFilters(), 'start', 'desc', 1000).catch(() => []),
      listLive('used_cars', [], 'date', 'desc', 2000).catch(() => []),
      listInsurance({ withOld: true }).catch(() => []),
      listLive('accessory_sales', companyScopeFilters(), 'createdAt', 'desc', 3000).catch(() => []),
      listLive('assets', companyScopeFilters(), 'purchaseDate', 'desc', 1000).catch(() => []),
    ]))
    if (container.__routerGen !== myGen) return
    const opexByMonth = {}
    const byCat = {}
    ;[...opexEntries(claims, petty, partners, bills, approvals, manual), ...assetCosts(assets)].filter(e => e.month.startsWith(selectedYear + '-')).forEach(e => {
      opexByMonth[e.month] = (opexByMonth[e.month] || 0) + e.amt
      byCat[e.label] = (byCat[e.label] || 0) + e.amt
    })
    // (v1.0.3057) + เงินเดือนที่กดจ่ายแล้ว (ค่าจ้าง + ประกันสังคมส่วนบริษัท) — อ่านไม่ได้ (ไม่มีสิทธิ์) = ข้าม
    try {
      const pay = await listDocs('payroll_records', [['month', '>=', `${selectedYear}-01`], ['month', '<=', `${selectedYear}-12`]], 'month', 'asc', 3000)
      for (const e of payrollOpexEntries(pay)) {
        if (!e.month.startsWith(selectedYear + '-')) continue
        opexByMonth[e.month] = (opexByMonth[e.month] || 0) + e.amt
        byCat[e.label] = (byCat[e.label] || 0) + e.amt
      }
    } catch {}
    const catTotal = Object.values(byCat).reduce((a, v) => a + v, 0)
    opexCats = Object.entries(byCat).sort((a, b) => b[1] - a[1]).map(([label, amt]) => ({ label, amt, pct: catTotal ? Math.round(amt / catTotal * 100) : 0 }))
    let opexChanged = false
    for (const e of [...assetGains(assets), ...otherIncome(manual, consign, used, commIncome(await (salesP ||= getSalesData()), policies), await (jobsP ||= listLive('job_cards', companyScopeFilters(), 'createdAt', 'desc', 3000).catch(() => [])), shop, await listLive('refund_requests', companyScopeFilters(), 'date', 'desc', 2000).catch(() => []))]) { const r = plData.find(x => x.month === e.month); if (r) { r.other = (r.other || 0) + e.amt; opexChanged = true } }
    plData = plData.map(r => {
      if (opexByMonth[r.month] > 0) { opexChanged = true; return { ...r, opex: opexByMonth[r.month], opexActual: true } }
      return r
    })
    if (opexChanged || opexCats.length) renderPage()
  } catch (e) {}
  }
  // ต้นปียังไม่มียอดปีนี้ แต่มีปีที่แล้ว → เปิดปีที่แล้ว
  try {
    const sales = await (salesP ||= getSalesData())
    if (!sales.some(x => x.delivered && String(x.date || '').startsWith(thisYear + '-')) && sales.some(x => x.delivered && String(x.date || '').startsWith((+thisYear - 1) + '-'))) selectedYear = String(+thisYear - 1)
  } catch {}
  if (container.__routerGen !== myGen) return
  await loadYear()
}

function kpiCard(title, value, color, sub = '') {
  return `<div class="kpi-card">
    <div class="kpi-title">${title}</div>
    <div class="kpi-value" style="color:var(--${color})">${value}</div>
    ${sub ? `<div class="kpi-sub">${sub}</div>` : ''}
  </div>`
}
