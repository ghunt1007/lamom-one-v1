/**
 * Walk-In Traffic — บันทึกลูกค้าเดินเข้า
 * Route: /crm/walkin
 */
import { editBtn, bindEdit } from '../../utils/recordForm.js'
import { formatDate, timeAgo, ymdBangkok, todayBangkok, monthBangkok } from '../../utils/format.js'
import { openModal } from '../../utils/modal.js'
import { showToast } from '../../core/store.js'
import { createDoc, seedDemoData, listLive } from '../../core/db.js'
import { getSalesStaff } from '../../data/masterData.js'
import { escHtml as __escA } from '../../utils/escape.js'
import { escHtml } from '../../utils/escape.js'
import { callLink } from '../../utils/callLink.js'
import { kpi } from '../../utils/kpiCard.js'
import { getVehicles } from '../../data/vehicleDatabase.js'
import { carOf } from '../../utils/carLabel.js'
import { companyScopeFilters, myEffectiveCompanyId } from '../../core/companyScope.js'
import { navigate } from '../../core/router.js'
import { visitStats, bookedAfter } from '../../utils/visitFacts.js'
import { monFull } from '../../utils/monthShort.js'
import { walkInPlan, walkInQuotePrefill } from '../../utils/walkInLead.js'
import { scheduleLeadFollowups } from '../../utils/leadFollowups.js'

const INTEREST_LEVEL = {
  hot:    { label: 'Hot', color: 'danger', icon: '🔥' },
  warm:   { label: 'Warm', color: 'warning', icon: '☀️' },
  cold:   { label: 'Cold', color: 'secondary', icon: '❄️' },
  browse: { label: 'แค่ดู', color: 'secondary', icon: '👀' },
}

const VISIT_OUTCOMES = {
  test_drive: { label: 'ทดลองขับ', color: 'success' },
  quotation:  { label: 'รับใบเสนอราคา', color: 'primary' },
  book:       { label: 'จอง', color: 'success' },
  follow_up:  { label: 'นัด Follow-up', color: 'warning' },
  leave:      { label: 'กลับโดยไม่ตัดสินใจ', color: 'secondary' },
}

// (v1.0.1105) รุ่นที่สนใจ = รุ่นที่โชว์รูมขายจริง (แคตตาล็อกรถ) — เดิมเป็นรายชื่อ BYD/MG ที่ร้านไม่ได้ขาย
function modelChoices() {
  let list = []
  try { list = [...new Set(getVehicles().map(v => carOf(v)).filter(Boolean))] } catch {}
  return [...list.slice(0, 60), 'ยังไม่แน่ใจ']
}


const opts = m => Object.fromEntries(Object.entries(m).map(([k, v]) => [k, v.label]))
const WALK_FORM = {
  col: 'walk_ins', nameOf: w => w.name,
  fields: [{ key: 'name', label: 'ชื่อลูกค้า', required: true }, { key: 'phone', label: 'เบอร์โทร', type: 'tel' }, { key: 'interestedIn', label: 'รุ่นที่สนใจ' }, { key: 'interest', label: 'ความสนใจ', type: 'select', options: opts(INTEREST_LEVEL), required: true },
    { key: 'outcome', label: 'ผลการเยี่ยม', type: 'select', options: opts(VISIT_OUTCOMES), required: true }, { key: 'staff', label: 'เซลส์', suggest: getSalesStaff() }, { key: 'notes', label: 'หมายเหตุ', type: 'textarea' }],
}

