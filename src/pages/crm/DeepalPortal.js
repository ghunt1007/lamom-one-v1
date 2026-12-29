// (v1.0.1142) เชื่อมเว็บดีลเลอร์ DEEPAL (dealer.infinite-automobile.com) — ดูหลักการใน utils/deepalPortal.js
// 1) ติดตั้งปุ่มบุ๊กมาร์ก "ส่งใบจองไป LAMOM" ครั้งเดียว
// 2) บนเว็บดีลเลอร์ (ล็อกอินอยู่) กดปุ่ม → คัดลอกใบจองของตัวเอง
// 3) กลับมาหน้านี้ วางข้อมูล → ดูสรุป → ยืนยันบันทึก (ผูกใบจองเดิม/สร้างใบจองใหม่/เติมช่องที่ว่าง)
// ไม่เก็บรหัสผ่าน ไม่ล็อกอินแทน ไม่ส่งข้อมูลลูกค้าผ่านเซิร์ฟเวอร์อื่น
import { customerIndex } from '../../utils/custIndex.js'
import { settleAfterBooking } from '../../utils/leadFollowups.js'
import { listAllDocs, listDocs, createDoc, updateDocData } from '../../core/db.js'
import { showToast, getState } from '../../core/store.js'
import { companyScopeFilters, myEffectiveCompanyId } from '../../core/companyScope.js'
import { getVisibilityScope, scopeIncludesRecord } from '../../core/hierarchy.js'
import { openModal } from '../../utils/modal.js'
import { escHtml } from '../../utils/escape.js'
import { copyText } from '../../utils/copyText.js'
import { todayBangkok, formatCurrency } from '../../utils/format.js'
import { newCustomerDoc, companyForBrand, brandCompanyMap } from '../../utils/bookingImport.js'
import {
  PORTAL_URL, bookmarkletHref, parsePortalPayload, planPortalSync, newBookingFromPortal,
  portalStatusLabel, portalFormText, FIELD_TH, isKeyedBooking, planPortalCustomers, newCustomerFromPortal,
} from '../../utils/deepalPortal.js'

