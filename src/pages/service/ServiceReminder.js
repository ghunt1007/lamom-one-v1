/**
 * Service Reminder — แจ้งเตือนเช็คระยะ
 * Route: /service/reminders
 */
import { deletedToast } from '../../utils/undoDelete.js'
import { formatDate, formatDateTime, todayBangkok } from '../../utils/format.js'
import { openModal, confirmDialog } from '../../utils/modal.js'
import { showToast } from '../../core/store.js'
import { listDocs, createDoc, updateDocData, softDelete, seedDemoData } from '../../core/db.js'
import { escHtml as __escA } from '../../utils/escape.js'
import { escHtml } from '../../utils/escape.js'
import { callLink } from '../../utils/callLink.js'
import { serviceCallQueue } from '../../utils/serviceCallQueue.js'
import { openCallQueue } from '../../utils/callQueue.js'
import { armAfterCall } from '../../utils/callLogger.js'
import { myEffectiveCompanyId } from '../../core/companyScope.js'
import { editBtn, bindEdit } from '../../utils/recordForm.js'
import { kpi } from '../../utils/kpiCard.js'
import { addDaysBangkok as addDays } from '../../utils/format.js'

const REMINDER_TYPES = {
  mileage:  { label: 'ครบระยะทาง', color: 'primary', icon: '🛣' },
  time:     { label: 'ครบกำหนดเวลา', color: 'warning', icon: '📅' },
  warranty: { label: 'ใกล้หมดประกัน', color: 'danger', icon: '🛡' },
  declined: { label: 'งานที่ยังไม่ทำ', color: 'warning', icon: '⏰' },
  battery:  { label: 'ตรวจแบตประจำปี', color: 'success', icon: '🔋' },
}

// เดิมพิมพ์วันหรือเบอร์ผิดแล้วต้องลบทำใหม่
const FORM = {
  icon: '🔔', editText: 'แก้ไขการแจ้งเตือน', col: 'service_reminders', nameOf: r => r.customer || r.plate,
  fields: [{ key: 'customer', label: 'ชื่อลูกค้า', required: true }, { key: 'phone', label: 'เบอร์โทร', type: 'tel' }, { key: 'plate', label: 'ทะเบียนรถ' }, { key: 'model', label: 'รุ่นรถ' }, { key: 'type', label: 'ประเภท', type: 'select', options: Object.fromEntries(Object.entries(REMINDER_TYPES).map(([k, v]) => [k, v.label])), required: true }, { key: 'dueDate', label: 'วันครบกำหนด', type: 'date', required: true }, { key: 'detail', label: 'รายละเอียด', wide: true }],
}
const VIEWS = { todo: 'ต้องตาม', booked: 'จองคิวแล้ว', all: 'ทั้งหมด' }

