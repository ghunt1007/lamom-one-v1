// (v1.0.3298) โหลด/ตั้งเวลาทำงานของร้าน
import { readDoc, setDocData } from '../core/db.js'
import { showToast } from '../core/store.js'
import { openModal } from './modal.js'
import { SHIFTS, WORK_SHIFTS, checkHours, normHours } from './workHours.js'

export const loadHours = () => readDoc('service_settings', 'workhours').then(normHours).catch(() => normHours(null))

export async function askHours(onSaved) {
  const now = await loadHours()
  const row = k => `<div style="font-weight:600;font-size:0.85rem;margin:12px 0 4px">${SHIFTS[k].icon} ${k === 'day' ? 'เวลาทำงานปกติ (กะกลางวัน)' : `กะ${SHIFTS[k].label} (ถ้ามี)`}</div>
    <div style="display:flex;gap:8px;align-items:center"><input class="input" type="time" id="wh-${k}-a" aria-label="เวลาเข้า กะ${SHIFTS[k].label}" value="${now[k]?.start || ''}" style="flex:1;min-width:0"><span>ถึง</span><input class="input" type="time" id="wh-${k}-b" aria-label="เวลาออก กะ${SHIFTS[k].label}" value="${now[k]?.end || ''}" style="flex:1;min-width:0"></div>`
  const { el, close } = openModal({
    title: '⏰ เวลาทำงานของร้าน', size: 'sm',
    body: `${WORK_SHIFTS.map(row).join('')}
      <div class="input-group" style="margin-top:14px"><label class="input-label" for="wh-g">มาช้าได้กี่นาทีถึงจะนับว่าสาย</label><input class="input" id="wh-g" type="number" min="0" inputmode="numeric" value="${now.day ? now.grace : ''}" placeholder="0"></div>
      <div style="font-size:0.75rem;color:var(--text-muted)">ใช้กับหน้าลงเวลาและตารางกะ มีผลกับการลงเวลาครั้งต่อไป ของเดิมไม่เปลี่ยน</div>`,
    footer: '<button class="btn btn-secondary" id="wh-c">ยกเลิก</button><button class="btn btn-primary" id="wh-s">💾 บันทึก</button>',
  })
  const val = id => el.querySelector('#wh-' + id).value
  el.querySelector('#wh-c').addEventListener('click', close)
  el.querySelector('#wh-s').addEventListener('click', async () => {
    const { data, bad } = checkHours({ grace: val('g'), ...Object.fromEntries(WORK_SHIFTS.map(k => [k, { start: val(k + '-a'), end: val(k + '-b') }])) })
    if (bad) { showToast('❗ ' + bad, 'error'); return }
    try { await setDocData('service_settings', 'workhours', data) } catch { showToast('บันทึกไม่สำเร็จ', 'error'); return }
    close(); showToast('✅ ตั้งเวลาทำงานแล้ว', 'success'); onSaved?.(normHours(data))
  })
}
