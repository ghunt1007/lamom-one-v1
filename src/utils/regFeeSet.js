// (v1.0.3275) โหลด/ตั้งค่าจดทะเบียนของร้าน (แยกจาก regFee.js เพราะตัวตอบ LINE ใช้ core/db.js ไม่ได้)
import { readDoc, setDocData } from '../core/db.js'
import { showToast } from '../core/store.js'
import { openModal } from './modal.js'
import { shopRegFee } from './regFee.js'

/** null = ยังไม่ได้ตั้ง หรืออ่านไม่ได้ */
export const loadRegFee = () => readDoc('service_settings', 'quote').then(shopRegFee).catch(() => null)

export async function askRegFee(onSaved) {
  const now = await loadRegFee()
  const { el, close } = openModal({
    title: '⚙ ค่าจดทะเบียนของร้าน', size: 'sm',
    body: `<div class="input-group"><label class="input-label" for="rf-v">บาทต่อคัน</label><input class="input" id="rf-v" type="number" min="0" inputmode="decimal" value="${now ?? ''}"></div>
      <div style="font-size:0.75rem;color:var(--text-muted);margin-top:6px">ใส่ให้เองในใบเสนอราคาใหม่ทุกใบ ทั้งในแอปและที่ออกจาก LINE · แก้ต่อใบได้ · ใส่ 0 ถ้าร้านไม่คิด · ใบเดิมไม่เปลี่ยน</div>`,
    footer: '<button class="btn btn-secondary" id="rf-c">ยกเลิก</button><button class="btn btn-primary" id="rf-s">💾 บันทึก</button>',
  })
  el.querySelector('#rf-c').addEventListener('click', close)
  el.querySelector('#rf-s').addEventListener('click', async () => {
    const fee = shopRegFee({ regFee: el.querySelector('#rf-v').value })
    if (fee == null) { showToast('❗ ใส่ค่าจดทะเบียน (0 ได้)', 'error'); return }
    try { await setDocData('service_settings', 'quote', { regFee: fee }) } catch { showToast('บันทึกไม่สำเร็จ', 'error'); return }
    close(); showToast('✅ ตั้งค่าจดทะเบียนแล้ว', 'success'); onSaved?.(fee)
  })
}
