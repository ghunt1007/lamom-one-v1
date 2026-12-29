/**
 * Offboarding — พนักงานลาออก (Checklist)
 * Route: /hr/offboarding
 */
import { openHandover } from '../../utils/handoverModal.js'
import { formatDate, todayBangkok } from '../../utils/format.js'
import { openModal } from '../../utils/modal.js'
import { showToast } from '../../core/store.js'
import { listLive, listDocs, listAllDocs, createDoc, updateDocData, seedDemoData } from '../../core/db.js'
import { exitPay, EXIT_TYPES } from '../../utils/severance.js'
import { loadLeavePolicy } from '../../utils/leaveForm.js'
import { formatCurrency } from '../../utils/format.js'
import { companyScopeFilters, myEffectiveCompanyId } from '../../core/companyScope.js'
import { escHtml as esc } from '../../utils/escape.js'
import { kpi } from '../../utils/kpiCard.js'
import { isManagerRole } from '../../utils/managerRole.js'
import { addDaysBangkok as addDays } from '../../utils/format.js'
import { matchSeller, sellersWithCustomers } from '../../utils/handover.js'
import { exitClear } from '../../utils/exitClear.js'
import { editBtn, bindEdit } from '../../utils/recordForm.js'

// ป้องกัน XSS — เหตุผลลาออก (reason) เป็นข้อความที่ผู้ใช้พิมพ์เอง ต้อง escape ก่อนแสดงผลเสมอ

const OFFBOARD_TASKS = [
  { id: 'T01', cat: '📄 เอกสาร', task: 'รับใบลาออก + อนุมัติ' },
  { id: 'T02', cat: '📄 เอกสาร', task: 'เคลียร์เงินเดือน/OT/คอมค้างจ่าย' },
  { id: 'T03', cat: '📄 เอกสาร', task: 'ออกหนังสือรับรองการทำงาน' },
  { id: 'T04', cat: '🔑 ทรัพย์สิน', task: 'คืนกุญแจ/บัตรพนักงาน' },
  { id: 'T05', cat: '🔑 ทรัพย์สิน', task: 'คืนคอมพิวเตอร์/โทรศัพท์บริษัท' },
  { id: 'T06', cat: '🔑 ทรัพย์สิน', task: 'คืนยูนิฟอร์ม' },
  { id: 'T07', cat: '💻 ระบบ', task: 'ปิด account LAMOM ONE + อีเมล' },
  { id: 'T08', cat: '💻 ระบบ', task: 'ถอดสิทธิ์ LINE OA / Social ทุกช่องทาง' },
  { id: 'T09', cat: '🤝 ส่งมอบงาน', task: 'โอนลูกค้า/ดีลค้างให้ผู้รับช่วง' },
  { id: 'T10', cat: '🤝 ส่งมอบงาน', task: 'Exit interview — เก็บ feedback' },
]

const LEAVER_FORM = {
  icon: '👋', editText: 'แก้ข้อมูลพนักงานลาออก', col: 'offboarding_staff', nameOf: r => r.name,
  fields: [
    { key: 'name', label: 'ชื่อพนักงาน', required: true },
    { key: 'role', label: 'ตำแหน่ง' },
    { key: 'dept', label: 'แผนก' },
    { key: 'lastDay', label: 'วันทำงานวันสุดท้าย', type: 'date', required: true },
    { key: 'successor', label: 'ผู้รับช่วงงาน' },
    { key: 'reason', label: 'เหตุผล', wide: true },
  ],
}

