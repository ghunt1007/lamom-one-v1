// เซลล์ตรวจรถก่อนส่งมอบ — Sales Pre-Delivery Check (ผูกกับใบจอง)
// ต่างจาก PDI ของช่าง: เป็นเช็คลิสต์ฝั่งเซลส์ก่อนส่งมอบให้ลูกค้า + พิมพ์ใบตรวจรับมอบ
import { listDocs, updateDocData, seedDemoData, readDoc } from '../../core/db.js'
import { readFresh, mergeText, mergeChecklist } from '../../utils/freshEdit.js'
import { carOf } from '../../utils/carLabel.js'
import { formatCurrency, formatDate, todayBangkok } from '../../utils/format.js'
import { openModal } from '../../utils/modal.js'
import { showToast } from '../../core/store.js'
import { printDocument, docHeader, docFooter, esc } from '../../utils/print.js'
import { companyScopeFilters } from '../../core/companyScope.js'
import { deliveryPrepRows, afterDeliveryRows, stepFlags, missingCounts, dueText, prepCopyText } from '../../utils/deliveryPrep.js'
import { copyText } from '../../utils/copyText.js'
import { journeyStuck, bookingJourneyLine } from '../../utils/bookingJourney.js'

// เช็คลิสต์ฝั่งเซลส์ (กลุ่ม) — แต่ละข้อ pass/fail/na
const CHECKLIST = {
  clean: { label: '🧽 ความสะอาด & สภาพ', items: ['ล้างรถ/เคลือบเงาเรียบร้อย', 'ภายในสะอาด ดูดฝุ่นแล้ว', 'ไม่มีรอยขีดข่วน/บุบ', 'กระจกใส ไม่มีคราบ'] },
  energy: { label: '🔋 พลังงาน & ยาง', items: ['ชาร์จแบต ≥ 80% / น้ำมันเต็ม', 'ลมยางครบ 4 ล้อ + อะไหล่', 'ยางสภาพดี ไม่มีตำหนิ'] },
  equip: { label: '🧰 อุปกรณ์ & ของแถม', items: ['กุญแจหลัก + สำรองครบ', 'สายชาร์จ / อแดปเตอร์', 'คู่มือรถ + สมุดรับประกัน', 'ยางอะไหล่ + ชุดเครื่องมือ', 'ของแถมตามโปรโมชั่นติดตั้งครบ', 'ฟิล์มกรองแสง (ถ้ามี)'] },
  docs: { label: '📄 เอกสาร', items: ['ป้ายแดง / เล่มทะเบียน', 'กรมธรรม์ประกันภัย', 'สัญญา / ใบส่งมอบรถ', 'ใบกำกับภาษี / ใบเสร็จ'] },
  customer: { label: '🙋 ส่งมอบลูกค้า', items: ['อธิบายฟีเจอร์ + แอปพลิเคชัน', 'สอนวิธีชาร์จ / เติมพลังงาน', 'แนะนำทีมบริการ + นัดเช็คระยะแรก', 'ลูกค้าตรวจรับสภาพรถแล้ว'] },
}
const ITEM_LABEL = { pass: '✅ ผ่าน', fail: '❌ แก้ไข', na: '⬜ ไม่เกี่ยว' }

// สถานะใบจองที่ "รอส่งมอบ" → ต้องตรวจก่อนส่ง
const PENDING_STATUSES = ['รอส่งมอบ', 'ได้รถแล้วรอสั่งแต่ง', 'รอรถ', 'ผ่านไฟแนนซ์รอเบิก', 'ซื้อสดรอเบิกรถ', 'ยอดจองคงค้าง', 'รอผลไฟแนนซ์']

function buildItems() {
  const o = {}
  Object.entries(CHECKLIST).forEach(([k, v]) => { o[k] = v.items.map(text => ({ text, status: 'na' })) })
  return o
}
function flat(items) { return Object.values(items || {}).flat() }

