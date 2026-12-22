/**
 * Test Drive Scheduler — ตารางทดลองขับ
 * Route: /dms/testdrive-schedule
 */
import { formatDate, timeAgo, todayBangkok } from '../../utils/format.js'
import { openModal } from '../../utils/modal.js'
import { showToast, on } from '../../core/store.js'
import { watchDocs, listLive, createDoc, updateDocData, seedDemoData } from '../../core/db.js'
import { companyScopeFilters, myEffectiveCompanyId } from '../../core/companyScope.js'
import { getVehicles } from '../../data/vehicleDatabase.js'
import { scheduleTestDriveFollowup } from '../../utils/testDriveFollowup.js'
import { escHtml as __escA } from '../../utils/escape.js'
import { escHtml } from '../../utils/escape.js'
import { kpi } from '../../utils/kpiCard.js'
import { reviveIfLost, customerIdByPhone } from '../../utils/bookingSync.js'
import { REVIVED_LINE } from '../../utils/reviveCustomer.js'
import { callLink } from '../../utils/callLink.js'

const TD_STATUS = {
  scheduled: { label: 'นัดแล้ว', color: 'primary' },
  confirmed: { label: 'ยืนยันแล้ว', color: 'success' },
  in_progress:{ label: 'กำลังขับ', color: 'warning' },
  done:      { label: 'เสร็จแล้ว', color: 'success' },
  no_show:   { label: 'ไม่มา', color: 'danger' },
  cancelled: { label: 'ยกเลิก', color: 'secondary' },
}
// สถานะที่ไม่อยู่ในตาราง (เช่นข้อมูลเก่า 'completed') ไม่ให้ขึ้นคำว่า undefined
const tdStatus = s => TD_STATUS[s] || (s === 'completed' ? TD_STATUS.done : { label: s || 'ไม่ระบุ', color: 'secondary' })

// (v1.0.523) field ใหม่ที่มากับข้อมูลที่รวมมาจาก TestDrive.js (/crm/test-drive ใช้ collection เดียวกันแล้ว) —
// หน้านี้ไม่มีฟอร์มบันทึกผลของตัวเอง แต่ควรโชว์ผลที่อีกหน้าบันทึกไว้ให้เห็นในตารางเดียวกันด้วย
const TD_RESULT = {
  interested:  { label: '🔥 สนใจมาก', color: 'danger' },
  maybe:       { label: '🤔 อาจจะ', color: 'warning' },
  notinterested:{ label: '😐 ไม่สนใจ', color: 'primary' },
  booked:      { label: '📝 จองแล้ว!', color: 'success' },
}

// เดิมรายการรุ่นเป็น DEMO_VEHICLES 4 รุ่นตายตัว (BYD/MG) — นัดทดลองขับรุ่นอื่นที่โชว์รูมขายจริงไม่ได้เลย
// ใช้ฐานข้อมูลรุ่นรถกลางเดียวกับ /crm/test-drive (TestDrive.js) แทน
function modelOptions() {
  return [...new Set(getVehicles().map(v => [v.brand, v.model, v.variant].filter(Boolean).join(' ')))]
}

// เดิม new Date().toISOString().slice(0,10) คืนวันที่ตาม UTC เสมอ ทำให้ "วันนี้" ผิดไป 1 วันทุกครั้งที่
// เวลาไทยยังไม่ถึง 07:00 น. (เที่ยงคืน UTC ตรงกับเวลาไทย 07:00 น.) — แก้ให้ยึดวันที่ไทยจริงจาก todayBangkok()
// เป็นจุดตั้งต้นเสมอ แล้วบวก/ลบวันด้วย UTC methods (ไม่ผูกกับ timezone ของเครื่อง/เบราว์เซอร์ผู้ใช้)
function addDays(n) {
  const [y, m, d] = todayBangkok().split('-').map(Number)
  const dt = new Date(Date.UTC(y, m - 1, d))
  dt.setUTCDate(dt.getUTCDate() + n)
  return dt.toISOString().slice(0, 10)
}
function timeSlot(h) { return `${String(h).padStart(2,'0')}:00` }

