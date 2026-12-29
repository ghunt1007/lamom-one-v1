/**
 * แจ้งเตือนของฉัน — ปิดเรื่องที่ไม่อยากเห็นบนกระดิ่ง (มีผลเฉพาะบัญชีของตัวเอง ทุกเครื่อง)
 * Route: /settings/notifications
 */
import { showToast, getState } from '../../core/store.js'
import { listDocs, createDoc, updateDocData } from '../../core/db.js'
import { MUTE_GROUPS, setMuted } from '../../utils/notifScope.js'

export default async function NotificationSettingsPage(container) {
  const myGen = container.__routerGen, uid = getState('user')?.uid || ''
  let id = '', off = [], failed = false
  try { const r = (await listDocs('user_settings', [['uid', '==', uid]], 'updatedAt', 'desc', 1))[0]; id = r?.id || ''; off = (r?.mutedNotifs || []).filter(k => MUTE_GROUPS[k]) } catch { failed = true }
  if (container.__routerGen !== myGen) return
  let saving = Promise.resolve()
  const save = next => (saving = saving.catch(() => {}).then(async () => {
    const data = { uid, mutedNotifs: next }
    if (id) await updateDocData('user_settings', id, data); else id = await createDoc('user_settings', data)
    setMuted(uid, next)
  }))
  container.innerHTML = `
    <div class="page-content animate-slide fx-page">
      <section class="fx-hero fx-compact"><div class="page-header"><div><div class="page-title">🔔 แจ้งเตือนของฉัน</div><div class="page-subtitle">เลือกเรื่องที่อยากเห็นบนกระดิ่ง มีผลเฉพาะบัญชีของคุณ</div></div></div></section>
      ${failed ? '<div class="card" style="padding:14px;margin-bottom:12px;color:var(--danger)">โหลดค่าที่ตั้งไว้ไม่สำเร็จ ลองเปิดหน้าใหม่ก่อนแก้</div>' : ''}
      <div class="card" style="padding:6px 16px;max-width:640px">${Object.entries(MUTE_GROUPS).map(([k, [label]]) => `<label style="display:flex;align-items:center;gap:12px;padding:13px 0;border-bottom:1px solid var(--border);cursor:pointer"><span style="flex:1;min-width:0">${label}</span><input type="checkbox" class="ns-c" data-k="${k}" ${off.includes(k) ? '' : 'checked'} ${failed ? 'disabled' : ''} style="width:22px;height:22px;flex:none"></label>`).join('')}
        <div style="padding:13px 0;font-size:0.84rem;color:var(--text-muted)">เรื่องที่ขึ้นเสมอ: คำขอที่รอคุณอนุมัติ ประสานงาน งานที่มอบให้คุณ ประกาศ และคำเตือนของระบบ</div></div>
      <a class="card hub-link-card" href="/settings/daily-report" data-link style="display:block;padding:14px 16px;margin-top:12px;max-width:640px;color:inherit;text-decoration:none">💬 <b>ข้อความทาง LINE</b> ตอน 09:00 และ 18:00 ตั้งที่หน้ารายงานประจำวัน ›</a>
    </div>`
  container.querySelectorAll('.ns-c').forEach(c => c.addEventListener('change', async () => {
    const next = [...container.querySelectorAll('.ns-c')].filter(x => !x.checked).map(x => x.dataset.k)
    try { await save(next); showToast(c.checked ? '🔔 เปิดแล้ว' : '🔕 ปิดแล้ว', 'success') } catch { c.checked = !c.checked; showToast('บันทึกไม่สำเร็จ', 'error') }
  }))
}
