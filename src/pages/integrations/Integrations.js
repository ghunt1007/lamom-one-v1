/**
 * เชื่อมต่อระบบอื่น · Route: /integrations
 * (v1.0.3312) เดิมนับจากรายการที่กดบันทึกคีย์ไว้เฉย ๆ (ไม่มีส่วนไหนนำคีย์ไปใช้) — ตอนนี้ถามสถานะจริงจากระบบเบื้องหลัง
 */
import { navigate } from '../../core/router.js'
import { readDoc } from '../../core/db.js'
import { isProgramOwner } from '../../core/hierarchy.js'
import { socialStatus } from '../../utils/socialApi.js'
import { readinessItems } from '../settings/readiness.js'

const LINKS = [
  { ids: ['line'], icon: '💬', title: 'LINE OA', path: '/marketing/channels', desc: 'แชตลูกค้า แจ้งเตือนทีม และรายงานประจำวัน' },
  { ids: ['meta'], icon: '📘', title: 'Facebook / Instagram', path: '/marketing/channels', desc: 'แชต โพสต์ ลีด และผลโฆษณา' },
  { ids: ['leadhook'], icon: '🧲', title: 'ลีดจาก TikTok / อีเมล', path: '/marketing/channels', desc: 'ลีดเข้าหน้าลูกค้าเอง ไม่ต้องคีย์ซ้ำ' },
  { ids: ['ai'], icon: '🤖', title: 'AI (Gemini)', path: '/marketing/channels', desc: 'LAMI ตอบคำถาม อ่านเอกสาร และช่วยเขียนข้อความ' },
  { ids: ['sheet'], icon: '📗', title: 'Google Sheet ใบจอง', path: '/crm/bookings', desc: 'ดึงใบจองจาก Sheet มาตรงกับแอป' },
  { ids: ['report_morning', 'report_evening'], icon: '📨', title: 'รายงานส่ง LINE', path: '/settings/daily-report', desc: 'สรุปเช้าและเย็นส่งให้ทีมเอง' },
  { ids: [], icon: '🔵', title: 'เว็บดีลเลอร์ DEEPAL', path: '/crm/deepal-portal', desc: 'คัดลอกข้อมูลใบจองไปคีย์ในเว็บดีลเลอร์ได้เร็วขึ้น' },
]
const CHIP = { ok: ['success', '✅ ใช้ได้'], todo: ['warning', '⚠️ ต้องตั้งค่า'], unknown: ['secondary', 'ตรวจไม่ได้ตอนนี้'] }

export default async function IntegrationsPage(container) {
  const gen = container.__routerGen
  const owner = isProgramOwner()
  let items = null
  const draw = () => {
    const stateOf = l => { const s = (items || []).filter(i => l.ids.includes(i.id)).map(i => i.state); return s.includes('todo') ? 'todo' : s.includes('unknown') ? 'unknown' : s.length ? 'ok' : '' }
    container.innerHTML = `
      <div class="page-content animate-slide fx-page">
        <section class="fx-hero fx-compact"><div class="page-header"><div>
          <div class="page-title">🔗 เชื่อมต่อระบบอื่น</div>
          <div class="page-subtitle">${owner ? 'สถานะจริงของแต่ละช่องทาง แตะเพื่อไปตั้งค่า' : 'แตะเพื่อเปิดหน้าใช้งาน'}</div>
        </div>${owner ? '<div class="page-actions"><button class="btn btn-secondary btn-sm hub-go" data-path="/settings/health">🩺 สถานะทั้งหมด</button></div>' : ''}</div></section>
        <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,260px),1fr));gap:14px">
          ${LINKS.map(l => { const c = CHIP[stateOf(l)]; return `<button type="button" class="card hub-go" data-path="${l.path}" style="padding:16px;cursor:pointer;text-align:left;font:inherit;color:inherit">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:6px"><span style="font-size:1.5rem">${l.icon}</span>${c ? `<span class="badge badge-${c[0]}">${c[1]}</span>` : owner && l.ids.length && !items ? '<span class="badge badge-secondary">กำลังตรวจ…</span>' : ''}</div>
            <div style="font-weight:700;margin-bottom:4px">${l.title}</div>
            <div style="font-size:.8rem;color:var(--text-muted)">${l.desc}</div></button>` }).join('')}
        </div>
      </div>`
    container.querySelectorAll('.hub-go').forEach(b => b.addEventListener('click', () => navigate(b.dataset.path)))
  }
  draw()
  if (!owner) return
  const [status, reports, sheet] = await Promise.all([
    socialStatus().catch(() => null),
    readDoc('system_integrations', 'report_status').catch(() => null),
    import('../../utils/dailyReport.js').then(m => m.getSheetStatus()).then(r => r?.modifiedTime ? { ok: true } : null).catch(e => e?.code === 'not_shared' ? { code: 'not_shared', shareWith: e.shareWith || '' } : null),
  ])
  if (container.__routerGen !== gen) return
  items = readinessItems({ status, reports, sheet })
  draw()
}
