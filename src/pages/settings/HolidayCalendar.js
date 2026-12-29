/**
 * Holiday Calendar — ปฏิทินวันหยุดบริษัท
 * Route: /settings/holidays
 */
import { deletedToast } from '../../utils/undoDelete.js'
import { formatDate, todayBangkok } from '../../utils/format.js'
import { openModal, confirmDialog } from '../../utils/modal.js'
import { showToast } from '../../core/store.js'
import { listDocs, createDoc, updateDocData, softDelete, seedDemoData } from '../../core/db.js'
import { escHtml as __escA } from '../../utils/escape.js'
import { escHtml as esc } from '../../utils/escape.js'
import { kpi } from '../../utils/kpiCard.js'
import { THAI_HOLIDAYS, missingHolidays } from '../../data/thaiHolidays.js'
import { invalidateHolidays } from '../../utils/holidayCache.js'
import { HOLIDAY_TYPES, openHolidayForm, deptCheckboxes, bindDeptCheckboxes } from '../../utils/holidayForm.js'
import { compDayList, holidayDepts, holidayDeptLabel, traditionalByDept, traditionalCount, TRADITIONAL_MIN } from '../../utils/leavePolicy.js'
import { companyScopeFilters } from '../../core/companyScope.js'
import { holidayNoticeRows, holidayNoticeBody } from '../../utils/hrDocs.js'
import { printDocument, docHeader, docFooter, getOrgInfo } from '../../utils/print.js'

