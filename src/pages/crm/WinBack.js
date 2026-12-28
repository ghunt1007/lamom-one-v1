/**
 * Win-Back Campaign — ดึงลูกค้าเก่ากลับมา
 * Route: /crm/winback
 */
import { addMonthsYmd } from '../../utils/nextService.js'
import { formatCurrency, formatDate, timeAgo, todayBangkok, ymdBangkok } from '../../utils/format.js'
import { openModal } from '../../utils/modal.js'
import { showToast } from '../../core/store.js'
import { listDocs, createDoc, updateDocData, seedDemoData } from '../../core/db.js'
import { companyScopeFilters } from '../../core/companyScope.js'
import { escHtml } from '../../utils/escape.js'
import { callLink } from '../../utils/callLink.js'
import { kpi } from '../../utils/kpiCard.js'
import { addDaysBangkok as addDays } from '../../utils/format.js'

const WB_STATUS = {
  target:    { label: 'เป้าหมาย', color: 'secondary', icon: '🎯' },
  contacted: { label: 'ติดต่อแล้ว', color: 'primary', icon: '📞' },
  interested:{ label: 'สนใจ', color: 'warning', icon: '✨' },
  returned:  { label: 'กลับมาแล้ว!', color: 'success', icon: '🎉' },
  lost:      { label: 'ไม่กลับ', color: 'danger', icon: '💔' },
}

const CHURN_REASONS = {
  price:    'ราคา/ค่าบริการแพง',
  service:  'ไม่พอใจบริการ',
  distance: 'ย้ายที่อยู่/ไกล',
  sold_car: 'ขายรถไปแล้ว',
  unknown:  'ไม่ทราบสาเหตุ',
}