export default async function OffboardingPage(container) {
  const myGen = container.__routerGen
  seedDemoData()

  let list = []
  let selected = null
  let pay = { staff: [], salaries: null, leaves: [], policy: {} }
  let loading = true

  // (v1.0.3332) ของที่ยังค้างกับคนนี้ ดึงจากหน้าจริง (ลูกค้า กุญแจ เงินกู้ ใบเบิก)
  let held = null
  async function clearHtml(o) {
    const f = companyScopeFilters(), blind = [], get = (c, by, name) => listLive(c, f, by, 'desc', 2000).catch(() => { blind.push(name); return [] })
    held ||= Promise.all([get('keys', 'slot', 'กุญแจ'), get('staff_loans', 'date', 'เงินกู้'), get('expense_claims', 'date', 'ใบเบิก'), get('petty_cash', 'time', 'เงินสดย่อย'), get('assets', 'purchaseDate', 'ทรัพย์สินร้าน'), listAllDocs('customers', f, 'createdAt', 'desc', 500).catch(() => { blind.push('ลูกค้า'); return [] })]).then(d => ({ d, blind }))
    const { d: [keys, loans, claims, petty, assets, people], blind: cant } = await held
    const others = pay.staff.map(s => ({ name: `${s.firstName || ''} ${s.lastName || ''}`.trim(), nickname: s.nickname })), me = others.find(s => s.name === String(o.name || '').trim())
    const cust = matchSeller(sellersWithCustomers(people), o.name, me?.nickname || ''), list = exitClear({ name: o.name, nickname: me?.nickname, others }, { keys, loans, claims, petty, assets, customers: cust?.n || 0 })
    return `<b style="font-size:0.85rem">${list.length ? `📌 ยังค้างกับคนนี้ ${list.length} เรื่อง` : '✅ ไม่พบของค้างในระบบ'}</b>${list.map(x => `<${x.path ? `a href="${x.path}"` : 'div'} style="display:flex;gap:8px;padding:7px 0;border-bottom:1px solid var(--border);font-size:0.82rem;color:inherit;text-decoration:none;overflow-wrap:anywhere"><span>${x.icon}</span><span style="min-width:0">${esc(x.text)}</span></${x.path ? 'a' : 'div'}>`).join('')}${cant.length ? `<div style="font-size:0.75rem;color:var(--text-muted);margin-top:6px">บัญชีนี้เปิดดูไม่ได้: ${esc(cant.join(', '))}</div>` : ''}`
  }

  async function loadData() {
    held = null
    loading = true
    try { list = await listLive('offboarding_staff', companyScopeFilters(), 'lastDay', 'desc', 2000) } catch (e) { list = [] }
    // (v1.0.3008) ข้อมูลคิดเงินตอนออก (อ่านไม่ได้ตามสิทธิ์ = ไม่โชว์ยอดเงิน)
    const [st, sal, lv, pol] = await Promise.all([
      listDocs('staff', companyScopeFilters(), 'firstName', 'asc', 500).catch(() => []),
      listDocs('staff_salaries', [], 'updatedAt', 'desc', 500).catch(() => null),
      listDocs('leave_requests', companyScopeFilters(), 'createdAt', 'desc', 2000).catch(() => []),
      loadLeavePolicy().catch(() => ({})),
    ])
    pay = { staff: st.filter(x => !x.deleted), salaries: sal ? Object.fromEntries(sal.map(d => [d.id, d.salary])) : null, leaves: lv, policy: pol }
    if (!selected || !list.find(x => x.id === selected)) selected = list[0]?.id
    loading = false
    if (container.__routerGen === myGen) renderPage()
  }

  // (v1.0.3008) เงินที่ต้องจ่ายตอนออก: ค่าชดเชย ม.118 + วันพักร้อนที่ยังไม่ได้ใช้ ม.67
  function payCard(o) {
    const k = x => String(x || '').replace(/\s+/g, '').toLowerCase()
    const s = pay.staff.find(x => k(`${x.firstName || ''}${x.lastName || ''}`) === k(o.name) || (x.nickname && k(x.nickname) === k(o.name)))
    const type = o.exitType || 'resign'
    const sel = `<select class="input ob-exit" data-oid="${o.id}" style="max-width:240px;padding:4px 8px;font-size:0.8rem">${Object.entries(EXIT_TYPES).map(([v, l]) => `<option value="${v}" ${v === type ? 'selected' : ''}>${l}</option>`).join('')}</select>`
    const head0 = `<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:6px"><b style="font-size:0.85rem">💰 เงินที่ต้องจ่ายตอนออก</b>${sel}</div>`
    if (!s) return `<div class="card" style="padding:10px 12px;margin-bottom:12px;background:var(--surface-2)">${head0}<div style="font-size:0.78rem;color:var(--text-muted)">ไม่พบชื่อ "${esc(o.name)}" ในทะเบียนพนักงาน — พิมพ์ชื่อให้ตรงกับหน้าพนักงานเพื่อคิดอายุงานและค่าชดเชย</div></div>`
    // (v1.0.3012) พ้นวันสุดท้ายแล้วแต่ทะเบียนยังเป็นพนักงาน → ปุ่มปิดสถานะ (หน้าเงินเดือนจะไม่ดึงชื่อนี้อีก)
    const head = head0 + (o.lastDay && String(o.lastDay).slice(0, 10) <= todayBangkok() && s.status !== 'inactive'
      ? `<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;font-size:0.78rem;margin-bottom:6px;color:var(--warning)">⚠️ เลยวันสุดท้ายแล้ว แต่ทะเบียนพนักงานยังเป็นพนักงานอยู่<button class="btn btn-warning btn-xs ob-deact" data-sid="${esc(s.id)}" data-ld="${esc(String(o.lastDay).slice(0, 10))}">ปิดสถานะ (พ้นสภาพ)</button></div>`
      : s.status === 'inactive' ? '<div style="font-size:0.75rem;color:var(--text-muted);margin-bottom:6px">✓ ทะเบียนพนักงานปิดสถานะแล้ว</div>' : '')
    if (!pay.salaries) return `<div class="card" style="padding:10px 12px;margin-bottom:12px;background:var(--surface-2)">${head}<div style="font-size:0.78rem;color:var(--text-muted)">ดูยอดเงินได้เฉพาะ HR/การเงิน/ผู้จัดการ</div></div>`
    const salary = pay.salaries[s.id] != null ? pay.salaries[s.id] : (s.salary || 0)
    const r = exitPay({ exitType: type, startDate: s.startDate || '', lastDay: o.lastDay, salary, name: `${s.firstName || ''} ${s.lastName || ''}`.trim(), leaves: pay.leaves, policy: pay.policy })
    const row = (l, v, sub = '') => `<div style="display:flex;justify-content:space-between;gap:8px;font-size:0.82rem;padding:3px 0"><span>${l}${sub ? `<span style="color:var(--text-muted);font-size:0.72rem"> ${sub}</span>` : ''}</span><b>${v}</b></div>`
    return `<div class="card" id="ob-pay" style="padding:10px 12px;margin-bottom:12px;background:var(--surface-2)">${head}
      ${row('อายุงาน', r.unknownStart ? 'ไม่มีวันเริ่มงาน' : esc(r.tenureText))}
      ${row('ค่าชดเชย (ม.118)', formatCurrency(r.severance), r.sevDays ? `${r.sevDays} วัน` : type === 'layoff' ? 'อายุงานไม่ถึง 120 วัน' : 'ไม่มีสิทธิ์ (' + EXIT_TYPES[type] + ')')}
      ${row('วันพักร้อนที่ยังไม่ได้ใช้ (ม.67)', formatCurrency(r.leavePay), `${r.leaveDays} วัน${type === 'layoff' ? ' (ตามส่วน + ยกมา)' : ' (เฉพาะที่ยกมา)'}`)}
      <div style="border-top:1px solid var(--border);margin-top:4px;padding-top:4px">${row('รวม (ไม่รวมเงินเดือนงวดสุดท้าย)', formatCurrency(r.total))}</div>
      ${r.noticeNote ? '<div style="font-size:0.72rem;color:var(--warning);margin-top:4px">⚠️ เลิกจ้างโดยไม่บอกล่วงหน้าอย่างน้อย 1 รอบจ่ายเงินเดือน ต้องจ่ายสินจ้างแทนการบอกกล่าวเพิ่ม</div>' : ''}
      <div style="font-size:0.7rem;color:var(--text-muted);margin-top:4px">คิดจากเงินเดือนล่าสุด ÷ 30 · ให้ HR/นักบัญชีตรวจก่อนจ่ายจริง</div>
    </div>`
  }

  function renderPage() {
    if (loading) {
      container.innerHTML = `<div class="page-content"><div class="empty-state"><div class="empty-icon">⏳</div><div class="empty-title">กำลังโหลด...</div></div></div>`
      return
    }
    const o = list.find(x => x.id === selected) || list[0]
    const done = o ? Object.values(o.tasks||{}).filter(Boolean).length : 0
    const total = OFFBOARD_TASKS.length
    const pct = total ? Math.round(done / total * 100) : 0
    const cats = [...new Set(OFFBOARD_TASKS.map(t => t.cat))]
    const active = list.filter(x => OFFBOARD_TASKS.some(t => !x.tasks?.[t.id])).length

    container.innerHTML = `
      <div class="page-content animate-slide fx-page">
        <section class="fx-hero fx-compact">
        <div class="page-header">
          <div>
            <div class="page-title">👋 พนักงานลาออก</div>
            <div class="page-subtitle">พนักงานลาออก — เคลียร์ครบ จบสวย</div>
          </div>
          <div class="page-actions">
            <button class="btn btn-primary" id="add-ob-btn">+ บันทึกลาออก</button>
          </div>
        </div>
        </section>

        <div class="kpi-grid" style="grid-template-columns:repeat(3,1fr);margin-bottom:16px">
          ${kpi('👋 กำลังดำเนินการ', active, active > 0 ? 'warning' : 'success')}
          ${kpi('📊 ลาออกปีนี้', list.filter(x => String(x.lastDay || '').slice(0, 4) === todayBangkok().slice(0, 4)).length + ' คน', 'secondary')}
          ${kpi('✅ เสร็จสมบูรณ์', list.length - active, 'success')}
        </div>

        <div style="display:grid;grid-template-columns:230px 1fr;gap:14px">
          <!-- Staff tabs -->
          <div style="display:flex;flex-direction:column;gap:6px">
            ${list.map(x => {
              const xDone = Object.values(x.tasks||{}).filter(Boolean).length
              const xPct = total ? Math.round(xDone / total * 100) : 0
              return `<div class="card ob-tab" data-id="${x.id}" style="padding:10px 12px;cursor:pointer;border:2px solid ${x.id===selected?'var(--primary)':'transparent'}">
                <div style="font-weight:600;font-size:0.82rem">${esc(x.name)}</div>
                <div style="font-size:0.66rem;color:var(--text-muted)">${esc(x.role)} · วันสุดท้าย ${formatDate(x.lastDay)}</div>
                <div style="margin-top:5px;background:var(--surface-2);border-radius:3px;height:5px">
                  <div style="width:${xPct}%;background:var(--${xPct===100?'success':'warning'});height:5px;border-radius:3px"></div>
                </div>
              </div>`
            }).join('')}
            ${!list.length ? `<div style="color:var(--text-muted);font-size:0.8rem;padding:10px">ยังไม่มีรายการ</div>` : ''}
          </div>

          <!-- Checklist -->
          ${o ? `<div class="card" style="padding:16px">
            <div style="display:flex;justify-content:space-between;margin-bottom:10px">
              <div>
                <div style="font-weight:700;font-size:1rem">${esc(o.name)}</div>
                <div style="font-size:0.73rem;color:var(--text-muted)">${esc(o.role)} · ${esc(o.dept)} · วันสุดท้าย ${formatDate(o.lastDay)}</div>
                <div style="font-size:0.73rem;color:var(--text-muted)">📌 เหตุผล: ${esc(o.reason)} · 🤝 ผู้รับช่วง: ${esc(o.successor)}</div>
                <div style="margin-top:6px">${editBtn(o.id)}</div>
              </div>
              <div style="font-size:1.5rem;font-weight:900;color:var(--${pct===100?'success':'warning'})">${pct}%</div>
            </div>
            <div class="card" id="ob-clear" style="padding:10px 12px;margin-bottom:12px;background:var(--surface-2);font-size:0.8rem">⏳ กำลังดูของที่ค้าง...</div>
            ${payCard(o)}
            ${cats.map(cat => `
              <div style="margin-bottom:10px">
                <div style="font-size:0.72rem;font-weight:700;color:var(--text-muted);margin-bottom:4px">${cat}</div>
                ${OFFBOARD_TASKS.filter(t => t.cat === cat).map(t => `
                  <label style="display:flex;align-items:center;gap:8px;padding:5px 0;border-bottom:1px solid var(--border);cursor:pointer;font-size:0.8rem">
                    <input type="checkbox" class="ob-check" data-oid="${o.id}" data-t="${t.id}" ${o.tasks?.[t.id]?'checked':''} style="accent-color:var(--primary)">
                    <span style="${o.tasks?.[t.id]?'text-decoration:line-through;color:var(--text-muted)':''}">${esc(t.task)}</span>
                    ${t.id === 'T09' ? `<button type="button" class="btn btn-xs btn-secondary ob-handover" data-oid="${o.id}" style="margin-left:auto;white-space:nowrap">🤝 โอนเลย</button>` : ''}
                  </label>
                `).join('')}
              </div>
            `).join('')}
            ${pct === 100 ? '<div style="padding:10px;background:var(--success)11;border-radius:var(--radius-sm);font-size:0.78rem;color:var(--success);text-align:center">✅ ทำครบทุกข้อแล้ว ปิดเรื่องได้</div>' : ''}
          </div>` : ''}
        </div>
      </div>
    `

    if (o) clearHtml(o).then(h => { const n = container.querySelector('#ob-clear'); if (n && selected === o.id) n.innerHTML = h }).catch(() => container.querySelector('#ob-clear')?.remove())
    bindEdit(container, LEAVER_FORM, list, loadData)
    container.querySelectorAll('.ob-exit').forEach(sl => sl.addEventListener('change', async () => {
      const x = list.find(z => z.id === sl.dataset.oid); if (!x) return
      try { await updateDocData('offboarding_staff', x.id, { exitType: sl.value }); x.exitType = sl.value; renderPage() } catch { showToast('บันทึกไม่สำเร็จ', 'error') }
    }))
    container.querySelectorAll('.ob-deact').forEach(b => b.addEventListener('click', async () => {
      b.disabled = true
      try {
        await updateDocData('staff', b.dataset.sid, { status: 'inactive', endDate: b.dataset.ld })
        const st = pay.staff.find(x => x.id === b.dataset.sid); if (st) { st.status = 'inactive'; st.endDate = b.dataset.ld }
        // (v1.0.3080) ระงับบัญชีเข้าระบบที่ผูกไว้ด้วย (ผู้จัดการขึ้นไปแก้ users ได้) — HR ไม่มีสิทธิ์ ให้ไปเตือนที่หน้าผู้ใช้แทน
        let off = false
        if (st?.uid && isManagerRole()) { try { await updateDocData('users', st.uid, { active: false }); off = true } catch {} }
        showToast(`✅ ปิดสถานะพนักงานแล้ว — ไม่อยู่ในรายการเงินเดือนเดือนถัดไป${off ? ' · ระงับบัญชีเข้าระบบแล้ว' : st?.uid ? ' · บัญชีเข้าระบบยังใช้ได้ ให้ผู้จัดการระงับที่หน้าผู้ใช้' : ''}`, 'success', 7000); renderPage()
      } catch { b.disabled = false; showToast('บันทึกไม่สำเร็จ (ต้องเป็น HR)', 'error') }
    }))
    container.querySelectorAll('.ob-tab').forEach(b => b.addEventListener('click', () => { selected = b.dataset.id; renderPage() }))
    container.querySelectorAll('.ob-check').forEach(cb => cb.addEventListener('change', async () => {
      const x = list.find(z => z.id === cb.dataset.oid)
      if (!x) return
      const tasks = { ...(x.tasks||{}), [cb.dataset.t]: cb.checked }
      try {
        await updateDocData('offboarding_staff', x.id, { tasks })
        await loadData()
      } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error'); cb.checked = !cb.checked }
    }))
    // (v1.0.2815) โอนลูกค้า/นัดค้างทั้งหมดในหน้าเดียว แล้วติ๊กข้อนี้ให้เอง
    container.querySelectorAll('.ob-handover').forEach(b => b.addEventListener('click', e => {
      e.preventDefault(); e.stopPropagation()
      const x = list.find(z => z.id === b.dataset.oid); if (!x) return
      b.disabled = true
      openHandover({ name: x.name, onDone: async ({ undone }) => { try { await updateDocData('offboarding_staff', x.id, { tasks: { ...(x.tasks || {}), T09: !undone } }); await loadData() } catch { /* ติ๊กเองได้ */ } } }).finally(() => { b.disabled = false })
    }))
    document.getElementById('add-ob-btn')?.addEventListener('click', () => {
      openModal({
        title: '+ บันทึกพนักงานลาออก',
        size: 'sm',
        body: `<div style="display:grid;gap:10px">
          <div class="input-group"><label class="input-label">ชื่อพนักงาน *</label><input class="input" id="ob-name" list="ob-staff-list" autocomplete="off"><datalist id="ob-staff-list">${pay.staff.filter(x => x.status !== 'inactive').map(x => `<option value="${esc(`${x.firstName || ''} ${x.lastName || ''}`.trim())}">`).join('')}</datalist></div>
          <div class="input-group"><label class="input-label">ตำแหน่ง</label><input class="input" id="ob-role"></div>
          <div class="input-group"><label class="input-label">วันทำงานสุดท้าย</label><input class="input" type="date" id="ob-lastday" value="${addDays(30)}"></div>
          <div class="input-group"><label class="input-label">ประเภทการออก</label><select class="input" id="ob-exit">${Object.entries(EXIT_TYPES).map(([v, l]) => `<option value="${v}">${l}</option>`).join('')}</select></div>
          <div class="input-group"><label class="input-label">เหตุผล</label><input class="input" id="ob-reason"></div>
          <div class="input-group"><label class="input-label">ผู้รับช่วงงาน</label><input class="input" id="ob-successor"></div>
        </div>`,
        async onConfirm() {
          const name = document.getElementById('ob-name')?.value?.trim()
          if (!name) { showToast('❗ กรอกชื่อ', 'error'); return false }
          const tasks = {}; OFFBOARD_TASKS.forEach(t => tasks[t.id] = false)
          try {
            const newId = await createDoc('offboarding_staff', {
              name, role: document.getElementById('ob-role')?.value||'—', dept: '—',
              lastDay: document.getElementById('ob-lastday')?.value||addDays(30),
              reason: document.getElementById('ob-reason')?.value||'—',
              exitType: document.getElementById('ob-exit')?.value || 'resign',
              successor: document.getElementById('ob-successor')?.value||'—', tasks,
              companyId: myEffectiveCompanyId(),
            })
            selected = newId
            showToast('👋 เริ่มขั้นตอนลาออกแล้ว', 'primary'); await loadData()
          } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error'); return false }
        }
      })
    })
  }

  await loadData()
}

