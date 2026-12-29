/**
 * CSAT / NPS Dashboard — คะแนนความพึงพอใจลูกค้า
 * Route: /crm/csat
 */
import { deletedToast } from '../../utils/undoDelete.js'
import { numVal } from '../../utils/numInput.js'
import { formatDate, toDateStr, monthBangkok } from '../../utils/format.js'
import { showToast } from '../../core/store.js'
import { listDocs, createDoc, updateDocData, softDelete, seedDemoData } from '../../core/db.js'
import { openModal, confirmDialog } from '../../utils/modal.js'
import { sendSms } from '../../utils/comms.js'
import { loadContactPrefs } from '../../utils/marketingOptOut.js'
import { sendToCustomer, lineUidFor } from '../../utils/customerSend.js'
import { escHtml as __escA } from '../../utils/escape.js'
import { escHtml } from '../../utils/escape.js'

// (v1.0.1275) เดิมข้อความ SMS มี "[ลิงก์แบบสำรวจ]" ติดไปถึงลูกค้าจริง (ไม่มีแบบสำรวจออนไลน์ให้ลิงก์) — ให้ลูกค้าตอบกลับคะแนนแทน
const CSAT_SMS = 'สวัสดีครับ ขอบคุณที่ใช้บริการของเรา รบกวนให้คะแนนบริการ 1-5 ⭐ (5 = พอใจมาก) แจ้งพนักงานที่ดูแลคุณ หรือทักแชต LINE ของร้านได้เลยครับ 🙏'

const MONTH_ABBR = ['ม.ค.','ก.พ.','มี.ค.','เม.ย.','พ.ค.','มิ.ย.','ก.ค.','ส.ค.','ก.ย.','ต.ค.','พ.ย.','ธ.ค.']

// (v1.0.948) เอาตัวอย่างออก: เดือนตายตัว ม.ค.–มิ.ย. ที่มีจำนวนผู้ตอบสมมติ (48/55/62...) และการ์ด "คะแนนรายหมวด" ที่เป็น 0 ทุกหมวด
// (ระบบไม่มีคะแนนแยกหมวดให้คำนวณ) — ตอนนี้กราฟรายเดือนใช้ 6 เดือนล่าสุดตามเวลาไทยเสมอ ไม่มีข้อมูล = 0

export function npsType(score) {
  if (score >= 9) return { label:'อยากแนะนำ', c:'var(--success)' }
  if (score >= 7) return { label:'เฉยๆ',  c:'var(--warning)' }
  return { label:'ไม่พอใจ', c:'var(--danger)' }
}

// (v1.0.2599) คะแนนเฉลี่ยตามพนักงานขาย — ย้ายไป utils/csatStats.js (v1.0.2600) ใช้ร่วมกับ LAMI/LINE
export { csatBySeller } from '../../utils/csatStats.js'
import { csatBySeller } from '../../utils/csatStats.js'

export function starStr(score, max=5) {
  return '★'.repeat(score)+'☆'.repeat(max-score)
}

