import { seesCost } from '../../utils/costView.js'
import { notifyTeam } from '../../utils/teamNotify.js'
import { colorLabel } from '../../utils/carLabel.js'
/**
 * Vehicle Aging Report — รถค้างสต็อก แจ้งเตือนเร่งขาย
 * Route: /dms/aging
 */
import { stockAgeDays } from '../../utils/stockAge.js'
import { formatCurrency, formatDate, todayBangkok } from '../../utils/format.js'
import { AGE_ACTS, planState } from '../../utils/agePlan.js'
import { myName } from '../../utils/myName.js'
import { openModal } from '../../utils/modal.js'
import { showToast } from '../../core/store.js'
import { listDocs, updateDocData, seedDemoData } from '../../core/db.js'
import { companyScopeFilters } from '../../core/companyScope.js'
import { floorRate, splitFloorPlanDocs } from '../../utils/floorPlan.js'
import { escHtml } from '../../utils/escape.js'

function bucket(days) {
  if (days == null) return { key: 'none', label: 'ยังไม่ใส่วันรับรถ', color: 'var(--text-muted)' }
  if (days <= 30) return { key: 'fresh', label: '0-30 วัน', color: 'var(--success)' }
  if (days <= 60) return { key: 'ok', label: '31-60 วัน', color: 'var(--primary)' }
  if (days <= 90) return { key: 'warn', label: '61-90 วัน', color: 'var(--warning)' }
  return { key: 'aged', label: '90+ วัน', color: 'var(--danger)' }
}