const isDeepal = b => /deepal/i.test(String(b.brand || '')) || /LUMIN|S05|S07|E07|L07|HUNTER|Q05|DEEPAL/i.test(String(b.model || ''))
const CLOSED = ['ถอนจอง', 'ยกเลิก', 'ส่งมอบแล้ว']
// เวลาไทย (ข้อมูลอาจเป็นข้อความ ISO หรือ Timestamp ของ Firestore)
const toMs = v => { if (!v) return 0; const d = typeof v.toDate === 'function' ? v.toDate() : new Date(v); const t = d.getTime(); return isNaN(t) ? 0 : t }
const bkkTime = ms => ms ? new Date(ms).toLocaleString('th-TH', { timeZone: 'Asia/Bangkok', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : ''

export default async function DeepalPortalPage(container) {
  let bookings = []
  let vis = null

  async function load() {
    try {
      vis = await getVisibilityScope()
      const all = await listAllDocs('bookings', companyScopeFilters(), 'createdAt', 'desc', 500)
      bookings = all.filter(b => !b.deleted)
    } catch (e) {
      bookings = []
      showToast('โหลดใบจองไม่สำเร็จ: ' + (e?.message || e), 'error')
    }
  }
  const canSee = b => !vis || vis.unrestricted || vis.companyOnly || scopeIncludesRecord(vis, b.salesName, b)

  function render() {
    const mine = bookings.filter(b => isDeepal(b) && canSee(b) && !CLOSED.includes(b.status))
    const notKeyed = mine.filter(b => !isKeyedBooking(b))
    const linked = mine.filter(b => b.dealerPortalId)
    const lastSync = bkkTime(Math.max(0, ...mine.map(b => toMs(b.dealerPortalSyncedAt))))
    const step = (n, t, body) => `<div class="card" style="padding:16px;margin-bottom:14px">
      <div style="font-weight:800;margin-bottom:8px"><span style="display:inline-block;min-width:26px;height:26px;line-height:26px;text-align:center;border-radius:50%;background:var(--primary);color:#fff;margin-right:8px">${n}</span>${t}</div>
      <div style="font-size:0.85rem;line-height:1.7">${body}</div></div>`
    container.innerHTML = `
      <div class="page-content animate-slide fx-page">
        <section class="fx-hero fx-compact">
        <div class="page-header">
          <div>
            <div class="page-title">🔵 เชื่อมเว็บดีลเลอร์ DEEPAL</div>
            <div class="page-subtitle">ซิงก์ใบจองระหว่าง LAMOM One กับ <a href="${PORTAL_URL}" target="_blank" rel="noopener">dealer.infinite-automobile.com</a> — ไม่ต้องเก็บรหัสผ่าน ใช้การล็อกอินเว็บดีลเลอร์ของคุณเอง</div>
          </div>
        </div>
        </section>

        <div class="kpi-grid" style="grid-template-columns:repeat(auto-fit,minmax(150px,1fr));margin-bottom:16px">
          <div class="card" style="padding:12px"><div style="font-size:1.5rem;font-weight:800">${mine.length}</div><div style="font-size:0.78rem;color:var(--text-muted)">ใบจอง DEEPAL ที่ยังเดินอยู่</div></div>
          <div class="card" style="padding:12px"><div style="font-size:1.5rem;font-weight:800;color:var(--success)">${linked.length}</div><div style="font-size:0.78rem;color:var(--text-muted)">ผูกกับเว็บดีลเลอร์แล้ว</div></div>
          <div class="card" style="padding:12px"><div style="font-size:1.5rem;font-weight:800;color:${notKeyed.length ? 'var(--warning)' : 'var(--text-primary)'}">${notKeyed.length}</div><div style="font-size:0.78rem;color:var(--text-muted)">ยังไม่ได้คีย์ในเว็บ</div></div>
          <div class="card" style="padding:12px"><div style="font-size:1rem;font-weight:700">${escHtml(lastSync || 'ยังไม่เคย')}</div><div style="font-size:0.78rem;color:var(--text-muted)">ซิงก์ล่าสุด</div></div>
        </div>

        ${step(1, 'ติดตั้งปุ่ม "ส่งใบจองไป LAMOM" (ทำครั้งเดียวต่อเครื่อง)', `
          คอมพิวเตอร์: <b>ลากปุ่มสีน้ำเงินด้านล่างไปวางบนแถบบุ๊กมาร์ก</b> ของ Chrome/Edge (ถ้าไม่เห็นแถบ กด Ctrl+Shift+B)
          <div style="margin:10px 0"><a id="dp-bookmarklet" href="#" class="btn btn-primary" style="cursor:grab" title="ลากไปที่แถบบุ๊กมาร์ก — อย่ากดที่หน้านี้">📤 ส่งใบจองไป LAMOM</a></div>
          <div style="color:var(--text-muted);font-size:0.8rem">ลากไม่ได้? กด <button class="btn btn-ghost btn-sm" id="dp-copy-bm">📋 คัดลอกโค้ดปุ่ม</button> แล้วสร้างบุ๊กมาร์กใหม่ ตั้งชื่อ "ส่งใบจองไป LAMOM" และวางโค้ดในช่อง URL</div>`)}

        ${step(2, 'ดึงใบจองจากเว็บดีลเลอร์', `
          เปิด <a href="${PORTAL_URL}bookings" target="_blank" rel="noopener"><b>เว็บดีลเลอร์ → Bookings</b></a> (ล็อกอินตามปกติ) แล้วกดบุ๊กมาร์ก <b>📤 ส่งใบจองไป LAMOM</b>
          — ระบบจะคัดลอกใบจองและรายชื่อลูกค้า/ลีดของคุณให้ (เฉพาะชื่อ เบอร์ ที่อยู่ รถ ราคา เงินจอง สถานะ ไม่เอาเลขบัตรหรือข้อมูลบัญชีธนาคาร)<div style="margin-top:6px;color:var(--warning);font-size:0.8rem">ℹ️ ปุ่มรุ่นใหม่ (ธ.ค. 2569) ดึงลูกค้า/ลีดด้วย — ถ้าติดตั้งปุ่มไว้ก่อนหน้านี้ ให้ลบบุ๊กมาร์กเดิมแล้วลากปุ่มใหม่อีกครั้ง</div>`)}

        ${step(3, 'วางที่นี่ ตรวจสรุป แล้วยืนยัน', `
          <textarea id="dp-paste" class="input" rows="3" placeholder="วางข้อมูลที่คัดลอกจากเว็บดีลเลอร์ (Ctrl+V)" style="width:100%;font-family:monospace;font-size:0.75rem"></textarea>
          <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px">
            <button class="btn btn-secondary" id="dp-read-clip">📋 วางจากคลิปบอร์ด</button>
            <button class="btn btn-primary" id="dp-check">🔍 ตรวจและซิงก์</button>
          </div>
          <div style="color:var(--text-muted);font-size:0.78rem;margin-top:8px">ใบจองที่มีใน LAMOM แล้ว: ผูกเลขเว็บ อัปเดตสถานะเว็บ ติ๊ก "จองDMS" และเติมเฉพาะช่องที่ยังว่าง (ไม่ทับข้อมูลที่ทีมแก้แล้ว) ·
          ใบจองที่ยังไม่มีใน LAMOM: สร้างใหม่ (ยกเว้นใบร่าง/ยกเลิก) · ค่าที่ไม่ตรงกันจะแจ้งให้ตรวจ ไม่แก้ให้เอง</div>`)}

        <div class="card" style="padding:16px">
          <div class="dash-h" style="font-weight:800;margin-bottom:8px"><span class="fx-chip fx-chip-sm">📝</span> ใบจอง DEEPAL ที่ยังไม่ได้คีย์ในเว็บดีลเลอร์ (${notKeyed.length})</div>
          ${notKeyed.length ? `<div style="font-size:0.8rem;color:var(--text-muted);margin-bottom:8px">กด 🔵 คัดลอก → เปิดเว็บดีลเลอร์ กด New Booking แล้วกรอกตามข้อความ (เรียงตามช่องในฟอร์ม)</div>
          <div style="display:flex;flex-direction:column;gap:6px">${notKeyed.slice(0, 100).map(b => `
            <div style="display:flex;align-items:center;gap:10px;padding:8px 10px;border:1px solid var(--border);border-radius:10px;flex-wrap:wrap">
              <div style="flex:1;min-width:180px"><b>${escHtml(b.bookingNo || '-')}</b> · ${escHtml(b.custName || '-')}<div style="font-size:0.76rem;color:var(--text-muted)">${escHtml([b.model, b.status, b.salesName, b.price ? formatCurrency(b.price) : ''].filter(Boolean).join(' · '))}</div></div>
              <button class="btn btn-secondary btn-sm dp-copy-form" data-id="${escHtml(b.id)}">🔵 คัดลอกไปคีย์</button>
            </div>`).join('')}</div>` : '<div style="font-size:0.85rem;color:var(--success)">✅ ใบจอง DEEPAL ทุกใบที่คุณเห็น ผูกกับเว็บดีลเลอร์หรือคีย์แล้ว</div>'}
        </div>
      </div>`

    const bm = container.querySelector('#dp-bookmarklet')
    bm.setAttribute('href', bookmarkletHref())
    bm.addEventListener('click', e => { e.preventDefault(); showToast('ปุ่มนี้ต้องลากไปไว้ที่แถบบุ๊กมาร์ก แล้วกดตอนอยู่บนเว็บดีลเลอร์', 'info', 5000) })
    container.querySelector('#dp-copy-bm').addEventListener('click', () => copyText(bookmarkletHref(), '📋 คัดลอกโค้ดปุ่มแล้ว — วางในช่อง URL ของบุ๊กมาร์กใหม่'))
    container.querySelector('#dp-read-clip').addEventListener('click', async () => {
      try {
        const t = await navigator.clipboard.readText()
        container.querySelector('#dp-paste').value = t
        if (t.trim()) runSync(t)
        else showToast('คลิปบอร์ดว่างอยู่ กดปุ่มบนเว็บดีลเลอร์ก่อน แล้วกลับมากดวางอีกครั้ง', 'info')
      } catch { showToast('อ่านคลิปบอร์ดไม่ได้ — คลิกในช่องแล้วกด Ctrl+V แทน', 'warning') }
    })
    container.querySelector('#dp-check').addEventListener('click', () => runSync(container.querySelector('#dp-paste').value))
    container.querySelectorAll('.dp-copy-form').forEach(btn => btn.addEventListener('click', () => {
      const b = bookings.find(x => x.id === btn.dataset.id)
      if (b) copyText(portalFormText(b), '📋 คัดลอกแล้ว — ไปที่เว็บดีลเลอร์ กด New Booking แล้วกรอกตามนี้')
    }))
  }

  async function runSync(text) {
    let payload
    try { payload = parsePortalPayload(text) } catch (e) { showToast(e.message, 'warning', 6000); return }
    if (!payload.rows.length && !payload.customers.length) { showToast('ไม่พบใบจองหรือลูกค้าในข้อมูลที่วาง', 'warning'); return }
    await load()
    let allCustomers = [], companies = []
    try {
      ;[allCustomers, companies] = await Promise.all([
        listAllDocs('customers', companyScopeFilters(), 'createdAt', 'desc', 500).catch(() => []),
        listDocs('org_companies', [], 'name', 'asc', 50).catch(() => []),
      ])
    } catch {}
    const syncedAt = new Date().toISOString()
    const plan = planPortalSync(payload.rows, bookings, { canEdit: canSee, syncedAt })
    const { updates, creates, unchanged, notMine, skippedDraft, skippedCancelled, conflicts } = plan
    const cplan = planPortalCustomers(payload.customers, allCustomers, { skipPhones: creates.map(m => m.phone) })
    const total = updates.length + creates.length + cplan.creates.length + cplan.links.length
    const box = (n, label, color) => `<div style="background:var(--surface-2);border-radius:8px;padding:10px"><div style="font-size:1.4rem;font-weight:800;color:${color}">${n}</div>${label}</div>`
    const HOW = { linked: 'ผูกไว้แล้ว', number: 'เลขใบจองตรง', phone: 'เบอร์ลูกค้าตรง' }
    const shown = v => typeof v === 'number' ? formatCurrency(v) : String(v ?? '')
    openModal({
      title: '🔵 ซิงก์ใบจองจากเว็บดีลเลอร์ DEEPAL',
      size: 'md',
      body: `<div style="font-size:0.85rem;line-height:1.7">
        <div>ข้อมูลจากเว็บ ${payload.rows.length} ใบ${payload.customers.length ? ` · ลูกค้า ${payload.customers.length} คน` : ''}${payload.at ? ` (ดึงเมื่อ ${escHtml(bkkTime(toMs(payload.at)))})` : ''}</div>
        <div style="margin-top:10px;display:grid;grid-template-columns:1fr 1fr;gap:8px">
          ${box(updates.length, 'ใบจองเดิม (ผูก/อัปเดต)', 'var(--warning)')}
          ${box(creates.length, 'ใบจองใหม่ (จะสร้าง)', 'var(--success)')}
          ${box(unchanged.length, 'ตรงกันแล้ว', 'var(--text-primary)')}
          ${box(skippedDraft.length + skippedCancelled.length + notMine.length, 'ข้าม (ร่าง/ยกเลิก/ของคนอื่น)', 'var(--text-muted)')}
        </div>
        ${cplan.creates.length || cplan.links.length ? `<div style="margin-top:8px;font-size:0.78rem">👥 ลูกค้า/ลีดจากเว็บ: เพิ่มใหม่ ${cplan.creates.length} คน${cplan.links.length ? ` · ผูกกับลูกค้าเดิม ${cplan.links.length} คน` : ''}${cplan.creates.length ? '<br>' + cplan.creates.slice(0, 8).map(m => '• ➕ ' + escHtml(m.name || '-') + (m.model ? ' · ' + escHtml(m.model) : '')).join('<br>') : ''}</div>` : ''}
        ${updates.length ? `<div style="margin-top:10px;font-size:0.78rem">${updates.slice(0, 15).map(u => `• ${escHtml(u.bookingNo || '-')} ${escHtml(u.custName || '')} <span style="color:var(--text-muted)">(${HOW[u.how] || ''}${u.changes.length ? ': ' + u.changes.map(f => escHtml(FIELD_TH[f] || f)).join(', ') : ': ผูกเลขเว็บ'})</span>`).join('<br>')}${updates.length > 15 ? '<br>…' : ''}</div>` : ''}
        ${creates.length ? `<div style="margin-top:8px;font-size:0.78rem">${creates.slice(0, 10).map(m => `• ➕ ${escHtml(m.dealerPortalNo)} ${escHtml(m.custName)} · ${escHtml(m.model)} · ${escHtml(portalStatusLabel(m.dealerPortalStatus))}`).join('<br>')}${creates.length > 10 ? '<br>…' : ''}</div>` : ''}
        ${conflicts.length ? `<div style="margin-top:10px;padding:8px 10px;border-radius:8px;background:color-mix(in srgb, var(--warning) 12%, transparent);font-size:0.78rem"><b>⚠️ ข้อมูลไม่ตรงกัน ${conflicts.length} จุด (ไม่แก้ให้ — กรุณาตรวจ)</b><br>${conflicts.slice(0, 12).map(c => `${escHtml(c.bookingNo || '-')} · ${escHtml(FIELD_TH[c.field] || c.field)}: LAMOM ${escHtml(shown(c.lamom))} / เว็บ ${escHtml(shown(c.portal))}`).join('<br>')}</div>` : ''}
        ${skippedDraft.length ? `<div style="margin-top:6px;font-size:0.76rem;color:var(--text-muted)">ใบร่างในเว็บที่ยังไม่มีใน LAMOM ${skippedDraft.length} ใบ: ${skippedDraft.slice(0, 8).map(m => escHtml(m.dealerPortalNo)).join(', ')} — ส่งใบจองในเว็บก่อน แล้วซิงก์ใหม่</div>` : ''}
        ${notMine.length ? `<div style="margin-top:6px;font-size:0.76rem;color:var(--text-muted)">ตรงกับใบจองที่คุณไม่มีสิทธิ์แก้ ${notMine.length} ใบ (ข้าม)</div>` : ''}
      </div>`,
      confirmText: `✅ ยืนยันซิงก์ ${total} รายการ`,
      footer: total ? '' : '<span style="font-size:0.8rem;color:var(--text-muted)">ไม่มีอะไรต้องบันทึก — ข้อมูลตรงกันแล้ว</span>',
      onConfirm: total ? async () => {
        let up = 0, cr = 0, newCust = 0, err = 0
        for (const u of updates) {
          try { await updateDocData('bookings', u.id, { ...u.patch, updatedAt: syncedAt }); up++ } catch { err++ }
        }
        const customers = allCustomers
        let leadNew = 0
        for (const l of cplan.links) { try { await updateDocData('customers', l.id, l.patch); up++ } catch { err++ } }
        if (cplan.creates.length) {
          const cid = companyForBrand('DEEPAL', companies.filter(c => !c.deleted), myEffectiveCompanyId(), brandCompanyMap(bookings))
          const me = getState('user')
          const assignedTo = me?.displayName || ''
          for (const m of cplan.creates) { try { await createDoc('customers', newCustomerFromPortal(m, { companyId: cid, assignedTo, today: todayBangkok() })); leadNew++ } catch { err++ } }
        }
        if (creates.length) {
          const companyId = companyForBrand('DEEPAL', companies.filter(c => !c.deleted), myEffectiveCompanyId(), brandCompanyMap(bookings))
          const custIdx = customerIndex(customers)
          for (const m of creates) {
            try {
              let customerId = null
              if (m.phone) {
                const ex = custIdx.find(m)
                if (ex) { customerId = ex.c.id; if (ex.fill) { await updateDocData('customers', customerId, ex.fill).catch(() => {}); Object.assign(ex.c, ex.fill); custIdx.add(ex.c) } }
                else {
                  const cd = newCustomerDoc({ ...m, status: 'ยอดจองคงค้าง', source: '' }, { companyId })
                  customerId = await createDoc('customers', { ...cd, importedFromExcel: false, importedFromDealerPortal: true })
                  custIdx.add({ id: customerId, phone: m.phone })
                  newCust++
                }
              }
              const nb = newBookingFromPortal(m, { companyId, customerId, today: todayBangkok(), syncedAt })
              const id = await createDoc('bookings', nb)
              await settleAfterBooking({ ...nb, id })
              if (customerId) await updateDocData('customers', customerId, { bookingId: id }).catch(() => {})
              cr++
            } catch { err++ }
          }
        }
        showToast(`✅ ซิงก์เสร็จ: อัปเดต ${up} · ใบจองใหม่ ${cr}${newCust ? ' · ลูกค้าใหม่ ' + newCust : ''}${leadNew ? ' · ลีดใหม่จากเว็บ ' + leadNew : ''}${err ? ' · ผิดพลาด ' + err : ''}`, err ? 'warning' : 'success', 6000)
        container.querySelector('#dp-paste').value = ''
        await load(); render()
        return true
      } : undefined,
    })
  }

  container.innerHTML = '<div class="page-content"><div class="skeleton" style="height:120px;border-radius:12px"></div></div>'
  await load()
  render()
}
