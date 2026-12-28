/**
 * Multi-Currency Pricing — ราคาหลายสกุลเงิน
 * Route: /finance/multi-currency
 *
 * อัตราแลกเปลี่ยนเก็บใน Firestore (exchange_rates) และแก้ไขได้เองโดยทีมงาน/แอดมิน
 * — ไม่ใช่การดึงข้อมูล real-time จากภายนอก (แอปนี้ไม่มี integration กับ BOT หรือ FX API ใดๆ)
 */
import { formatCurrency, formatDateTime, toDate } from '../../utils/format.js'
import { showToast, getState } from '../../core/store.js'
import { listDocs, createDoc, updateDocData } from '../../core/db.js'
import { openModal } from '../../utils/modal.js'
import { escHtml as __escA } from '../../utils/escape.js'
import { renderKeepFocus } from '../../utils/keepFocus.js'

// สกุลเงินที่มีให้ — ไม่มีอัตราในโค้ดแล้ว ต้องตั้งเองจากอัตราธนาคาร (v1.0.3270)
const CURRENCIES = [
  { code:'USD', name:'ดอลลาร์สหรัฐ', flag:'🇺🇸', symbol:'$' },
  { code:'EUR', name:'ยูโร',          flag:'🇪🇺', symbol:'€' },
  { code:'CNY', name:'หยวนจีน',       flag:'🇨🇳', symbol:'¥' },
  { code:'JPY', name:'เยนญี่ปุ่น',    flag:'🇯🇵', symbol:'¥' },
  { code:'SGD', name:'ดอลลาร์สิงคโปร์',flag:'🇸🇬', symbol:'S$' },
  { code:'AUD', name:'ดอลลาร์ออสเตรเลีย',flag:'🇦🇺',symbol:'A$' },
  { code:'GBP', name:'ปอนด์สเตอร์ลิง',flag:'🇬🇧', symbol:'£' },
]
const THB_ROW = { code:'THB', name:'บาทไทย', flag:'🇹🇭', rate:1, symbol:'฿' }

// (v1.0.1311) เดิมเป็นรุ่น BYD/MG 5 รุ่นพร้อมราคาที่พิมพ์ไว้ในโค้ด — ตอนนี้ดึงจากหน้า "ราคารถ" (vehicle_models) จริง
let MODELS = []

