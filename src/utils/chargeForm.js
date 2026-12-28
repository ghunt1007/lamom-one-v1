// (v1.0.3268) ฟอร์มบันทึกการชาร์จ + ตั้งค่าไฟ — ใช้ร่วมกันหน้าจุดชาร์จและหน้าค่าชาร์จ
import { readDoc, setDocData, createDoc } from '../core/db.js'
import { myEffectiveCompanyId } from '../core/companyScope.js'
import { showToast } from '../core/store.js'
import { openModal } from './modal.js'
import { escHtml } from './escape.js'
import { formatCurrency, todayBangkok, nowBangkokTime } from './format.js'
import { USE_TYPES, touOf, normTariff } from './chargeFlow.js'

export const loadTariff = () => readDoc('service_settings', 'charging').then(normTariff).catch(() => null)
const n = v => Number(v) || 0

export function askTariff(cur, onSaved) {
  const { el, close } = openModal({
    title: '⚙ ค่าไฟที่ร้านจ่าย (บาท/หน่วย)', size: 'sm',
    body: `<div class="est-2"><div class="input-group"><label class="input-label" for="ct-p">On-Peak</label><input class="input" id="ct-p" type="number" min="0" step="0.0001" inputmode="decimal" value="${cur?.peak || ''}"></div>
      <div class="input-group"><label class="input-label" for="ct-o">Off-Peak</label><input class="input" id="ct-o" type="number" min="0" step="0.0001" inputmode="decimal" value="${cur?.offpeak || ''}"></div></div>
      <div style="font-size:0.75rem;color:var(--text-muted);margin-top:8px;line-height:1.6">ดูจากบิลค่าไฟของร้าน · มิเตอร์ธรรมดาใส่ช่องเดียวได้ · On-Peak คือจันทร์–ศุกร์ 09:00–22:00</div>`,
    footer: '<button class="btn btn-secondary" id="ct-c">ยกเลิก</button><button class="btn btn-primary" id="ct-s">💾 บันทึก</button>',
  })
  el.querySelector('#ct-c').addEventListener('click', close)
  el.querySelector('#ct-s').addEventListener('click', async () => {
    const t = normTariff({ peak: el.querySelector('#ct-p').value, offpeak: el.querySelector('#ct-o').value })
    if (!t) { showToast('❗ ใส่ค่าไฟอย่างน้อยหนึ่งช่อง', 'error'); return }
    try { await setDocData('service_settings', 'charging', t) } catch { showToast('บันทึกไม่สำเร็จ', 'error'); return }
    close(); showToast('✅ ตั้งค่าไฟแล้ว', 'success'); onSaved?.(t)
  })
}

