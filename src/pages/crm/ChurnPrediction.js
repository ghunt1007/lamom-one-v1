/**
 * Churn Prediction — AI ทำนายลูกค้าที่จะหนีไปคู่แข่ง
 * Route: /crm/churn
 */
import { mineRows } from '../../utils/sellerView.js'
import { UNKNOWN_STATUS } from '../../utils/unknownStatus.js'
import { formatDate, formatCurrency } from '../../utils/format.js'
import { showToast } from '../../core/store.js'
import { getSalesData } from '../../core/db.js'
import { escHtml } from '../../utils/escape.js'
import { confirmDialog } from '../../utils/modal.js'
import { loadContactPrefs, splitByConsent, phoneKey } from '../../utils/marketingOptOut.js'
import { sendToCustomer, lineUidFor, viaSummary } from '../../utils/customerSend.js'
import { stripTitle } from '../../../workers/greetName.js'

// (v1.0.1281) เดิมข้อความบอกลูกค้าว่า "มีโปรพิเศษสำหรับคุณ ... เพื่อรับสิทธิ์" ทั้งที่ร้านอาจไม่มีโปร — ใช้ข้อความกลางๆ แทน
export const retainSms = c => `LAMOM: สวัสดีคุณ${stripTitle(c.name)} ขอบคุณที่เป็นลูกค้าเราครับ หากสนใจรุ่นใหม่ ประเมินราคาเทิร์นรถ หรือนัดเช็คระยะ ติดต่อเซลส์${c.sales ? ' ' + c.sales + ' ' : ''}ได้เลยครับ`

const RISK = {
  high:   { label: '🔴 เสี่ยงสูง',    color: 'var(--danger)',   action: 'โทรหาด่วน + เสนอโปรพิเศษ' },
  medium: { label: '🟡 เสี่ยงปานกลาง', color: 'var(--warning)', action: 'ส่ง SMS + นัด Test Drive รุ่นใหม่' },
  low:    { label: '🟢 เสี่ยงต่ำ',    color: 'var(--success)',  action: 'Follow-up ปกติ' },
}

const SIGNALS = [
  'ไม่มาเช็คระยะ 6+ เดือน',
  'ร้องเรียนซ้ำ > 1 ครั้ง',
  'สอบถามราคาคู่แข่ง',
  'ยกเลิกนัด 2+ ครั้ง',
  'ไม่ต่ออายุประกัน',
  'ให้คะแนน NPS < 6',
]

const CUSTOMERS = [] // (2026-11-02) เอาข้อมูลสมมติออก

function risk(score) {
  if (score >= 70) return 'high'
  if (score >= 40) return 'medium'
  return 'low'
}
function daysSince(d) { const t = new Date(d).getTime(); return isNaN(t) ? 0 : Math.floor((Date.now() - t) / 86400000) }

