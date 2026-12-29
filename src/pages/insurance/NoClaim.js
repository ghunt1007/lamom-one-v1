/**
 * ส่วนลดประวัติดี
 * Route: /insurance/ncb
 * (v1.0.3289) อ่านกรมธรรม์จริงชุดเดียวกับหน้าประกัน และใช้เกณฑ์ คปภ. ปัจจุบัน (เดิมต้องพิมพ์กรมธรรม์ซ้ำ และตารางเป็นเกณฑ์เก่า)
 */
import { formatDate, formatCurrency, todayBangkok } from '../../utils/format.js'
import { openModal, confirmDialog } from '../../utils/modal.js'
import { showToast } from '../../core/store.js'
import { listLive, updateDocData } from '../../core/db.js'
import { navigate } from '../../core/router.js'
import { listInsurance, updateInsurance } from '../../utils/insuranceLoad.js'
import { daysToExpiry } from '../../utils/insuranceRenewal.js'
import { LEVELS, pctOf, nextLevel, nextPremium, fromOld } from '../../utils/goodDriver.js'
import { sendToCustomer } from '../../utils/customerSend.js'
import { loadContactPrefs } from '../../utils/marketingOptOut.js'
import { escHtml } from '../../utils/escape.js'
import { kpi } from '../../utils/kpiCard.js'
import { callLink } from '../../utils/callLink.js'
import { stripTitle } from '../../../workers/greetName.js'