export default async function VehicleAgingPage(container) {
  const myGen = container.__routerGen
  seedDemoData()

  let stock = []
  let loading = true, rate = null // ดอกเบี้ยต่อปีที่ตั้งไว้หน้าสินเชื่อสต็อก · ยังไม่ตั้งหรือไม่มีสิทธิ์อ่าน = ไม่คิดต้นทุนจม

  async function loadData() {
    loading = true
    try {
      // เดิม query collection 'stock' ซึ่งไม่มีอยู่จริงในระบบ (ไม่มีหน้าไหนเขียนลง collection นี้เลย) —
      // สต็อกจริงอยู่ใน 'vehicles' (เขียนโดย Stock.js) ทำให้หน้านี้ว่างเปล่าตลอดเวลาในทางปฏิบัติ
      const docs = await listDocs('vehicles', companyScopeFilters(), 'arrivedAt', 'desc', 5000)
      rate = floorRate(splitFloorPlanDocs(await listDocs('floor_plan', companyScopeFilters(), 'drawDate', 'desc', 2000).catch(() => [])).cfg)
      // (v1.0.1315) รถกำลังขนส่งยังไม่ถึงโชว์รูม — ไม่นับอายุสต็อก
      stock = docs.filter(d => !d.deleted && !['sold', 'ขายแล้ว', 'ส่งมอบแล้ว', 'transit', 'ระหว่างขนส่ง'].includes(d.status)).map((d, i) => ({
        id: d.id,
        vin: d.vin || '-',
        model: `${d.brand || ''} ${d.model || ''}`.trim(),
        color: d.color || '',
        cost: d.cost || 0,
        arrived: d.arrivedAt || '', // ไม่มีวันรับรถ = ไม่ทราบอายุ (เดิมถือว่าเพิ่งรับวันนี้ จึงไม่เคยถูกเตือน)
        promoDisc: d.promoDisc || 0,
        agePlan: d.agePlan || null, plan: planState(d, todayBangkok()),
        pushed: d.pushed || false,
      }))
    } catch (e) { stock = [] }
    loading = false
    if (container.__routerGen === myGen) render()
  }

  function render() {
    if (loading) {
      container.innerHTML = `<div class="page-content"><div class="empty-state"><div class="empty-icon">⏳</div><div class="empty-title">กำลังโหลด...</div></div></div>`
      return
    }
    const rows = stock.map(s => {
      const days = stockAgeDays(s.arrived, todayBangkok())
      return { ...s, days, b: bucket(days), carry: rate == null || !s.cost || days == null ? null : Math.round(s.cost * rate / 36500 * days) }
    }).sort((a, b) => (b.days ?? -1) - (a.days ?? -1))
    const noDate = rows.filter(r => r.days == null).length

    const totalCarry = rows.reduce((s, r) => s + (r.carry || 0), 0)
    const aged = rows.filter(r => r.days > 90), noPlan = rows.filter(r => r.plan === 'none').length, due = rows.filter(r => r.plan === 'due').length
    const buckets = ['fresh', 'ok', 'warn', 'aged'].map(k => ({
      k, items: rows.filter(r => r.b.key === k), color: rows.find(r => r.b.key === k)?.b.color || 'var(--border)',
      label: { fresh: '0-30 วัน', ok: '31-60 วัน', warn: '61-90 วัน', aged: '90+ วัน' }[k]
    }))

    container.innerHTML = `
    <div class="page-content animate-slide fx-page">
      <section class="fx-hero fx-compact">
      <div class="page-header">
        <div>
          <div class="page-title">⏳ รถค้างสต็อก</div>
          <div class="page-subtitle">รถค้างสต็อก ${rows.length} คัน · ติดตามต้นทุนจมและเร่งระบาย${noDate ? ` · <a href="/dms/stock">ยังไม่ใส่วันรับรถ ${noDate} คัน</a>` : ''}</div>
        </div>
        <div class="page-actions"><button class="btn btn-primary" id="push-btn">📣 ส่งรายการเร่งขายให้เซลส์</button></div>
      </div>
      </section>

      <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin-bottom:16px">
        ${buckets.map(b => `
          <div class="card" style="padding:12px 14px;--tone:${b.color}">
            <div style="font-size:0.72rem;color:var(--text-muted)">${b.label}</div>
            <div style="font-size:1.5rem;font-weight:900;color:${b.color}">${b.items.length}</div>
            <div class="cost-only" style="font-size:0.66rem;color:var(--text-muted)">${!b.items.length ? '' : b.items.some(i => i.cost > 0) ? formatCurrency(b.items.reduce((s, i) => s + (i.cost || 0), 0)) : 'ยังไม่ใส่ต้นทุน'}</div>
          </div>`).join('')}
      </div>

      <div class="card" style="padding:12px 14px;margin-bottom:14px;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px">
        <div class="cost-only"><span style="font-size:0.78rem;color:var(--text-muted)">💸 ${rate == null ? 'ต้นทุนเงินจม: ตั้งดอกเบี้ยที่หน้า <a href="/dms/floorplan" data-link>สินเชื่อสต็อก</a> ก่อน' : `ต้นทุนเงินจมสะสม (ดอกเบี้ย ${rate}% ต่อปี)`}</span>
          <span style="font-size:1.2rem;font-weight:900;color:var(--danger);margin-left:8px">${rate == null ? '' : rows.some(r => r.cost > 0) ? formatCurrency(totalCarry) : 'รอต้นทุน'}</span>${rows.some(r => r.cost > 0) && rows.some(r => !r.cost) ? `<div style="font-size:0.74rem;color:var(--text-muted)">ยังไม่ใส่ต้นทุน ${rows.filter(r => !r.cost).length} คัน จึงยังไม่นับ</div>` : ''}</div>
        ${aged.length ? `<span style="font-size:0.76rem;color:var(--danger);font-weight:700">⚠️ ${aged.length} คันค้างเกิน 90 วัน</span>` : ''}
        ${noPlan || due ? `<span style="font-size:0.8rem;font-weight:700">📝 ${[noPlan && `ยังไม่มีแผน ${noPlan} คัน`, due && `ถึงวันกลับมาดู ${due} คัน`].filter(Boolean).join(' · ')}</span>` : ''}
      </div>

      <div class="card tbl-cards-wrap" style="overflow-x:auto">
        <table class="tbl-cards" style="width:100%;border-collapse:collapse;min-width:760px">
          <thead><tr style="border-bottom:2px solid var(--border);font-size:0.72rem;color:var(--text-muted);text-align:left">
            <th style="padding:10px 12px">VIN</th><th>รุ่น / สี</th><th class="cost-only" style="text-align:right">ต้นทุน</th>
            <th style="text-align:center">ค้างสต็อก</th><th style="text-align:center">กลุ่มอายุ</th>
            <th class="cost-only" style="text-align:right">ต้นทุนจม</th><th></th>
          </tr></thead>
          <tbody>
            ${rows.map(r => `
              <tr style="border-bottom:1px solid var(--border);font-size:0.8rem">
                <td style="padding:9px 12px;font-family:monospace">${escHtml(r.vin)}</td>
                <td>${escHtml(r.model)}${colorLabel(r.color) ? `<div style="font-size:0.7rem;color:var(--text-muted)">${escHtml(colorLabel(r.color))}</div>` : ''}</td>
                <td class="cost-only" style="text-align:right">${r.cost ? formatCurrency(r.cost) : '-'}</td>
                <td style="text-align:center;font-weight:700;color:${r.b.color}">${r.days == null ? '—' : `${r.days} วัน`}</td>
                <td style="text-align:center"><span style="font-size:0.66rem;background:color-mix(in srgb, ${r.b.color} var(--solid-mix), #000);color:#fff;padding:2px 8px;border-radius:10px">${r.b.label}</span></td>
                <td class="cost-only" style="text-align:right;color:var(--danger)">${r.carry == null ? '-' : formatCurrency(r.carry)}</td>
                <td style="text-align:right;padding-right:12px">${r.plan ? `<button class="btn btn-xs ${r.plan === 'ok' ? 'btn-secondary' : 'btn-primary'} plan-btn" data-id="${escHtml(r.id)}">${r.plan === 'none' ? '📝 วางแผน' : AGE_ACTS[r.agePlan.act] || '📝 แก้แผน'}</button>${r.plan === 'none' ? '' : `<div style="font-size:0.7rem;color:var(--${r.plan === 'due' ? 'danger' : 'text-muted'});margin-top:3px">${r.plan === 'due' ? '⏰ ถึงวันกลับมาดู' : 'กลับมาดู'} ${formatDate(r.agePlan.review)}</div>`}` : ''}</td>
              </tr>`).join('')}
          </tbody>
        </table>
      </div>
    `

    container.querySelectorAll('.plan-btn').forEach(b => b.addEventListener('click', () => {
      const r = rows.find(x => x.id === b.dataset.id), p = r?.agePlan || {}
      if (!r) return
      const { el } = openModal({
        title: `📝 แผนรถค้างสต็อก ${escHtml(r.model)}`,
        size: 'sm',
        body: `<div style="font-size:0.85rem;display:flex;flex-direction:column;gap:10px">
          <div>ค้างมาแล้ว <strong>${r.days} วัน</strong>${r.carry == null || !seesCost() ? '' : ` · ต้นทุนจม <strong style="color:var(--danger)">${formatCurrency(r.carry)}</strong>`}</div>
          <div class="input-group"><label class="input-label">จะทำอะไรกับคันนี้</label>
            <select class="input" id="ap-act">${Object.entries(AGE_ACTS).map(([k, l]) => `<option value="${k}" ${p.act === k ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
          <div class="input-group" id="ap-cut"><label class="input-label">ลดเพิ่ม (บาท) เซลส์เห็นในสต็อกและใบเสนอราคา</label>
            <input class="input" type="number" id="ap-disc" min="0" inputmode="numeric" value="${r.promoDisc || ''}"></div>
          <div class="input-group"><label class="input-label">กลับมาดูอีกครั้ง</label><input class="input" type="date" id="ap-rev" value="${p.review && p.review > todayBangkok() ? p.review : new Date(Date.parse(todayBangkok()) + 14 * 86400000).toISOString().slice(0, 10)}"></div>
          <div class="input-group"><label class="input-label">หมายเหตุ</label><textarea class="input" id="ap-note" rows="2">${escHtml(p.note || '')}</textarea></div>
        </div>`,
        confirmText: '💾 บันทึก',
        async onConfirm() {
          const v = id => el.querySelector(id).value.trim(), act = v('#ap-act'), disc = act === 'cut' ? Number(v('#ap-disc')) || 0 : 0
          if (act === 'cut' && !(disc > 0)) { showToast('ใส่จำนวนที่ลดก่อน', 'error'); return false }
          if (!(v('#ap-rev') > todayBangkok())) { showToast('เลือกวันกลับมาดูเป็นวันข้างหน้า', 'error'); return false }
          if (act === 'hold' && !v('#ap-note')) { showToast('บอกเหตุผลที่ถือต่อ', 'error'); return false }
          try {
            await updateDocData('vehicles', r.id, { promoDisc: disc, agePlan: { act, review: v('#ap-rev'), note: v('#ap-note'), by: myName(), on: todayBangkok() } })
            showToast('บันทึกแผนแล้ว', 'success')
            await loadData()
          } catch { showToast('บันทึกไม่สำเร็จ', 'error'); return false }
        }
      })
      const sync = () => { el.querySelector('#ap-cut').style.display = el.querySelector('#ap-act').value === 'cut' ? '' : 'none' }
      el.querySelector('#ap-act').addEventListener('change', sync); sync()
    }))
    document.getElementById('push-btn')?.addEventListener('click', async e => {
      const targets = rows.filter(r => r.days > 60)
      if (!targets.length) { showToast('ไม่มีรถค้างเกิน 60 วัน', 'info'); return }
      try {
        await Promise.all(targets.map(r => updateDocData('vehicles', r.id, { pushed: true })))
        // เดิม toast อ้างว่าส่งทาง LINE แต่ไม่มีการส่งจริงเลย แก้ให้สร้างการแจ้งเตือนจริงในระบบ (notifications)
        // ให้ทีมเซลส์/ผู้จัดการเห็นจริงตอนเข้าระบบ (ไม่ใช้ LINE broadcast เพราะจะกระจายไปลูกค้าทั้งหมดไม่ใช่แค่ทีมงาน)
        await notifyTeam({ roles: ['sales', 'manager'], link: '/dms/aging', title: '⏳ รถค้างสต็อกเกิน 60 วัน', body: `มีรถค้างสต็อก ${targets.length} คัน ควรเร่งระบาย — ${targets.slice(0,5).map(r=>r.model).join(', ')}${targets.length>5?' และอื่นๆ':''}` })
        showToast(`📣 ส่งการแจ้งเตือนรถค้างเกิน 60 วัน (${targets.length} คัน) ให้ทีมเซลส์และผู้จัดการแล้ว`, 'success')
        await loadData()
      } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
    })
  }

  await loadData()
}