const TIME_SLOTS = [9,10,11,13,14,15,16,17].map(timeSlot)

export default async function TestDriveSchedulerPage(container) {
  const myGen = container.__routerGen
  seedDemoData()

  let bookings = []
  let staffNames = []
  let viewDate = addDays(0)
  let loading = true

  // (v1.0.537) เดิม STAFF_LIST hardcode รายชื่อปลอม 4 คนเสมอ — การนัดทดลองขับจริงที่บันทึกผ่านฟอร์มนี้จะผูก
  // กับพนักงานปลอมเสมอ ไม่ตรงกับใครจริง
  try { staffNames = (await listLive('staff', companyScopeFilters(), 'createdAt', 'desc', 500)).filter(s => !s.deleted).map(s => ((s.firstName || '') + ' ' + (s.lastName || '')).trim() || s.name || 'พนักงาน') } catch { staffNames = [] }

  // (v1.0.477) เปลี่ยนจาก listDocs เป็น watchDocs (real-time) — คนขายสองคนอาจจองรถคันเดียวกันในช่วงเวลาเดียวกัน
  // ซ้อนกันได้ถ้าไม่เห็นการจองล่าสุดของกันและกันทันที
  let unsubBookings = () => {}
  function startWatch() {
    unsubBookings()
    unsubBookings = watchDocs('test_drives', companyScopeFilters(), 'date', 'asc', 200, docs => {
      if (container.__routerGen !== myGen) { unsubBookings(); return }
      bookings = docs.filter(d => !d.deleted)
      loading = false
      renderPage()
    })
  }
  async function loadData() {} // เหลือไว้เพราะโค้ดเดิมเรียกหลังบันทึกทุกจุด — listener ด้านบนอัปเดตให้อัตโนมัติแล้ว

  function renderPage() {
    if (loading) {
      container.innerHTML = `<div class="page-content"><div class="empty-state"><div class="empty-icon">⏳</div><div class="empty-title">กำลังโหลด...</div></div></div>`
      return
    }
    const todayList = bookings.filter(b => b.date === viewDate)
    const scheduled = bookings.filter(b => b.status === 'scheduled' || b.status === 'confirmed').length
    const doneToday = bookings.filter(b => b.date === addDays(0) && b.status === 'done').length
    const noShow = bookings.filter(b => b.status === 'no_show').length

    container.innerHTML = `
      <div class="page-content animate-slide fx-page">
        <section class="fx-hero fx-compact">
        <div class="page-header">
          <div>
            <div class="page-title">🗓 ตารางนัดทดลองขับ</div>
            <div class="page-subtitle">นัดชุดเดียวกับหน้าทดลองขับ ดูเป็นช่วงเวลารายวัน</div>
          </div>
          <div class="page-actions">
            <button class="btn btn-primary" id="book-td-btn">+ นัดทดลองขับ</button>
          </div>
        </div>
        </section>

        <div class="kpi-grid" style="grid-template-columns:repeat(4,1fr);margin-bottom:16px">
          ${kpi('📅 นัดทั้งหมด', bookings.length, 'primary')}
          ${kpi('⏳ รอขับ', scheduled, 'primary')}
          ${kpi('✅ ขับแล้ววันนี้', doneToday, 'success')}
          ${kpi('❌ ไม่มาตามนัด', noShow, noShow > 0 ? 'danger' : 'secondary')}
        </div>

        <!-- Date navigator -->
        <div style="display:flex;align-items:center;gap:10px;margin-bottom:14px">
          <button class="btn btn-secondary btn-xs" id="prev-day">◀</button>
          <div style="font-weight:700;font-size:0.9rem">${viewDate === addDays(0) ? '📅 วันนี้' : viewDate === addDays(1) ? '📅 พรุ่งนี้' : viewDate === addDays(-1) ? '📅 เมื่อวาน' : '📅 ' + formatDate(viewDate)}</div>
          <button class="btn btn-secondary btn-xs" id="next-day">▶</button>
          <button class="btn btn-xs btn-ghost" id="today-btn">วันนี้</button>
        </div>

        <!-- Timeline view -->
        <div class="card" style="overflow:hidden;margin-bottom:14px">
          <div style="padding:10px 14px;border-bottom:1px solid var(--border);font-size:0.8rem;font-weight:700;color:var(--text-muted)">⏰ Timeline ${formatDate(viewDate)}</div>
          ${TIME_SLOTS.map(slot => {
            const booking = todayList.find(b => b.time === slot)
            const st = booking ? tdStatus(booking.status) : null
            return `<div style="display:flex;gap:12px;padding:10px 14px;border-bottom:1px solid var(--border);min-height:52px;align-items:center">
              <div style="min-width:50px;font-size:0.82rem;font-weight:700;color:var(--text-muted)">${slot}</div>
              ${booking ? `
                <div style="flex:1;padding:8px 12px;background:var(--surface-2);border-radius:var(--radius-sm);--tone:var(--${st?.color ?? 'secondary'});cursor:pointer" class="td-slot-item" data-id="${escHtml(booking.id)}">
                  <div style="display:flex;justify-content:space-between">
                    <div>
                      <div style="font-weight:700;font-size:0.85rem">${escHtml(booking.customerName)}</div>
                      <div style="font-size:0.72rem;color:var(--text-muted)">🚗 ${escHtml(booking.model)} · ${escHtml(booking.staff)}</div>
                    </div>
                    <span class="badge badge-${st?.color ?? 'secondary'}" style="font-size:0.62rem">${st?.label ?? '-'}</span>
                  </div>
                </div>
              ` : `<div style="flex:1;padding:8px 12px;background:var(--surface-2);border-radius:var(--radius-sm);border:1px dashed var(--border);color:var(--text-muted);font-size:0.78rem;cursor:pointer" class="empty-slot" data-time="${slot}">+ ว่าง — คลิกเพื่อจอง</div>`}
            </div>`
          }).join('')}
        </div>

        <!-- All bookings list -->
        <div class="card tbl-cards-wrap" style="overflow-x:auto">
          <div style="padding:10px 14px;border-bottom:1px solid var(--border);font-size:0.8rem;font-weight:700;color:var(--text-muted)">📋 รายการทั้งหมด</div>
          <table class="tbl-cards" style="width:100%;border-collapse:collapse">
            <thead>
              <tr style="border-bottom:1px solid var(--border);font-size:0.75rem;color:var(--text-muted)">
                <th style="padding:8px 14px;text-align:left">ลูกค้า</th>
                <th style="padding:8px 14px;text-align:center">รุ่น</th>
                <th style="padding:8px 14px;text-align:center">วัน-เวลา</th>
                <th style="padding:8px 14px;text-align:center">เซลส์</th>
                <th style="padding:8px 14px;text-align:center">สถานะ</th>
                <th style="padding:8px 14px;text-align:center">ผลลัพธ์</th>
                <th style="padding:8px 14px;text-align:center">จัดการ</th>
              </tr>
            </thead>
            <tbody>
              ${bookings.map(b => {
                const st = tdStatus(b.status)
                const rs = TD_RESULT[b.result]
                return `<tr style="border-bottom:1px solid var(--border)">
                  <td style="padding:8px 14px;font-size:0.83rem">
                    <div style="font-weight:600">${escHtml(b.customerName)}</div>
                    <div style="font-size:0.7rem;color:var(--text-muted)">${callLink(b.phone, '', { icon: '' })}</div>
                  </td>
                  <td style="padding:8px 14px;text-align:center;font-size:0.8rem">🚗 ${escHtml(b.model)}</td>
                  <td style="padding:8px 14px;text-align:center;font-size:0.78rem">${formatDate(b.date)}<br>${escHtml(b.time)}</td>
                  <td style="padding:8px 14px;text-align:center;font-size:0.78rem">${escHtml(b.staff)}</td>
                  <td style="padding:8px 14px;text-align:center"><span class="badge badge-${st?.color ?? 'secondary'}" style="font-size:0.62rem">${st?.label ?? '-'}</span></td>
                  <td style="padding:8px 14px;text-align:center">${rs ? `<span class="badge badge-${rs.color}" style="font-size:0.62rem">${rs.label}</span>` : '-'}</td>
                  <td style="padding:8px 14px;text-align:center">
                    <div style="display:flex;gap:4px;justify-content:center">
                      ${b.status === 'scheduled' ? `<button class="btn btn-xs btn-success confirm-btn" data-id="${escHtml(b.id)}">✓ ยืนยัน</button>` : ''}
                      ${(b.status === 'confirmed' || b.status === 'scheduled') ? `<button class="btn btn-xs btn-primary done-btn" data-id="${escHtml(b.id)}">✅ เสร็จ</button>` : ''}
                    </div>
                  </td>
                </tr>`
              }).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `

    document.getElementById('prev-day')?.addEventListener('click', () => {
      const d = new Date(viewDate); d.setUTCDate(d.getUTCDate() - 1); viewDate = d.toISOString().slice(0, 10); renderPage()
    })
    document.getElementById('next-day')?.addEventListener('click', () => {
      const d = new Date(viewDate); d.setUTCDate(d.getUTCDate() + 1); viewDate = d.toISOString().slice(0, 10); renderPage()
    })
    document.getElementById('today-btn')?.addEventListener('click', () => { viewDate = addDays(0); renderPage() })
    document.getElementById('book-td-btn')?.addEventListener('click', () => openBookForm())
    container.querySelectorAll('.td-slot-item').forEach(el => el.addEventListener('click', () => {
      const b = bookings.find(x => x.id === el.dataset.id); if (b) openDetail(b)
    }))
    container.querySelectorAll('.empty-slot').forEach(el => el.addEventListener('click', () => openBookForm(el.dataset.time)))
    container.querySelectorAll('.confirm-btn').forEach(b => b.addEventListener('click', async () => {
      const bk = bookings.find(x => x.id === b.dataset.id)
      if (!bk) return
      try { await updateDocData('test_drives', bk.id, { status: 'confirmed' }); showToast('✅ ยืนยันนัดแล้ว', 'success'); await loadData() }
      catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
    }))
    container.querySelectorAll('.done-btn').forEach(b => b.addEventListener('click', async () => {
      const bk = bookings.find(x => x.id === b.dataset.id)
      if (!bk) return
      try {
        await updateDocData('test_drives', bk.id, { status: 'done' })
        const fu = bk.status !== 'done' && await scheduleTestDriveFollowup(bk, { status: 'done', result: bk.result || null })
        showToast(`✅ บันทึกเสร็จสิ้น${fu ? ' · นัดโทรตามพรุ่งนี้ให้แล้ว' : ''}`, 'success'); await loadData()
      }
      catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
    }))
  }

  function openDetail(b) {
    const st = tdStatus(b.status)
    openModal({
      title: '🚗 ' + escHtml(b.id) + ' — ' + escHtml(b.customerName),
      size: 'sm',
      body: `
        <div style="margin-bottom:10px"><span class="badge badge-${st?.color ?? 'secondary'}">${st?.label ?? '-'}</span></div>
        ${row('รุ่นรถ', escHtml(b.model))}
        ${row('วันที่', formatDate(b.date))}
        ${row('เวลา', escHtml(b.time))}
        ${row('เซลส์', escHtml(b.staff))}
        ${row('โทรศัพท์', callLink(b.phone, '', { icon: '' }))}
        ${b.notes ? row('หมายเหตุ', escHtml(b.notes)) : ''}
      `
    })
  }

  function openBookForm(defaultTime = '') {
    if (!staffNames.length) { showToast('❗ ยังไม่มีข้อมูลพนักงานในระบบ', 'error'); return }
    openModal({
      title: '+ นัดทดลองขับ',
      size: 'md',
      body: `
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px">
          <div class="input-group"><label class="input-label">ชื่อลูกค้า *</label><input class="input" id="tf-name"></div>
          <div class="input-group"><label class="input-label">โทรศัพท์</label><input class="input" id="tf-phone"></div>
          <div class="input-group"><label class="input-label">รุ่นที่สนใจ</label>
            <select class="input" id="tf-model">${modelOptions().map(v=>`<option>${escHtml(v)}</option>`).join('')}</select>
          </div>
          <div class="input-group"><label class="input-label">เซลส์</label>
            <select class="input" id="tf-staff">${staffNames.map(s=>`<option>${escHtml(s)}</option>`).join('')}</select>
          </div>
          <div class="input-group"><label class="input-label">วันที่</label><input type="date" class="input" id="tf-date" value="${__escA(viewDate)}"></div>
          <div class="input-group"><label class="input-label">เวลา</label>
            <select class="input" id="tf-time">${TIME_SLOTS.map(t=>`<option ${t===defaultTime?'selected':''}>${t}</option>`).join('')}</select>
          </div>
        </div>
      `,
      async onConfirm() {
        const name = document.getElementById('tf-name')?.value?.trim()
        if (!name) { showToast('❗ กรุณากรอกชื่อลูกค้า', 'error'); return false }
        const date = document.getElementById('tf-date')?.value||viewDate
        const time = document.getElementById('tf-time')?.value||'10:00'
        // เดิมไม่มีการเช็คจองซ้ำเลย — timeline view กันไม่ให้คลิก slot ที่มีคนจองแล้วได้ก็จริง แต่ปุ่ม
        // "+ นัดทดลองขับ" หลักเปิดฟอร์มเลือกวัน/เวลาได้อิสระ ไม่ผ่าน timeline จึงเลือกช่วงเวลาที่มีคนจองอยู่
        // แล้วซ้ำได้ ทำให้ 2 นัดชนกันในช่วงเวลาเดียวกันจริง
        const conflict = bookings.find(x => x.date === date && x.time === time && !['cancelled','no_show'].includes(x.status))
        if (conflict) { showToast(`❗ ช่วงเวลา ${time} วัน ${formatDate(date)} มีนัดของ ${conflict.customerName} อยู่แล้ว`, 'error'); return false }
        try {
          const customerId = await customerIdByPhone(document.getElementById('tf-phone')?.value)
          await createDoc('test_drives', {
            ...(customerId ? { customerId } : {}),
            customerName: name,
            phone: document.getElementById('tf-phone')?.value||'',
            model: document.getElementById('tf-model')?.value||'',
            date, time,
            staff: document.getElementById('tf-staff')?.value||staffNames[0]||'—',
            status: 'scheduled', notes: '', companyId: myEffectiveCompanyId()
          })
          const back = await reviveIfLost(customerId)
          showToast(`✅ นัดทดลองขับแล้ว!${back ? ' ' + REVIVED_LINE : ''}`, 'success')
          await loadData()
        } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
      }
    })
  }

  startWatch()
  const offCompanyFilter = on('activeCompanyFilter', startWatch)
  return function cleanupTestDriveScheduler() { unsubBookings(); offCompanyFilter() }
}

function row(l, v) { return `<div style="display:flex;justify-content:space-between;padding:6px 0;border-bottom:1px solid var(--border);font-size:0.83rem"><span style="color:var(--text-muted)">${l}</span><span>${v}</span></div>` }