export default async function NoClaimPage(container) {
  const myGen = container.__routerGen, today = todayBangkok()
  let rows = [], show = 'soon'
  const left = p => daysToExpiry(p.expiryDate, today)

  async function load() {
    const [ins, old] = await Promise.all([listInsurance().catch(() => []), listLive('ncb_policies', [], 'renewDate', 'asc', 2000).catch(() => [])])
    const sq = x => String(x || '').replace(/[\s-]/g, '').toLowerCase(), have = new Set(ins.map(p => sq(p.plate)).filter(Boolean))
    rows = [...ins.filter(p => p.type !== 'compulsory' && p.status !== 'cancelled'), ...old.map(fromOld).filter(p => !have.has(sq(p.plate)))].filter(p => p.expiryDate).sort((a, b) => a.expiryDate.localeCompare(b.expiryDate))
    if (container.__routerGen === myGen) render()
  }

  function render() {
    const soon = rows.filter(p => left(p) >= 0 && left(p) <= 90), list = show === 'soon' ? soon : rows
    container.innerHTML = `
      <div class="page-content animate-slide fx-page">
        <section class="fx-hero fx-compact"><div class="page-header">
          <div><div class="page-title">🏅 ส่วนลดประวัติดี</div><div class="page-subtitle">รู้ก่อนต่ออายุว่าลูกค้าจะได้ส่วนลดเท่าไหร่</div></div>
          <div class="page-actions"><button class="btn btn-primary" id="gd-ins">📄 กรมธรรม์ทั้งหมด</button></div>
        </div></section>
        <div class="kpi-grid" style="grid-template-columns:repeat(auto-fit,minmax(130px,1fr));margin-bottom:14px">
          ${kpi('หมดอายุใน 90 วัน', soon.length + ' ราย', soon.length ? 'warning' : 'success')}${kpi('ยังไม่ใส่ระดับ', rows.filter(p => !p.driveLevel).length + ' ราย', 'primary')}${kpi('ได้ส่วนลด 40%', rows.filter(p => Number(p.driveLevel) === 5).length + ' ราย', 'success')}
        </div>
        <div class="card" style="padding:14px;margin-bottom:14px">
          <b style="font-size:0.88rem">ส่วนลดตามระดับการขับขี่ รถส่วนบุคคล</b>
          <div style="display:flex;gap:6px;margin:10px 0">${LEVELS.map(l => `<div style="flex:1;text-align:center;background:var(--surface-2);border-radius:var(--radius-sm);padding:8px 2px"><div style="font-size:0.72rem;color:var(--text-muted)">ระดับ ${l.level}</div><b>${l.pct ? l.pct + '%' : 'ไม่ลด'}</b></div>`).join('')}</div>
          <div style="font-size:0.8rem;color:var(--text-muted)">เริ่มที่ระดับ 1 ครบ 12 เดือนไม่มีเคลมที่เป็นฝ่ายผิด ขึ้นทีละระดับ ถ้าประมาทจนเกิดเหตุ กลับไประดับ 1 หลายผู้ขับขี่ใช้ระดับของคนที่เสี่ยงสุด เบี้ยจริงให้ยึดตามบริษัทประกัน</div>
        </div>
        <div style="display:flex;gap:6px;margin-bottom:12px">${[['soon', 'ใกล้หมดอายุ'], ['all', 'ทั้งหมด']].map(([k, l]) => `<button class="btn btn-sm ${show === k ? 'btn-primary' : 'btn-secondary'} gd-tab" data-k="${k}" aria-pressed="${show === k}">${l}</button>`).join('')}</div>
        <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(min(320px,100%),1fr));gap:10px">
          ${list.map((p, i) => {
            const d = left(p), n = nextPremium(p), now = pctOf(p.driveLevel)
            return `<div class="card" style="padding:14px"><div style="display:flex;gap:10px"><b style="flex:1;min-width:0;overflow-wrap:anywhere">${escHtml(p.customerName || '-')}</b>${now == null ? '' : `<span class="badge badge-${now ? 'success' : 'secondary'}" style="flex:none">ระดับ ${p.driveLevel}</span>`}</div>
              <div style="font-size:0.8rem;color:var(--text-muted);margin:4px 0;overflow-wrap:anywhere">${[escHtml(p.vehicleModel), escHtml(p.plate), escHtml(p.insurer), p.phone && callLink(p.phone)].filter(Boolean).join(' · ')}</div>
              <div style="font-size:0.82rem;color:var(--${d >= 0 && d <= 30 ? 'danger' : 'text-muted'})">หมดอายุ ${formatDate(p.expiryDate)} ${d < 0 ? 'หมดแล้ว' : `อีก ${d} วัน`}</div>
              <div style="font-size:0.88rem;margin-top:6px">${now == null ? 'ยังไม่ใส่ระดับ จึงยังบอกส่วนลดปีหน้าไม่ได้' : `ปีหน้า <b>ระดับ ${nextLevel(p)} ลด ${pctOf(nextLevel(p))}%</b>${n ? ` เบี้ยราว ${formatCurrency(n)}` : ''}${p.atFault ? ' <span style="color:var(--danger)">มีเคลมฝ่ายผิด</span>' : ''}`}</div>
              <div style="display:flex;gap:6px;margin-top:10px"><button class="btn btn-sm btn-${now == null ? 'primary' : 'secondary'}" data-set="${i}">ใส่ระดับ</button>${now != null && d >= 0 && d <= 90 && p.phone ? `<button class="btn btn-sm btn-primary" data-tell="${i}">แจ้งลูกค้า</button>` : ''}</div></div>`
          }).join('') || `<div class="empty-state" style="grid-column:1/-1"><div class="empty-icon">🏅</div><div class="empty-title">${show === 'soon' ? 'ไม่มีกรมธรรม์ที่หมดอายุใน 90 วัน' : 'ยังไม่มีกรมธรรม์'}</div></div>`}
        </div>
      </div>`
    container.querySelector('#gd-ins').addEventListener('click', () => navigate('/insurance'))
    container.querySelectorAll('.gd-tab').forEach(b => b.addEventListener('click', () => { show = b.dataset.k; render() }))
    container.querySelectorAll('[data-set]').forEach(b => b.addEventListener('click', () => setLevel(list[b.dataset.set])))
    container.querySelectorAll('[data-tell]').forEach(b => b.addEventListener('click', () => tell(list[b.dataset.tell])))
  }

  function setLevel(p) {
    openModal({
      title: '🏅 ระดับการขับขี่', size: 'sm', confirmText: '💾 บันทึก',
      body: `<div style="display:grid;gap:12px"><b>${escHtml(p.customerName)}</b>
        <div class="input-group" style="margin:0"><label class="input-label">ระดับในกรมธรรม์ปีนี้</label><select class="input" id="gd-lv">${LEVELS.map(l => `<option value="${l.level}" ${Number(p.driveLevel) === l.level ? 'selected' : ''}>ระดับ ${l.level} ${l.pct ? `ลด ${l.pct}%` : 'ไม่มีส่วนลด'}</option>`).join('')}</select></div>
        <label style="display:flex;gap:8px;align-items:center;min-height:44px"><input type="checkbox" id="gd-fault" ${p.atFault ? 'checked' : ''}> ปีนี้มีเคลมที่ลูกค้าเป็นฝ่ายผิด</label></div>`,
      async onConfirm() {
        const patch = { driveLevel: Number(document.getElementById('gd-lv').value), atFault: document.getElementById('gd-fault').checked }
        try { p._col === 'ncb_policies' ? await updateDocData('ncb_policies', p.id, patch) : await updateInsurance(p, patch) } catch { showToast('บันทึกไม่สำเร็จ', 'error'); return false }
        showToast('✅ บันทึกแล้ว', 'success'); await load()
      },
    })
  }
  async function tell(p) {
    const lv = nextLevel(p), msg = `LAMOM แจ้งคุณ${stripTitle(p.customerName)}: ประกันรถ ${p.plate || p.vehicleModel || ''} หมดอายุ ${formatDate(p.expiryDate)}${pctOf(lv) ? ` ปีหน้าคาดว่าได้ส่วนลดประวัติดี ${pctOf(lv)}% (ยืนยันกับบริษัทประกันอีกครั้ง)` : ''} ต้องการให้เช็กเบี้ยต่ออายุให้ไหม`
    if (!await confirmDialog({ title: 'ส่งข้อความถึงลูกค้า', message: escHtml(msg), confirmText: 'ส่ง' })) return
    try { const ch = await sendToCustomer(p.phone, msg, await loadContactPrefs()); showToast(`📱 ส่งทาง ${ch} แล้ว`, 'success') } catch { showToast('ส่งไม่สำเร็จ', 'error') }
  }

  await load()
}