export default async function ChurnPredictionPage(container) {
  const myGen = container.__routerGen
  let customers = [...CUSTOMERS]
  let dataSource = 'demo'
  let filter = 'all'

  try {
    const sales = await mineRows(getSalesData().catch(() => []), 'salesName')
    if (container.__routerGen !== myGen) return
    if (sales.length >= 2) {
      const today = Date.now()
      const byName = {}
      for (const s of sales) {
        const name = s.customerName || s.custName || ''
        if (!name) continue
        if (!byName[name]) byName[name] = { name, lastBuy: s.bookingDate || s.deliveryDate || '', clv: 0, sales: s.salesName || '', model: s.model || '', phone: s.phone || '' }
        byName[name].clv += s.salePrice || 0
        if (!byName[name].phone && s.phone) byName[name].phone = s.phone
        const d = s.bookingDate || s.deliveryDate || ''
        if (d > byName[name].lastBuy) byName[name].lastBuy = d
      }
      const live = Object.values(byName).map((c, i) => {
        const daysSinceBuy = c.lastBuy ? Math.floor((today - new Date(c.lastBuy).getTime()) / 86400000) : 999
        const score = Math.min(99, Math.max(5, Math.round(daysSinceBuy / 3)))
        return { id: `LV${i+1}`, name: c.name, model: c.model, lastVisit: c.lastBuy, lastBuy: c.lastBuy, score, signals: daysSinceBuy > 365 ? [0] : [], clv: c.clv, sales: c.sales, phone: c.phone }
      })
      // เดิมต่อลูกค้าตัวอย่างเข้ากับของจริงเสมอเมื่อมีของจริง ทำให้ลูกค้าปลอมปนกับของจริงถาวร
      customers = live
      dataSource = 'live'
    }
  } catch {}

  function render() {
    const data = customers
      .map(c => ({ ...c, riskKey: risk(c.score) }))
      .filter(c => filter === 'all' || c.riskKey === filter)
      .sort((a, b) => b.score - a.score)

    const highCount = customers.filter(c => risk(c.score) === 'high').length
    const totalAtRisk = customers.filter(c => risk(c.score) !== 'low').reduce((s,c) => s + c.clv, 0)

    container.innerHTML = `
      <div class="page-content animate-slide fx-page">
        <section class="fx-hero fx-compact">
        <div class="page-header">
          <div>
            <div class="page-title">🔮 ทำนายลูกค้าหาย</div>
            <div class="page-subtitle">AI วิเคราะห์พฤติกรรม — ทำนายลูกค้าที่จะหนีไปคู่แข่ง${dataSource === 'live' ? ' <span style="color:var(--success);font-size:0.75rem">● ข้อมูลจริง</span>' : ''}</div>
          </div>
          <div class="page-actions">
            <button class="btn btn-primary" id="auto-btn">🤖 Auto Retention Campaign</button>
          </div>
        </div>
        </section>

        <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:12px;margin-bottom:16px">
          ${sc('🔴 เสี่ยงสูง (≥70)', highCount + ' ราย', 'var(--danger)')}
          ${sc('💸 CLV ที่เสี่ยงสูญ', formatCurrency(totalAtRisk), 'var(--danger)')}
          ${sc('📋 วิเคราะห์แล้ว', customers.length + ' ราย', 'var(--primary)')}
          ${sc('✅ เสี่ยงต่ำ', customers.filter(c=>risk(c.score)==='low').length + ' ราย', 'var(--success)')}
        </div>

        <!-- Filter -->
        <div style="display:flex;gap:8px;margin-bottom:12px">
          ${['all','high','medium','low'].map(f => `
            <button class="btn btn-xs ${filter===f?'btn-primary':'btn-secondary'} filter-btn" data-f="${f}">
              ${f==='all'?'ทั้งหมด':RISK[f]?.label||f}
            </button>`).join('')}
        </div>

        <div style="display:flex;flex-direction:column;gap:10px">
          ${data.map(c => churnCard(c)).join('')}
        </div>
      </div>
    `

    container.querySelectorAll('.filter-btn').forEach(b => b.addEventListener('click', () => { filter = b.dataset.f; render() }))
    // เดิมปุ่มเหล่านี้อ้าง CUSTOMERS (ตัวอย่างคงที่) เสมอแม้กำลังแสดงข้อมูลจริงอยู่ (customers) ทำให้เมื่อ
    // เป็นข้อมูลจริง id จะไม่ตรงกันเลย (LV1... vs CH001...) และไม่มีการส่งจริงไม่ว่ากรณีใด แก้ให้อ้างข้อมูล
    // ที่แสดงอยู่จริงเสมอ และส่ง SMS จริงเมื่อเป็นข้อมูลจริงและมีเบอร์โทร (ตัวอย่างข้อมูลคงพฤติกรรมจำลองไว้)
    container.querySelectorAll('.retain-btn').forEach(b => b.addEventListener('click', async () => {
      const c = customers.find(x => x.id === b.dataset.id)
      if (!c) return
      const r = RISK[risk(c.score)]
      if (dataSource === 'live' && c.phone) {
        const prefs = await loadContactPrefs()
        if (prefs.optedOut.has(phoneKey(c.phone))) { showToast(`🔕 ${c.name} ไม่ยินยอมรับข่าวสาร (PDPA) — ไม่ส่ง ควรโทรคุยแทน`, 'warning'); return }
        const ch = lineUidFor(c.phone, prefs) ? 'LINE' : 'SMS'
        if (!await confirmDialog({ title: `📱 ส่ง ${ch} ถึง ` + c.name, message: `ข้อความ: "${escHtml(retainSms(c))}" — ส่งแล้วเรียกคืนไม่ได้`, confirmText: `ส่ง ${ch}` })) return
        try {
          await sendToCustomer(c.phone, retainSms(c), prefs)
          showToast(`📱 ส่ง ${ch} Retention Campaign ให้ ${c.name} แล้ว · ${r.action}`, 'success')
        } catch { showToast(`⚠️ ส่ง ${ch} ให้ ${c.name} ไม่สำเร็จ`, 'error') }
      } else if (dataSource === 'live') {
        showToast(`⚠️ ${c.name} ไม่มีเบอร์โทรในระบบ — กรุณาติดต่อเอง · ${r.action}`, 'error')
      } else {
        showToast('ยังไม่มีข้อมูลลูกค้าจริง — ส่งไม่ได้', 'warning')
      }
    }))
    document.getElementById('auto-btn')?.addEventListener('click', async () => {
      const high = customers.filter(c => risk(c.score) === 'high')
      if (dataSource === 'live') {
        // (v1.0.1273) เดิมกดแล้วส่ง SMS ทุกคนทันทีไม่ถามก่อน — ส่งออกไปแล้วเรียกคืนไม่ได้ · เบอร์ซ้ำส่งครั้งเดียว
        const seen = new Set()
        const phoned = high.filter(c => { const k = String(c.phone || '').replace(/\D/g, ''); return k.length >= 9 && !seen.has(k) && seen.add(k) })
        // (v1.0.1281) ข้ามลูกค้าที่ไม่ยินยอมรับข่าวสาร (PDPA)
        const prefs = await loadContactPrefs()
        const { keep: withPhone, skipped } = splitByConsent(phoned, prefs.optedOut)
        if (!withPhone.length) { showToast(skipped.length ? `ลูกค้าเสี่ยงสูงที่มีเบอร์ ${skipped.length} ราย ไม่ยินยอมรับข่าวสาร — ไม่ส่ง` : 'ลูกค้าเสี่ยงสูงยังไม่มีเบอร์โทรในระบบ — ส่งไม่ได้', 'warning'); return }
        const ok = await confirmDialog({ title: '📱 ส่งข้อความถึงลูกค้าเสี่ยงสูง', message: `ส่งจริง ${withPhone.length} เบอร์ (${viaSummary(withPhone, prefs)})${skipped.length ? ` (ข้าม ${skipped.length} รายที่ไม่ยินยอมรับข่าวสาร)` : ''} ตัวอย่างข้อความ: "${escHtml(retainSms(withPhone[0]))}" — ส่งแล้วเรียกคืนไม่ได้`, confirmText: `ส่ง ${withPhone.length} เบอร์` })
        if (!ok) return
        let sent = 0
        for (const c of withPhone) {
          try { await sendToCustomer(c.phone, retainSms(c), prefs); sent++ } catch {}
        }
        showToast(`🤖 ส่ง Retention Campaign ให้ ${sent}/${high.length} ราย (เสี่ยงสูง) แล้ว${high.length > sent ? ` — ${high.length - sent} รายไม่มีเบอร์โทร/ส่งไม่สำเร็จ` : ''}`, sent ? 'success' : 'error')
      } else {
        showToast('ยังไม่มีข้อมูลลูกค้าจริง — ส่งไม่ได้', 'warning')
      }
    })
  }

  function churnCard(c) {
    const r = RISK[c.riskKey] || UNKNOWN_STATUS; const days = daysSince(c.lastVisit)
    return `
      <div class="card" style="padding:13px;--tone:${r.color}">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;flex-wrap:wrap">
          <div>
            <div style="font-weight:700;font-size:0.87rem">${escHtml(c.name)}
              <span style="font-size:0.66rem;background:color-mix(in srgb, ${r.color} var(--solid-mix), #000);color:#fff;padding:1px 8px;border-radius:10px;margin-left:6px">${r.label}</span>
            </div>
            <div style="font-size:0.7rem;color:var(--text-muted)">${escHtml([c.model, c.sales ? 'Sales: ' + c.sales : '', 'CLV: ' + formatCurrency(c.clv || 0)].filter(Boolean).join(' · '))}</div>
          </div>
          <div style="text-align:right">
            <div style="font-size:0.7rem;color:var(--text-muted)">Churn Score</div>
            <div style="font-size:1.4rem;font-weight:900;color:${r.color}">${c.score}</div>
          </div>
        </div>

        <div style="display:flex;gap:10px;margin-top:8px;flex-wrap:wrap">
          <div style="flex:1;min-width:160px;background:var(--surface-2);padding:7px 10px;border-radius:var(--radius-sm);font-size:0.74rem">
            📅 มาเยี่ยมล่าสุด: <strong style="${days>180?'color:var(--danger)':''}">${days} วันที่แล้ว</strong><br>
            🛒 ซื้อล่าสุด: ${formatDate(c.lastBuy)}
          </div>
          ${c.signals.length ? `
            <div style="flex:2;min-width:200px;background:var(--surface-2);padding:7px 10px;border-radius:var(--radius-sm);font-size:0.72rem">
              <div style="color:var(--text-muted);margin-bottom:3px">⚠️ สัญญาณเตือน:</div>
              ${c.signals.map(i => `<span style="background:${r.color}22;color:${r.color};padding:1px 7px;border-radius:10px;margin:2px;font-size:0.68rem;display:inline-block">${SIGNALS[i]}</span>`).join('')}
            </div>` : '<div style="flex:2;min-width:200px;background:var(--surface-2);padding:7px 10px;border-radius:var(--radius-sm);font-size:0.72rem;color:var(--text-muted)">✅ ไม่พบสัญญาณเตือน</div>'}
        </div>

        <div style="display:flex;justify-content:space-between;align-items:center;margin-top:8px">
          <div style="font-size:0.72rem;color:var(--text-muted)">💡 แนะนำ: ${r.action}</div>
          ${c.riskKey !== 'low' ? `<button class="btn btn-xs btn-primary retain-btn" data-id="${c.id}">📱 ส่ง Retention</button>` : ''}
        </div>
      </div>`
  }

  function sc(l, v, c) {
    return `<div class="card" style="padding:14px 16px"><div style="font-size:0.72rem;color:var(--text-muted)">${l}</div><div class="kpi-num" style="font-size:1.3rem;font-weight:900;color:${c};margin-top:2px">${v}</div></div>`
  }

  render()
}