export default async function WinBackPage(container) {
  const myGen = container.__routerGen
  seedDemoData()

  let targets = []
  let statusFilter = 'all'
  let loading = true

  async function loadData() {
    loading = true
    try {
      const stored = await listDocs('winback_targets', [], 'lastVisit', 'asc', 300)
      let virtual = []
      try {
        // (v1.0.3260) ใช้วันรับรถจริง ตัดใบที่ลบแล้ว และไม่ดึงลูกค้าที่เพิ่งจองคันใหม่กลับมาในรายชื่อ (เดิมใบที่ไม่มีวันนัดส่งหายไปเลย)
        const all = (await listDocs('bookings', companyScopeFilters(), 'createdAt', 'desc', 3000)).filter(b => b && !b.deleted && !['ถอนจอง', 'ยกเลิก'].includes(b.status))
        const got = b => ymdBangkok(b.actualDeliveryDate || b.deliveryDate || b.bookingDate)
        const tel = b => String(b.phone || '').replace(/\D/g, '').slice(-9)
        const cutoff = addMonthsYmd(todayBangkok(), -10)
        const recent = new Set(all.filter(b => (ymdBangkok(b.bookingDate) || got(b)) >= cutoff && tel(b).length === 9).map(tel))
        const inactive = all.filter(b => b.status === 'ส่งมอบแล้ว' && got(b) && got(b) < cutoff && !recent.has(tel(b)) && !stored.some(s => s.sourceBookingId === b.id))
          .sort((a, b) => got(a).localeCompare(got(b)))
        virtual = inactive.map(b => ({
          id: `WL-${b.id}`, customerId: b.id, sourceBookingId: b.id,
          customer: b.customerName || b.custName || 'ลูกค้า',
          phone: b.phone || '', lastVisit: got(b),
          reason: 'unknown', value: 0, status: 'target', offer: '', attempts: 0,
          _source: 'booking',
        }))
      } catch (e) {}
      targets = [...stored, ...virtual]
    } catch (e) { targets = [] }
    loading = false
    if (container.__routerGen === myGen) renderPage()
  }

  function renderPage() {
    if (loading) {
      container.innerHTML = `<div class="page-content"><div class="empty-state"><div class="empty-icon">⏳</div><div class="empty-title">กำลังโหลด...</div></div></div>`
      return
    }
    const list = targets.filter(t => statusFilter === 'all' || t.status === statusFilter)
    const returned = targets.filter(t => t.status === 'returned')
    const winRate = Math.round(returned.length / targets.filter(t => ['returned','lost'].includes(t.status)).length * 100) || 0
    const potentialValue = targets.filter(t => !['returned','lost'].includes(t.status)).reduce((a, t) => a + t.value, 0)
    const recoveredValue = returned.reduce((a, t) => a + t.value, 0)

    container.innerHTML = `
      <div class="page-content animate-slide fx-page">
        <section class="fx-hero fx-compact">
        <div class="page-header">
          <div>
            <div class="page-title">💝 ดึงลูกค้ากลับ</div>
            <div class="page-subtitle">ดึงลูกค้าที่หายไป 10+ เดือนกลับมา</div>
          </div>
          <div class="page-actions">
            <button class="btn btn-primary" id="scan-btn">🔍 สแกนลูกค้าหาย</button>
          </div>
        </div>
        </section>

        <div class="kpi-grid" style="grid-template-columns:repeat(4,1fr);margin-bottom:16px">
          ${kpi('🎯 เป้าหมาย', targets.length + ' ราย', 'primary')}
          ${kpi('🎉 กลับมาแล้ว', returned.length + ' ราย', 'success')}
          ${kpi('📊 ดึงกลับสำเร็จ', winRate + '%', winRate >= 30 ? 'success' : 'warning')}
          ${kpi('💰 มูลค่ากู้คืน', formatCurrency(recoveredValue), 'success')}
        </div>

        <div style="padding:10px 14px;background:var(--surface-2);--tone:var(--primary);border-radius:var(--radius-sm);margin-bottom:14px;font-size:0.78rem">
          🤖 <strong>LAMI:</strong> มูลค่าที่ยังกู้คืนได้ ${formatCurrency(potentialValue)} — ลูกค้าที่หายเพราะ "ไม่พอใจบริการ" ควรให้ผู้จัดการโทรเอง ไม่ใช่ส่งแค่ SMS
        </div>

        <!-- Status filter -->
        <div style="display:flex;gap:4px;margin-bottom:12px;flex-wrap:wrap">
          <button class="btn btn-xs ${statusFilter==='all'?'btn-primary':'btn-secondary'} sf-btn" data-s="all">ทั้งหมด</button>
          ${Object.entries(WB_STATUS).map(([k,v]) => `<button class="btn btn-xs ${statusFilter===k?'btn-'+v.color:'btn-secondary'} sf-btn" data-s="${k}">${v.icon} ${v.label}</button>`).join('')}
        </div>

        <div style="display:flex;flex-direction:column;gap:8px">
          ${list.map(t => {
            const ws = WB_STATUS[t.status]
            return `<div class="card" style="padding:12px 14px;--tone:var(--${ws?.color ?? 'secondary'})">
              <div style="display:flex;justify-content:space-between;align-items:start;margin-bottom:6px">
                <div>
                  <div style="font-weight:700;font-size:0.86rem">${escHtml(t.customer)} <span style="font-size:0.7rem;color:var(--text-muted)">${callLink(t.phone, t.customer)}</span></div>
                  <div style="font-size:0.72rem;color:var(--text-muted)">หายไป ${timeAgo(t.lastVisit)} · สาเหตุ: ${CHURN_REASONS[t.reason] || CHURN_REASONS.unknown}</div>
                  ${t.offer ? `<div style="font-size:0.72rem;color:var(--warning)">🎁 ข้อเสนอ: ${escHtml(t.offer)}</div>` : ''}
                  ${t.attempts > 0 ? `<div style="font-size:0.68rem;color:var(--text-muted)">📞 ติดต่อแล้ว ${t.attempts} ครั้ง</div>` : ''}
                </div>
                <div style="display:flex;flex-direction:column;align-items:flex-end;gap:4px">
                  <span class="badge badge-${ws?.color ?? 'secondary'}" style="font-size:0.62rem">${ws?.icon ?? ''} ${ws?.label ?? '-'}</span>
                  <div style="font-size:0.78rem;font-weight:700;color:var(--text-muted)">LTV ${formatCurrency(t.value)}</div>
                </div>
              </div>
              <div style="display:flex;gap:6px">
                ${t.status === 'target' ? `<button class="btn btn-xs btn-primary offer-btn" data-id="${t.id}">🎁 สร้างข้อเสนอ + ติดต่อ</button>` : ''}
                ${t.status === 'contacted' ? `
                  <button class="btn btn-xs btn-warning interest-btn" data-id="${t.id}">✨ สนใจ</button>
                  <button class="btn btn-xs btn-secondary retry-btn" data-id="${t.id}">📞 ติดต่ออีกครั้ง</button>
                  <button class="btn btn-xs btn-danger lost-btn" data-id="${t.id}">💔 ไม่กลับ</button>` : ''}
                ${t.status === 'interested' ? `
                  <button class="btn btn-xs btn-success return-btn" data-id="${t.id}">🎉 กลับมาแล้ว!</button>
                  <button class="btn btn-xs btn-danger lost-btn" data-id="${t.id}">💔 ไม่กลับ</button>` : ''}
              </div>
            </div>`
          }).join('')}
        </div>
      </div>
    `

    container.querySelectorAll('.sf-btn').forEach(b => b.addEventListener('click', () => { statusFilter = b.dataset.s; renderPage() }))
    container.querySelectorAll('.offer-btn').forEach(b => b.addEventListener('click', () => {
      const t = targets.find(x => x.id === b.dataset.id)
      if (t) openModal({
        title: '🎁 สร้างข้อเสนอ: ' + escHtml(t.customer),
        size: 'sm',
        body: `<div style="display:grid;gap:10px">
          <div style="font-size:0.78rem;color:var(--text-muted)">สาเหตุที่หาย: <strong>${CHURN_REASONS[t.reason] || CHURN_REASONS.unknown}</strong></div>
          <div class="input-group"><label class="input-label" for="wb-offer">ข้อเสนอ *</label>
            <input class="input" id="wb-offer" list="wb-offers" placeholder="พิมพ์ข้อเสนอที่ร้านให้ได้จริง"><datalist id="wb-offers">${[...new Set(targets.map(x => x.offer).filter(Boolean))].map(o => `<option value="${escHtml(o)}"></option>`).join('')}</datalist>
          </div>
          <div class="input-group"><label class="input-label">ช่องทาง</label>
            <select class="input" id="wb-channel"><option>โทรศัพท์ (ผู้จัดการ)</option><option>LINE</option><option>SMS</option></select>
          </div>
        </div>`,
        confirmText: '💾 บันทึกว่าเสนอแล้ว',
        async onConfirm() {
          const offer = document.getElementById('wb-offer')?.value?.trim() || ''
          if (!offer) { showToast('❗ ใส่ข้อเสนอ', 'error'); return false }
          const channel = document.getElementById('wb-channel')?.value || ''
          try {
            await persistTarget(t, { offer, channel, status: 'contacted', attempts: 1 })
            showToast('💾 บันทึกแล้ว — สถานะเป็น "ติดต่อแล้ว"', 'success')
            await loadData()
          } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
        }
      })
    }))
    container.querySelectorAll('.interest-btn').forEach(b => b.addEventListener('click', async () => {
      const t = targets.find(x => x.id === b.dataset.id)
      if (!t) return
      try { await persistTarget(t, { status: 'interested' }); await loadData() }
      catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
    }))
    container.querySelectorAll('.retry-btn').forEach(b => b.addEventListener('click', async () => {
      const t = targets.find(x => x.id === b.dataset.id)
      if (!t) return
      try {
        await persistTarget(t, { attempts: t.attempts + 1 })
        showToast('📞 บันทึกการติดต่อครั้งที่ ' + (t.attempts + 1), 'primary')
        await loadData()
      } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
    }))
    container.querySelectorAll('.return-btn').forEach(b => b.addEventListener('click', async () => {
      const t = targets.find(x => x.id === b.dataset.id)
      if (!t) return
      try {
        await persistTarget(t, { status: 'returned' })
        showToast('🎉 ' + t.customer + ' กลับมาแล้ว!', 'success')
        await loadData()
      } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
    }))
    container.querySelectorAll('.lost-btn').forEach(b => b.addEventListener('click', async () => {
      const t = targets.find(x => x.id === b.dataset.id)
      if (!t) return
      try { await persistTarget(t, { status: 'lost' }); await loadData() }
      catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
    }))
    document.getElementById('scan-btn')?.addEventListener('click', async () => {
      // (v1.0.xxx) เดิมถ้าไม่เจอ target จริงเลยจะสร้างลูกค้าปลอม ("ประสิทธิ์ หายไป") เขียนถาวรลง Firestore
      // ตัดออกทั้งหมด — สแกนจริงคือ re-run loadData() (ซึ่งคำนวณจาก bookings ที่ส่งมอบแล้วเกิน 10 เดือนจริง
      // อยู่แล้วใน loadData ด้านบน) ถ้าไม่พบเป้าหมายใหม่จริง ให้แจ้งตรงไปตรงมาว่าไม่พบ ไม่ยัดข้อมูลปลอม
      await loadData()
      const unworked = targets.filter(t => t.status === 'target' && t.attempts === 0)
      if (unworked.length > 0) {
        showToast(`🔍 สแกนเสร็จ — พบลูกค้าหาย ${unworked.length} ราย ที่ยังไม่ได้ติดต่อ`, 'success')
      } else {
        showToast('🔍 สแกนเสร็จ — ไม่พบลูกค้าหายรายใหม่ในขณะนี้', 'primary')
      }
    })
  }

  async function persistTarget(t, fields) {
    if (t._source === 'booking') {
      const { _source, id, ...rest } = t
      await createDoc('winback_targets', { ...rest, ...fields })
    } else {
      await updateDocData('winback_targets', t.id, fields)
    }
  }

  await loadData()
}