export default async function HolidayCalendarPage(container) {
  const myGen = container.__routerGen
  seedDemoData()

  let holidays = []
  let staff = []
  let typeFilter = 'all'
  // (v1.0.2418) แยกดูทีละปี (เดิมรวมทุกปีในตารางเดียว นับ "วันหยุดทั้งปี" ปนกัน) · ธ.ค. เห็นปีหน้าด้วย
  const thisYear = Number(todayBangkok().slice(0, 4))
  let year = Number(todayBangkok().slice(5, 7)) === 12 && THAI_HOLIDAYS[thisYear + 1] ? thisYear + 1 : thisYear
  let loading = true

  async function loadData() {
    loading = true
    invalidateHolidays() // ปฏิทินเลือกวันที่ทั้งแอปโหลดวันหยุดใหม่หลังแก้
    try { holidays = (await listDocs('holidays', [], 'date', 'asc', 500)).filter(h => !h.deleted) } catch (e) { holidays = [] }
    if (!staff.length) { try { staff = (await listDocs('staff', companyScopeFilters(), 'firstName', 'asc', 500)).filter(s => !s.deleted) } catch { staff = [] } }
    loading = false
    if (container.__routerGen === myGen) renderPage()
  }

  // (v1.0.3001) กฎหมาย (ม.29) ให้วันหยุดตามประเพณีไม่น้อยกว่าปีละ 13 วัน (รวมวันแรงงาน) — เช็กแยกตามฝ่ายที่มีพนักงานจริง
  // (v1.0.3077) วันหยุดตามประเพณีตรงวันหยุดประจำสัปดาห์ของใคร → ต้องได้หยุดชดเชยวันทำงานถัดไป
  function compCard() {
    const list = compDayList(holidays, year, staff)
    if (!list.length) return ''
    const shown = list.slice(0, 8)
    return `<div class="card" style="padding:12px 16px;margin-bottom:12px">
      <div style="font-weight:700;margin-bottom:4px">🔁 ต้องได้หยุดชดเชย ปี ${year + 543}: ${list.length} วัน</div>
      <div style="font-size:0.74rem;color:var(--text-muted);margin-bottom:6px">วันหยุดตามประเพณีตรงกับวันหยุดประจำสัปดาห์ของพนักงาน — กฎหมายให้หยุดชดเชยวันทำงานถัดไป (จัดในตารางกะหรือให้ลาโดยไม่หักสิทธิ์)</div>
      ${shown.map(x => `<div style="font-size:0.8rem;padding:3px 0;border-top:1px solid var(--border)">${formatDate(x.date)} ${esc(x.name)} — ${esc(x.staff.slice(0, 5).join(', '))}${x.staff.length > 5 ? ` และอีก ${x.staff.length - 5} คน` : ''}</div>`).join('')}
      ${list.length > shown.length ? `<div style="font-size:0.72rem;color:var(--text-muted);margin-top:4px">และอีก ${list.length - shown.length} วัน</div>` : ''}
    </div>`
  }

  function tradCard() {
    const depts = [...new Set(staff.map(s => String(s.dept || '').trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'th'))
    const rows = depts.length ? traditionalByDept(holidays, year, depts) : [{ dept: 'ทุกฝ่าย', n: traditionalCount(holidays, year, '') }]
    const short = rows.filter(r => r.n < TRADITIONAL_MIN)
    return `<div class="card" style="padding:12px 16px;margin-bottom:12px">
      <div style="font-weight:700;margin-bottom:6px">⚖️ วันหยุดตามประเพณีปี ${year + 543} (กฎหมายกำหนดอย่างน้อย ${TRADITIONAL_MIN} วัน รวมวันแรงงาน)</div>
      <div style="display:flex;gap:6px;flex-wrap:wrap">${rows.map(r => `<span class="badge badge-${r.n >= TRADITIONAL_MIN ? 'success' : 'warning'}" style="font-size:0.75rem">${esc(r.dept)} ${r.n}/${TRADITIONAL_MIN}${r.n >= TRADITIONAL_MIN ? ' ✓' : ''}</span>`).join('')}</div>
      ${short.length ? `<div style="font-size:0.74rem;color:var(--text-muted);margin-top:6px">ยังไม่ครบ ${short.map(r => esc(r.dept)).join(', ')} — เพิ่มวันหยุดบริษัทให้ฝ่ายนั้น หรือให้หยุดวันอื่นแทน · ถ้าวันหยุดตรงวันหยุดประจำสัปดาห์ ต้องให้หยุดชดเชยวันถัดไป</div>` : ''}
      <div style="font-size:0.7rem;color:var(--text-muted);margin-top:4px">นับวันหยุดนักขัตฤกษ์ + วันหยุดบริษัทที่ฝ่ายนั้นได้หยุด (ไม่นับกิจกรรมพิเศษ)</div>
    </div>`
  }

  function renderPage() {
    if (loading) {
      container.innerHTML = `<div class="page-content"><div class="empty-state"><div class="empty-icon">⏳</div><div class="empty-title">กำลังโหลด...</div></div></div>`
      return
    }
    const today = todayBangkok()
    const yearSet = new Set([thisYear, ...(Number(today.slice(5, 7)) >= 10 ? [thisYear + 1] : []), ...holidays.map(h => Number(String(h.date || '').slice(0, 4))).filter(y => y >= thisYear - 1 && y <= thisYear + 1)])
    const years = [...yearSet].sort()
    const inYear = holidays.filter(h => String(h.date || '').startsWith(year + '-'))
    const missing = missingHolidays(year, holidays)
    const list = inYear
      .filter(h => typeFilter === 'all' || h.type === typeFilter)
      .sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')))
    const upcoming = holidays.filter(h => h.date >= today).sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')))
    const next = upcoming[0]
    const closedDays = inYear.filter(h => !h.showroomOpen).length

    container.innerHTML = `
      <div class="page-content animate-slide fx-page">
        <section class="fx-hero fx-compact">
        <div class="page-header">
          <div>
            <div class="page-title">📅 ปฏิทินวันหยุด</div>
            <div class="page-subtitle">ปฏิทินวันหยุด ${year + 543} — โชว์รูม + บริษัท</div>
          </div>
          <div class="page-actions">
            <button class="btn btn-secondary" id="hol-notice">🖨 ประกาศวันหยุดปี ${year + 543}</button>
            <button class="btn btn-primary" id="add-holiday-btn">+ เพิ่มวันหยุด</button>
          </div>
        </div>
        </section>

        <div class="kpi-grid" style="grid-template-columns:repeat(3,1fr);margin-bottom:16px">
          ${kpi('📅 วันหยุดทั้งปี', inYear.length + ' วัน', 'primary')}
          ${kpi('🚪 โชว์รูมปิด', closedDays + ' วัน', 'warning')}
          ${kpi('⏭ วันหยุดถัดไป', next ? esc(next.name) : '—', 'secondary')}
        </div>

        <div role="group" aria-label="เลือกปี" style="display:flex;gap:6px;margin-bottom:10px;overflow-x:auto">
          ${years.map(y => `<button class="btn btn-sm ${y === year ? 'btn-primary on' : 'btn-secondary'} hy-btn" data-y="${y}">ปี ${y + 543}</button>`).join('')}
        </div>
        ${missing.length ? `<div class="card" style="padding:14px 16px;margin-bottom:12px;--tone:var(--primary)">
          <div style="font-weight:700;margin-bottom:4px">📥 วันหยุดปี ${year + 543} ประกาศแล้ว ${missing.length} วันที่ยังไม่มีในปฏิทิน</div>
          <div style="font-size:0.8rem;color:var(--text-muted);margin-bottom:10px">${esc(THAI_HOLIDAYS[year].source)} (ธนาคาร/ไฟแนนซ์ปิด) · โชว์รูมตั้งเป็น "เปิด" ไว้ก่อน กดสลับเป็นปิดเฉพาะวันที่ปิดจริง</div>
          <button class="btn btn-primary" id="hy-import">📥 เพิ่มทั้ง ${missing.length} วัน</button>
        </div>` : ''}
        ${tradCard()}
        ${compCard()}
        <!-- Type filter -->
        <div style="display:flex;gap:4px;margin-bottom:12px">
          <button class="btn btn-xs ${typeFilter==='all'?'btn-primary':'btn-secondary'} tf-btn" data-t="all">ทั้งหมด</button>
          ${Object.entries(HOLIDAY_TYPES).map(([k,v]) => `<button class="btn btn-xs ${typeFilter===k?'btn-'+v.color:'btn-secondary'} tf-btn" data-t="${k}">${v.icon} ${v.label}</button>`).join('')}
        </div>

        <div class="card" style="overflow-x:auto">
          <table data-cards style="width:100%;border-collapse:collapse">
            <thead>
              <tr style="border-bottom:1px solid var(--border);font-size:0.73rem;color:var(--text-muted)">
                <th style="padding:8px 14px;text-align:left">วันที่</th>
                <th style="padding:8px 10px;text-align:left">วันหยุด</th>
                <th style="padding:8px 10px">ประเภท</th>
                <th style="padding:8px 10px">ฝ่ายที่หยุด</th>
                <th style="padding:8px 10px">โชว์รูม</th>
                <th style="padding:8px 14px"></th>
              </tr>
            </thead>
            <tbody>
              ${list.map(h => {
                const ht = HOLIDAY_TYPES[h.type]
                const isPast = h.date < today
                const isNext = next && h.id === next.id
                return `<tr style="border-bottom:1px solid var(--border);font-size:0.8rem${isPast?';opacity:0.45':''}${isNext?';background:var(--primary)0d':''}">
                  <td style="padding:8px 14px;font-weight:${isNext?700:400}">${formatDate(h.date)}${isNext?' ⏭':''}</td>
                  <td style="padding:8px 10px">${esc(h.name)}</td>
                  <td style="padding:8px 10px;text-align:center"><span class="badge badge-${ht?.color ?? 'secondary'}" style="font-size:0.6rem">${ht?.icon ?? ''} ${ht?.label ?? '-'}</span></td>
                  <td style="padding:8px 10px;text-align:center"><button class="btn btn-xs btn-secondary dept-btn" data-id="${h.id}" title="กดเพื่อเลือกฝ่ายที่หยุด" style="white-space:normal;max-width:180px">${holidayDepts(h).length ? '👥 ' : '🏢 '}${esc(holidayDeptLabel(h))}</button></td>
                  <td style="padding:8px 10px;text-align:center">
                    <button class="btn btn-xs ${h.showroomOpen?'btn-success':'btn-danger'} open-toggle" data-id="${h.id}">${h.showroomOpen?'🟢 เปิด':'🔴 ปิด'}</button>
                  </td>
                  <td style="padding:8px 14px;text-align:right">
                    <button class="btn btn-xs btn-secondary edit-btn" data-id="${h.id}" aria-label="แก้ไข">✏️</button>
                    ${h.type !== 'national' ? `<button class="btn btn-xs btn-secondary del-btn" data-id="${h.id}" aria-label="ลบ">🗑</button>` : ''}
                  </td>
                </tr>`
              }).join('') || `<tr><td colspan="6" style="padding:24px;text-align:center;color:var(--text-muted);font-size:0.85rem">ยังไม่มีวันหยุดปี ${year + 543}${missing.length ? ' — กด 📥 ด้านบนเพื่อเพิ่มวันหยุดที่ประกาศแล้ว' : ' — กด + เพิ่มวันหยุด'}</td></tr>`}
            </tbody>
          </table>
        </div>
        <p style="font-size:0.7rem;color:var(--text-muted);margin-top:8px;padding-left:4px">💡 วันหยุดขึ้นในปฏิทินงาน เตือนตอนนัดลูกค้า/นัดส่งมอบตรงวันหยุด · พนักงานลาตรงวันที่ฝ่ายตัวเองหยุด ไม่ถูกหักวันลา</p>
      </div>
    `

    container.querySelectorAll('.hy-btn').forEach(b => b.addEventListener('click', () => { year = Number(b.dataset.y); renderPage() }))
    document.getElementById('hy-import')?.addEventListener('click', async e => {
      const btn = e.currentTarget; btn.disabled = true; btn.textContent = '⏳ กำลังเพิ่ม...'
      let ok = 0
      for (const h of missingHolidays(year, holidays)) {
        try { await createDoc('holidays', { name: h.name, date: h.date, type: 'national', departments: [], showroomOpen: true, source: 'bot-' + (year + 543) }); ok++ } catch {}
      }
      showToast(ok ? `✅ เพิ่มวันหยุดปี ${year + 543} แล้ว ${ok} วัน` : 'เพิ่มไม่สำเร็จ', ok ? 'success' : 'error')
      await loadData()
    })
    container.querySelectorAll('.tf-btn').forEach(b => b.addEventListener('click', () => { typeFilter = b.dataset.t; renderPage() }))
    container.querySelectorAll('.open-toggle').forEach(b => b.addEventListener('click', async () => {
      const h = holidays.find(x => x.id === b.dataset.id)
      if (!h) return
      const showroomOpen = !h.showroomOpen
      try {
        await updateDocData('holidays', h.id, { showroomOpen })
        showToast(showroomOpen ? '🟢 โชว์รูมเปิดวันนี้' : '🔴 โชว์รูมปิดวันนี้', 'primary')
        await loadData()
      } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
    }))
    container.querySelectorAll('.del-btn').forEach(b => b.addEventListener('click', async () => {
      const ok = await confirmDialog({ title: 'ลบวันหยุด', message: 'ต้องการลบวันหยุดนี้หรือไม่?', confirmText: 'ลบ', danger: true })
      if (!ok) return
      try {
        await softDelete('holidays', b.dataset.id)
        deletedToast('holidays', b.dataset.id, loadData, '🗑 ลบวันหยุดแล้ว')
        await loadData()
      } catch (e) { showToast('ลบไม่สำเร็จ', 'error') }
    }))
    // (v1.0.3075) พิมพ์ประกาศวันหยุดตามประเพณีประจำปี ติดบอร์ด/ส่งพนักงาน
    document.getElementById('hol-notice')?.addEventListener('click', () => {
      const nRows = holidayNoticeRows(holidays, year).length
      if (!nRows) { showToast(`ยังไม่มีวันหยุดปี ${year + 543} — เพิ่มก่อนแล้วค่อยพิมพ์`, 'warning'); return }
      if (nRows < TRADITIONAL_MIN) showToast(`⚠️ ปี ${year + 543} มี ${nRows} วัน — กฎหมายกำหนดอย่างน้อย ${TRADITIONAL_MIN} วัน (รวมวันแรงงาน)`, 'warning')
      const html = '<div class="doc">' + docHeader(`ประกาศ เรื่อง วันหยุดตามประเพณี ประจำปี ${year + 543}`, '', formatDate(todayBangkok())) +
        holidayNoticeBody({ org: getOrgInfo(), holidays, year, today: todayBangkok() }) +
        '<div class="sign-row" style="margin-top:40px"><div class="sign-box"><div class="sign-line"></div><div class="sign-cap">ผู้มีอำนาจลงนาม</div></div></div>' +
        docFooter() + '</div>'
      printDocument(html, { title: `ประกาศวันหยุด ${year + 543}` })
    })
    document.getElementById('add-holiday-btn')?.addEventListener('click', () => openHolidayForm({ staff, onSaved: loadData }))
    container.querySelectorAll('.edit-btn').forEach(b => b.addEventListener('click', () => {
      const h = holidays.find(x => x.id === b.dataset.id)
      if (h) openHolidayForm({ existing: h, staff, onSaved: loadData })
    }))
    container.querySelectorAll('.dept-btn').forEach(b => b.addEventListener('click', () => {
      const h = holidays.find(x => x.id === b.dataset.id)
      if (!h) return
      const { el, close } = openModal({
        title: `👥 ฝ่ายที่หยุด · ${esc(h.name)}`, size: 'sm',
        body: deptCheckboxes(holidayDepts(h), staff, 'hdq'),
        footer: '<button class="btn btn-secondary" id="hdq-c">ยกเลิก</button><button class="btn btn-primary" id="hdq-s">💾 บันทึก</button>',
      })
      const get = bindDeptCheckboxes(el, 'hdq')
      el.querySelector('#hdq-c').addEventListener('click', close)
      el.querySelector('#hdq-s').addEventListener('click', async () => {
        try { await updateDocData('holidays', h.id, { departments: get() }); showToast('✅ บันทึกฝ่ายที่หยุดแล้ว', 'success'); close(); await loadData() }
        catch { showToast('บันทึกไม่สำเร็จ', 'error') }
      })
    }))
  }

  await loadData()
}

