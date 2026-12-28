/**
 * Insurance Compare — เปรียบเทียบเบี้ยประกัน
 * Route: /insurance/compare
 *
 * เดิมหน้านี้มี INSURERS + QUOTE_MATRIX hardcoded (รายชื่อบริษัทประกันแยกจาก master data จริง
 * และตัวเลขเบี้ยผูกกับรุ่นรถปลอมที่ไม่มีในแคตตาล็อกจริง) แก้ให้:
 *  - รายชื่อบริษัทประกัน ดึงจาก getInsurers() (master data จริง — เหมือน Insurance.js ใช้)
 *  - รุ่นรถ ดึงจาก getVehicles() (แคตตาล็อกจริง — เหมือน QuotationCompare/QuotationBuilder ใช้)
 *  - อัตราเบี้ย/ค่าคอม/ความคุ้มครองต่อบริษัท เก็บใน Firestore 'insurance_rate_cards' — ตั้งค่าได้จริง
 *    ในหน้านี้ (CRUD จริง) ถ้ายังไม่ตั้งค่า จะไม่เดาตัวเลข แต่แจ้งให้ตั้งค่าก่อน (เหมือน BankPartners.js)
 *  - เบี้ยที่คำนวณ = ราคารถจริง × อัตราที่ตั้งค่าไว้ → เป็น "เบี้ยประมาณการ" ไม่ใช่ใบเสนอราคาจริงจากบริษัทประกัน
 *  - ปุ่ม "เสนอลูกค้า" สร้างบันทึกจริงใน 'insurance_proposals' เพื่อติดตามว่าเสนออะไรให้ใครไปแล้ว
 */
import { formatCurrency, formatDate } from '../../utils/format.js'
import { openModal } from '../../utils/modal.js'
import { showToast } from '../../core/store.js'
import { listDocs, createDoc, updateDocData, listLive } from '../../core/db.js'
import { getInsurers } from '../../data/masterData.js'
import { getVehicles } from '../../data/vehicleDatabase.js'
import { loadContactPrefs } from '../../utils/marketingOptOut.js'
import { sendToCustomer, lineUidFor } from '../../utils/customerSend.js'
import { escHtml as __escA } from '../../utils/escape.js'
import { escHtml } from '../../utils/escape.js'
import { kpi } from '../../utils/kpiCard.js'
import { copyText } from '../../utils/copyText.js'
import { insOfferAnswer, offerCopy, offerLine } from '../../utils/insOffer.js'
import { navigate } from '../../core/router.js'
import { todayBangkok } from '../../utils/format.js'
import { stripTitle } from '../../../workers/greetName.js'

