// (v1.0.3267) ค่าแรงช่างต่อชั่วโมงของศูนย์ — ตั้งครั้งเดียวที่ service_settings/labor ใช้ทั้งใบประเมินและใบเคลม
// ยังไม่ได้ตั้ง = null (เดิมฝัง 500 บาทไว้ในโค้ดทั้งสองหน้า โดยไม่มีใครตั้ง)
import { readDoc, setDocData } from '../core/db.js'
import { showToast } from '../core/store.js'
import { openModal } from './modal.js'

const valid = v => (Number(v) > 0 ? Number(v) : null)
export const loadLaborRate = () => readDoc('service_settings', 'labor').then(d => valid(d?.rate)).catch(() => null)

export function askLaborRate(current, onSaved) {
  const { el, close } = openModal({
    title: '⚙ ค่าแรงช่างต่อชั่วโมง', size: 'sm',
    body: `<div class="input-group"><label class="input-label" for="lr-v">บาท/ชั่วโมง (ก่อน VAT)</label><input class="input" id="lr-v" type="number" min="1" inputmode="decimal" value="${valid(current) || ''}">
      <div style="font-size:0.75rem;color:var(--text-muted);margin-top:6px">ใช้กับใบประเมินราคาซ่อมและมูลค่าใบเคลมทุกใบ · ใบประเมินที่ออกไปแล้วไม่เปลี่ยน</div></div>`,
    footer: '<button class="btn btn-secondary" id="lr-c">ยกเลิก</button><button class="btn btn-primary" id="lr-s">💾 บันทึก</button>',
  })
  el.querySelector('#lr-c').addEventListener('click', close)
  el.querySelector('#lr-s').addEventListener('click', async () => {
    const rate = valid(el.querySelector('#lr-v').value)
    if (!rate) { showToast('❗ ใส่ค่าแรงต่อชั่วโมง', 'error'); return }
    try { await setDocData('service_settings', 'labor', { rate }) } catch { showToast('บันทึกไม่สำเร็จ', 'error'); return }
    close(); showToast('✅ ตั้งค่าแรงแล้ว', 'success'); onSaved?.(rate)
  })
}