export default async function MultiCurrencyPage(container) {
  let baseCur = 'THB'
  let selModel = null
  let customAmt = 0
  let currencies = [THB_ROW]
  let loaded = false

  async function loadRates() {
    let docs = []
    try { docs = await listDocs('exchange_rates', [], 'code', 'asc', 50) } catch (e) {}
    // อัตราที่ไม่มีชื่อคนแก้ = ค่าที่รุ่นก่อนใส่ให้เอง ไม่ใช่อัตราจริง จึงถือว่ายังไม่ได้ตั้ง (v1.0.3270)
    currencies = [THB_ROW, ...CURRENCIES.map(c => {
      const d = docs.find(x => x.code === c.code && !x.deleted)
      return { ...c, id: d?.id || '', rate: d?.updatedByName && Number(d.rate) > 0 ? Number(d.rate) : null, updatedByName: d?.updatedByName, updatedAt: d?.updatedAt }
    })]
    try {
      const vm = await listDocs('vehicle_models', [], 'basePrice', 'asc', 1000)
      MODELS = vm.filter(m => !m.deleted && (Number(m.promotionPrice) || Number(m.basePrice)) > 0)
        .map(m => ({ model: `${m.brand || ''} ${m.model || m.name || ''}`.trim(), baseTHB: Number(m.promotionPrice) || Number(m.basePrice) }))
    } catch (e) { MODELS = [] }
    if (!selModel && MODELS.length) { selModel = MODELS[0]; customAmt = selModel.baseTHB }
    loaded = true
  }

  function convert(amtTHB, toCur) {
    const c = currencies.find(x => x.code === toCur)
    if (!c?.rate) return null
    if (toCur === 'THB') return amtTHB
    return amtTHB * c.rate
  }

  function fmt(val, code) {
    const c = currencies.find(x => x.code === code)
    if (val == null || !c) return 'ยังไม่ได้ตั้งอัตรา'
    if (code === 'THB') return '฿'+val.toLocaleString('th-TH', {minimumFractionDigits:0, maximumFractionDigits:0})
    if (code === 'JPY') return c.symbol+Math.round(val).toLocaleString()
    return c.symbol+val.toLocaleString('en-US', {minimumFractionDigits:2,maximumFractionDigits:2})
  }

  // หา currency ที่ถูกแก้ไขล่าสุดโดยคน (ไม่นับค่าที่ seed อัตโนมัติซึ่งไม่มี updatedByName)
  function latestManualUpdate() {
    const edited = currencies.filter(c => c.code !== 'THB' && c.rate && c.updatedByName)
    if (!edited.length) return null
    // updatedAt คือ Firestore serverTimestamp() object — new Date() ตรงๆ ได้ Invalid Date เงียบๆ เทียบกันได้ false
    // เสมอ ทำให้ reduce เลือกตัวแรกในลิสต์ทุกครั้งแทนที่จะเป็นตัวที่แก้ไขล่าสุดจริง
    return edited.reduce((a, b) => (toDate(a.updatedAt) > toDate(b.updatedAt) ? a : b))
  }

  function render() {
    if (!loaded) {
      container.innerHTML = `<div class="page-content"><div class="card" style="padding:40px;text-align:center;color:var(--text-muted)">⏳ กำลังโหลดอัตราแลกเปลี่ยน...</div></div>`
      return
    }

    const amtTHB = customAmt || selModel?.baseTHB || 0
    const latest = latestManualUpdate()

    renderKeepFocus(container, `
      <div class="page-content animate-slide fx-page">
        <section class="fx-hero fx-compact">
        <div class="page-header">
          <div>
            <div class="page-title">💱 ราคารถหลายสกุลเงิน</div>
            <div class="page-subtitle">แปลงราคารถ${MODELS.length ? ` ${MODELS.length} รุ่น` : ''} เป็น ${currencies.length} สกุลเงิน · อัตราแลกเปลี่ยนตั้งค่าโดยทีมงาน (ไม่ใช่ real-time)</div>
          </div>
          <div class="page-actions">
            <button class="btn btn-primary" id="edit-rate-btn">✏️ แก้ไขอัตราแลกเปลี่ยน</button>
          </div>
        </div>
        </section>

        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,300px),1fr));gap:16px">
          <!-- Left: converter -->
          <div style="display:flex;flex-direction:column;gap:12px">
            <!-- Model selector -->
            <div class="card" style="padding:14px">
              <div style="font-size:0.76rem;font-weight:700;color:var(--text-muted);margin-bottom:10px">🚗 เลือกรุ่นรถ</div>
              <div style="display:flex;flex-direction:column;gap:6px">
                ${MODELS.length ? MODELS.map((m, i) => `
                  <div class="model-sel" data-i="${i}" style="padding:8px 12px;border-radius:var(--radius-sm);background:${selModel===m?'var(--primary)':'var(--surface-2)'};color:${selModel===m?'#fff':'var(--text)'};cursor:pointer;display:flex;justify-content:space-between;align-items:center;gap:8px;font-size:0.8rem;transition:all .15s">
                    <span style="font-weight:600;min-width:0;overflow-wrap:anywhere">${__escA(m.model)}</span>
                    <span style="white-space:nowrap">${formatCurrency(m.baseTHB)}</span>
                  </div>`).join('') : `<div style="font-size:0.76rem;color:var(--text-muted)">ยังไม่มีรุ่นในหน้าราคารถ — <a href="/dms/pricelist" onclick="navigate('/dms/pricelist');return false">เพิ่มรุ่น/ราคา →</a> หรือระบุราคาเองด้านล่าง</div>`}
              </div>
            </div>

            <!-- Custom amount -->
            <div class="card" style="padding:14px">
              <div style="font-size:0.76rem;font-weight:700;color:var(--text-muted);margin-bottom:8px">✏️ ระบุราคาเอง (บาท)</div>
              <input class="input" id="custom-amt" type="number" value="${__escA(amtTHB)}" style="width:100%;font-size:16px;font-weight:700">
            </div>

            <!-- Rate status -->
            <div class="card" style="padding:14px">
              <div style="font-size:0.76rem;font-weight:700;color:var(--text-muted);margin-bottom:10px">📊 สถานะอัตราแลกเปลี่ยน</div>
              <div style="font-size:0.74rem;color:var(--text-muted);margin-bottom:8px">
                ${latest
                  ? `อัปเดตล่าสุดโดย <b style="color:var(--text)">${__escA(latest.updatedByName)}</b> เมื่อ ${formatDateTime(latest.updatedAt)}`
                  : `ยังไม่ได้ตั้งอัตราแลกเปลี่ยน กดแก้ไขแล้วใส่อัตราของธนาคารวันนี้`}
              </div>
              <div style="display:flex;flex-direction:column;gap:4px">
                ${currencies.filter(c => c.code !== 'THB' && c.rate).slice(0, 3).map(c => `
                  <div style="display:flex;justify-content:space-between;font-size:0.76rem"><span>1 ${c.code}</span><span style="font-weight:700">฿${(1/c.rate).toFixed(2)}</span></div>
                `).join('')}
              </div>
            </div>
          </div>

          <!-- Right: converted prices -->
          <div style="display:flex;flex-direction:column;gap:10px">
            <div style="font-size:0.76rem;font-weight:700;color:var(--text-muted)">💱 ราคา ${__escA(selModel && customAmt === selModel.baseTHB ? selModel.model : 'ที่ระบุ')} (${formatCurrency(amtTHB)}) ในทุกสกุลเงิน</div>
            ${currencies.map(c => {
              const val = convert(amtTHB, c.code)
              return `
              <div class="card" style="padding:12px 14px;display:flex;align-items:center;gap:12px">
                <div style="font-size:1.6rem">${c.flag}</div>
                <div style="flex:1">
                  <div style="font-size:0.72rem;color:var(--text-muted)">${c.name} (${c.code})</div>
                  <div style="font-size:1.1rem;font-weight:900;color:${c.code==='THB'?'var(--primary)':'var(--text)'}">${fmt(val, c.code)}</div>
                </div>
                <div style="font-size:0.7rem;color:var(--text-muted)">${c.code === 'THB' ? '' : c.rate ? `1 ${c.code} = ฿${(1 / c.rate).toFixed(c.code === 'JPY' ? 4 : 2)}` : '-'}</div>
              </div>`
            }).join('')}

            <!-- All models comparison -->
            <div class="card" style="padding:14px;margin-top:4px">
              <div style="font-size:0.76rem;font-weight:700;color:var(--text-muted);margin-bottom:10px">📋 เปรียบราคาทุกรุ่น (USD)</div>
              ${MODELS.length ? '' : '<div style="font-size:0.76rem;color:var(--text-muted)">ยังไม่มีรุ่นในหน้าราคารถ</div>'}
              ${MODELS.map(m => `
                <div style="display:flex;justify-content:space-between;gap:8px;padding:5px 0;border-bottom:1px solid var(--border);font-size:0.76rem">
                  <span style="min-width:0;overflow-wrap:anywhere">${__escA(m.model)}</span>
                  <div style="text-align:right">
                    <div style="font-weight:700">${fmt(convert(m.baseTHB,'USD'),'USD')}</div>
                    <div style="font-size:0.64rem;color:var(--text-muted)">${formatCurrency(m.baseTHB)}</div>
                  </div>
                </div>`).join('')}
            </div>
          </div>
        </div>
      </div>`)

    container.querySelectorAll('.model-sel').forEach(el => el.addEventListener('click', () => {
      selModel = MODELS[+el.dataset.i] || selModel
      customAmt = selModel?.baseTHB || 0
      render()
    }))
    document.getElementById('custom-amt')?.addEventListener('input', e => {
      customAmt = parseInt(e.target.value) || 0
      render()
    })
    document.getElementById('edit-rate-btn')?.addEventListener('click', openEditRatesModal)
  }

  function openEditRatesModal() {
    const editable = currencies.filter(c => c.code !== 'THB')
    const body = `
      <div style="display:flex;flex-direction:column;gap:10px">
        <div style="font-size:0.76rem;color:var(--text-muted)">แก้ไขอัตราแลกเปลี่ยนด้วยตนเอง (1 หน่วยเงินต่างประเทศ = กี่บาท) — ระบบจะบันทึกชื่อผู้แก้ไขและเวลาไว้ทุกครั้ง</div>
        ${editable.map(c => `
          <div style="display:flex;align-items:center;gap:10px">
            <div style="width:76px;font-size:0.8rem;font-weight:700">${c.flag} ${c.code}</div>
            <input class="input rate-input" data-code="${c.code}" type="number" step="0.0001" min="0" inputmode="decimal" aria-label="1 ${c.code} เป็นกี่บาท" value="${c.rate ? +(1 / c.rate).toFixed(4) : ''}" style="flex:1">
          </div>
        `).join('')}
      </div>
    `
    openModal({
      title: '✏️ แก้ไขอัตราแลกเปลี่ยน',
      body,
      confirmText: '💾 บันทึก',
      onConfirm: async () => {
        const inputs = [...document.querySelectorAll('.rate-input')]
        const user = getState('user')
        const updatedByName = user?.displayName || user?.email || 'ผู้ใช้งาน'
        let changed = 0
        try {
          for (const inp of inputs) {
            const baht = parseFloat(inp.value)
            const cur = editable.find(c => c.code === inp.dataset.code)
            if (!(baht > 0) || !cur || (cur.rate && +(1 / cur.rate).toFixed(4) === baht)) continue
            const data = { code: cur.code, name: cur.name, flag: cur.flag, symbol: cur.symbol, rate: 1 / baht, updatedByName }
            await (cur.id ? updateDocData('exchange_rates', cur.id, data) : createDoc('exchange_rates', data))
            changed++
          }
        } catch (e) { showToast('บันทึกไม่สำเร็จ — บางรายการอาจบันทึกไปแล้ว', 'error'); await loadRates(); render(); return false }
        if (changed) {
          await loadRates()
          render()
          showToast(`💾 บันทึกอัตราแลกเปลี่ยน ${changed} สกุลเงิน โดย ${updatedByName}`, 'success')
        } else {
          showToast('ไม่มีการเปลี่ยนแปลงอัตรา', 'info')
        }
      }
    })
  }

  await loadRates()
  render()
}