export default async function WalkInPage(container) {
  const myGen = container.__routerGen
  seedDemoData()

  let walkins = [], bookings = null, month = monthBangkok()
  let interestFilter = 'all'
  let loading = true

  async function loadData() {
    loading = true
    ;[walkins, bookings] = await Promise.all([listLive('walk_ins', [], 'visitTime', 'desc', 3000).catch(() => []), listLive('bookings', companyScopeFilters(), 'createdAt', 'desc', 5000).catch(() => null)])
    loading = false
    if (container.__routerGen === myGen) renderPage()
  }

  function renderPage() {
    if (loading) {
      container.innerHTML = `<div class="page-content"><div class="empty-state"><div class="empty-icon">⏳</div><div class="empty-title">กำลังโหลด...</div></div></div>`
      return
    }
    const inMonth = walkins.filter(w => String(ymdBangkok(w.visitTime) || '').startsWith(month)), list = inMonth.filter(w => interestFilter === 'all' || w.interest === interestFilter)
    const st = visitStats(walkins, bookings, month), today = walkins.filter(w => ymdBangkok(w.visitTime) === todayBangkok()).length
    const from = Math.min(9, ...st.hours.map((v, h) => v ? h : 9)), to = Math.max(18, ...st.hours.map((v, h) => v ? h : 18)), hours = st.hours.slice(from, to + 1), top = Math.max(...hours, 1)
    const months = [0, -1, -2, -3, -4, -5].map(n => monthBangkok(n))

    container.innerHTML = `
      <div class="page-content animate-slide fx-page">
        <section class="fx-hero fx-compact">
        <div class="page-header">
          <div>
            <div class="page-title">🚶 ลูกค้าเดินเข้าโชว์รูม</div>
            <div class="page-subtitle">ใครเข้ามา ใครดูแล และกลายเป็นใบจองกี่คน</div>
          </div>
          <div class="page-actions">
            <button class="btn btn-primary" id="add-walkin-btn">+ บันทึกลูกค้า</button>
          </div>
        </div>
        </section>

        <select class="input" id="wi-month" aria-label="เดือน" style="width:auto;margin-bottom:12px">${months.map(m => `<option value="${m}" ${m === month ? 'selected' : ''}>${monFull(m)}</option>`).join('')}</select>
        <div class="kpi-grid" style="grid-template-columns:repeat(auto-fit,minmax(140px,1fr));margin-bottom:16px">
          ${kpi('🚶 วันนี้', today + ' ครั้ง', 'primary')}
          ${kpi('👥 คนที่เข้ามา', st.people + ' คน', 'primary')}
          ${kpi('🎯 จองแล้ว', st.booked == null ? 'อ่านใบจองไม่ได้' : st.booked + ' คน', 'success')}
          ${kpi('📊 อัตราจอง', st.rate == null ? '-' : st.rate + '%', 'warning')}
        </div>

        ${st.people ? `<div style="font-size:0.78rem;color:var(--text-muted);margin-bottom:8px">ทดลองขับ ${st.td} คน · ได้ใบเสนอราคา ${st.quote} คน${st.again ? ` · กลับมาอีกครั้ง ${st.again} คน` : ''}${st.booked == null ? '' : ' · จำนวนจองเทียบกับใบจองจริง'}</div>` : ''}
        ${st.noPhone ? `<div style="font-size:0.78rem;color:var(--warning);margin-bottom:12px">⚠️ ${st.noPhone} คนไม่มีเบอร์ จึงตามต่อไม่ได้และไม่รู้ว่าจองทีหลังไหม</div>` : ''}
        ${st.visits ? `<div class="card" style="padding:14px;margin-bottom:14px">
          <div style="font-size:0.82rem;font-weight:700;margin-bottom:10px">🕐 คนเข้าร้านช่วงไหน</div>
          <div style="display:flex;gap:4px;align-items:flex-end">
            ${hours.map((v, i) => `<div style="flex:1;text-align:center" title="${from + i}:00 น. ${v} ครั้ง"><div style="font-size:0.62rem;color:var(--text-muted)">${v || ''}</div><div style="background:var(--primary);opacity:${v ? 1 : 0.2};border-radius:3px 3px 0 0;height:${v ? Math.max(6, Math.round(v / top * 44)) : 2}px"></div><div style="font-size:0.62rem;color:var(--text-muted)">${from + i}</div></div>`).join('')}
          </div>
        </div>
        <div class="card" style="padding:14px;margin-bottom:14px">
          <div style="font-size:0.82rem;font-weight:700;margin-bottom:4px">👤 แยกตามเซลส์</div>
          ${st.staff.map(x => `<div style="display:flex;justify-content:space-between;gap:10px;padding:8px 0;border-top:1px solid var(--border);font-size:0.82rem"><span style="min-width:0"><b>${escHtml(x.name)}</b><br><small style="color:var(--text-muted)">รับ ${x.people} คน · ทดลองขับ ${x.td} · ใบเสนอราคา ${x.quote}</small></span><span style="text-align:right;white-space:nowrap">${x.booked == null ? '-' : `จอง ${x.booked}<br><small style="color:var(--text-muted)">${x.rate}%</small>`}</span></div>`).join('')}
        </div>` : ''}

        <!-- Filter -->
        <div style="display:flex;gap:4px;margin-bottom:12px;flex-wrap:wrap">
          <button class="btn btn-xs ${interestFilter==='all'?'btn-primary':'btn-secondary'} if-btn" data-i="all">ทั้งหมด</button>
          ${Object.entries(INTEREST_LEVEL).map(([k,v]) => `<button class="btn btn-xs ${interestFilter===k?'btn-'+v.color:'btn-secondary'} if-btn" data-i="${k}">${v.icon} ${v.label}</button>`).join('')}
        </div>

        <!-- Walk-in list -->
        <div style="display:flex;flex-direction:column;gap:8px">
          ${list.length ? '' : `<div class="empty-state" style="padding:32px 12px"><div class="empty-icon">🚶</div><div class="empty-title">${inMonth.length ? 'ไม่มีลูกค้าตามตัวกรองนี้' : 'ยังไม่มีลูกค้าเดินเข้าโชว์รูมที่บันทึกไว้'}</div><div class="empty-desc">ลูกค้าเดินเข้ามา กด "+ บันทึกลูกค้า" ด้านบน</div></div>`}
          ${list.map(w => {
            const il = INTEREST_LEVEL[w.interest]
            const vo = VISIT_OUTCOMES[w.outcome], bk = bookings && w.outcome !== 'book' ? bookedAfter(w, bookings) : ''
            return `<div class="card" style="padding:12px 14px;--tone:var(--${il?.color ?? 'secondary'})">
              <div style="display:flex;justify-content:space-between;align-items:start;margin-bottom:6px">
                <div>
                  <div style="font-weight:700;font-size:0.87rem">${escHtml(w.name)}</div>
                  <div style="font-size:0.72rem;color:var(--text-muted)">${callLink(w.phone, w.name, { cid: w.customerId || '' })} · ${escHtml(w.staff)} · ${timeAgo(w.visitTime)}</div>
                  <div style="font-size:0.72rem;color:var(--text-muted)">🚗 สนใจ: ${escHtml(w.interestedIn)}${w.customerId ? ' · 👤 อยู่ในรายชื่อลูกค้าแล้ว' : ''}</div>
                </div>
                <div style="display:flex;flex-wrap:wrap;gap:4px">
                  <span class="badge badge-${il?.color ?? 'secondary'}" style="font-size:0.62rem">${il?.icon ?? ''} ${il?.label ?? '-'}</span>
                  <span class="badge badge-${vo?.color ?? 'secondary'}" style="font-size:0.6rem">${vo?.label ?? '-'}</span>${bk ? `<span class="badge badge-success" style="font-size:0.6rem">🎯 จอง ${formatDate(bk)}</span>` : ''}
                </div>
              </div>
              ${w.notes ? `<div style="font-size:0.72rem;color:var(--text-muted);font-style:italic">📌 ${escHtml(w.notes)}</div>` : ''}
              <div style="margin-top:8px">${editBtn(w.id)}</div>
            </div>`
          }).join('')}
        </div>
      </div>
    `

    container.querySelector('#wi-month').addEventListener('change', e => { month = e.target.value; renderPage() })
    bindEdit(container, WALK_FORM, walkins, loadData)
    container.querySelectorAll('.if-btn').forEach(b => b.addEventListener('click', () => { interestFilter = b.dataset.i; renderPage() }))
    document.getElementById('add-walkin-btn')?.addEventListener('click', openAddForm)
  }

  function openAddForm() {
    openModal({
      title: '🚶 บันทึกลูกค้า Walk-In',
      size: 'md',
      body: `
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:12px">
          <div class="input-group"><label class="input-label">ชื่อลูกค้า *</label><input class="input" id="wi-name"></div>
          <div class="input-group"><label class="input-label">โทรศัพท์ <span style="font-weight:400;color:var(--text-muted)">(ใส่แล้วเข้ารายชื่อลูกค้า)</span></label><input class="input" id="wi-phone" inputmode="tel"></div>
          <div class="input-group"><label class="input-label">รุ่นที่สนใจ</label>
            <select class="input" id="wi-model">${modelChoices().map(m=>`<option>${escHtml(m)}</option>`).join('')}</select>
          </div>
          <div class="input-group"><label class="input-label">ความสนใจ</label>
            <select class="input" id="wi-interest">${Object.entries(INTEREST_LEVEL).map(([k,v])=>`<option value="${__escA(k)}">${v.icon} ${v.label}</option>`).join('')}</select>
          </div>
          <div class="input-group"><label class="input-label">ผลการเยี่ยม</label>
            <select class="input" id="wi-outcome">${Object.entries(VISIT_OUTCOMES).map(([k,v])=>`<option value="${__escA(k)}">${v.label}</option>`).join('')}</select>
          </div>
          <div class="input-group"><label class="input-label">เซลส์ที่ดูแล</label>
            <select class="input" id="wi-staff">
              ${(getSalesStaff().length ? getSalesStaff() : ['ยังไม่ระบุ']).map(s => `<option>${escHtml(s)}</option>`).join('')}
            </select>
          </div>
          <div class="input-group" style="grid-column:1/-1"><label class="input-label">หมายเหตุ</label><input class="input" id="wi-notes"></div>
        </div>
      `,
      async onConfirm() {
        const name = document.getElementById('wi-name')?.value?.trim()
        if (!name) { showToast('❗ กรุณากรอกชื่อลูกค้า', 'error'); return false }
        const w = {
          name,
          phone: document.getElementById('wi-phone')?.value||'',
          interestedIn: document.getElementById('wi-model')?.value||'ยังไม่แน่ใจ',
          interest: document.getElementById('wi-interest')?.value||'warm',
          staff: document.getElementById('wi-staff')?.value||'',
          outcome: document.getElementById('wi-outcome')?.value||'leave',
          visitTime: new Date().toISOString(),
          notes: document.getElementById('wi-notes')?.value||''
        }
        try {
          // (v1.0.1926) มีเบอร์ → เข้าระบบลูกค้า (Lead + นัดติดตาม) หรือผูกกับลูกค้าเดิม ไม่ให้หลุดจากการตามต่อ
          let customers = []
          if (w.phone) { try { customers = await listLive('customers', companyScopeFilters(), 'createdAt', 'desc', 3000) } catch { customers = [] } }
          const plan = walkInPlan(w, customers)
          let customerId = plan.dup?.id || '', fu = 0
          if (plan.lead) {
            const doc = { ...plan.lead, stageChangedAt: new Date().toISOString(), companyId: myEffectiveCompanyId() }
            try { customerId = await createDoc('customers', doc); fu = await scheduleLeadFollowups(doc, customerId) } catch { customerId = '' }
          }
          await createDoc('walk_ins', { ...w, ...(customerId ? { customerId } : {}), companyId: myEffectiveCompanyId() })
          showToast(plan.lead && customerId ? `✅ บันทึกแล้ว · เพิ่ม ${name} ในรายชื่อลูกค้า${fu ? ` + นัดติดตาม ${fu} ครั้ง` : ''}` : plan.dup ? `✅ บันทึกแล้ว · ผูกกับลูกค้าเดิม ${[plan.dup.firstName, plan.dup.lastName].filter(Boolean).join(' ')}` : '✅ บันทึกลูกค้า Walk-In แล้ว!', 'success')
          if (plan.next === 'quote') {
            try { sessionStorage.setItem('lamom_quote_prefill', JSON.stringify(walkInQuotePrefill(w, plan.dup, customerId))) } catch { /* เปิดฟอร์มเปล่า */ }
            setTimeout(() => navigate('/crm/quotation'), 0)
            return
          }
          // (v1.0.1927) ผล "ทดลองขับ" → เปิดฟอร์มนัดทดลองขับ (ใส่ข้อมูลให้แล้ว) บันทึกผลต่อได้เลย
          if (plan.next === 'td') {
            const pf = walkInQuotePrefill(w, plan.dup, customerId)
            try { sessionStorage.setItem('lamom_td_prefill', JSON.stringify({ name: pf.customerName, phone: pf.phone, model: pf.interestedModel, staff: pf.salesperson, customerId: pf.customerId, now: true })) } catch { /* เปิดฟอร์มเปล่า */ }
            setTimeout(() => navigate('/crm/testdrive?new=1'), 0)
            return
          }
          await loadData()
        } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
      }
    })
  }

  await loadData()
}

