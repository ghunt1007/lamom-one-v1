import { mineRows } from '../../utils/sellerView.js'
import { bookingPhone } from '../../utils/bookingFields.js'
import { formatDate, todayBangkok } from '../../utils/format.js'
import { openModal } from '../../utils/modal.js'
import { showToast } from '../../core/store.js'
import { exportToExcel } from '../../utils/importExport.js'
import { listLive, createDoc } from '../../core/db.js'
import { sendSms } from '../../utils/comms.js'
import { loadContactPrefs } from '../../utils/marketingOptOut.js'
import { sendToCustomer, lineUidFor } from '../../utils/customerSend.js'
import { companyScopeFilters, myEffectiveCompanyId } from '../../core/companyScope.js'
import { escHtml as __escA } from '../../utils/escape.js'
import { escHtml } from '../../utils/escape.js'
import { kpi } from '../../utils/kpiCard.js'
import { addDaysBangkok as addDays } from '../../utils/format.js'
import { listVoices, saveVoiceReply } from '../../utils/voiceLoad.js'
import { awaitingVoice, voiceStats, needsReply, avgScore } from '../../utils/voiceRows.js'

const FEEDBACK_TYPES = {
  csat:   { label: 'CSAT', color: 'primary', icon: '⭐' },
  nps:    { label: 'NPS', color: 'success', icon: '📊' },
  review: { label: 'Google Review', color: 'warning', icon: '🌟' },
  survey: { label: 'แบบสอบถาม', color: 'secondary', icon: '📋' },
  complaint: { label: 'ร้องเรียน', color: 'danger', icon: '❗' },
}

const DEPARTMENTS = { sales: 'ฝ่ายขาย', service: 'ศูนย์บริการ', delivery: 'ส่งมอบรถ', finance: 'ไฟแนนซ์', general: 'ทั่วไป' }


