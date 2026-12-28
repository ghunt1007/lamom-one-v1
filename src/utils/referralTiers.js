// (v1.0.3278) ระดับรางวัลแนะนำเพื่อน ร้านตั้งเอง — service_settings/referral { tiers: [{ name, min, reward }] }
import { readDoc, setDocData } from '../core/db.js'
import { showToast } from '../core/store.js'
import { openModal } from './modal.js'
import { escHtml } from './escape.js'

/** เก็บเฉพาะแถวที่ครบ เรียงจากน้อยไปมาก */
export const normTiers = d => (Array.isArray(d?.tiers) ? d.tiers : [])
  .map(t => ({ name: String(t?.name || '').trim(), min: Number(t?.min), reward: Number(t?.reward) }))
  .filter(t => t.name && t.min >= 1 && Number.isInteger(t.min) && t.reward >= 0).sort((a, b) => a.min - b.min)
export const tierFor = (tiers, count) => tiers.filter(t => count >= t.min).pop() || null
/** แถวที่กรอกค้าง หรือจำนวนคนซ้ำ → ข้อความเตือน */
export function tiersError(rows) {
  const used = rows.filter(r => r.name || r.min !== '' || r.reward !== '')
  if (used.some(r => !r.name || !(Number(r.min) >= 1) || !Number.isInteger(Number(r.min)) || r.reward === '' || !(Number(r.reward) >= 0))) return 'กรอกชื่อ จำนวนคน และรางวัลให้ครบทุกแถวที่ใช้'
  return new Set(used.map(r => Number(r.min))).size < used.length ? 'จำนวนคนแต่ละระดับต้องไม่ซ้ำกัน' : ''
}
export const loadRefTiers = () => readDoc('service_settings', 'referral').then(normTiers).catch(() => [])

export function askRefTiers(tiers, onSaved) {
  const rows = [...tiers, ...Array.from({ length: Math.max(1, 4 - tiers.length) }, () => ({}))]
  const { el, close } = openModal({
    title: '⚙ ระดับรางวัลแนะนำเพื่อน', size: 'sm',
    body: `<div style="display:grid;grid-template-columns:1.3fr 1fr 1.2fr;gap:8px;font-size:0.78rem"><b>ชื่อระดับ</b><b>แนะนำครบ (คน)</b><b>รางวัล (บาท)</b>
      ${rows.map((t, i) => `<input class="input rt-n" aria-label="ชื่อระดับ ${i + 1}" value="${escHtml(t.name || '')}"><input class="input rt-m" aria-label="จำนวนคน ${i + 1}" type="number" min="1" value="${t.min ?? ''}"><input class="input rt-r" aria-label="รางวัล ${i + 1}" type="number" min="0" value="${t.reward ?? ''}">`).join('')}</div>
      <div style="font-size:0.75rem;color:var(--text-muted);margin-top:8px">เว้นว่างแถวที่ไม่ใช้ · เป็นตารางไว้บอกลูกค้า ยอดที่จ่ายจริงยังใส่ทีละรายการเหมือนเดิม</div>`,
    footer: '<button class="btn btn-secondary" id="rt-c">ยกเลิก</button><button class="btn btn-primary" id="rt-s">💾 บันทึก</button>',
  })
  const vals = c => [...el.querySelectorAll(c)].map(x => x.value.trim())
  el.querySelector('#rt-c').addEventListener('click', close)
  el.querySelector('#rt-s').addEventListener('click', async () => {
    const n = vals('.rt-n'), m = vals('.rt-m'), r = vals('.rt-r'), list = n.map((name, i) => ({ name, min: m[i], reward: r[i] })), bad = tiersError(list)
    if (bad) return showToast('❗ ' + bad, 'error')
    const out = normTiers({ tiers: list.filter(t => t.name) })
    try { await setDocData('service_settings', 'referral', { tiers: out }) } catch { return showToast('บันทึกไม่สำเร็จ', 'error') }
    close(); showToast('✅ ตั้งระดับรางวัลแล้ว', 'success'); onSaved?.(out)
  })
}