/** charger = หัวที่กำลังหยุดชาร์จ (เติมรถ/เวลาให้) · ไม่ส่ง = บันทึกย้อนหลัง · onSaved() หลังบันทึกสำเร็จ */
export function openChargeForm({ stations = [], tariff = null, charger = null, onSaved } = {}) {
  const st0 = charger?.startTime ? new Date(Date.parse(charger.startTime) + 7 * 36e5).toISOString() : ''
  const mins0 = charger?.startTime ? Math.max(1, Math.round((Date.now() - Date.parse(charger.startTime)) / 6e4)) : ''
  const { el, close } = openModal({
    title: charger ? `⏹ หยุดชาร์จ ${escHtml(charger.name)}` : '⚡ บันทึกการชาร์จ', size: 'md',
    body: `<div style="display:flex;flex-direction:column;gap:12px">
      <div class="est-2">
        <div class="input-group"><label class="input-label" for="cf-st">หัวชาร์จ</label><select class="input" id="cf-st" ${charger ? 'disabled' : ''}>${stations.map(s => `<option value="${escHtml(s.id)}" ${s.id === charger?.id ? 'selected' : ''}>${escHtml(s.name)}</option>`).join('')}</select></div>
        <div class="input-group"><label class="input-label" for="cf-car">รถ / ทะเบียน *</label><input class="input" id="cf-car" value="${escHtml(charger?.vehicle || '')}"></div>
      </div>
      <div class="est-2">
        <div class="input-group"><label class="input-label" for="cf-kwh">ไฟที่ชาร์จ (kWh) *</label><input class="input" id="cf-kwh" type="number" min="0" step="0.1" inputmode="decimal" placeholder="ดูจากหน้าจอหัวชาร์จ"></div>
        <div class="input-group"><label class="input-label" for="cf-min">เวลาชาร์จ (นาที)</label><input class="input" id="cf-min" type="number" min="0" inputmode="numeric" value="${mins0}"></div>
      </div>
      <div class="input-group"><label class="input-label" for="cf-use">ชาร์จให้ใคร</label><select class="input" id="cf-use">${Object.entries(USE_TYPES).map(([k, v]) => `<option value="${k}" ${k === charger?.useType ? 'selected' : ''}>${v}</option>`).join('')}</select></div>
      <div class="input-group" id="cf-rev-g"><label class="input-label" for="cf-rev">เก็บเงินลูกค้า (บาท)</label><input class="input" id="cf-rev" type="number" min="0" step="0.01" inputmode="decimal"><div id="cf-rev-h" style="font-size:0.75rem;color:var(--text-muted);margin-top:4px"></div></div>
      <div class="est-2">
        <div class="input-group"><label class="input-label" for="cf-d">วันที่เริ่ม</label><input class="input" id="cf-d" type="date" value="${st0 ? st0.slice(0, 10) : todayBangkok()}"></div>
        <div class="input-group"><label class="input-label" for="cf-t">เวลาเริ่ม</label><input class="input" id="cf-t" type="time" value="${st0 ? st0.slice(11, 16) : String(nowBangkokTime()).slice(0, 5)}"></div>
      </div>
      <div class="input-group"><label class="input-label" for="cf-tou">ช่วงค่าไฟ</label><select class="input" id="cf-tou"><option value="peak">On-Peak</option><option value="offpeak">Off-Peak (กลางคืน เสาร์อาทิตย์ วันหยุดราชการ)</option></select></div>
      <div id="cf-cost" style="font-size:0.85rem;color:var(--text-muted)"></div>
    </div>`,
    footer: '<button class="btn btn-secondary" id="cf-c">ยกเลิก</button><button class="btn btn-primary" id="cf-s">💾 บันทึก</button>',
  })
  const $ = i => el.querySelector('#cf-' + i)
  let revTyped = false
  const station = () => stations.find(s => s.id === $('st').value) || charger || {}
  const upd = () => {
    const kwh = n($('kwh').value), pub = $('use').value === 'public', rate = n(station().rate)
    $('rev-g').style.display = pub ? '' : 'none'
    if (!revTyped) $('rev').value = rate && kwh ? Math.round(kwh * rate * 100) / 100 : ''
    $('rev-h').textContent = rate ? `หัวนี้คิด ${rate} บาท/หน่วย` : 'หัวนี้ยังไม่ได้ตั้งราคาขาย ใส่ยอดที่เก็บจริง'
    $('cost').textContent = tariff ? `ค่าไฟที่ร้านจ่ายประมาณ ${formatCurrency(kwh * tariff[$('tou').value])}` : 'ยังไม่ได้ตั้งค่าไฟของร้าน จึงยังไม่คิดต้นทุน'
  }
  const autoTou = () => { $('tou').value = touOf($('d').value, $('t').value) || 'peak'; upd() }
  $('rev').addEventListener('input', () => { revTyped = true })
  ;['kwh', 'use', 'st', 'tou'].forEach(i => $(i).addEventListener('input', upd))
  ;['d', 't'].forEach(i => $(i).addEventListener('input', autoTou))
  autoTou()
  $('c').addEventListener('click', close)
  $('s').addEventListener('click', async () => {
    const kwh = n($('kwh').value), vehicle = $('car').value.trim(), useType = $('use').value, s = station(), touPeriod = $('tou').value
    if (!vehicle) { showToast('❗ ใส่รถหรือทะเบียน', 'error'); return }
    if (!(kwh > 0)) { showToast('❗ ใส่จำนวนไฟที่ชาร์จ (kWh)', 'error'); return }
    if (useType === 'public' && $('rev').value === '') { showToast('❗ ใส่ยอดที่เก็บเงินลูกค้า (ไม่เก็บใส่ 0)', 'error'); return }
    $('s').disabled = true
    try {
      await createDoc('charging_sessions', {
        date: $('d').value || todayBangkok(), time: $('t').value, stationId: s.id || '', stationName: s.name || '', vehicle, kwh, durationMin: n($('min').value),
        touPeriod, useType, revenue: useType === 'public' ? n($('rev').value) : 0, costRate: tariff ? tariff[touPeriod] : 0, companyId: myEffectiveCompanyId(),
      })
    } catch { showToast('บันทึกไม่สำเร็จ', 'error'); $('s').disabled = false; return }
    close(); showToast('⚡ บันทึกการชาร์จแล้ว', 'success'); onSaved?.()
  })
}