export default async function CustomerFeedbackPage(container) {
  const myGen = container.__routerGen
  let tab = 'list'
  let typeFilter = 'all'
  // (v1.0.3265) อ่านจากทุกช่องทาง (แบบสำรวจ/รีวิว/ที่พนักงานบันทึก) — ใบส่งมอบที่ยังไม่มีคะแนนแยกไว้ตามขอ ไม่นับเป็น 0 ดาว
  let feedbacks = [], waiting = [], failed = false
  async function load() {
    const [voices, bookings] = await Promise.all([
      listVoices().catch(() => { failed = true; return [] }),
      mineRows(listLive('bookings', companyScopeFilters(), 'createdAt', 'desc', 300).catch(() => []), 'salesName').catch(() => []),
    ])
    feedbacks = voices
    waiting = awaitingVoice(bookings, voices, { today: todayBangkok() })
  }
  await load()
  if (container.__routerGen !== myGen) return

  function filtered() {
    return feedbacks.filter(f => typeFilter === 'all' || f.type === typeFilter)
      .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')))
  }

  function renderPage() {
    const list = filtered()
    const st = voiceStats(feedbacks), avg = st.avg

    container.innerHTML = `
      <div class="page-content animate-slide fx-page">
        <section class="fx-hero fx-compact">
        <div class="page-header">
          <div>
            <div class="page-title">💬 ความเห็นลูกค้า</div>
            <div class="page-subtitle">CSAT / NPS / รีวิว / แบบสอบถาม${st.split ? ' · ' + escHtml(st.split) : ''}</div>
          </div>
          <div class="page-actions">
            <button class="btn btn-secondary" id="export-btn">📥 ส่งออก</button>
            <button class="btn btn-primary" id="add-fb-btn">+ บันทึก Feedback</button>
          </div>
        </div>
        </section>

        <div class="kpi-grid" style="grid-template-columns:repeat(5,1fr);margin-bottom:16px">
          ${kpi('⭐ คะแนนเฉลี่ยทุกช่องทาง', avg == null ? 'ยังไม่มีคะแนน' : `${avg.toFixed(1)}/5`, avg == null ? 'secondary' : avg >= 4.5 ? 'success' : avg >= 3.5 ? 'warning' : 'danger')}
          ${kpi('📊 คะแนน NPS', st.nps == null ? 'ยังไม่มี' : st.nps, st.nps == null ? 'secondary' : st.nps >= 50 ? 'success' : st.nps >= 0 ? 'warning' : 'danger')}
          ${kpi('💬 ทั้งหมด', feedbacks.length, 'primary')}
          ${kpi('❗ ร้องเรียนค้าง', st.complaints, st.complaints > 0 ? 'danger' : 'secondary')}
          ${kpi('📩 ยังไม่ตอบ', st.toReply, st.toReply > 0 ? 'warning' : 'secondary')}
        </div>

        <!-- Tabs -->
        <div class="tab-nav" style="margin-bottom:14px">
          ${[['list','📋 รายการ'],['analytics','📊 วิเคราะห์'],['send','📤 ส่ง Survey']].map(([t,l]) => `<button class="tab-btn ${tab===t?'active':''}" data-tab="${t}">${l}</button>`).join('')}
        </div>

        ${tab === 'list' ? renderList(list) : tab === 'analytics' ? renderAnalytics() : renderSend()}
      </div>
    `

    container.querySelectorAll('.tab-btn').forEach(b => b.addEventListener('click', () => { tab = b.dataset.tab; renderPage() }))
    container.querySelectorAll('.tf-btn').forEach(b => b.addEventListener('click', () => { typeFilter = b.dataset.t; renderPage() }))
    document.getElementById('add-fb-btn')?.addEventListener('click', () => openFeedbackForm())
    document.getElementById('export-btn')?.addEventListener('click', () => {
      exportToExcel(feedbacks.map(f => ({ ID: f.id, ลูกค้า: f.customerName, ประเภท: FEEDBACK_TYPES[f.type]?.label, แผนก: DEPARTMENTS[f.department]||f.department, ช่องทาง: f.channel, คะแนน: f.score ?? '', NPS: f.nps ?? '', ความเห็น: f.comment, วันที่: f.date })), 'customer_feedback')
      showToast('📥 Export แล้ว!', 'success')
    })
    container.querySelectorAll('.open-fb-btn').forEach(b => b.addEventListener('click', () => {
      const f = feedbacks.find(x => x.id === b.dataset.id); if (f) openFeedbackDetail(f)
    }))
    container.querySelectorAll('.score-bk-btn').forEach(b => b.addEventListener('click', () => {
      const bk = waiting.find(x => x.id === b.dataset.id); if (bk) openFeedbackForm(bk)
    }))
    container.querySelectorAll('.respond-btn').forEach(b => b.addEventListener('click', () => {
      const f = feedbacks.find(x => x.id === b.dataset.id); if (f) openResponseModal(f)
    }))
  }

  function renderList(list) {
    return `<div>
      <div style="display:flex;gap:4px;margin-bottom:12px;flex-wrap:wrap">
        <button class="btn btn-sm ${typeFilter==='all'?'btn-primary':'btn-secondary'} tf-btn" data-t="all">ทั้งหมด</button>
        ${Object.entries(FEEDBACK_TYPES).map(([k,v]) => `<button class="btn btn-sm ${typeFilter===k?'btn-'+v.color:'btn-secondary'} tf-btn" data-t="${k}">${v.icon} ${v.label}</button>`).join('')}
      </div>
      ${waiting.length && typeFilter === 'all' ? `<details class="card" style="padding:12px 14px;margin-bottom:10px"><summary style="cursor:pointer;font-size:0.85rem;font-weight:700">⏳ รับรถแล้วยังไม่มีคะแนน ${waiting.length} ราย <span style="font-weight:400;color:var(--text-muted)">(60 วันล่าสุด · ไม่นับในค่าเฉลี่ย)</span></summary>
        <div style="margin-top:8px">${waiting.slice(0, 30).map(b => `<div style="display:flex;gap:8px;align-items:center;justify-content:space-between;padding:6px 0;border-bottom:1px solid var(--border);font-size:0.82rem">
          <div style="min-width:0"><b>${escHtml(b.custName || 'ลูกค้า')}</b> <span style="color:var(--text-muted)">${escHtml(b.model || '')} · รับรถ ${escHtml(formatDate(b.actualDeliveryDate))}${b.salesName ? ' · ' + escHtml(b.salesName) : ''}</span></div>
          <button class="btn btn-xs btn-secondary score-bk-btn" data-id="${escHtml(b.id)}" style="flex-shrink:0">⭐ ใส่คะแนน</button></div>`).join('')}${waiting.length > 30 ? `<div style="font-size:0.75rem;color:var(--text-muted);padding-top:6px">และอีก ${waiting.length - 30} ราย</div>` : ''}</div></details>` : ''}
      <div style="display:flex;flex-direction:column;gap:8px">
        ${list.map(f => {
          const ft = FEEDBACK_TYPES[f.type]
          const scoreColor = toneOf(f)
          const stars = f.score != null ? starStr(f.score) : null
          return `<div class="card" style="padding:12px 14px;--tone:var(--${ft?.color ?? 'secondary'})">
            <div style="display:flex;align-items:flex-start;gap:12px">
              <div style="font-size:1.5rem">${ft?.icon ?? ''}</div>
              <div style="flex:1">
                <div style="display:flex;align-items:center;gap:8px;margin-bottom:4px">
                  <span style="font-weight:700;font-size:0.88rem">${escHtml(f.customerName)}</span>
                  <span class="badge badge-${ft?.color ?? 'secondary'}" style="font-size:0.68rem">${ft?.label ?? '-'}</span>
                  <span class="badge badge-secondary" style="font-size:0.68rem">${escHtml(f.type === 'review' ? f.channel : DEPARTMENTS[f.department]||f.department)}</span>
                  ${needsReply(f) ? `<span class="badge badge-warning" style="font-size:0.65rem">รอตอบ</span>` : ''}
                </div>
                <div style="display:flex;align-items:center;gap:8px;margin-bottom:6px">
                  <span class="badge badge-${scoreColor}" style="font-size:0.75rem;font-weight:700">${scoreText(f)}</span>
                  ${stars ? `<span style="font-size:0.85rem">${stars}</span>` : ''}
                  <span style="font-size:0.75rem;color:var(--text-muted)">${escHtml(formatDate(f.date))}${f.model ? ' · 🚗 ' + escHtml(f.model) : ''}</span>
                </div>
                ${f.comment ? `<div style="font-size:0.83rem;color:var(--text-muted);line-height:1.5;margin-bottom:8px">&quot;${escHtml(f.comment)}&quot;</div>` : ''}
                ${f.responded ? `<div style="font-size:0.78rem;padding:6px 10px;background:var(--surface-2);border-radius:var(--radius-sm);--tone:var(--success)">💬 ${escHtml(f.response)}</div>` : ''}
              </div>
              <div style="display:flex;flex-direction:column;gap:4px">
                <button class="btn btn-xs btn-secondary open-fb-btn" data-id="${f.id}">ดู</button>
                ${!f.responded ? `<button class="btn btn-xs btn-primary respond-btn" data-id="${f.id}">ตอบ</button>` : ''}
              </div>
            </div>
          </div>`
        }).join('')}
        ${!list.length ? `<div class="empty-state"><div class="empty-state-icon">💬</div><div class="empty-title">${failed ? 'โหลดไม่สำเร็จ ลองเปิดใหม่อีกครั้ง' : 'ยังไม่มีความเห็นจากลูกค้า'}</div></div>` : ''}
      </div>
    </div>`
  }

  function renderAnalytics() {
    const from30 = addDays(-30), last30 = feedbacks.filter(f => f.date >= from30)
    const byDept = Object.entries(DEPARTMENTS).map(([key, label]) => {
      const items = feedbacks.filter(f => f.department === key)
      const avg = avgScore(items)?.toFixed(1) ?? null
      return { key, label, count: items.length, avg }
    }).filter(d => d.count > 0)

    const byType = Object.entries(FEEDBACK_TYPES).map(([key, meta]) => {
      const items = feedbacks.filter(f => f.type === key)
      const avg = avgScore(items)?.toFixed(1) ?? null
      return { key, label: meta.label, icon: meta.icon, color: meta.color, count: items.length, avg }
    }).filter(d => d.count > 0)

    return `<div style="display:grid;grid-template-columns:1fr 1fr;gap:16px">
      <div class="card" style="padding:14px">
        <div class="dash-h" style="font-weight:700;font-size:0.85rem;margin-bottom:12px"><span class="fx-chip fx-chip-sm">📊</span> คะแนนตามแผนก</div>
        ${byDept.map(d => {
          const pct = d.avg ? Math.round((+d.avg / 5) * 100) : 0
          return `<div style="margin-bottom:10px">
            <div style="display:flex;justify-content:space-between;font-size:0.8rem;margin-bottom:3px">
              <span>${d.label}</span>
              <span style="font-weight:700">${d.avg || '-'}/5.0 (${d.count} รีวิว)</span>
            </div>
            <div style="background:var(--surface-2);border-radius:4px;height:8px">
              <div style="background:var(--${pct>=80?'success':pct>=60?'warning':'danger'});width:${pct}%;height:8px;border-radius:4px;transition:width 0.3s"></div>
            </div>
          </div>`
        }).join('')}
      </div>
      <div class="card" style="padding:14px">
        <div class="dash-h" style="font-weight:700;font-size:0.85rem;margin-bottom:12px"><span class="fx-chip fx-chip-sm">💬</span> ตามประเภท</div>
        ${byType.map(d => `<div style="display:flex;justify-content:space-between;padding:7px 0;border-bottom:1px solid var(--border)">
          <span style="font-size:0.83rem">${d.icon} ${d.label}</span>
          <div style="display:flex;gap:8px;align-items:center">
            <span style="font-size:0.78rem;color:var(--text-muted)">${d.count} รายการ</span>
            ${d.avg ? `<span class="badge badge-${d.color}" style="font-size:0.73rem">${d.avg}/5.0</span>` : ''}
          </div>
        </div>`).join('')}
      </div>
      <div class="card" style="padding:14px;grid-column:1/-1">
        <div class="dash-h" style="font-weight:700;font-size:0.85rem;margin-bottom:12px"><span class="fx-chip fx-chip-sm">📈</span> แนวโน้ม (ล่าสุด 30 วัน)</div>
        <div style="display:grid;grid-template-columns:repeat(5,1fr);gap:12px">
          ${[['⭐ ดีมาก (5/5)', last30.filter(f => f.score === 5).length, 'success'],
             ['✅ ดี (4/5)', last30.filter(f => f.score === 4).length, 'primary'],
             ['👍 ปานกลาง (3/5)', last30.filter(f => f.score === 3).length, 'warning'],
             ['👎 ต่ำกว่าเกณฑ์', last30.filter(f => f.score != null && f.score < 3).length, 'danger'],
             ['❗ ยังไม่ตอบ', last30.filter(needsReply).length, 'warning'],
          ].map(([l,v,c]) => kpi(l, v, c)).join('')}
        </div>
      </div>
    </div>`
  }

  function renderSend() {
    return `<div class="card" style="padding:20px;max-width:560px;margin:0 auto">
      <div class="dash-h" style="font-weight:700;font-size:0.9rem;margin-bottom:16px"><span class="fx-chip fx-chip-sm">📤</span> ส่งแบบสอบถามให้ลูกค้า</div>
      <div class="input-group"><label class="input-label">ประเภท Survey</label>
        <select class="input" id="sv-type">
          <option value="csat">CSAT — วัดความพึงพอใจ (หลังส่งมอบ / บริการ)</option>
          <option value="nps">NPS — วัดโอกาสแนะนำ (0-10)</option>
          <option value="survey">แบบสอบถามทั่วไป</option>
        </select>
      </div>
      <div class="input-group" style="margin-top:12px"><label class="input-label">ช่องทาง</label>
        <div style="display:flex;gap:8px">
          ${[['📱 SMS','sms'],['💬 LINE','line'],['📧 Email','email']].map(([l,v]) => `<label style="display:flex;align-items:center;gap:6px;font-size:0.83rem;cursor:pointer"><input type="checkbox" value="${__escA(v)}" class="sv-channel" ${v==='line'?'checked':''}> ${l}</label>`).join('')}
        </div>
      </div>
      <div class="input-group" style="margin-top:12px"><label class="input-label">กลุ่มเป้าหมาย</label>
        <select class="input" id="sv-target">
          <option>ลูกค้าที่รับรถใน 7 วันที่ผ่านมา</option>
          <option>ลูกค้าที่ใช้บริการศูนย์ใน 30 วัน</option>
          <option>ลูกค้า VIP ทั้งหมด</option>
          <option>กำหนดเอง</option>
        </select>
      </div>
      <div class="input-group" style="margin-top:12px"><label class="input-label">ข้อความนำ</label>
        <textarea class="input" id="sv-msg" rows="3" placeholder="สวัสดีครับ คุณ [ชื่อลูกค้า] ขอรบกวนให้คะแนนความพึงพอใจของเราได้ที่ลิงก์นี้ครับ...">สวัสดีครับ คุณ [ชื่อลูกค้า] เพื่อปรับปรุงบริการ LAMOM ONE ขอรบกวนให้คะแนนความพึงพอใจ 2 นาทีที่ลิงก์นี้ครับ ขอบคุณครับ 🙏</textarea>
      </div>
      <div style="margin-top:16px;display:flex;gap:8px">
        <button class="btn btn-primary" id="send-survey-btn" style="flex:1">📤 ส่ง Survey ตอนนี้</button>
        <button class="btn btn-secondary" id="sv-preview-btn" type="button">👁 ดูตัวอย่าง</button>
      </div>
    </div>`
  }

  function openFeedbackDetail(f) {
    const ft = FEEDBACK_TYPES[f.type]
    openModal({
      title: '💬 ' + escHtml(f.customerName),
      size: 'md',
      body: `
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:14px;margin-bottom:12px">
          <div>
            ${row('ประเภท', `<span class="badge badge-${ft?.color ?? 'secondary'}">${ft?.label ?? '-'}</span>`)}
            ${row('แผนก', escHtml(DEPARTMENTS[f.department]||f.department))}
            ${row('เซลส์/ช่าง', escHtml(f.salesperson))}
            ${row('วันที่', formatDate(f.date))}
          </div>
          <div>
            ${row('คะแนน', `<span style="font-size:1.1rem;font-weight:800">${scoreText(f)}</span>`)}
            ${f.score != null ? `<div style="font-size:1.2rem;margin:6px 0">` + starStr(f.score) + `</div>` : ''}
          </div>
        </div>
        ${f.comment ? `<div style="padding:12px;background:var(--surface-2);border-radius:var(--radius-sm);font-size:0.85rem;line-height:1.6;margin-bottom:12px;--tone:var(--${ft?.color ?? 'secondary'})">&quot;${escHtml(f.comment)}&quot;</div>` : ''}
        ${f.responded ? `<div style="padding:12px;background:var(--surface-2);border-radius:var(--radius-sm);font-size:0.82rem;--tone:var(--success)"><div class="dash-h" style="font-weight:700;margin-bottom:4px"><span class="fx-chip fx-chip-sm">💬</span> คำตอบ</div>${escHtml(f.response)}</div>` : ''}
      `,
      footer: !f.responded ? `<button class="btn btn-primary respond-modal-btn">💬 ตอบกลับ</button>` : ''
    })
    setTimeout(() => {
      document.querySelector('.modal .respond-modal-btn')?.addEventListener('click', () => {
        Array.from(document.querySelectorAll('.modal-close-btn')).pop()?.click()
        openResponseModal(f)
      })
    }, 50)
  }

  function openResponseModal(f) {
    openModal({
      title: '💬 ตอบกลับ — ' + escHtml(f.customerName),
      size: 'md',
      body: `
        <div style="padding:10px;background:var(--surface-2);border-radius:var(--radius-sm);font-size:0.82rem;margin-bottom:12px;color:var(--text-muted)">&quot;${escHtml(f.comment || 'ไม่มีความเห็น')}&quot;</div>
        <div class="input-group"><label class="input-label">คำตอบ / ขอบคุณ</label>
          <textarea class="input" id="resp-text" rows="4" placeholder="พิมพ์ข้อความตอบกลับ...">${f.score >= 4 ? 'ขอบคุณมากครับสำหรับ Feedback ดีๆ ยินดีให้บริการเสมอครับ 😊' : 'ขออภัยในความไม่สะดวกครับ ทีมงานจะรีบดำเนินการแก้ไขและติดต่อกลับโดยเร็วครับ'}</textarea>
        </div>
        <div style="margin-top:10px;display:flex;gap:8px">
          <label style="display:flex;align-items:center;gap:6px;font-size:0.82rem;cursor:pointer"><input type="checkbox" id="resp-sms" ${f.phone?'checked':'disabled'}> ส่งคำตอบให้ลูกค้า${f.phone?' (ผูก LINE แล้วส่ง LINE ไม่งั้น SMS)':' (ไม่มีเบอร์โทร)'}</label>
        </div>
      `,
      confirmLabel: '💬 บันทึกคำตอบ',
      confirmClass: 'btn-primary',
      async onConfirm() {
        // เดิมมีตัวเลือก "ส่งผ่าน LINE" ด้วย แต่ LINE ที่เชื่อมจริงเป็น broadcast ทั้งฐานลูกค้าเท่านั้น ส่งเจาะ
        // ลูกค้ารายเดียวไม่ได้ (ถ้าเผลอเชื่อมจะกลายเป็นส่งคำตอบของลูกค้าคนนี้ไปให้ลูกค้าทุกคน) ตัดออก ใช้ SMS
        // จริงแทน และคำตอบไม่เคยถูกบันทึกจริงเลย (แค่ set ในหน่วยความจำ) แก้ให้บันทึกจริงลง Firestore
        const txt = document.getElementById('resp-text')?.value?.trim()
        if (!txt) { showToast('❗ กรุณากรอกข้อความ', 'error'); return }
        const wantSms = document.getElementById('resp-sms')?.checked && f.phone
        try {
          await saveVoiceReply(f, txt)
          let smsOk = false, ch = ''
          if (wantSms) {
            try { ch = await sendToCustomer(f.phone, txt, await loadContactPrefs()); smsOk = true } catch { /* แจ้งด้านล่าง */ }
          }
          f.responded = true; f.response = txt
          // (v1.0.1273) เดิมส่ง SMS ไม่สำเร็จแล้วยังขึ้น "ส่ง SMS แล้ว" ทับข้อความเตือน
          if (wantSms && !smsOk) showToast(`บันทึกคำตอบให้ ${f.customerName} แล้ว แต่ส่งข้อความไม่สำเร็จ — กรุณาโทรแจ้งเอง`, 'error')
          else showToast(`✅ บันทึกคำตอบให้ ${f.customerName} แล้ว${wantSms ? ` และส่ง ${ch} แล้ว` : ''}`, 'success')
          renderPage()
        } catch { showToast('บันทึกไม่สำเร็จ', 'error') }
      }
    })
  }

  const scoreOpts = type => '<option value="">— เลือกคะแนนที่ลูกค้าให้ —</option>' + (type === 'nps' ? [10,9,8,7,6,5,4,3,2,1,0].map(n => `<option value="${n}">${n}</option>`) : [5,4,3,2,1].map(n => `<option value="${n}">${starStr(n)} (${n})</option>`)).join('')

  function openFeedbackForm(bk = null) {
    const m = openModal({
      title: '+ บันทึก Customer Feedback',
      size: 'md',
      body: `
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px">
          <div class="input-group"><label class="input-label">ชื่อลูกค้า *</label><input class="input" id="fbf-name" value="${escHtml(bk?.custName || '')}" placeholder="ชื่อลูกค้า"></div>
          <div class="input-group"><label class="input-label">โทรศัพท์</label><input class="input" id="fbf-phone" value="${escHtml(bk ? bookingPhone(bk) : '')}" placeholder="08x-xxx-xxxx"></div>
          <div class="input-group">
            <label class="input-label">ประเภท</label>
            <select class="input" id="fbf-type">${Object.entries(FEEDBACK_TYPES).map(([k,v]) => `<option value="${__escA(k)}">${v.icon} ${v.label}</option>`).join('')}</select>
          </div>
          <div class="input-group">
            <label class="input-label">แผนก</label>
            <select class="input" id="fbf-dept">${Object.entries(DEPARTMENTS).map(([k,v]) => `<option value="${__escA(k)}" ${bk && k === 'delivery' ? 'selected' : ''}>${v}</option>`).join('')}</select>
          </div>
          <div class="input-group">
            <label class="input-label" for="fbf-score" id="fbf-score-l">คะแนน (1–5 ดาว)</label>
            <select class="input" id="fbf-score">${scoreOpts('csat')}</select>
          </div>
          <div class="input-group"><label class="input-label">เซลส์/ช่างผู้ดูแล</label><input class="input" id="fbf-sales" value="${escHtml(bk?.salesName || '')}" placeholder="ชื่อ"></div>
          <div class="input-group" style="grid-column:1/-1"><label class="input-label">ความเห็น</label><textarea class="input" id="fbf-comment" rows="3" placeholder="ความเห็นของลูกค้า..."></textarea></div>
        </div>
      `,
      async onConfirm() {
        const name = document.getElementById('fbf-name')?.value?.trim()
        if (!name) { showToast('❗ กรุณากรอกชื่อลูกค้า', 'error'); return }
        const type = document.getElementById('fbf-type')?.value || 'csat', raw = document.getElementById('fbf-score')?.value ?? ''
        if (raw === '' && type !== 'complaint') { showToast('❗ เลือกคะแนนที่ลูกค้าให้ก่อนบันทึก', 'error'); return false }
        const score = raw === '' ? null : Number(raw), phone = document.getElementById('fbf-phone')?.value?.trim() || '', comment = document.getElementById('fbf-comment')?.value?.trim() || ''
        const seller = document.getElementById('fbf-sales')?.value?.trim() || '', dept = document.getElementById('fbf-dept')?.value || 'general'
        // (v1.0.3265) เก็บลงที่เดียวกับช่องทางนั้น — แบบสำรวจไปรวมกับ CSAT (Dashboard/LAMI/LINE เห็นด้วย) รีวิวไปรวมกับหน้ารีวิว
        const link = bk ? { bookingId: bk.id, ...(bk.customerId ? { customerId: bk.customerId } : {}), model: bk.model || '' } : {}
        const base = { customer: name, phone, comment, date: todayBangkok(), companyId: myEffectiveCompanyId(), ...link }
        try {
          if (type === 'csat' || type === 'nps') await createDoc('csat', { ...base, csat: type === 'csat' ? score : 0, ...(type === 'nps' ? { nps: score } : {}), salesName: seller, surveyed: true, kind: dept === 'service' ? 'service' : 'delivery' })
          else if (type === 'review') await createDoc('customer_reviews', { ...base, channel: 'Google Review', score, replied: false, tags: [] })
          else await createDoc('customer_feedback', { type, customerId: bk?.customerId || '', customerName: name, phone, department: dept, score, maxScore: 5, comment, date: todayBangkok(), salesperson: seller, responded: false, response: '', companyId: myEffectiveCompanyId() })
          showToast('✅ บันทึกแล้ว', 'success')
          await load(); renderPage()
        } catch { showToast('บันทึกไม่สำเร็จ', 'error') }
      }
    })
    const ty = m?.el?.querySelector('#fbf-type')
    ty?.addEventListener('change', () => {
      m.el.querySelector('#fbf-score').innerHTML = scoreOpts(ty.value)
      m.el.querySelector('#fbf-score-l').textContent = ty.value === 'nps' ? 'โอกาสแนะนำต่อ (0–10)' : ty.value === 'complaint' ? 'คะแนน (ไม่บังคับ)' : 'คะแนน (1–5 ดาว)'
    })
  }

  container.addEventListener('click', async e => {
    // (v1.0.920) ปุ่ม "ดูตัวอย่าง" เดิมกดแล้วไม่เกิดอะไร — โชว์ข้อความที่ลูกค้าจะได้รับจริง (แทนชื่อตัวอย่าง)
    if (e.target.closest?.('#sv-preview-btn')) {
      const msg = bulkText(container.querySelector('#sv-msg')?.value || '')
      const chs = Array.from(container.querySelectorAll('.sv-channel:checked')).map(c => ({ sms: '📱 SMS', line: '💬 LINE', email: '📧 Email' })[c.value] || c.value)
      const type = container.querySelector('#sv-type')?.selectedOptions?.[0]?.textContent || ''
      openModal({
        title: '👁 ตัวอย่างข้อความที่ลูกค้าจะได้รับ', size: 'sm',
        body: `<div style="font-size:0.75rem;color:var(--text-muted);margin-bottom:8px">${escHtml(type)} · ส่งทาง ${escHtml(chs.join(', ') || '— ยังไม่ได้เลือกช่องทาง —')}</div>
          <div style="background:var(--surface-2);border-radius:14px 14px 14px 4px;padding:12px 14px;font-size:0.88rem;line-height:1.6;white-space:pre-wrap">${escHtml(msg || '(ยังไม่มีข้อความ)')}</div>
          <div style="font-size:0.72rem;color:var(--text-muted);margin-top:8px">ส่งข้อความเดียวกันถึงทุกคน — [ชื่อลูกค้า] จะกลายเป็น "ลูกค้า" · ถ้าจะให้ลูกค้ากดให้คะแนน ใส่ลิงก์แบบสอบถามไว้ในข้อความด้วย</div>`,
      })
      return
    }
    if (e.target.id === 'send-survey-btn') {
      // SMS/LINE ส่งจริง · Email หน้านี้ไม่ได้เก็บอีเมลลูกค้า จึงแจ้งตรงๆ
      const channels = Array.from(container.querySelectorAll('.sv-channel:checked')).map(c => c.value)
      if (!channels.length) { showToast('❗ กรุณาเลือกช่องทางอย่างน้อย 1 ช่องทาง', 'error'); return }
      const msg = bulkText(container.querySelector('#sv-msg')?.value?.trim() || '')
      if (!msg) { showToast('❗ กรุณากรอกข้อความนำ', 'error'); return }
      const phones = [...new Set(feedbacks.map(f => f.phone).filter(Boolean))]
      const btn = e.target
      btn.disabled = true
      const results = []
      try {
        // (v1.0.1359) LINE ส่งจริงรายคนถึงลูกค้าที่ผูก LINE แล้ว · เลือกทั้ง LINE+SMS = คนที่ได้ LINE แล้วไม่ส่ง SMS ซ้ำ
        const prefs = channels.includes('line') ? await loadContactPrefs() : null
        let linePhones = []
        if (prefs) {
          const linked = phones.filter(p => lineUidFor(p, prefs))
          for (const p of linked) { try { await sendToCustomer(p, msg, prefs); linePhones.push(p) } catch {} }
          results.push(linked.length ? `✅ ส่ง LINE ถึง ${linePhones.length}/${linked.length} รายที่ผูก LINE แล้ว` : '⚠️ ลูกค้าในรายการยังไม่มีใครผูก LINE')
        }
        if (channels.includes('sms')) {
          const smsPhones = phones.filter(p => !linePhones.includes(p))
          if (smsPhones.length) {
            try { await sendSms(smsPhones, msg); results.push(`✅ ส่ง SMS จริงถึง ${smsPhones.length} เบอร์`) }
            catch (err) { results.push('❌ ส่ง SMS ไม่สำเร็จ: ' + err.message) }
          } else if (!linePhones.length) {
            results.push('⚠️ ไม่มีเบอร์โทรลูกค้าในรายการปัจจุบันให้ส่ง SMS')
          }
        }
        if (channels.includes('email')) results.push('📝 Email: หน้านี้ยังไม่มีการเก็บอีเมลลูกค้า — กรุณาส่งเอง')
        showToast(results.join(' · '), results.some(r => r.startsWith('❌')) ? 'error' : 'success')
      } finally { btn.disabled = false }
    }
  })

  renderPage()
}

// ส่งข้อความเดียวถึงทุกคน → ไม่ส่ง "[ชื่อลูกค้า]" ตัวอักษรตรงๆ ไปให้ลูกค้าเห็น
function bulkText(msg) { return String(msg || '').replace(/\s*\[ชื่อลูกค้า\]/g, 'ลูกค้า') }

const starStr = n => '⭐'.repeat(Math.round(n)) + '☆'.repeat(5 - Math.round(n))
const scoreText = f => f.score != null ? `${f.score}/5${f.nps != null ? ` · NPS ${f.nps}/10` : ''}` : f.nps != null ? `NPS ${f.nps}/10` : 'ไม่มีคะแนน'
const toneOf = f => { const p = f.score != null ? f.score / 5 : f.nps != null ? f.nps / 10 : null; return p == null ? 'secondary' : p >= 0.8 ? 'success' : p >= 0.6 ? 'warning' : 'danger' }
function row(l, v) { return `<div style="display:flex;justify-content:space-between;padding:5px 0;border-bottom:1px solid var(--border);font-size:0.82rem"><span style="color:var(--text-muted)">${l}</span><span>${v}</span></div>` }
