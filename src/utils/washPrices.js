// (v1.0.3270) ราคาล้างรถของร้าน — service_settings/wash { prices: { basic: 200 } } · ยังไม่ตั้ง = ไม่มีราคา ไม่เดาให้
import { readDoc, setDocData } from '../core/db.js'
import { showToast } from '../core/store.js'
import { openModal } from './modal.js'
import { escHtml } from './escape.js'

// ราคาไม่ฝังในโค้ดแล้ว ตั้งที่ปุ่ม ⚙ ราคาบริการ (v1.0.3270)
export const WASH_SERVICES = {
  basic:   { label: 'ล้างธรรมดา', mins: 30, icon: '🚿' },
  premium: { label: 'ล้าง + แว็กซ์', mins: 60, icon: '✨' },
  detail:  { label: 'Detailing เต็มระบบ', mins: 240, icon: '💎' },
  coating: { label: 'เคลือบเซรามิก', mins: 480, icon: '🛡' },
  interior:{ label: 'ซักเบาะ/ภายใน', mins: 180, icon: '🪑' },
}

export const normPrices = d => Object.fromEntries(Object.entries(d?.prices || {}).map(([k, v]) => [k, Number(v)]).filter(([, v]) => v > 0))
/** ราคาของคิวหนึ่งคัน: ราคาที่บันทึกตอนรับงานก่อน แล้วค่อยใช้ราคาที่ตั้งไว้ (คิวเก่าที่ไม่ได้เก็บราคา) */
export const washPrice = (q = {}, prices = {}) => q.isFree ? 0 : Number(q.price) > 0 ? Number(q.price) : prices[q.service] ?? null
export const loadWashPrices = () => readDoc('service_settings', 'wash').then(normPrices).catch(() => ({}))

export function askWashPrices(services, cur, onSaved) {
  const { el, close } = openModal({
    title: '⚙ ราคาบริการล้างรถ', size: 'sm',
    body: `<div style="display:grid;gap:10px">${Object.entries(services).map(([k, s]) => `<div class="input-group"><label class="input-label" for="wp-${k}">${s.icon} ${escHtml(s.label)} (บาท)</label><input class="input" id="wp-${k}" data-k="${k}" type="number" min="0" inputmode="decimal" value="${cur[k] || ''}"></div>`).join('')}</div>`,
    footer: '<button class="btn btn-secondary" id="wp-c">ยกเลิก</button><button class="btn btn-primary" id="wp-s">💾 บันทึก</button>',
  })
  el.querySelector('#wp-c').addEventListener('click', close)
  el.querySelector('#wp-s').addEventListener('click', async () => {
    const prices = Object.fromEntries([...el.querySelectorAll('[data-k]')].map(i => [i.dataset.k, Number(i.value) || 0]))
    try { await setDocData('service_settings', 'wash', { prices }) } catch { showToast('บันทึกไม่สำเร็จ', 'error'); return }
    close(); showToast('✅ ตั้งราคาแล้ว', 'success'); onSaved?.(normPrices({ prices }))
  })
}