export default async function PreDeliveryPage(container) {
  const myGen = container.__routerGen
  seedDemoData()

  let bookings = []
  let allBookings = []     // รวมใบที่ส่งมอบแล้ว (ใช้ตรวจงานทะเบียนค้าง)
  // (v1.0.1558) แท็บแรก = ขั้นตอนเตรียมส่งมอบตามช่องใน Sheet (Allocate/แจ้งประกัน/เลขรับแจ้ง ฯลฯ)
  let filter = /[?&]tab=check\b/.test(location.hash + location.search) ? 'pending' : /[?&]tab=slow\b/.test(location.hash + location.search) ? 'slow' : /[?&]tab=after\b/.test(location.hash + location.search) ? 'after' : 'sheet'  // sheet | after | slow | pending | ready | all
  let lackFilter = ''
  // (v1.0.1561) เซลส์เห็นเฉพาะรถของตัวเอง/ทีม (ตามสิทธิ์มองเห็น) · ขั้นที่ใช้ยังคิดจากทั้งร้าน
  let keep = null

  async function loadData() {
    try { bookings = await listDocs('bookings', companyScopeFilters(), 'createdAt', 'desc', 500) } catch {}
    allBookings = bookings.filter(b => b && !b.deleted)
    try {
      const { getVisibilityScope, scopeIncludesRecord } = await import('../../core/hierarchy.js')
      const vis = await getVisibilityScope()
      keep = vis ? (b => scopeIncludesRecord(vis, b.salesName, b)) : null
    } catch { keep = null }
    if (keep) bookings = bookings.filter(keep)
    bookings = bookings.filter(b => !b.deleted && !['ถอนจอง', 'ยกเลิก'].includes(b.status))
    bookings.forEach(b => { if (!b.pdItems) b.pdItems = buildItems() })
    render()
  }

  function readiness(b) {
    const all = flat(b.pdItems)
    const checked = all.filter(i => i.status !== 'na').length
    const failed = all.filter(i => i.status === 'fail').length
    const pass = all.filter(i => i.status === 'pass').length
    return { total: all.length, checked, failed, pass, pct: all.length ? Math.round(checked / all.length * 100) : 0 }
  }
  // รอตรวจ = ยังไม่ติ๊กพร้อม และยังไม่ได้ส่งมอบ (คันที่ส่งมอบไปแล้วไม่ต้องตรวจก่อนส่งมอบอีก)
  const isPending = b => !b.pdReady && b.status !== 'ส่งมอบแล้ว'
  function isReady(b) { const r = readiness(b); return r.failed === 0 && r.checked === r.total }

  function getList() {
    return bookings.filter(b => {
      if (filter === 'all') return true
      if (filter === 'ready') return b.pdReady
      return isPending(b)
    })
  }

  function render() {
    const pending = bookings.filter(isPending).length
    const ready = bookings.filter(b => b.pdReady).length
    const today = todayBangkok()
    const prep = deliveryPrepRows(allBookings, { today, ahead: 14, keep })
    const after = afterDeliveryRows(allBookings, { today, keep })
    // (v1.0.1593) ใบจองค้างขั้นนานกว่าปกติของร้าน (ค่าปกติคิดทั้งร้าน แสดงเฉพาะใบที่เห็นได้)
    let slow = null
    try { slow = journeyStuck(allBookings, today, { keep }) } catch { slow = null }

    container.innerHTML =
      '<div class="page-content animate-slide fx-page">' +
        '<section class="fx-hero fx-compact">' +
        '<div class="page-header"><div>' +
          '<div class="page-title">🚗 เตรียมส่งมอบ & ตรวจรถ</div>' +
          '<div class="page-subtitle">รถแต่ละคันถึงขั้นไหน (ตามช่องใน Sheet) + เช็คลิสต์ตรวจรถ ' + flat(buildItems()).length + ' ข้อ/คัน</div>' +
        '</div></div>' +
        '</section>' +
        '<div class="chip-scroll mb-4" style="display:flex;gap:6px;flex-wrap:wrap;align-items:center">' +
          tab('sheet', '🚗 ขั้นตอนเตรียมส่งมอบ ' + prep.incomplete.length + '/' + prep.rows.length) +
          tab('after', '📄 งานทะเบียนค้าง ' + after.rows.length) +
          (slow && slow.usual.size ? tab('slow', '🐢 ค้างขั้นนาน ' + slow.rows.length) : '') +
          tab('pending', '⏳ รอตรวจ ' + pending) + tab('ready', '✅ พร้อมส่งมอบ ' + ready) + tab('all', 'ทั้งหมด ' + bookings.length) +
        '</div>' +
        '<div id="pd-list" style="display:flex;flex-direction:column;gap:8px"></div>' +
      '</div>'

    renderList()
    container.querySelectorAll('.pd-tab').forEach(b => b.addEventListener('click', () => {
      filter = b.dataset.f; lackFilter = ''
      container.querySelectorAll('.pd-tab').forEach(x => x.className = 'btn btn-sm pd-tab ' + (x.dataset.f === filter ? 'btn-primary' : 'btn-secondary'))
      renderList()
    }))
  }

  function tab(f, label) { return '<button class="btn btn-sm pd-tab ' + (f === filter ? 'btn-primary' : 'btn-secondary') + '" data-f="' + f + '">' + label + '</button>' }

  function renderList() {
    const wrap = container.querySelector('#pd-list')
    if (!wrap) return
    if (filter === 'sheet' || filter === 'after') { renderSteps(wrap); return }
    if (filter === 'slow') { renderSlow(wrap); return }
    const list = getList()
    if (!list.length) { wrap.innerHTML = '<div class="empty-state" style="padding:48px"><div class="empty-icon">✅</div><div class="empty-title">ไม่มีรายการ</div></div>'; return }
    wrap.innerHTML = list.map(b => {
      const r = readiness(b)
      const car = carOf(b, true)
      const barColor = b.pdReady ? 'var(--success)' : r.failed ? 'var(--danger)' : 'var(--primary)'
      return '<div class="card" style="padding:14px 16px;--tone:' + (b.pdReady ? 'var(--success)' : 'var(--warning)') + '">' +
        '<div style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px">' +
          '<div style="flex:1;min-width:0">' +
            '<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">' +
              '<span style="font-weight:700">' + esc(b.bookingNo || '') + '</span>' +
              '<span style="font-weight:600">' + esc(b.custName || '') + '</span>' +
              (b.pdReady ? '<span class="badge badge-success">✅ พร้อมส่งมอบ</span>' : '<span class="badge badge-warning">⏳ ' + esc(b.status || '') + '</span>') +
            '</div>' +
            '<div style="font-size:0.8rem;color:var(--text-muted);margin-top:2px">' + esc(car) + ' · ' + esc(b.colorOut || '') + ' · นัดส่งมอบ ' + formatDate(b.deliveryDate) + '</div>' +
            '<div style="display:flex;align-items:center;gap:8px;margin-top:8px">' +
              '<div style="flex:1;max-width:280px;height:6px;background:var(--surface-2);border-radius:3px;overflow:hidden"><div style="height:100%;width:' + r.pct + '%;background:' + barColor + '"></div></div>' +
              '<span style="font-size:0.74rem;color:var(--text-muted)">ตรวจ ' + r.checked + '/' + r.total + (r.failed ? ' · <span style="color:var(--danger)">ต้องแก้ ' + r.failed + '</span>' : '') + '</span>' +
            '</div>' +
          '</div>' +
          '<div style="display:flex;gap:6px;flex-shrink:0">' +
            '<button class="btn btn-primary btn-sm pd-open" data-id="' + b.id + '">📝 ตรวจรถ</button>' +
            (b.pdReady ? '<button class="btn btn-secondary btn-sm pd-print" data-id="' + b.id + '">🖨 ใบตรวจรับมอบ</button>' : '') +
          '</div>' +
        '</div>' +
      '</div>'
    }).join('')

    wrap.querySelectorAll('.pd-open').forEach(btn => btn.addEventListener('click', () => openChecklist(bookings.find(b => b.id === btn.dataset.id))))
    wrap.querySelectorAll('.pd-print').forEach(btn => btn.addEventListener('click', () => printHandover(bookings.find(b => b.id === btn.dataset.id))))
  }

  // ขั้นตอนตาม Sheet: แต่ละคันเห็นชิป ✅ ทำแล้ว / ⬜ ยังไม่ทำ ทุกขั้น + ปุ่มกรอง "ยังไม่…"
  // (v1.0.1593) แท็บ 🐢 ค้างขั้นนาน: ใบจองที่อยู่ขั้นเดิมนานกว่าปกติของร้าน + ถึงขั้นไหนแล้ว
  function renderSlow(wrap) {
    const today = todayBangkok()
    let r = null
    try { r = journeyStuck(allBookings, today, { keep }) } catch { r = null }
    if (!r || !r.usual.size) { wrap.innerHTML = '<div class="empty-state" style="padding:40px 16px"><div class="empty-icon">🧭</div><div class="empty-title">ข้อมูลวันที่แต่ละขั้นยังน้อยเกินไป</div><div class="empty-desc">ต้องมีอย่างน้อย 5 ใบที่กรอกวันที่ทั้งสองขั้นใน Sheet จึงบอกค่าปกติได้</div></div>'; return }
    const norm = [...r.usual].map(([k, v]) => k + ' ~' + v + ' วัน').join(' · ')
    wrap.innerHTML = '<div style="font-size:0.78rem;color:var(--text-muted);overflow-wrap:anywhere">ปกติของร้าน: ' + esc(norm) + ' · ค้าง = นานกว่าปกติ 1.5 เท่าและเกิน 3 วันขึ้นไป</div>' +
      (r.rows.length ? r.rows.map(x => {
        const b = x.b
        return '<div class="card" style="padding:12px 14px;--tone:var(--warning)">' +
          '<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap"><span style="font-weight:700">' + esc(b.custName || 'ลูกค้า') + '</span>' + (b.bookingNo ? '<span style="font-size:0.75rem;color:var(--text-muted)">' + esc(b.bookingNo) + '</span>' : '') + '<span class="badge badge-warning">' + esc(x.from) + 'แล้ว ' + x.days + ' วัน</span></div>' +
          '<div style="font-size:0.8rem;color:var(--text-muted);margin-top:2px;overflow-wrap:anywhere">' + esc(carOf(b, true)) + (b.salesName ? ' · ' + esc(b.salesName) : '') + (b.status ? ' · ' + esc(b.status) : '') + '</div>' +
          '<div style="font-size:0.8rem;margin-top:6px;color:var(--warning);font-weight:600">ยังไม่' + esc(x.next) + ' — ปกติ ~' + x.usual + ' วัน</div>' +
          '<div style="font-size:0.76rem;margin-top:4px;color:var(--text-2);overflow-wrap:anywhere">' + esc(bookingJourneyLine(b, allBookings)) + '</div>' +
        '</div>'
      }).join('') : '<div class="empty-state" style="padding:32px"><div class="empty-icon">✅</div><div class="empty-title">ไม่มีใบจองที่ค้างขั้นนานผิดปกติ</div></div>')
  }

  function renderSteps(wrap) {
    const today = todayBangkok()
    const isAfter = filter === 'after'
    const { steps, rows } = isAfter ? afterDeliveryRows(allBookings, { today, keep }) : deliveryPrepRows(allBookings, { today, ahead: 14, keep })
    if (!steps.length) {
      wrap.innerHTML = '<div class="empty-state" style="padding:40px 16px"><div class="empty-icon">📋</div><div class="empty-title">ยังไม่มีข้อมูลขั้นตอนใน Sheet</div>' +
        '<div class="empty-desc">ช่อง ' + (isAfter ? 'จดทะเบียน / ป้ายขาว / ส่งมอบ DMS' : 'Allocate / แจ้งประกัน / เลขรับแจ้ง / ป้ายแดง') + ' ยังว่างทุกใบ — กรอกใน Sheet แล้วกด 🔄 ซิงก์ Sheet ที่หน้าลูกค้า</div></div>'
      return
    }
    const cnt = missingCounts(rows)
    const lateRows = rows.filter(r => r.late && r.late.length)
    const shown = lackFilter === '__late' ? lateRows : lackFilter ? rows.filter(r => r.missing.includes(lackFilter)) : rows
    const lackBtn = (k, label) => '<button class="btn btn-xs pd-lack ' + (lackFilter === k ? 'btn-primary' : 'btn-secondary') + '" data-k="' + esc(k) + '">' + label + '</button>'
    const whenTxt = r => isAfter ? 'ส่งมอบ ' + formatDate(r.dd) + ' (' + r.days + ' วันก่อน)'
      : r.days == null ? 'ยังไม่นัดวันส่ง' : r.days < 0 ? '<span style="color:var(--danger);font-weight:600">⚠️ เลยวันส่ง ' + (-r.days) + ' วัน</span>'
      : r.days === 0 ? '<span style="color:var(--warning);font-weight:600">ส่งวันนี้</span>' : r.days === 1 ? 'ส่งพรุ่งนี้' : 'ส่ง ' + formatDate(r.dd)
    // ชิปขั้น: ✅ ทำแล้ว · ⬜ ยังไม่ทำ (ยังไม่ถึงกำหนด) · ⛔ ยังไม่ทำและเลยกำหนดแล้ว
    // (v1.0.1563) Allocate มาแล้วกี่วัน (มีวันที่ Allocate ใน Sheet) — ค้าง ≥ 14 วันเป็นสีส้ม
    const allocTxt = b => {
      if (isAfter || !/^\d{4}-\d{2}-\d{2}/.test(String(b.allocateDate || '')) || !/^(?:Y|YES|TRUE|✓)$/i.test(String(b.allocated || '').trim())) return ''
      const d = Math.round((Date.parse(today) - Date.parse(String(b.allocateDate).slice(0, 10))) / 86400000)
      return d >= 0 ? ' · <span style="' + (d >= 14 ? 'color:var(--warning);font-weight:600' : '') + '">Allocate มา ' + d + ' วัน</span>' : ''
    }
    // (v1.0.1594) แตะชิปบนมือถือ (ไม่มี hover) → บอกกำหนดของขั้นนั้น
    const tipOf = (s, late) => s.label + ': ' + (s.done ? 'ทำแล้ว' + (s.val ? ' (' + s.val + ')' : '') + (s.at ? ' ' + formatDate(s.at) : '') : late ? 'เลยกำหนดแล้ว' : 'ยังไม่ทำ') + (s.due != null ? ' · ควรเสร็จ' + dueText(s) : s.dueAfter != null ? ' · ควรเสร็จภายใน ' + s.dueAfter + ' วันหลังส่งมอบ' : '')
    const chip = (s, late) => '<span class="pd-chip" role="button" tabindex="0" data-tip="' + esc(tipOf(s, late)) + '" title="' + esc(tipOf(s, late)) + '" style="cursor:pointer;display:inline-flex;align-items:center;min-height:30px;padding:2px 10px;border-radius:999px;font-size:0.72rem;white-space:nowrap;' +
      (s.done ? 'background:color-mix(in srgb,var(--success) 15%,transparent);color:var(--success)'
        : late ? 'background:color-mix(in srgb,var(--danger) 16%,transparent);box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--danger) 55%,transparent);color:var(--danger);font-weight:700' /* (v1.0.2339) เดิมพื้นแดงทึบทุกการ์ด → ดูน่าตกใจทั้งหน้า ใช้แบบจางมีกรอบเหมือนการ์ดสถานะอื่น */
        : 'background:color-mix(in srgb,var(--warning) 14%,transparent);color:var(--warning);font-weight:600') + '">' +
      (s.done ? '✅ ' : late ? '⛔ ' : '⬜ ') + esc(s.label) + (s.val ? ' ' + esc(s.val) : '') + (s.done && s.at ? ' ' + esc(formatDate(s.at).slice(0, 5)) : '') + (!s.done && late && s.due != null ? ' · ' + esc(dueText(s)) : !s.done && late && s.dueAfter != null ? ' · เกิน ' + s.dueAfter + ' วัน' : '') + '</span>'
    wrap.innerHTML =
      '<div style="font-size:0.78rem;color:var(--text-muted)">' + (isAfter ? 'ส่งมอบแล้วใน 60 วันแต่งานทะเบียน/ระบบยังไม่ครบ' : 'รถที่รอส่งมอบหรือนัดส่งภายใน 14 วัน') + ' · ตรวจเฉพาะช่องที่มีกรอกใน Sheet · ⛔ = เลยกำหนดที่ควรเสร็จ (เช่น แจ้งประกันก่อนส่ง 3 วัน) · แก้ข้อมูลใน Sheet แล้วซิงก์</div>' +
      '<div style="display:flex;gap:4px;flex-wrap:wrap">' +
        (shown.some(r => r.missing.length) ? '<button class="btn btn-xs btn-secondary pd-copy" title="คัดลอกรายการที่แสดงอยู่ ไปวางในกลุ่ม LINE ทีม">📋 คัดลอกส่งกลุ่ม</button>' : '') +
        lackBtn('', 'ทั้งหมด ' + rows.length) +
        (lateRows.length ? lackBtn('__late', '⛔ เลยกำหนด ' + lateRows.length) : '') +
        steps.filter(s => cnt[s.label]).map(s => lackBtn(s.label, (s.yn ? 'ยังไม่' : 'ยังไม่มี') + s.label + ' ' + cnt[s.label])).join('') +
        '</div>' +
      (shown.length ? shown.map(r => {
        const b = r.b
        const flags = stepFlags(b, steps).map((x, i) => ({ ...x, due: steps[i].due, dueAfter: steps[i].dueAfter }))
        const done = flags.filter(x => x.done).length
        return '<div class="card" style="padding:12px 14px;--tone:' + ((r.late || []).length ? 'var(--danger)' : r.missing.length ? 'var(--warning)' : 'var(--success)') + '">' +
          '<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">' +
            '<span style="font-weight:700">' + esc(b.custName || b.customerName || 'ลูกค้า') + '</span>' +
            (b.bookingNo ? '<span style="font-size:0.75rem;color:var(--text-muted)">' + esc(b.bookingNo) + '</span>' : '') +
            '<span class="badge ' + (r.missing.length ? 'badge-warning' : 'badge-success') + '">' + done + '/' + flags.length + ' ขั้น</span>' +
          '</div>' +
          '<div style="font-size:0.8rem;color:var(--text-muted);margin-top:2px;overflow-wrap:anywhere">' + esc(carOf(b, true)) + ' · ' + whenTxt(r) + (b.salesName ? ' · ' + esc(b.salesName) : '') + (b.status ? ' · ' + esc(b.status) : '') + allocTxt(b) + '</div>' +
          '<div style="display:flex;gap:4px;flex-wrap:wrap;margin-top:8px">' + flags.map(x => chip(x, (r.late || []).includes(x.label))).join('') + '</div>' +
          /* (v1.0.2339) บรรทัดสรุปซ้ำกับป้ายเมื่อมีขั้นเดียว หรือขั้นต่อไป = ขั้นที่เลยกำหนด → ไม่แสดง/ตัดส่วนซ้ำ */
          (r.missing.length && flags.length > 1 ? '<div style="font-size:0.78rem;margin-top:6px;color:' + ((r.late || []).length ? 'var(--danger)' : 'var(--warning)') + ';font-weight:600">' + ((r.late || []).length ? '⛔ เลยกำหนด: ' + esc(r.late.join(', ')) + ((r.late || []).includes(r.missing[0]) ? '' : ' · ') : '') + ((r.late || []).includes(r.missing[0]) ? '' : 'ขั้นต่อไป: ' + esc(r.missing[0])) + '</div>' : '') +
        '</div>'
      }).join('') : '<div class="empty-state" style="padding:32px"><div class="empty-icon">✅</div><div class="empty-title">' + (lackFilter === '__late' ? 'ไม่มีขั้นที่เลยกำหนด' : lackFilter ? lackFilter + 'ครบทุกคันแล้ว' : 'ไม่มีรถในช่วงนี้') + '</div></div>')
    wrap.querySelectorAll('.pd-lack').forEach(btn => btn.addEventListener('click', () => { lackFilter = btn.dataset.k; renderSteps(wrap) }))
    wrap.querySelectorAll('.pd-chip').forEach(c => c.addEventListener('click', () => showToast(c.dataset.tip, 'info')))
    // (v1.0.1577) คัดลอกรายการที่กรองอยู่ → วางในกลุ่ม LINE ทีม
    wrap.querySelector('.pd-copy')?.addEventListener('click', () => copyText(prepCopyText(shown, { today, isAfter, title: lackFilter === '__late' ? 'เลยกำหนด' : lackFilter ? 'ยังไม่' + lackFilter : '' }), '📋 คัดลอกแล้ว — วางในกลุ่ม LINE ได้เลย'))
  }

  function openChecklist(b) {
    if (!b) return
    const car = carOf(b, true)
    // (v1.0.2767) สองคนช่วยกันตรวจคันเดียวกัน → รวมผลของทั้งคู่ ไม่ทับกัน
    let before = structuredClone({ items: b.pdItems, note: b.pdNote || '' })
    const takeFresh = async note => {
      const live = await readFresh(() => readDoc('bookings', b.id))
      b.pdItems = mergeChecklist(before.items, b.pdItems, live?.pdItems)
      b.pdNote = mergeText(before.note, note, live ? live.pdNote : before.note)
      before = structuredClone({ items: live?.pdItems || before.items, note: live ? live.pdNote || '' : before.note })
    }
    const build = () => Object.entries(CHECKLIST).map(([key, sec]) =>
      '<div style="margin-bottom:14px">' +
        '<div style="font-weight:700;font-size:0.85rem;margin-bottom:6px;color:var(--primary)">' + sec.label + '</div>' +
        '<div style="display:flex;flex-direction:column;gap:4px">' +
        b.pdItems[key].map((it, i) =>
          '<div style="display:flex;align-items:center;gap:8px;padding:7px 10px;background:var(--surface-2);border-radius:6px">' +
            '<div style="display:flex;gap:3px">' +
              '<button class="btn btn-xs pd-i ' + (it.status === 'pass' ? 'btn-success' : 'btn-secondary') + '" data-k="' + key + '" data-i="' + i + '" data-v="pass">✅</button>' +
              '<button class="btn btn-xs pd-i ' + (it.status === 'fail' ? 'btn-danger' : 'btn-secondary') + '" data-k="' + key + '" data-i="' + i + '" data-v="fail">❌</button>' +
              '<button class="btn btn-xs pd-i ' + (it.status === 'na' ? 'btn-primary' : 'btn-secondary') + '" data-k="' + key + '" data-i="' + i + '" data-v="na">⬜</button>' +
            '</div>' +
            '<span style="flex:1;font-size:0.82rem;' + (it.status === 'fail' ? 'color:var(--danger);font-weight:600' : '') + '">' + esc(it.text) + '</span>' +
          '</div>'
        ).join('') +
        '</div>' +
      '</div>'
    ).join('')

    const { el, close } = openModal({
      title: '📝 ตรวจก่อนส่งมอบ — ' + esc(b.bookingNo || '') + ' · ' + esc(car), size: 'lg',
      body: '<div id="pd-body">' + build() + '</div>' +
        '<div class="input-group" style="margin-top:10px"><label class="input-label">หมายเหตุ / สิ่งที่ต้องแก้ไข</label><textarea class="input" id="pd-note" rows="2">' + esc(b.pdNote || '') + '</textarea></div>',
      footer: '<button class="btn btn-secondary" id="pd-save">💾 บันทึกร่าง</button>' +
              '<button class="btn btn-success" id="pd-ready">✅ ยืนยันพร้อมส่งมอบ</button>'
    })

    function bind() {
      el.querySelectorAll('.pd-i').forEach(btn => btn.addEventListener('click', () => {
        b.pdItems[btn.dataset.k][+btn.dataset.i].status = btn.dataset.v
        el.querySelector('#pd-body').innerHTML = build(); bind()
      }))
    }
    bind()

    el.querySelector('#pd-save').addEventListener('click', async () => {
      await takeFresh(el.querySelector('#pd-note').value)
      try {
        await updateDocData('bookings', b.id, { pdItems: b.pdItems, pdNote: b.pdNote })
        showToast('💾 บันทึกแล้ว', 'success'); close(); render()
      } catch { showToast('บันทึกไม่สำเร็จ', 'error') }
    })
    el.querySelector('#pd-ready').addEventListener('click', async () => {
      await takeFresh(el.querySelector('#pd-note').value)
      const r = readiness(b)
      if (r.failed > 0) { showToast('⚠️ ยังมี ' + r.failed + ' รายการต้องแก้ไข', 'warning'); return }
      if (r.checked < r.total) { showToast('⚠️ ตรวจยังไม่ครบทุกข้อ', 'warning'); return }
      // เดิม new Date().toISOString().slice(0,10) คืนวันที่ตาม UTC เสมอ ทำให้ "วันนี้" ผิดไป 1 วันทุกครั้งที่
      // เวลาไทยยังไม่ถึง 07:00 น. (เที่ยงคืน UTC ตรงกับเวลาไทย 07:00 น.) — แก้ให้ยึดวันที่ไทยจริงจาก todayBangkok()
      b.pdReady = true; b.pdReadyDate = todayBangkok()
      try {
        await updateDocData('bookings', b.id, { pdItems: b.pdItems, pdNote: b.pdNote, pdReady: true, pdReadyDate: b.pdReadyDate })
        showToast('✅ ยืนยันพร้อมส่งมอบแล้ว!', 'success'); close(); render()
      } catch { showToast('บันทึกไม่สำเร็จ', 'error') }
    })
  }

  function printHandover(b) {
    if (!b) return
    const car = carOf(b, true)
    const rows = Object.entries(CHECKLIST).map(([key, sec]) =>
      '<tr><td colspan="2" style="background:#f1f5f9;font-weight:700">' + esc(sec.label) + '</td></tr>' +
      b.pdItems[key].map(it => '<tr><td>' + esc(it.text) + '</td><td class="num" style="text-align:center;width:90px">' + (ITEM_LABEL[it.status] || '') + '</td></tr>').join('')
    ).join('')

    const html =
      '<div class="doc">' +
      docHeader('ใบตรวจรับมอบรถ / Pre-Delivery Check', b.bookingNo, formatDate(b.pdReadyDate)) +
      '<table class="kv"><tbody>' +
        '<tr><td class="lbl">ลูกค้า</td><td class="val">' + esc(b.custName) + '</td><td class="lbl">รถ</td><td class="val">' + esc(car) + '</td></tr>' +
        '<tr><td class="lbl">VIN</td><td class="val">' + esc(b.vin || '-') + '</td><td class="lbl">สี</td><td class="val">' + esc(b.colorOut || '-') + '</td></tr>' +
        '<tr><td class="lbl">เซลส์</td><td class="val">' + esc(b.salesName || '-') + '</td><td class="lbl">นัดส่งมอบ</td><td class="val">' + formatDate(b.deliveryDate) + '</td></tr>' +
      '</tbody></table>' +
      '<table class="grid" style="margin-top:12px"><thead><tr><th>รายการตรวจ</th><th class="num" style="text-align:center">ผล</th></tr></thead><tbody>' + rows + '</tbody></table>' +
      (b.pdNote ? '<div class="note-box">📝 หมายเหตุ: ' + esc(b.pdNote) + '</div>' : '') +
      '<div class="sign-row">' +
        '<div class="sign-box"><div class="sign-line"></div><div class="sign-cap">ผู้ตรวจ (เซลส์)</div><div class="sign-cap">(' + esc(b.salesName || '') + ')</div></div>' +
        '<div class="sign-box"><div class="sign-line"></div><div class="sign-cap">ลูกค้าผู้รับมอบ</div><div class="sign-cap">(' + esc(b.custName || '') + ')</div></div>' +
      '</div>' +
      docFooter() +
      '</div>'

    printDocument(html, { title: 'ใบตรวจรับมอบ ' + (b.bookingNo || '') })
  }

  if (container.__routerGen === myGen) await loadData()
}
