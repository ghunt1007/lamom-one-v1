/**
 * Customer Lifecycle — วงจรชีวิตลูกค้า
 * Route: /crm/lifecycle
 */
import { myName } from '../../utils/myName.js'
import { addMonthsYmd } from '../../utils/nextService.js'
import { keepOpt } from '../../utils/keepOpt.js'
import { mineRows } from '../../utils/sellerView.js'
import { formatCurrency, formatDate, timeAgo, fullName, todayBangkok } from '../../utils/format.js'
import { openModal } from '../../utils/modal.js'
import { showToast } from '../../core/store.js'
import { getSoldData, listDocs, createDoc, updateDocData } from '../../core/db.js'
import { companyScopeFilters, myEffectiveCompanyId } from '../../core/companyScope.js'
import { escHtml as __escA } from '../../utils/escape.js'
import { escHtml } from '../../utils/escape.js'
import { kpi } from '../../utils/kpiCard.js'
import { addDaysBangkok as addDays } from '../../utils/format.js'

function addMonths(n) {
  return addMonthsYmd(todayBangkok(), n)
}

const LIFECYCLE_STAGES = {
  prospect:    { label: 'Prospect', color: 'secondary', icon: '🔍', desc: 'ยังไม่เคยซื้อ' },
  first_buyer: { label: 'ลูกค้าใหม่', color: 'primary', icon: '🌟', desc: 'ซื้อครั้งแรก' },
  repeat:      { label: 'ลูกค้าประจำ', color: 'success', icon: '💚', desc: 'ซื้อซ้ำ 2+ ครั้ง' },
  champion:    { label: 'Champion', color: 'warning', icon: '👑', desc: 'ยอดสูง + แนะนำ' },
  at_risk:     { label: 'At Risk', color: 'danger', icon: '⚠️', desc: 'ไม่ได้ติดต่อ 6+ เดือน' },
  churned:     { label: 'หลุดแล้ว', color: 'secondary', icon: '💔', desc: 'ไม่กลับมา' },
}

// Fallback shown only when there is truly no real data yet (fresh/empty demo store)
const DEMO_CUSTOMERS = [] // (2026-11-02) เอาข้อมูลสมมติออก — ไม่มีข้อมูลจริงให้โชว์ว่าง ไม่ใช่ตัวเลขปลอม

function classifyPurchaseStage(purchases, lastDate) {
  const daysSince = lastDate ? Math.floor((Date.now() - new Date(lastDate).getTime()) / 86400000) : 999
  if (purchases >= 3) return 'champion'
  if (purchases >= 2) return 'repeat'
  if (daysSince > 180) return 'at_risk'
  return 'first_buyer'
}