export default async function ServiceReminderPage(container) {
  const myGen = container.__routerGen
  seedDemoData()

  let reminders = []
  let typeFilter = 'all', view = 'todo'
  let loading = true

  async function loadData() {
    loading = true
    try { reminders = (await listDocs('service_reminders', [], 'dueDate', 'desc', 5000)).filter(r => !r.deleted) } catch (e) { reminders = [] }
    loading = false
    if (container.__routerGen === myGen) renderPage()
  }

  function renderPage() {
    if (loading) {
      container.innerHTML = `<div class="page-content"><div class="empty-state"><div class="empty-icon">⏳</div><div class="empty-title">กำลังโหลด...</div></div></div>`
      return
    }
    const list = reminders.filter(r => (typeFilter === 'all' || r.type === typeFilter) && (view === 'all' || !!r.booked === (view === 'booked')))
      .sort((a, b) => String(a.dueDate || '').localeCompare(String(b.dueDate || '')))
    const overdue = reminders.filter(r => r.dueDate < addDays(0) && !r.booked).length
    const pending = reminders.filter(r => !r.contacted && !r.booked).length
    const bookedCount = reminders.filter(r => r.booked).length
    const bookRate = Math.round(bookedCount / reminders.filter(r => r.contacted).length * 100) || 0

    container.innerHTML = `
      <div class="page-content animate-slide fx-page">
        <section class="fx-hero fx-compact">
        <div class="page-header">
          <div>
            <div class="page-title">🔔 เตือนเช็กระยะ</div>
            <div class="page-subtitle">โทรชวนลูกค้ากลับเข้าศูนย์ แล้วจองคิวให้เลย</div>
          </div>
          <div class="page-actions">
            <button class="btn btn-secondary" id="add-reminder-btn">+ เพิ่มการแจ้งเตือน</button>

          </div>
        </div>
        </section>

        <div class="kpi-grid" style="grid-template-columns:repeat(4,1fr);margin-bottom:16px">
          ${kpi('🔔 รายการแจ้งเตือน', reminders.length, 'primary')}
          ${kpi('❗ เกินกำหนด', overdue, overdue > 0 ? 'danger' : 'success')}
          ${kpi('📞 ยังไม่ติดต่อ', pending, pending > 0 ? 'warning' : 'success')}
          ${kpi('📊 อัตรานัดเข้า', reminders.some(r => r.contacted) ? bookRate + '%' : '—', bookRate >= 50 ? 'success' : 'warning')}
        </div>

        <div style="display:flex;gap:7px;flex-wrap:wrap;margin-bottom:8px">${Object.entries(VIEWS).map(([k, l]) => `<button class="btn btn-sm ${view === k ? 'btn-primary' : 'btn-secondary'} vw-btn" data-v="${k}" aria-pressed="${view === k}">${l} ${reminders.filter(r => k === 'all' || !!r.booked === (k === 'booked')).length}</button>`).join('')}</div>
        <!-- Type filter -->
        <div style="display:flex;gap:4px;margin-bottom:12px;flex-wrap:wrap">
          <button class="btn btn-xs ${typeFilter==='all'?'btn-primary':'btn-secondary'} tf-btn" data-t="all">ทั้งหมด</button>
          ${Object.entries(REMINDER_TYPES).map(([k,v]) => `<button class="btn btn-xs ${typeFilter===k?'btn-'+v.color:'btn-secondary'} tf-btn" data-t="${k}">${v.icon} ${v.label}</button>`).join('')}
        </div>

        ${(() => { const n = serviceCallQueue(list, addDays(0)).length; return n >= 2 ? `<button type="button" class="btn btn-primary" id="sr-callq" style="width:100%;margin-bottom:10px;padding:12px">📞 โทรไล่ทีละคน · ${n} คน</button>` : '' })()}
        <div style="display:flex;flex-direction:column;gap:8px">
          ${list.map(r => {
            const rt = REMINDER_TYPES[r.type]
            const isOverdue = r.dueDate < addDays(0) && !r.booked
            return `<div class="card" style="padding:12px 14px;--tone:var(--${rt?.color ?? 'secondary'})${isOverdue?';background:var(--danger)08':''}">
              <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:start;gap:6px;margin-bottom:8px">
                <div>
                  <div style="font-weight:700;font-size:0.85rem;overflow-wrap:anywhere">${escHtml(r.customer)} <span style="font-size:0.7rem;color:var(--text-muted)">${callLink(r.phone, r.customer)}</span></div>
                  <div style="font-size:0.72rem;color:var(--text-muted)">🚗 ${escHtml(r.plate)}${r.model ? ' · ' + escHtml(r.model) : ''}</div>
                  <div style="font-size:0.72rem;color:var(--${isOverdue?'danger':'text-muted'})">${rt?.icon || ''} ${escHtml(r.detail)} · กำหนด ${formatDate(r.dueDate)}${isOverdue?' ❗ เกินกำหนด':''}${r.booked && r.bookedDate ? ` · นัดเข้า ${formatDate(r.bookedDate)} ${escHtml(r.bookedTime || '')}` : ''}</div>
                  ${r.contacted && !r.booked && String(r.lastContactAt || '').includes('T') ? `<div style="font-size:0.68rem;color:var(--text-muted)">📞 ติดต่อล่าสุด ${formatDateTime(r.lastContactAt)}</div>` : ''}
                </div>
                <div style="display:flex;flex-wrap:wrap;justify-content:flex-end;gap:4px;max-width:14em">
                  <span class="badge badge-${rt?.color ?? 'secondary'}" style="font-size:0.6rem">${rt?.icon ?? ''} ${rt?.label ?? '-'}</span>
                  ${r.booked ? '<span class="badge badge-success" style="font-size:0.6rem">📅 จองคิวแล้ว</span>'
                    : r.contacted ? `<span class="badge badge-warning" style="font-size:0.6rem">📞 ติดต่อแล้ว${Number(r.contactCount) > 1 ? ` ${Number(r.contactCount)} ครั้ง` : ''}</span>`
                    : '<span class="badge badge-secondary" style="font-size:0.6rem">⏳ รอติดต่อ</span>'}
                  ${Number(r.noAnswerCount) > 0 && !r.booked ? `<span class="badge badge-danger" style="font-size:0.6rem" title="${Number(r.noAnswerCount) >= 2 ? 'ลองทัก LINE/SMS แทน' : ''}">📵 ไม่รับสาย ${Number(r.noAnswerCount)} ครั้ง</span>` : ''}
                  ${r.lineDueSent && r.lineDueSent === r.dueDate && !r.booked ? '<span class="badge badge-primary" style="font-size:0.6rem" title="ระบบส่งข้อความเตือนทาง LINE ให้ลูกค้าแล้ว">💬 เตือน LINE แล้ว</span>' : ''}
                </div>
              </div>
              <div style="display:flex;gap:6px">
                ${!r.contacted ? `<button class="btn btn-xs btn-primary contact-btn" data-id="${escHtml(r.id)}" title="กดหลังโทร/ทักลูกค้าแล้ว">✓ ติดต่อแล้ว</button><button class="btn btn-xs btn-success book-btn" data-id="${escHtml(r.id)}">📅 จองคิว</button>` : ''}
                ${r.contacted && !r.booked ? `<button class="btn btn-xs btn-success book-btn" data-id="${escHtml(r.id)}">📅 จองคิว</button><button class="btn btn-xs btn-secondary recontact-btn" data-id="${escHtml(r.id)}">📞 ติดตามอีกครั้ง</button>` : ''}
                ${editBtn(r.id)}<button class="btn btn-xs btn-ghost del-reminder-btn" data-id="${escHtml(r.id)}" style="margin-left:auto" title="ลบ">🗑️</button>
              </div>
            </div>`
          }).join('')}
          ${!reminders.length ? `<div class="empty-state"><div class="empty-icon">🔔</div><div class="empty-title">ยังไม่มีรายการแจ้งเตือน</div><div class="empty-desc">กด "➕ เพิ่มการแจ้งเตือน" เพื่อเริ่มติดตามลูกค้าที่ครบกำหนดเช็คระยะ</div></div>` : ''}
        </div>
      </div>
    `

    bindEdit(container, FORM, reminders, loadData)
    container.querySelectorAll('.vw-btn').forEach(b => b.addEventListener('click', () => { view = b.dataset.v; renderPage() }))
    container.querySelectorAll('.tf-btn').forEach(b => b.addEventListener('click', () => { typeFilter = b.dataset.t; renderPage() }))
    container.querySelectorAll('.contact-btn').forEach(b => b.addEventListener('click', async () => {
      const r = reminders.find(x => x.id === b.dataset.id)
      if (!r) return
      try {
        await updateDocData('service_reminders', r.id, { contacted: true, contactCount: Math.max(1, Number(r.contactCount) || 0), lastContactAt: new Date().toISOString() })
        showToast(`✓ บันทึกว่าติดต่อ ${r.customer} แล้ว`, 'success')
        await loadData()
      } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
    }))
    container.querySelectorAll('.recontact-btn').forEach(b => b.addEventListener('click', async () => {
      const r = reminders.find(x => x.id === b.dataset.id)
      if (!r) return
      // (v1.0.1354) เดิมเก็บ lastContactAt เป็นแค่ "HH:MM" (ไม่มีวันที่) และไม่ได้แสดงที่ไหน — ตอนนี้เก็บวันเวลาเต็ม แสดงบนการ์ด
      const contactCount = (Number(r.contactCount) || 1) + 1
      const lastContactAt = new Date().toISOString()
      try {
        await updateDocData('service_reminders', r.id, { contactCount, lastContactAt })
        showToast(`📞 ติดตามครั้งที่ ${contactCount} — ${r.customer} (${r.phone}) บันทึกแล้ว`, 'success')
        await loadData()
      } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
    }))
    function openBook(r, onDone) {
      openModal({
        title: '📅 จองคิว: ' + escHtml(r.customer),
        size: 'sm',
        body: `<div style="display:grid;gap:10px">
          <div class="input-group"><label class="input-label">วันที่นัด</label><input class="input" type="date" id="bk-date" value="${addDays(3)}"></div>
          <div class="input-group"><label class="input-label">เวลา</label>
            <select class="input" id="bk-time"><option>09:00</option><option>10:00</option><option>11:00</option><option>13:00</option><option>14:00</option><option>15:00</option></select>
          </div>
        </div>`,
        async onConfirm() {
          const bookedDate = document.getElementById('bk-date')?.value || addDays(3)
          const bookedTime = document.getElementById('bk-time')?.value || ''
          try {
            // (v1.0.1261) สร้างนัดจริงในหน้านัดเข้าศูนย์ด้วย (เดิมจดแค่ในรายการเตือน ไม่ขึ้นตารางนัด/ไม่มีเตือนวันก่อนนัด)
            const apptId = r.apptId || await createDoc('service_appointments', { custName: r.customer || '', phone: r.phone || '', model: r.model || '', plate: r.plate || '', type: r.detail || 'เช็กระยะ', date: bookedDate, time: bookedTime, km: 0, note: 'จากรายการแจ้งเตือนเช็คระยะ', tech: '', status: 'scheduled', companyId: myEffectiveCompanyId() })
            await updateDocData('service_reminders', r.id, { booked: true, contacted: true, bookedDate, bookedTime, apptId })
            showToast(`📅 จองคิว ${formatDate(bookedDate)} ${bookedTime} แล้ว — ขึ้นในหน้านัดเข้าศูนย์ด้วย`, 'success')
            onDone?.(`จองคิวเข้าศูนย์ ${formatDate(bookedDate)} ${bookedTime}`.trim())
            await loadData()
          } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
        }
      })
    }
    container.querySelectorAll('.book-btn').forEach(b => b.addEventListener('click', () => { const r = reminders.find(x => x.id === b.dataset.id); if (r) openBook(r) }))
    // (v1.0.2227) 📞 โทรไล่ทีละคน — วางสายกลับมา เลือกผล: จองคิว / คุยแล้วยังไม่จอง / ไม่รับสาย แล้วขึ้นคนถัดไป
    async function markContacted(r) {
      const contactCount = (Number(r.contactCount) || 0) + 1
      await updateDocData('service_reminders', r.id, { contacted: true, contactCount, lastContactAt: new Date().toISOString() })
      r.contacted = true; r.contactCount = contactCount
    }
    function openSrResult(r, advance) {
      const { el, close } = openModal({
        title: '📞 ผลโทร: ' + escHtml(r.customer), size: 'sm',
        body: `<div style="display:grid;gap:8px">
          <button type="button" class="btn btn-success" data-k="book" style="padding:12px">📅 ลูกค้าโอเค → จองคิว</button>
          <button type="button" class="btn btn-secondary" data-k="talk" style="padding:12px">💬 คุยแล้ว ยังไม่จอง</button>
          <button type="button" class="btn btn-secondary" data-k="na" style="padding:12px">📵 ไม่รับสาย</button>
        </div>`,
        footer: '<button class="btn btn-secondary" id="srr-x">ยังไม่บันทึก</button>',
      })
      el.querySelector('#srr-x')?.addEventListener('click', close)
      el.querySelectorAll('[data-k]').forEach(b => b.addEventListener('click', async () => {
        const k = b.dataset.k
        close()
        if (k === 'book') return openBook(r, advance)
        try {
          if (k === 'talk') { await markContacted(r); showToast(`💬 บันทึกว่าคุยกับ ${r.customer} แล้ว`, 'success') }
          else {
            // (v1.0.2236) จำว่าไม่รับสายกี่ครั้ง → การ์ดบอก ให้ลองทัก LINE/SMS แทน
            const noAnswerCount = (Number(r.noAnswerCount) || 0) + 1
            await updateDocData('service_reminders', r.id, { noAnswerCount, lastNoAnswerAt: new Date().toISOString() }).catch(() => {})
            r.noAnswerCount = noAnswerCount
            showToast(`📵 ${r.customer} ไม่รับสาย${noAnswerCount > 1 ? ` (ครั้งที่ ${noAnswerCount})` : ''} — ไว้โทรใหม่`, 'info')
          }
        } catch { showToast('บันทึกไม่สำเร็จ', 'error') }
        advance(k === 'talk' ? 'คุยแล้ว ยังไม่จองคิว' : 'ไม่รับสาย')
        loadData()
      }))
    }
    document.getElementById('sr-callq')?.addEventListener('click', () => {
      openCallQueue(serviceCallQueue(list, addDays(0)), {
        onCall: (e, advance) => { const r = reminders.find(x => x.id === e.c.id); if (r) armAfterCall(() => openSrResult(r, advance)) },
      })
    })
    // (v1.0.2230) ลิงก์ /service/reminders?callq=1 (จาก LINE 09:00) → เปิดคิวโทรให้เลยครั้งเดียว
    if (new URLSearchParams(globalThis.location?.search || '').get('callq') === '1' && document.getElementById('sr-callq')) {
      globalThis.history?.replaceState(globalThis.history.state, '', globalThis.location.pathname)
      setTimeout(() => document.getElementById('sr-callq')?.click(), 50)
    }
    document.getElementById('add-reminder-btn')?.addEventListener('click', () => {
      openModal({
        title: '➕ เพิ่มการแจ้งเตือนเช็คระยะ',
        size: 'sm',
        body: `<div style="display:grid;gap:10px">
          <div class="input-group"><label class="input-label">ชื่อลูกค้า *</label><input class="input" id="sr-customer" placeholder="ชื่อ-นามสกุล"></div>
          <div class="input-group"><label class="input-label">เบอร์โทร</label><input class="input" id="sr-phone" placeholder="08x-xxx-xxxx"></div>
          <div class="input-group"><label class="input-label">ทะเบียนรถ *</label><input class="input" id="sr-plate" placeholder="1กข-1234"></div>
          <div class="input-group"><label class="input-label">รุ่นรถ</label><input class="input" id="sr-model" placeholder="เช่น DEEPAL S07"></div>
          <div class="input-group"><label class="input-label">ประเภท</label>
            <select class="input" id="sr-type">${Object.entries(REMINDER_TYPES).map(([k,v]) => `<option value="${__escA(k)}">${v.icon} ${v.label}</option>`).join('')}</select>
          </div>
          <div class="input-group"><label class="input-label">รายละเอียด</label><input class="input" id="sr-detail" placeholder="เช่น ครบ 20,000 กม."></div>
          <div class="input-group"><label class="input-label">วันครบกำหนด *</label><input class="input" type="date" id="sr-due" value="${addDays(0)}"></div>
          <span class="input-error" id="sr-err"></span>
        </div>`,
        confirmText: '➕ เพิ่ม',
        async onConfirm() {
          const customer = document.getElementById('sr-customer')?.value?.trim()
          const plate = document.getElementById('sr-plate')?.value?.trim()
          const dueDate = document.getElementById('sr-due')?.value
          if (!customer || !plate || !dueDate) { document.getElementById('sr-err').textContent = '❗ กรุณากรอกชื่อลูกค้า ทะเบียนรถ และวันครบกำหนด'; return false }
          try {
            await createDoc('service_reminders', {
              customer, phone: document.getElementById('sr-phone')?.value?.trim() || '',
              plate, model: document.getElementById('sr-model')?.value?.trim() || '',
              type: document.getElementById('sr-type')?.value || 'mileage',
              detail: document.getElementById('sr-detail')?.value?.trim() || '',
              dueDate, contacted: false, booked: false, contactCount: 0,
            })
            showToast('✅ เพิ่มการแจ้งเตือนแล้ว', 'success')
            await loadData()
          } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
        }
      })
    })
    container.querySelectorAll('.del-reminder-btn').forEach(b => b.addEventListener('click', async () => {
      const r = reminders.find(x => x.id === b.dataset.id)
      if (!r) return
      const ok = await confirmDialog({ title: '🗑️ ลบการแจ้งเตือน', message: `ยืนยันลบการแจ้งเตือนของ "${escHtml(r.customer)}"?`, confirmText: 'ลบ', danger: true })
      if (!ok) return
      try {
        await softDelete('service_reminders', r.id)
        deletedToast('service_reminders', r.id, loadData, '🗑️ ลบแล้ว')
        await loadData()
      } catch (e) { showToast('ลบไม่สำเร็จ', 'error') }
    }))
  }

  await loadData()
}

