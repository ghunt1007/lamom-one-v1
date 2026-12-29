import { NAV } from '../../data/navMenu.js'
import { formatDate } from '../../utils/format.js'

// (v1.0.3316) นับจากเมนูจริง เดิมเป็นตัวเลขที่พิมพ์ไว้
const MODULES = NAV.map(g => ({ icon: (g.icon || g.items[0]?.icon || '📦'), name: g.group, pages: g.items.length }))


const RECENT_CHANGELOG_COUNT = 8

export default function AboutPage(container) {
  const totalPages = MODULES.reduce((a, m) => a + m.pages, 0)
  const maxPages = Math.max(...MODULES.map(m => m.pages))


  // Changelog (250+ เวอร์ชันและยาวขึ้นเรื่อยๆ) แยกเป็นไฟล์ changelogData.js ต่างหากแล้ว โหลดแบบ
  // dynamic import() เฉพาะตอนเปิดหน้านี้จริง — เดิมฝังทั้งหมดตรงในไฟล์นี้ทำให้หน้า About หนักถึง 300+ KB
  // ทั้งที่คนส่วนใหญ่แค่อยากรู้เวอร์ชันปัจจุบัน แสดงแค่ 8 รายการล่าสุดก่อนโดย default พร้อมปุ่มดูทั้งหมด
  let changelog = null
  let showAllChangelog = false
  let archiveLoaded = false

  function renderChangelogSection() {
    if (!changelog) {
      return `<div style="text-align:center;padding:20px;color:var(--text-muted);font-size:0.78rem">⏳ กำลังโหลดประวัติเวอร์ชัน...</div>`
    }
    const list = showAllChangelog ? changelog : changelog.slice(0, RECENT_CHANGELOG_COUNT)
    return `
      <div style="display:flex;flex-direction:column;gap:10px">
        ${list.map(c => `
          <div style="border-left:2px solid var(--${c.label?'primary':'border'});padding-left:12px">
            <div style="display:flex;align-items:center;gap:8px;margin-bottom:4px">
              <span style="font-size:0.8rem;font-weight:700">v${c.ver}</span>
              <span style="font-size:0.68rem;color:var(--text-muted)">${formatDate(c.date)}</span>
              ${c.label ? `<span class="badge badge-primary" style="font-size:0.6rem">${c.label}</span>` : ''}
            </div>
            <ul style="margin:0;padding-left:16px;font-size:0.72rem;color:var(--text-muted);line-height:1.8">
              ${c.changes.map(ch => `<li>${ch}</li>`).join('')}
            </ul>
          </div>
        `).join('')}
      </div>
      ${!showAllChangelog && changelog.length > RECENT_CHANGELOG_COUNT ? `<button class="btn btn-secondary btn-sm" id="ab-showall" style="margin-top:12px;width:100%">🔽 แสดงประวัติทั้งหมด</button>` : ''}
    `
  }

  function render() {
    const latestVer = changelog?.[0]?.ver || '…'
    container.innerHTML = `
    <div class="page-content animate-slide">
      <div style="max-width:720px;margin:0 auto">

        <!-- Hero -->
        <div class="card" style="padding:28px;text-align:center;margin-bottom:14px;background:linear-gradient(135deg,var(--surface),var(--surface-2))">
          <div style="width:68px;height:68px;border-radius:18px;background:var(--primary);display:flex;align-items:center;justify-content:center;font-size:2.2rem;font-weight:900;color:white;margin:0 auto 12px;box-shadow:0 4px 16px var(--primary-dim)">L</div>
          <div style="font-size:1.5rem;font-weight:900;letter-spacing:-0.02em">LAMOM ONE</div>
          <div style="font-size:0.85rem;color:var(--text-muted);margin:4px 0 12px">ระบบปฏิบัติการธุรกิจยานยนต์ครบวงจร</div>
          <div style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap">
            <span class="badge badge-primary">รุ่น ${latestVer}</span>
            <span class="badge badge-success">${totalPages} หน้า</span>
            <span class="badge badge-accent">${MODULES.length} หมวด</span>
          </div>
        </div>

        <!-- Owner -->
        <div class="card" style="padding:16px;margin-bottom:14px;--tone:var(--warning)">
          <div style="font-size:0.72rem;font-weight:700;color:var(--text-muted);margin-bottom:6px;text-transform:uppercase;letter-spacing:0.06em">👑 เจ้าของระบบ (ตลอดไป)</div>
          <div style="font-weight:900;font-size:1.05rem">ทวีศักดิ์ สุขสมบัติเสถียร</div>
          <div style="font-size:0.74rem;color:var(--text-muted);margin-top:2px">Thaweesak Sooksombatisatian — LAMOM ONE เป็นทรัพย์สินทางปัญญาของเจ้าของแท้จริงตลอดไป</div>
        </div>

        <!-- Modules with bar chart -->
        <div class="card" style="padding:16px;margin-bottom:14px">
          <div style="font-size:0.78rem;font-weight:700;color:var(--text-muted);margin-bottom:12px">📦 หน้าในแต่ละหมวด</div>
          <div style="display:flex;flex-direction:column;gap:6px">
            ${MODULES.map(m => `
              <div style="display:flex;align-items:center;gap:8px">
                <div style="width:160px;font-size:0.75rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${m.icon} ${m.name}</div>
                <div style="flex:1;height:8px;background:var(--surface-2);border-radius:4px;overflow:hidden">
                  <div style="height:100%;width:${Math.round((m.pages/maxPages)*100)}%;background:var(--primary);border-radius:4px;transition:width 0.4s ease"></div>
                </div>
                <div style="width:28px;text-align:right;font-size:0.72rem;font-weight:700;color:var(--text-muted)">${m.pages}</div>
              </div>
            `).join('')}
          </div>
          <div style="margin-top:10px;font-size:0.72rem;color:var(--text-muted);text-align:right">รวม ${totalPages} หน้า</div>
        </div>

        <!-- Changelog -->
        <div class="card" style="padding:16px;margin-bottom:14px">
          <div style="font-size:0.78rem;font-weight:700;color:var(--text-muted);margin-bottom:12px">📋 ประวัติการอัปเดต</div>
          <div id="ab-changelog-body">${renderChangelogSection()}</div>
        </div>

        <!-- Footer -->
        <div style="text-align:center;font-size:0.7rem;color:var(--text-muted);padding:12px 0 24px">
          LAMOM ONE V1 © ${new Date().getFullYear() + 543} — พัฒนาด้วย ❤️ เพื่อธุรกิจยานยนต์ไทย
        </div>
      </div>
    </div>
  `
    document.getElementById('ab-showall')?.addEventListener('click', () => {
      showAllChangelog = true; render()
      // ประวัติเก่าอยู่อีกไฟล์ (changelogArchive.js) โหลดเมื่อกดดูทั้งหมดเท่านั้น
      if (!archiveLoaded) import('./changelogArchive.js').then(mod => { archiveLoaded = true; changelog = [...(changelog || []), ...mod.CHANGELOG_ARCHIVE]; render() }).catch(() => {})
    })
  }

  render()
  import('./changelogData.js').then(mod => { changelog = mod.CHANGELOG; render() }).catch(() => {})
}