export default async function CustomerLifecyclePage(container) {
  const myGen = container.__routerGen
  let customers = []
  let stageFilter = 'all'
  let dataSource = 'demo'
  // เก็บไว้แยกว่า c.id ไหนเป็น doc id จริงใน collection customers (มาจาก fromCustomers) กับไหนเป็น id
  // สังเคราะห์ล้วน (orphanPurchases เช่น 'LV1' — ไม่มี doc customers จริงให้ผูก) เพื่อไม่ยิง updateDocData
  // ไปที่ doc ที่ไม่มีจริง
  let realCustomerIds = new Set()

  // Real data: purchase history from bookings (via getSalesData) joined against the unified
  // `customers` collection by name — gives prospect/first_buyer/repeat/champion/at_risk/churned
  // instead of the old hardcoded DEMO_CUSTOMERS array.
  try {
    // (v1.0.525) เดิม "งานถัดไป" (nextAction) มาจาก stage อย่างเดียว — ลูกค้า 2 คน stage เดียวกันได้คำแนะนำ
    // เหมือนกันเป๊ะเสมอ ทั้งที่สถานการณ์จริงต่างกัน (คนหนึ่งประกันใกล้หมด อีกคนมีเรื่องร้องเรียนค้างอยู่) ดึง
    // สัญญาณจริงเพิ่ม 2 อย่างที่มีอยู่แล้วในระบบ (ประกันรถใกล้หมดอายุจาก vehicle_warranties, ข้อร้องเรียนที่ยัง
    // ไม่ปิดจาก complaints) มาจับคู่ด้วยชื่อลูกค้า (แพทเทิร์นเดียวกับ byName ที่ join sales อยู่แล้ว) ให้
    // คำแนะนำตรงสถานการณ์จริงของลูกค้าคนนั้นๆ ไม่ใช่แค่ label ตายตัวตาม stage
    const [realCustomersRaw, sales, warranties, openComplaints] = await Promise.all([
      mineRows(listDocs('customers', companyScopeFilters(), 'createdAt', 'desc', 500).catch(() => []), 'assignedTo'),
      mineRows(getSoldData().catch(() => []), 'salesName'),
      listDocs('vehicle_warranties', companyScopeFilters(), 'endDate', 'asc', 500).catch(() => []),
      listDocs('complaints', companyScopeFilters(), 'openDate', 'desc', 300).catch(() => []),
    ])
    if (container.__routerGen !== myGen) return
    const realCustomers = realCustomersRaw.filter(c => !c.deleted)

    const today = todayBangkok()
    const daysUntil = d => d ? Math.round((new Date(d) - new Date(today)) / 86400000) : null
    const warrantyByName = {}
    warranties.forEach(w => {
      if (!w.customerName || w.status === 'expired') return
      const d = daysUntil(w.endDate)
      if (d != null && d <= 60 && (warrantyByName[w.customerName] == null || d < warrantyByName[w.customerName])) warrantyByName[w.customerName] = d
    })
    const openComplaintByName = {}
    openComplaints.forEach(c => { if (c.status === 'open' && c.custName) openComplaintByName[c.custName] = true })

    // สัญญาณจริงมาก่อนเสมอ (เรื่องร้องเรียนค้าง > ประกันใกล้หมด > คำแนะนำตาม stage เดิม)
    function realSignalAction(name, fallback) {
      if (openComplaintByName[name]) return '📢 มีข้อร้องเรียนค้างอยู่ — ตอบกลับด่วน!'
      if (warrantyByName[name] != null) {
        const d = warrantyByName[name]
        return d < 0 ? '🛡 ประกันหมดอายุแล้ว — แจ้งต่ออายุ' : `🛡 ประกันเหลือ ${d} วัน — แจ้งต่ออายุ/นัดตรวจ`
      }
      return fallback
    }

    const byName = {}
    for (const s of sales) {
      const name = s.customerName || s.custName || ''
      if (!name) continue
      if (!byName[name]) byName[name] = { purchases: 0, totalValue: 0, lastDate: '', model: '' }
      byName[name].purchases++
      byName[name].totalValue += s.salePrice || 0
      const d = s.date || s.bookingDate || ''
      if (d > byName[name].lastDate) { byName[name].lastDate = d; byName[name].model = s.model || '' }
    }

    const matchedNames = new Set()
    const fromCustomers = realCustomers.map(c => {
      const name = fullName(c)
      const stats = byName[name]
      let stage, purchases = 0, totalValue = 0, lastContact = c.stageChangedAt || c.createdAt, model = c.interestedModel || '', nextAction
      if (stats) {
        matchedNames.add(name)
        purchases = stats.purchases; totalValue = stats.totalValue
        lastContact = stats.lastDate || lastContact; model = stats.model || model
        stage = classifyPurchaseStage(purchases, stats.lastDate)
        nextAction = realSignalAction(name, stage === 'at_risk' ? 'โทรหาด่วน!' : stage === 'champion' ? 'เสนอรุ่นใหม่ / ขอ referral' : 'เช็คความพอใจ')
      } else if (c.isLost) {
        stage = 'churned'
        nextAction = realSignalAction(name, 'Win-back campaign')
      } else {
        stage = 'prospect'
        nextAction = realSignalAction(name, c.stage === 'booking' ? 'ติดตามจนส่งมอบ' : c.stage === 'lead' ? 'ขอเบอร์ติดต่อ/LINE' : 'ติดตาม / เสนอใบเสนอราคา')
      }
      // (v1.0.2833) ขั้นที่ทีมตั้งเองเก็บแยกช่อง lifecycleStage — เดิมเขียนทับ stage ของลูกค้า ทำให้ลูกค้าหลุดจาก Pipeline/รายชื่อที่ต้องตาม
      if (LIFECYCLE_STAGES[c.lifecycleStage]) stage = c.lifecycleStage
      return { id: c.id, name, stage, purchases, totalValue, lastContact, nextAction, model, referrals: 0 }
    })

    // Purchase history whose name doesn't match any customers doc (e.g. legacy/demo bookings)
    const orphanPurchases = Object.entries(byName)
      .filter(([name]) => !matchedNames.has(name))
      .map(([name, stats], i) => {
        const stage = classifyPurchaseStage(stats.purchases, stats.lastDate)
        return { id: `LV${i + 1}`, name, stage, purchases: stats.purchases, totalValue: stats.totalValue, lastContact: stats.lastDate, nextAction: realSignalAction(name, stage === 'at_risk' ? 'โทรหาด่วน!' : 'ติดตาม'), model: stats.model, referrals: 0 }
      })

    realCustomerIds = new Set(realCustomers.map(c => c.id))
    customers = [...fromCustomers, ...orphanPurchases]
    dataSource = customers.length ? 'live' : 'demo'
    if (!customers.length) customers = DEMO_CUSTOMERS.map(c => ({ ...c }))
  } catch {
    customers = DEMO_CUSTOMERS.map(c => ({ ...c }))
  }

  function renderPage() {
    const list = customers.filter(c => stageFilter === 'all' || c.stage === stageFilter)
    const totalValue = customers.reduce((a, c) => a + c.totalValue, 0)
    const atRisk = customers.filter(c => c.stage === 'at_risk').length
    const champions = customers.filter(c => c.stage === 'champion').length
    const funnel = Object.keys(LIFECYCLE_STAGES).map(stage => ({ stage, count: customers.filter(c => c.stage === stage).length }))
    const maxFunnelCount = Math.max(1, ...funnel.map(f => f.count))

    container.innerHTML = `
      <div class="page-content animate-slide fx-page">
        <section class="fx-hero fx-compact">
        <div class="page-header">
          <div>
            <div class="page-title">🔄 วงจรชีวิตลูกค้า</div>
            <div class="page-subtitle">วงจรชีวิตลูกค้า — ติดตามและพัฒนาความสัมพันธ์${dataSource === 'live' ? ' <span style="color:var(--success);font-size:0.75rem">● ข้อมูลจริง</span>' : ''}</div>
          </div>
          <div class="page-actions">
            <button class="btn btn-primary" id="add-action-btn">+ แผนดูแลลูกค้า</button>
          </div>
        </div>
        </section>

        <div class="kpi-grid" style="grid-template-columns:repeat(4,1fr);margin-bottom:16px">
          ${kpi('👥 ลูกค้าทั้งหมด', customers.length + ' ราย', 'primary')}
          ${kpi('👑 ลูกค้าชั้นดี', champions, 'warning')}
          ${kpi('⚠️ เสี่ยงหาย', atRisk, atRisk > 0 ? 'danger' : 'secondary')}
          ${kpi('💰 มูลค่ารวม', formatCurrency(totalValue), 'success')}
        </div>

        <!-- Funnel visualization -->
        <div class="card" style="padding:14px;margin-bottom:14px">
          <div style="font-size:0.8rem;font-weight:700;color:var(--text-muted);margin-bottom:12px">🔄 ลำดับช่วงชีวิตลูกค้า</div>
          <div style="display:flex;flex-direction:column;gap:6px">
            ${funnel.map(f => {
              const ls = LIFECYCLE_STAGES[f.stage]
              const pct = Math.round(f.count / maxFunnelCount * 100)
              return `<div style="display:flex;align-items:center;gap:10px">
                <div style="width:120px;font-size:0.75rem;text-align:right">${ls?.icon ?? ''} ${ls?.label ?? '-'}</div>
                <div style="flex:1;background:var(--surface-2);border-radius:4px;height:20px;position:relative">
                  <div class="solid-bar" style="width:${pct}%;background:color-mix(in srgb, var(--${ls?.color || "secondary"}) var(--solid-mix), #000);min-width:max-content;padding-right:8px;height:20px;border-radius:4px;display:flex;align-items:center;padding-left:8px">
                    <span style="font-size:0.68rem;font-weight:700;color:white">${f.count} ราย</span>
                  </div>
                </div>
              </div>`
            }).join('')}
          </div>
        </div>

        <!-- Stage filter -->
        <div style="display:flex;gap:4px;margin-bottom:12px;flex-wrap:wrap">
          <button class="btn btn-xs ${stageFilter==='all'?'btn-primary':'btn-secondary'} sf-btn" data-s="all">ทั้งหมด</button>
          ${Object.entries(LIFECYCLE_STAGES).map(([k,v]) => `<button class="btn btn-xs ${stageFilter===k?'btn-'+v.color:'btn-secondary'} sf-btn" data-s="${k}">${v.icon} ${v.label}</button>`).join('')}
        </div>

        <!-- Customer list -->
        <div class="card tbl-cards-wrap" style="overflow-x:auto">
          <table class="tbl-cards" style="width:100%;border-collapse:collapse">
            <thead>
              <tr style="border-bottom:1px solid var(--border);font-size:0.73rem;color:var(--text-muted)">
                <th style="padding:8px 14px;text-align:left">ลูกค้า</th>
                <th style="padding:8px 10px">ขั้น</th>
                <th style="padding:8px 10px;text-align:right">ซื้อ</th>
                <th style="padding:8px 10px;text-align:right">มูลค่า</th>
                <th style="padding:8px 10px">ติดต่อล่าสุด</th>
                <th style="padding:8px 14px">Action ต่อไป</th>
                <th style="padding:8px 14px"></th>
              </tr>
            </thead>
            <tbody>
              ${list.map(c => {
                const ls = LIFECYCLE_STAGES[c.stage]
                const isAtRisk = c.stage === 'at_risk'
                return `<tr style="border-bottom:1px solid var(--border);font-size:0.8rem${isAtRisk?';background:var(--danger)11':''}">
                  <td style="padding:8px 14px">
                    <div style="font-weight:600">${escHtml(c.name)}</div>
                    <div style="font-size:0.68rem;color:var(--text-muted)">🚗 ${escHtml(c.model)}${c.referrals>0?' · 🤝 '+c.referrals+' referral':''}</div>
                  </td>
                  <td style="padding:8px 10px;text-align:center"><span class="badge badge-${ls?.color ?? 'secondary'}" style="font-size:0.6rem">${ls?.icon ?? ''} ${ls?.label ?? '-'}</span></td>
                  <td style="padding:8px 10px;text-align:right" data-l="ซื้อ">${c.purchases} ครั้ง</td>
                  <td style="padding:8px 10px;text-align:right;font-weight:700" data-l="มูลค่า">${c.totalValue>0?formatCurrency(c.totalValue):'—'}</td>
                  <td style="padding:8px 10px;font-size:0.72rem;color:var(--text-muted)">${timeAgo(c.lastContact)}</td>
                  <td class="lt-prog" style="padding:8px 14px;font-size:0.75rem" data-l="ต่อไป">${escHtml(c.nextAction)}</td>
                  <td style="padding:8px 14px"><button class="btn btn-xs btn-secondary action-btn" data-id="${c.id}">✏️</button></td>
                </tr>`
              }).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `

    container.querySelectorAll('.sf-btn').forEach(b => b.addEventListener('click', () => { stageFilter = b.dataset.s; renderPage() }))
    document.getElementById('add-action-btn')?.addEventListener('click', openAddActionModal)
    container.querySelectorAll('.action-btn').forEach(b => b.addEventListener('click', () => {
      const c = customers.find(x => x.id === b.dataset.id); if (c) openUpdateStage(c)
    }))
  }

  function openAddActionModal() {
    const today = addDays(0)
    openModal({
      title: '+ สร้าง Action Plan',
      size: 'md',
      body: `
        <div style="display:flex;flex-direction:column;gap:12px;font-size:0.82rem">
          <div><label style="font-size:0.74rem;color:var(--text-muted)">ลูกค้า *</label>
            <select id="ap-cust" class="input">
              ${customers.map(c=>`<option value="${escHtml(c.id)}">${escHtml(c.name)} — ${LIFECYCLE_STAGES[c.stage]?.icon ?? ''} ${LIFECYCLE_STAGES[c.stage]?.label ?? '-'}</option>`).join('')}
            </select>
          </div>
          <div><label style="font-size:0.74rem;color:var(--text-muted)">Action ที่จะทำ *</label>
            <input id="ap-action" class="input" placeholder="โทรหา / ส่งใบเสนอราคา / นัดทดลองขับ..."></div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
            <div><label style="font-size:0.74rem;color:var(--text-muted)">Stage ใหม่</label>
              <select id="ap-stage" class="input">
                <option value="">— ไม่เปลี่ยน —</option>
                ${Object.entries(LIFECYCLE_STAGES).map(([k,v])=>`<option value="${__escA(k)}">${v.icon} ${v.label}</option>`).join('')}
              </select>
            </div>
            <div><label style="font-size:0.74rem;color:var(--text-muted)">วันที่ดำเนินการ</label>
              <input id="ap-date" type="date" class="input" value="${__escA(today)}"></div>
          </div>
          <div><label style="font-size:0.74rem;color:var(--text-muted)">หมายเหตุ</label>
            <textarea id="ap-note" class="input" rows="2" placeholder="รายละเอียดเพิ่มเติม..."></textarea>
          </div>
        </div>
      `,
      footer: `
        <span></span>
        <div style="display:flex;gap:8px">
          <button class="btn btn-secondary btn-sm" onclick="this.closest('.modal-overlay').remove()">ยกเลิก</button>
          <button class="btn btn-primary btn-sm" id="ap-save">✅ บันทึก Action Plan</button>
        </div>
      `
    })
    document.getElementById('ap-save')?.addEventListener('click', async () => {
      const custId = document.getElementById('ap-cust')?.value
      const action = document.getElementById('ap-action')?.value.trim()
      if (!action) { showToast('⚠️ กรุณากรอก Action', 'warning'); return }
      const cust = customers.find(c => c.id === custId)
      const newStage = document.getElementById('ap-stage')?.value || cust?.stage
      const dueDate = document.getElementById('ap-date')?.value || addDays(0)
      const note = document.getElementById('ap-note')?.value || ''
      const btn = document.getElementById('ap-save')
      if (btn) btn.disabled = true
      try {
        // เดิมแค่แก้ตัวแปรใน memory (cust.nextAction/stage) ไม่เขียน Firestore เลย — refresh หน้าแล้วหายทันที
        // ตอนนี้บันทึกจริงเป็น action_plans doc (schema เดียวกับ ActionPlan.js) และถ้าลูกค้าเป็น doc จริงใน
        // customers ก็อัปเดต stage ของลูกค้าจริงด้วย
        await createDoc('action_plans', {
          title: action, type: 'ติดตามลูกค้า', custName: cust?.name || '', salesName: cust?.assignedTo || myName() || '',
          dueDate, status: 'todo', priority: 'medium', note,
          companyId: myEffectiveCompanyId(),
        })
        if (cust && newStage !== cust.stage && realCustomerIds.has(cust.id)) {
          await updateDocData('customers', cust.id, { lifecycleStage: newStage, lifecycleStageAt: new Date().toISOString() })
        }
        if (cust) {
          cust.nextAction = action
          cust.stage = newStage
          cust.lastContact = dueDate
        }
        document.querySelector('.modal-overlay')?.remove()
        showToast('✅ บันทึก Action Plan สำหรับ ' + (cust?.name || '') + ' แล้ว', 'success')
        renderPage()
      } catch (e) {
        showToast('บันทึกไม่สำเร็จ: ' + e.message, 'error')
        if (btn) btn.disabled = false
      }
    })
  }

  function openUpdateStage(customer) {
    openModal({
      title: '✏️ อัปเดต Stage',
      size: 'sm',
      body: `<div style="display:grid;gap:10px">
        <div><strong>${escHtml(customer.name)}</strong></div>
        <div class="input-group"><label class="input-label">Stage ใหม่</label>
          <select class="input" id="new-stage">
            ${keepOpt(customer.stage, Object.keys(LIFECYCLE_STAGES))}${Object.entries(LIFECYCLE_STAGES).map(([k,v]) => `<option value="${__escA(k)}" ${customer.stage===k?'selected':''}>${v.icon} ${v.label}</option>`).join('')}
          </select>
        </div>
        <div class="input-group"><label class="input-label">Action ต่อไป</label><input class="input" id="new-action" value="${escHtml(customer.nextAction)}"></div>
      </div>`,
      async onConfirm() {
        const newStage = document.getElementById('new-stage')?.value || customer.stage
        const newAction = document.getElementById('new-action')?.value || customer.nextAction
        try {
          // เดิมแค่แก้ตัวแปร customer ใน memory ไม่เขียน Firestore เลย — อัปเดตแล้ว refresh หน้าก็หายทันที
          if (newStage !== customer.stage && realCustomerIds.has(customer.id)) {
            await updateDocData('customers', customer.id, { lifecycleStage: newStage, lifecycleStageAt: new Date().toISOString() })
          }
          customer.stage = newStage
          customer.nextAction = newAction
          customer.lastContact = addDays(0)
          showToast('✅ อัปเดต Stage แล้ว', 'success'); renderPage()
        } catch (e) { showToast('อัปเดตไม่สำเร็จ: ' + e.message, 'error'); return false }
      }
    })
  }

  renderPage()
}