export default async function CsatPage(container) {
  const myGen = container.__routerGen
  seedDemoData()

  let liveRecent = []
  let selMonth = 5
  let loading = true

  async function loadData() {
    loading = true
    try {
      const feedback = await listDocs('csat', [], 'createdAt', 'desc', 2000)
      liveRecent = feedback.filter(f => !f.deleted).map(f => ({
        id: f.id,
        customer: f.customer || f.customerName || f.custName || 'ลูกค้า',
        phone: f.phone || f.custPhone || '',
        model: f.model || '',
        date: f.date || toDateStr(f.createdAt),
        csat: Number(f.csat || f.csatScore) || 0, // (v1.0.2773) ไม่มีคะแนน = ไม่นับ (เดิมเดาเป็น 4 ดาว)
        nps: typeof f.nps === 'number' ? f.nps : typeof f.npsScore === 'number' ? f.npsScore : null, // (v1.0.2588) คะแนนจากหน้าติดตามรถมีแค่ดาว — ไม่เดา NPS 7
        comment: f.comment || f.feedback || '',
        surveyed: f.surveyed || false,
        salesName: f.salesName || '',
      }))
    } catch (e) { liveRecent = [] }
    loading = false
    if (container.__routerGen === myGen) render()
  }

  // (v1.0.xxx) เดิม "CSAT รายเดือน" เป็นเลขปั้น (MONTHLY_CSAT) ตายตัวเสมอ ไม่ขยับตามข้อมูลจริงใน collection
  // csat ที่หน้านี้โหลดมาอยู่แล้ว (liveRecent) — คำนวณจริงจาก liveRecent เมื่อมีข้อมูลจริงอย่างน้อย 1 รายการ
  // (จัดกลุ่มตามเดือนจาก r.date, csat% = คะแนนเฉลี่ย/5*100) ถ้ายังไม่มีข้อมูลจริงเลยค่อย fallback เป็นตัวอย่าง
  function computeMonthlyTrend() {
    const months = [5, 4, 3, 2, 1, 0].map(k => monthBangkok(-k)).map(key => ({ key, month: MONTH_ABBR[Number(key.slice(5, 7)) - 1] }))
    const byMonth = {}
    liveRecent.forEach(r => {
      const key = (r.date || '').slice(0, 7)
      if (!key) return
      if (!byMonth[key]) byMonth[key] = { csatSum: 0, csatN: 0, npsN: 0, pro: 0, det: 0, count: 0 }
      if (r.csat) { byMonth[key].csatSum += r.csat; byMonth[key].csatN++ }
      if (typeof r.nps === 'number') { byMonth[key].npsN++; if (r.nps >= 9) byMonth[key].pro++; else if (r.nps <= 6) byMonth[key].det++ }
      byMonth[key].count++
    })
    const data = months.map(mo => {
      const b = byMonth[mo.key]
      return { month: mo.month, csat: b?.csatN ? Math.round(b.csatSum / b.csatN / 5 * 100) : null, nps: b?.npsN ? Math.round((b.pro - b.det) / b.npsN * 100) : null, pro: b?.pro || 0, responses: b ? b.count : 0 } // (v1.0.3271) NPS = %คนชอบ − %คนไม่ชอบ (เดิมเอาคะแนน 0-10 มาเฉลี่ย)
    })
    return { data, isReal: liveRecent.length > 0 }
  }

  function render() {
    if (loading) {
      container.innerHTML = `<div class="page-content"><div class="empty-state"><div class="empty-icon">⏳</div><div class="empty-title">กำลังโหลด...</div></div></div>`
      return
    }
    const { data: MONTHLY_CSAT, isReal: monthlyIsReal } = computeMonthlyTrend()
    const m = MONTHLY_CSAT[selMonth] || MONTHLY_CSAT[MONTHLY_CSAT.length - 1]
    const promoters  = liveRecent.filter(r => typeof r.nps === 'number' && r.nps >= 9).length
    const detractors = liveRecent.filter(r => typeof r.nps === 'number' && r.nps <= 6).length
    const maxCsat = Math.max(...MONTHLY_CSAT.map(x => x.csat), 1)

    container.innerHTML = `
      <div class="page-content animate-slide fx-page">
        <section class="fx-hero fx-compact">
        <div class="page-header">
          <div>
            <div class="page-title">⭐ ความพึงพอใจลูกค้า (CSAT / NPS)</div>
            <div class="page-subtitle">ลูกค้าพอใจแค่ไหน และอยากแนะนำเราต่อไหม</div>
          </div>
          <div class="page-actions">
            <div style="display:flex;gap:4px">
              ${MONTHLY_CSAT.map((mo,i)=>`<button class="btn btn-xs ${i===selMonth?'btn-primary':'btn-secondary'} mo-btn" data-i="${i}">${mo.month}</button>`).join('')}
            </div>
            <button class="btn btn-secondary" id="add-csat-btn" style="margin-left:8px">+ บันทึกผลสำรวจ</button>
            <button class="btn btn-primary" id="send-survey-btn" style="margin-left:8px">📤 ส่งแบบสำรวจ</button>
          </div>
        </div>
        </section>

        <!-- Hero KPIs -->
        <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:12px;margin-bottom:16px">
          ${sc('⭐ CSAT', m.csat == null ? '-' : m.csat+'%', m.csat == null ? 'var(--text-muted)' : m.csat>=90?'var(--success)':m.csat>=75?'var(--warning)':'var(--danger)')}
          ${sc('📊 NPS', m.nps ?? '-', m.nps == null ? 'var(--text-muted)' : m.nps>=50?'var(--success)':m.nps>=30?'var(--warning)':'var(--danger)')}
          ${sc('📋 คนตอบ', m.responses+' คน', 'var(--primary)')}
          ${sc('😊 อยากแนะนำ', m.pro+' คน', 'var(--success)')}
        </div>

        <div style="display:grid;grid-template-columns:1fr 1fr;gap:16px">
          <!-- Left: charts -->
          <div style="display:flex;flex-direction:column;gap:12px">
            <!-- CSAT trend -->
            <div class="card" style="padding:14px">
              <div style="font-size:0.76rem;font-weight:700;color:var(--text-muted);margin-bottom:12px">📈 CSAT รายเดือน (%)${monthlyIsReal ? '' : ' <span style="font-size:0.62rem;color:var(--text-muted);font-weight:400">(ยังไม่มีผลสำรวจ)</span>'}</div>
              <div style="display:flex;align-items:flex-end;gap:6px;height:90px">
                ${MONTHLY_CSAT.map((mo,i) => {
                  const h = Math.max(4, Math.min(90, Math.round((mo.csat || 0) / 100 * 90)))
                  return `<div style="flex:1;display:flex;flex-direction:column;align-items:center;gap:4px">
                    <div style="font-size:0.6rem;color:${i===selMonth?'var(--primary)':'var(--text-muted)'};font-weight:${i===selMonth?700:400}">${mo.csat == null ? '-' : mo.csat + '%'}</div>
                    <div style="width:100%;height:${h}px;background:${i===selMonth?'var(--primary)':'var(--primary)55'};border-radius:4px 4px 0 0"></div>
                    <div style="font-size:0.58rem;color:var(--text-muted)">${mo.month}</div>
                  </div>`
                }).join('')}
              </div>
            </div>

            ${(() => { const bs = csatBySeller(liveRecent); return bs.length ? `<div class="card csat-seller" style="padding:14px">
              <div style="font-size:0.76rem;font-weight:700;color:var(--text-muted);margin-bottom:8px">👤 คะแนนตามพนักงานขาย (ลูกค้าที่รับรถแล้วให้)</div>
              ${bs.map(x => `<div style="display:flex;justify-content:space-between;gap:8px;padding:5px 0;border-bottom:1px solid var(--border);font-size:0.8rem;flex-wrap:wrap"><span style="font-weight:700;overflow-wrap:anywhere;min-width:0">${escHtml(x.name)}</span><span><span style="color:var(--warning)">★</span> <b>${x.avg.toFixed(1)}</b>/5 · ${x.n} คน${x.low ? ` · <span style="color:var(--danger)">≤3 ดาว ${x.low}</span>` : ''}</span></div>`).join('')}
            </div>` : '' })()}
          </div>

          <!-- Right: recent reviews -->
          <div style="display:flex;flex-direction:column;gap:12px">
            <!-- NPS breakdown -->
            <div class="card" style="padding:14px">
              <div style="font-size:0.76rem;font-weight:700;color:var(--text-muted);margin-bottom:10px">🎯 แยกคะแนน NPS</div>
              <div style="display:flex;gap:0;height:16px;border-radius:8px;overflow:hidden;margin-bottom:10px">
                <div style="flex:${promoters};background:var(--success)" title="อยากแนะนำ"></div>
                <div style="flex:${liveRecent.filter(r=>r.nps>=7&&r.nps<=8).length};background:var(--warning)" title="เฉยๆ"></div>
                <div style="flex:${detractors};background:var(--danger)" title="ไม่พอใจ"></div>
              </div>
              <div style="display:flex;gap:12px;font-size:0.72rem">
                <span style="display:flex;align-items:center;gap:4px"><span style="width:8px;height:8px;background:var(--success);border-radius:50%"></span>อยากแนะนำ ${promoters}</span>
                <span style="display:flex;align-items:center;gap:4px"><span style="width:8px;height:8px;background:var(--warning);border-radius:50%"></span>เฉยๆ ${liveRecent.filter(r=>r.nps>=7&&r.nps<=8).length}</span>
                <span style="display:flex;align-items:center;gap:4px"><span style="width:8px;height:8px;background:var(--danger);border-radius:50%"></span>ไม่พอใจ ${detractors}</span>
              </div>
            </div>

            <!-- Recent reviews -->
            <div class="card" style="padding:14px">
              <div style="font-size:0.76rem;font-weight:700;color:var(--text-muted);margin-bottom:10px">💬 รีวิวล่าสุด</div>
              ${liveRecent.map(r => {
                const npt = npsType(r.nps)
                return `<div style="padding:8px 0;border-bottom:1px solid var(--border);font-size:0.76rem">
                  <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:3px">
                    <div>
                      <span style="font-weight:700">${escHtml(r.customer)}</span>
                      <span style="font-size:0.68rem;color:var(--text-muted)"> · ${escHtml(r.model)}</span>
                    </div>
                    <div style="display:flex;gap:6px;align-items:center">
                      <span style="color:#f59e0b;font-size:0.8rem">${r.csat ? starStr(r.csat) : 'ไม่ได้ให้ดาว'}</span>
                      ${typeof r.nps === 'number' ? `<span style="font-size:0.6rem;background:${npt.c};color:#fff;padding:1px 6px;border-radius:8px">NPS ${r.nps} ${npt.label}</span>` : ''}
                      <button class="btn btn-xs btn-secondary del-csat-btn" data-id="${r.id}" title="ลบ" style="color:var(--danger)">🗑</button>
                    </div>
                  </div>
                  ${r.comment?`<div style="font-size:0.68rem;color:var(--text-muted);font-style:italic">"${escHtml(r.comment)}"</div>`:''}
                  <div style="font-size:0.62rem;color:var(--text-muted);margin-top:2px">${formatDate(r.date)}</div>
                </div>`
              }).join('')}
              ${!liveRecent.length ? `<div style="text-align:center;color:var(--text-muted);font-size:0.78rem;padding:14px">ยังไม่มีผลสำรวจ — กด "➕ บันทึกผลสำรวจ"</div>` : ''}
            </div>
          </div>
        </div>
      </div>`

    container.querySelectorAll('.mo-btn').forEach(b => b.addEventListener('click', () => { selMonth = parseInt(b.dataset.i); render() }))
    document.getElementById('add-csat-btn')?.addEventListener('click', openAddCsatModal)
    container.querySelectorAll('.del-csat-btn').forEach(b => b.addEventListener('click', async () => {
      const r = liveRecent.find(x => x.id === b.dataset.id)
      if (!r) return
      const ok = await confirmDialog({ title: 'ลบผลสำรวจ', message: `ยืนยันลบผลสำรวจของ "${escHtml(r.customer)}" หรือไม่?`, confirmText: 'ลบ', danger: true })
      if (!ok) return
      try {
        await softDelete('csat', r.id)
        deletedToast('csat', r.id, loadData, '🗑 ลบผลสำรวจแล้ว')
        await loadData()
      } catch (e) { showToast('ลบไม่สำเร็จ', 'error') }
    }))
    document.getElementById('send-survey-btn')?.addEventListener('click', () => {
      const recipients = liveRecent.slice(0, 5).map(r => r.customer)
      openModal({
        title: '📤 ส่งแบบสำรวจ CSAT',
        size: 'sm',
        body: `<div style="font-size:0.8rem;display:flex;flex-direction:column;gap:10px">
          <div>
            <label style="font-size:0.72rem;color:var(--text-muted)">ช่องทางส่ง</label>
            <div style="font-size:0.78rem;margin-top:4px">💚 ลูกค้าที่ผูก LINE แล้วส่งทาง LINE (ฟรี) · 📱 ที่เหลือส่ง SMS</div>
          </div>
          <div>
            <div style="font-size:0.72rem;color:var(--text-muted);margin-bottom:4px">ผู้รับ (${liveRecent.length} ราย)</div>
            <div style="background:var(--surface-2);border-radius:6px;padding:8px;font-size:0.72rem;max-height:70px;overflow-y:auto">
              ${recipients.map(n => escHtml(n)).join(', ')}${liveRecent.length > 5 ? ` + อีก ${liveRecent.length - 5} ราย` : ''}
            </div>
          </div>
          <div>
            <div style="font-size:0.72rem;color:var(--text-muted);margin-bottom:4px">ตัวอย่างข้อความ</div>
            <div style="background:var(--surface-2);border-radius:6px;padding:8px;font-size:0.72rem;color:var(--text-muted)">${escHtml(CSAT_SMS)}</div>
          </div>
        </div>`,
        confirmText: '📤 ส่งแบบสำรวจ',
        async onConfirm() {
          // เดิมแค่ set surveyed:true แต่ toast อ้างว่าส่งแล้ว — ตอนนี้ส่งจริง
          // (v1.0.1358) ผูก LINE แล้ว = ส่ง LINE รายคน · ที่เหลือส่ง SMS ครั้งเดียวหลายเบอร์ · เบอร์ซ้ำส่งครั้งเดียว
          const seen = new Set()
          const withPhone = liveRecent.filter(r => { const k = String(r.phone || '').replace(/\D/g, ''); return k.length >= 9 && !seen.has(k) && seen.add(k) })
          let ok = false
          try {
            let msg = ''
            if (withPhone.length) {
              const prefs = await loadContactPrefs()
              const viaLine = withPhone.filter(r => lineUidFor(r.phone, prefs))
              const viaSms = withPhone.filter(r => !lineUidFor(r.phone, prefs))
              let lineOk = 0
              for (const r of viaLine) { try { await sendToCustomer(r.phone, CSAT_SMS, prefs); lineOk++ } catch { viaSms.push(r) } }
              if (viaSms.length) await sendSms(viaSms.map(r => r.phone), CSAT_SMS)
              msg = `✅ ส่งแบบสำรวจถึงลูกค้า ${lineOk + viaSms.length} ราย (${[lineOk ? `LINE ${lineOk}` : '', viaSms.length ? `SMS ${viaSms.length}` : ''].filter(Boolean).join(' · ')})`
              if (withPhone.length < liveRecent.length) msg += ` · อีก ${liveRecent.length - withPhone.length} รายไม่มีเบอร์โทร/เบอร์ซ้ำ`
              ok = true
            } else {
              msg = '⚠️ ไม่มีเบอร์โทรลูกค้ารายใดในระบบ — ส่งไม่ได้'
            }
            await Promise.all(liveRecent.map(r => updateDocData('csat', r.id, { surveyed: true })))
            showToast(msg, ok ? 'success' : 'warning')
            await loadData()
          } catch (e) { showToast('ส่งไม่สำเร็จ: ' + e.message, 'error') }
        }
      })
    })
  }

  function openAddCsatModal() {
    openModal({
      title: '➕ บันทึกผลสำรวจ CSAT',
      size: 'sm',
      body: `<div style="display:grid;gap:10px">
        <div class="input-group"><label class="input-label">ชื่อลูกค้า *</label><input class="input" id="nc-customer"></div>
        <div class="input-group"><label class="input-label">เบอร์โทร</label><input class="input" id="nc-phone" placeholder="08xxxxxxxx"></div>
        <div class="input-group"><label class="input-label">รุ่นรถ</label><input class="input" id="nc-model"></div>
        <div class="input-group"><label class="input-label">คะแนน CSAT (1-5 ดาว)</label>
          <select class="input" id="nc-csat"><option value="">เลือกคะแนนที่ลูกค้าให้</option>${[5,4,3,2,1].map(n => `<option value="${__escA(n)}" >${starStr(n)} (${n})</option>`).join('')}</select>
        </div>
        <div class="input-group"><label class="input-label">NPS (0-10)</label><input class="input" type="number" id="nc-nps" min="0" max="10" placeholder="ไม่ได้ถาม เว้นว่างได้"></div>
        <div class="input-group"><label class="input-label">ความเห็นเพิ่มเติม</label><textarea class="input" id="nc-comment" rows="3"></textarea></div>
      </div>`,
      async onConfirm() {
        const customer = document.getElementById('nc-customer')?.value?.trim()
        if (!customer) { showToast('❗ กรุณากรอกชื่อลูกค้า', 'error'); return false }
        const csat = parseInt(document.getElementById('nc-csat')?.value)
        if (!csat) { showToast('❗ เลือกคะแนนที่ลูกค้าให้', 'error'); return false }
        const rawNps = numVal('#nc-nps', null), nps = rawNps === null ? null : Math.max(0, Math.min(10, Math.round(rawNps)))
        try {
          await createDoc('csat', {
            customer,
            phone: document.getElementById('nc-phone')?.value?.trim() || '',
            model: document.getElementById('nc-model')?.value?.trim() || '',
            date: new Date().toISOString(),
            csat,
            nps,
            comment: document.getElementById('nc-comment')?.value?.trim() || '',
            surveyed: true,
          })
          showToast('✅ บันทึกผลสำรวจแล้ว', 'success')
          await loadData()
        } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
      }
    })
  }

  function sc(l, v, c) {
    return `<div class="card" style="padding:14px 16px">
      <div style="font-size:0.72rem;color:var(--text-muted)">${l}</div>
      <div style="font-size:1.4rem;font-weight:900;color:${c};margin-top:2px">${v}</div>
    </div>`
  }

  await loadData()
}