export default async function InsuranceComparePage(container) {
  const myGen = container.__routerGen

  const INSURERS = getInsurers()                       // ← master data จริง (Firestore-backed)
  const VEHICLES = getVehicles()                        // ← แคตตาล็อกจริง (Firestore-backed)
  const byPriceAsc = [...VEHICLES].sort((a, b) => (a.price || 0) - (b.price || 0))

  let rateCards = [], offers = [] // (v1.0.2938) offers = เบี้ยจริงจากใบเสนอที่โยนให้ AI
  let selectedVehicleId = byPriceAsc[0]?.id || ''
  let loading = true

  async function loadData() {
    loading = true
    try { rateCards = await listDocs('insurance_rate_cards', [], 'insurer', 'asc', 100) } catch { rateCards = [] }
    offers = await listLive('insurance_proposals', [], 'createdAt', 'desc', 1000).catch(() => [])
    loading = false
    if (container.__routerGen === myGen) renderPage()
  }

  function cardFor(name) { return rateCards.find(r => r.insurer === name) || null }

  function estimateFor(name, vehicle) {
    const rc = cardFor(name)
    if (!rc || !rc.ratePct || !vehicle) return null
    const premium = Math.round(vehicle.price * (rc.ratePct / 100))
    const commAmt = Math.round(premium * (rc.commissionPct || 0) / 100)
    return { premium, commAmt }
  }

  function vehicleLabel(v) { return v ? `${v.brand} ${v.model} ${v.variant}`.trim() : '-' }

  function renderPage() {
    if (loading) {
      container.innerHTML = `<div class="page-content"><div class="empty-state"><div class="empty-icon">⏳</div><div class="empty-title">กำลังโหลด...</div></div></div>`
      return
    }
    const vehicle = VEHICLES.find(v => v.id === selectedVehicleId) || byPriceAsc[0]
    const rows = INSURERS.map(name => ({ name, rc: cardFor(name), est: estimateFor(name, vehicle) }))
    const configured = rows.filter(r => r.est).sort((a, b) => a.est.premium - b.est.premium)
    const real = vehicle ? insOfferAnswer({ model: vehicle.model }, offers, todayBangkok()).rows || [] : []
    const cheapest = configured[0] || null
    const bestComm = configured.length ? [...configured].sort((a, b) => b.est.commAmt - a.est.commAmt)[0] : null
    const brands = [...new Set(VEHICLES.map(v => v.brand))].sort()

    container.innerHTML = `
      <div class="page-content animate-slide fx-page">
        <section class="fx-hero fx-compact">
        <div class="page-header">
          <div>
            <div class="page-title">⚖️ Insurance Compare</div>
            <div class="page-subtitle">เปรียบเทียบเบี้ยประกันชั้น 1 — ${INSURERS.length} บริษัท (${configured.length} บริษัทตั้งค่าอัตราแล้ว)</div>
          </div>
        </div>
        </section>

        <!-- Vehicle picker -->
        <div class="card" style="padding:12px 14px;margin-bottom:16px">
          <div style="font-size:0.78rem;font-weight:700;color:var(--text-muted);margin-bottom:8px">🚗 เลือกรถที่ต้องการทำประกัน</div>
          <select class="input" id="veh-select" style="max-width:420px">
            ${brands.map(b => `<optgroup label="${escHtml(b)}">
              ${VEHICLES.filter(v => v.brand === b).map(v => `<option value="${__escA(v.id)}" ${v.id === selectedVehicleId ? 'selected' : ''}>${escHtml(v.model)} ${escHtml(v.variant)} — ${formatCurrency(v.price)}</option>`).join('')}
            </optgroup>`).join('')}
          </select>
        </div>

        <div class="card" style="padding:14px;margin-bottom:16px">
          <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:space-between;margin-bottom:${real.length ? 8 : 0}px">
            <strong style="font-size:0.88rem">🧾 เบี้ยจริงจากใบเสนอ${vehicle ? ` · ${escHtml(vehicle.model)}` : ''}</strong>
            <span style="display:flex;flex-wrap:wrap;gap:6px">${real.length ? '<button class="btn btn-xs btn-secondary" id="offer-copy">📋 คัดลอกส่งลูกค้า</button>' : ''}<button class="btn btn-xs btn-ghost" id="offer-drop">📥 โยนใบเสนอเบี้ยให้ AI</button></span>
          </div>
          ${real.length ? real.slice(0, 8).map(x => `<div style="font-size:0.78rem;padding:5px 0;overflow-wrap:anywhere">${escHtml(offerLine({ ...x, model: '' }))} <span style="color:var(--text-muted)">· ใบ ${formatDate(x.offeredAt)}</span></div>`).join('') : '<div style="font-size:0.74rem;color:var(--text-muted);margin-top:6px">ยังไม่มีใบเสนอของรุ่นนี้ใน 180 วัน — ได้ใบมาแล้วโยนครั้งเดียว ทั้งทีมเห็นและถาม LAMI/LINE ได้</div>'}
        </div>

        <div class="kpi-grid" style="grid-template-columns:repeat(3,1fr);margin-bottom:16px">
          ${kpi('💰 ถูกที่สุด', cheapest ? cheapest.name.replace('ประกันภัย', '') : '—', 'success')}
          ${kpi('💵 เบี้ยต่ำสุด', cheapest ? formatCurrency(cheapest.est.premium) : '—', 'primary')}
          ${kpi('🏆 คอมสูงสุด', bestComm ? bestComm.name.replace('ประกันภัย', '') + ' (' + formatCurrency(bestComm.est.commAmt) + ')' : '—', 'warning')}
        </div>

        <!-- Compare cards -->
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:12px;margin-bottom:14px">
          ${rows.map(r => {
            const isCheapest = cheapest && r.name === cheapest.name
            if (!r.rc || !r.est) {
              return `<div class="card" style="padding:14px;display:flex;flex-direction:column;justify-content:space-between;gap:10px">
                <div>
                  <div class="dash-h" style="font-weight:700;font-size:0.85rem;margin-bottom:6px"><span class="fx-chip fx-chip-sm">🏢</span> ${escHtml(r.name)}</div>
                  <div style="font-size:0.72rem;color:var(--text-muted)">ยังไม่ได้ตั้งค่าอัตราเบี้ยประกันสำหรับบริษัทนี้</div>
                </div>
                <button class="btn btn-xs btn-secondary rc-edit-btn" data-name="${escHtml(r.name)}" style="width:100%">⚙️ ตั้งค่าอัตรา</button>
              </div>`
            }
            const cov = r.rc
            return `<div class="card" style="padding:14px;border:2px solid ${isCheapest ? 'var(--success)' : 'transparent'}">
              ${isCheapest ? '<div style="font-size:0.62rem;font-weight:700;color:var(--success);margin-bottom:6px">👑 ถูกที่สุด</div>' : ''}
              <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px">
                <div class="dash-h" style="font-weight:700;font-size:0.85rem"><span class="fx-chip fx-chip-sm">🏢</span> ${escHtml(r.name)}</div>
                <button class="btn btn-xs btn-ghost rc-edit-btn" data-name="${escHtml(r.name)}" title="ตั้งค่าอัตรา">⚙️</button>
              </div>
              <div style="font-size:1.3rem;font-weight:900;color:var(--primary);margin-bottom:2px">${formatCurrency(r.est.premium)}</div>
              <div style="font-size:0.65rem;color:var(--text-muted);margin-bottom:10px">ต่อปี (ประมาณการจากอัตรา ${cov.ratePct}%) · คอม ${cov.commissionPct || 0}% = ${formatCurrency(r.est.commAmt)}</div>
              <div style="display:flex;flex-direction:column;gap:3px;font-size:0.7rem;margin-bottom:10px">
                ${covRow('🔧 ซ่อม', cov.repair || '-', cov.repair === 'ซ่อมศูนย์')}
                ${covRow('🌊 น้ำท่วม', cov.flood ? 'คุ้มครอง' : 'ไม่คุ้มครอง', !!cov.flood)}
                ${covRow('🔋 แบต EV', cov.evBattery ? 'คุ้มครอง' : 'ไม่คุ้มครอง', !!cov.evBattery)}
                ${covRow('🚨 ช่วยฉุกเฉิน', cov.roadside || '-', cov.roadside === '24 ชม.')}
                ${covRow('💸 ค่าเสียหายส่วนแรก', !cov.deduct ? 'ไม่มี' : formatCurrency(cov.deduct), !cov.deduct)}
              </div>
              <button class="btn btn-xs btn-primary propose-btn" data-name="${escHtml(r.name)}" style="width:100%">📄 เสนอลูกค้า</button>
            </div>`
          }).join('')}
        </div>

        <p style="font-size:0.7rem;color:var(--text-muted);padding-left:4px">💡 เบี้ยเป็น "ประมาณการ" คำนวณจากราคารถจริง × อัตราที่พนักงานตั้งค่าไว้ต่อบริษัท — ไม่ใช่ใบเสนอราคาจริงจากบริษัทประกัน กรุณายืนยันเบี้ยจริงกับบริษัทประกันก่อนปิดการขาย</p>
      </div>
    `

    document.getElementById('veh-select')?.addEventListener('change', e => { selectedVehicleId = e.target.value; renderPage() })
    document.getElementById('offer-drop')?.addEventListener('click', () => navigate('/ai/doc-reader'))
    document.getElementById('offer-copy')?.addEventListener('click', () => copyText(offerCopy(real, vehicle.model), '📋 คัดลอกแล้ว วางส่งลูกค้าได้เลย'))
    container.querySelectorAll('.rc-edit-btn').forEach(b => b.addEventListener('click', () => openRateCardModal(b.dataset.name, cardFor(b.dataset.name))))
    container.querySelectorAll('.propose-btn').forEach(b => b.addEventListener('click', () => {
      const name = b.dataset.name
      const est = estimateFor(name, vehicle)
      if (!est) return
      openModal({
        title: '📄 เสนอประกันให้ลูกค้า',
        size: 'sm',
        body: `<div style="display:grid;gap:10px">
          <div style="font-size:0.82rem">🏢 <strong>${escHtml(name)}</strong> — ${escHtml(vehicleLabel(vehicle))}<br>เบี้ยประมาณการ <strong style="color:var(--primary)">${formatCurrency(est.premium)}</strong>/ปี</div>
          <div class="input-group"><label class="input-label">ชื่อลูกค้า *</label><input class="input" id="ins-customer"></div>
          <div class="input-group"><label class="input-label">เบอร์ลูกค้า (ผูก LINE แล้ว = ส่งเข้า LINE ให้เลย)</label><input class="input" id="ins-phone" inputmode="tel" placeholder="08x-xxx-xxxx"></div>
          <div class="input-group"><label class="input-label">ส่งทาง</label>
            <select class="input" id="ins-channel"><option>LINE</option><option>อีเมล</option><option>พิมพ์เอกสาร</option></select>
          </div>
        </div>`,
        confirmText: '💾 บันทึก + ส่ง',
        async onConfirm() {
          const custName = document.getElementById('ins-customer')?.value?.trim()
          const channel = document.getElementById('ins-channel')?.value || 'LINE'
          if (!custName) { showToast('❗ กรุณากรอกชื่อ', 'error'); return false }
          const phone = document.getElementById('ins-phone')?.value?.trim() || ''
          const txt = `เรียนคุณ${stripTitle(custName)}\nใบเสนอประกันรถ ${vehicleLabel(vehicle)}\nบริษัท ${name} · เบี้ยประมาณการ ${formatCurrency(est.premium)}\n(ราคาจริงตามที่บริษัทประกันยืนยัน)`
          try {
            // (v1.0.1363) เลือก LINE + ใส่เบอร์ที่ลูกค้าผูก LINE กับร้านแล้ว = ส่งเข้า LINE ให้เลย ไม่ต้องคัดลอกไปวาง
            let pushed = false
            if (channel === 'LINE' && phone) {
              try {
                const prefs = await loadContactPrefs()
                if (lineUidFor(phone, prefs)) { await sendToCustomer(phone, txt, prefs); pushed = true }
              } catch (e) { showToast('❌ ส่ง LINE ไม่สำเร็จ — คัดลอกข้อความให้แทน', 'error') }
            }
            await createDoc('insurance_proposals', {
              insurer: name, vehicleId: vehicle.id, vehicleLabel: vehicleLabel(vehicle),
              premium: est.premium, custName, ...(phone ? { phone } : {}), channel, status: 'sent', sentAt: new Date().toISOString(),
              ...(pushed ? { linePushed: true } : {}),
            })
            if (pushed) showToast(`💾 บันทึกใบเสนอแล้ว · 💚 ส่งเข้า LINE ของคุณ${stripTitle(custName)} แล้ว`, 'success')
            else await copyText(txt,
              `💾 บันทึกใบเสนอแล้ว · คัดลอกข้อความให้แล้ว วางส่ง${channel === 'พิมพ์เอกสาร' ? '' : 'ทาง ' + channel} ให้คุณ${stripTitle(custName)} ได้เลย`)
          } catch {
            showToast('❗ บันทึกใบเสนอไม่สำเร็จ', 'error')
            return false
          }
        }
      })
    }))
  }

  function openRateCardModal(name, existing) {
    const { el, close } = openModal({
      title: (existing ? '⚙️ แก้ไขอัตรา' : '⚙️ ตั้งค่าอัตรา') + ' — ' + name,
      size: 'sm',
      body: `<div style="display:flex;flex-direction:column;gap:10px">
        <div class="grid-2">
          <div class="input-group"><label class="input-label">อัตราเบี้ย (% ของราคารถ) *</label><input class="input" type="number" step="0.01" id="rc-rate" value="${existing?.ratePct ?? ''}"></div>
          <div class="input-group"><label class="input-label">ค่าคอมมิชชั่น (%)</label><input class="input" type="number" step="0.1" id="rc-comm" value="${existing?.commissionPct ?? ''}"></div>
        </div>
        <div class="input-group"><label class="input-label">ประเภทการซ่อม</label>
          <select class="input" id="rc-repair">
            <option ${existing?.repair === 'ซ่อมศูนย์' ? 'selected' : ''}>ซ่อมศูนย์</option>
            <option ${existing?.repair === 'ซ่อมอู่' ? 'selected' : ''}>ซ่อมอู่</option>
          </select>
        </div>
        <div class="grid-2">
          <label style="display:flex;align-items:center;gap:6px;font-size:0.82rem"><input type="checkbox" id="rc-flood" ${existing?.flood ? 'checked' : ''}> คุ้มครองน้ำท่วม</label>
          <label style="display:flex;align-items:center;gap:6px;font-size:0.82rem"><input type="checkbox" id="rc-ev" ${existing?.evBattery ? 'checked' : ''}> คุ้มครองแบต EV</label>
        </div>
        <div class="grid-2">
          <div class="input-group"><label class="input-label">ช่วยฉุกเฉิน</label><input class="input" id="rc-roadside" placeholder="เช่น 24 ชม." value="${escHtml(existing?.roadside || '')}"></div>
          <div class="input-group"><label class="input-label">ค่าเสียหายส่วนแรก (บาท)</label><input class="input" type="number" id="rc-deduct" value="${existing?.deduct ?? 0}"></div>
        </div>
      </div>`,
      footer: `<button class="btn btn-secondary" id="rc-c">ยกเลิก</button><button class="btn btn-primary" id="rc-s">💾 บันทึก</button>`
    })
    el.querySelector('#rc-c').addEventListener('click', close)
    el.querySelector('#rc-s').addEventListener('click', async () => {
      const ratePct = parseFloat(el.querySelector('#rc-rate').value)
      if (!ratePct || ratePct <= 0) { showToast('❗ กรุณาระบุอัตราเบี้ย', 'error'); return }
      const data = {
        insurer: name,
        ratePct,
        commissionPct: parseFloat(el.querySelector('#rc-comm').value) || 0,
        repair: el.querySelector('#rc-repair').value,
        flood: el.querySelector('#rc-flood').checked,
        evBattery: el.querySelector('#rc-ev').checked,
        roadside: el.querySelector('#rc-roadside').value.trim(),
        deduct: Number(el.querySelector('#rc-deduct').value) || 0,
      }
      try {
        if (existing) await updateDocData('insurance_rate_cards', existing.id, data)
        else await createDoc('insurance_rate_cards', data)
        showToast('✅ บันทึกอัตราแล้ว', 'success')
        close()
        await loadData()
      } catch { showToast('บันทึกไม่สำเร็จ', 'error') }
    })
  }

  await loadData()
}

function covRow(l, v, good) { return `<div style="display:flex;justify-content:space-between"><span style="color:var(--text-muted)">${l}</span><span style="color:var(--${good ? 'success' : 'warning'})">${escHtml(v)}</span></div>` }
