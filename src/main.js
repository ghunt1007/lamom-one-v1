import { trapTab } from './utils/focusTrap.js'
import './styles/themes.css'
import './styles/base.css'
import './styles/layout.css'
import './styles/polish.css'
import './styles/futura.css'
import './styles/mobile.css'

import { initAuth, logout } from './core/auth.js'
import { captureShare, takeShared } from './utils/shareTarget.js'
import { initRouter, navigate, refreshPage } from './core/router.js'
import { getState, setState, on, showToast } from './core/store.js'
import { applyMode, applyUi, loadUi, clearOldTheme } from './utils/appearance.js'
import { seedDemoData } from './core/db.js'
import { loadMasterData } from './data/masterData.js'
import { loadWhiteLabel, postLoginRoute, roleHomeRoute } from './core/whiteLabel.js'
import { initSessionTimeout, destroySessionTimeout } from './utils/sessionTimeout.js'
import { Sidebar } from './components/layout/Sidebar.js'
import { Topbar } from './components/layout/Topbar.js'
import { BottomNav } from './components/layout/BottomNav.js'
import { ToastContainer } from './components/layout/Toast.js'
import { initAutoTableTools } from './utils/tableTools.js'
import { initHeaderActions } from './utils/headerActions.js'
import { initErrorMonitor } from './utils/errorMonitor.js'
import { initAutoI18n } from './i18n/autoTranslate.js'
import { initStaleChunkReload } from './utils/staleChunk.js'
import { initKpiQuiet } from './utils/kpiQuiet.js'
import { initEmptyActions } from './utils/emptyActions.js'
import { initAutoLabels } from './utils/autoLabels.js'
import { initViewTabs } from './utils/linkedViews.js'
import { getModuleForPath, hasModuleAccess } from './core/permissions.js'
import { initChipRows } from './utils/chipRows.js'
import { initScrollFade } from './utils/scrollFade.js'
import { initZeroSelect } from './utils/zeroSelect.js'
import { initDateInputs } from './utils/dateInputs.js'
import { initDateDisplay } from './utils/dateDisplay.js'
import { initIconTitles } from './utils/iconTitles.js'
import { initThaiTitles } from './utils/thaiTitle.js'
import { breadcrumbFor } from './utils/breadcrumb.js'
import { NAV } from './data/navMenu.js'
import { initFocusGuard } from './utils/keepFocus.js'
import { initMultiWindow } from './utils/multiWindow.js'
import { initDeviceMode } from './core/deviceMode.js'
// (v1.0.2146) มือถือ/คอม แยกหน้าตาอัตโนมัติ — ตั้งก่อน render แรก (ไม่กระพริบ)
initDeviceMode()
captureShare() // (v1.0.2170) แชร์ข้อความจากแอปอื่นเข้ามา → เก็บไว้เปิดฟอร์มลีดหลังล็อกอิน

initStaleChunkReload()

const app = document.getElementById('app')

initErrorMonitor()

// Toast ต้อง mount ครั้งเดียวที่ระดับ app ไม่ใช่ใน bootstrapShell —
// (1) หน้า login ต้องเห็น toast error จาก auth ด้วย (เดิม showToast ก่อน login ล่องหน)
// (2) bootstrapShell ถูกเรียกซ้ำเมื่อ login ใหม่หลัง logout → container ซ้อน → toast เด้งซ้ำ
ToastContainer(document.body)

// (v1.0.962) ธีมเดียว: ล้างค่าธีมเก่า (33 ธีม/รูปพื้นหลัง) ที่เคยเก็บไว้ในเครื่อง
clearOldTheme()

// Apply saved light/dark mode immediately (v1.0.532) — เหมือนธีม ต้องตั้งก่อน render แรกเพื่อกันการกระพริบ
// (v1.0.887) 'auto' = ตามเครื่อง · พร้อมขนาดตัวอักษร/มุม/ระยะห่างที่ตั้งไว้ในหน้าต่าง "ปรับหน้าตา"
applyMode(localStorage.getItem('lamom_mode') || 'dark')
applyUi(loadUi())

// Loading screen
app.innerHTML = `
  <div class="loading-overlay" id="initial-loader">
    <div style="text-align:center;display:flex;flex-direction:column;align-items:center;gap:16px">
      <div style="width:52px;height:52px;border-radius:14px;background:var(--primary);
                  display:flex;align-items:center;justify-content:center;font-size:1.6rem;
                  font-weight:900;color:#fff;box-shadow:0 0 24px var(--primary-glow);
                  animation:pulse 1.5s infinite">L</div>
      <div style="font-size:1.1rem;font-weight:700;background:linear-gradient(135deg,var(--primary),var(--accent));
                  -webkit-background-clip:text;-webkit-text-fill-color:transparent">LAMOM ONE</div>
      <div class="spinner spinner-lg"></div>
      <div style="font-size:0.825rem;color:var(--text-muted)">กำลังเชื่อมต่อ...</div>
    </div>
  </div>
`

// Init auth then bootstrap
initAuth(() => {
  const user = getState('user')
  const loader = document.getElementById('initial-loader')
  if (loader) loader.remove()

  if (!user) {
    initRouter(app)
    return
  }

  bootstrapShell()
})

// แท็บสลับมุมมองโชว์เฉพาะหน้าที่ผู้ใช้คนนี้มีสิทธิ์เปิด (กติกาเดียวกับแถบเมนูซ้าย)
function canOpenPath(path) {
  const u = getState('user') || {}
  return hasModuleAccess(u.role, getModuleForPath(path)?.key, u.extraGrants)
}

// (v1.0.1660) ลิงก์จาก LINE "…/?lami=คำถาม" → หลังล็อกอินเปิด LAMI แล้วถามให้เลย (เก็บไว้ก่อน เผื่อต้องผ่านหน้าล็อกอิน)
try {
  const lq = new URLSearchParams(window.location.search).get('lami')
  if (lq) { sessionStorage.setItem('lami_pending', lq.slice(0, 200)); const u = new URL(window.location.href); u.searchParams.delete('lami'); window.history.replaceState({}, '', u.pathname + u.search + u.hash) }
} catch { /* ไม่มี sessionStorage ก็แค่ไม่ถามอัตโนมัติ */ }
function askPendingLami() {
  let q = ''
  try { q = sessionStorage.getItem('lami_pending') || ''; sessionStorage.removeItem('lami_pending') } catch { q = '' }
  if (q) setTimeout(() => import('./utils/lamiPanel.js').then(mod => { mod.closeLamiPanel(); mod.openLamiPanel({ navigate })?.ask(q) }).catch(() => {}), 600)
}

async function bootstrapShell() {
  // (v1.0.1005) ฐานข้อมูลรุ่นรถ (~245 KB) โหลดแบบ dynamic import หลังล็อกอิน — หน้า Login ไม่ต้องดาวน์โหลดก่อน
  // seed demo data (lazy chunk) + โหลด vehicle catalog overrides + master data ให้เสร็จก่อน initRouter — กัน race หน้าแรกอ่านข้อมูลว่าง
  const [, , , brand] = await Promise.all([seedDemoData(), import('./data/vehicleDatabase.js').then(m => m.loadVehicleOverrides()), loadMasterData(), loadWhiteLabel(),
    // (v1.0.1725) กำหนดเวลาแต่ละขั้นที่เจ้าของตั้งไว้ (ศูนย์บัญชาการ/เตรียมส่งมอบ) — พลาดได้ ใช้ค่าเริ่มต้น
    import('./utils/commandSla.js').then(m => m.loadCommandSla()).catch(() => {})])
  // (v1.0.1323) ข้อมูลบริษัทจริงสำหรับหัวเอกสารที่พิมพ์ (ไม่บล็อกการเปิดแอป)
  import('./utils/print.js').then(m => m.prefetchOrgInfo()).catch(() => {})
  const landing = postLoginRoute(brand, window.location.pathname) || roleHomeRoute(getState('user')?.role, window.location.pathname, canOpenPath, { mobile: document.documentElement.dataset.device === 'mobile' })
  if (landing) window.history.replaceState({}, '', landing)
  app.innerHTML = ''
  app.className = 'app-layout'

  const sidebarMount = document.createElement('div')
  app.appendChild(sidebarMount)
  Sidebar(sidebarMount)

  const topbarMount = document.createElement('div')
  app.appendChild(topbarMount)
  Topbar(topbarMount)

  const main = document.createElement('main')
  const collapsed = getState('sidebarCollapsed')
  main.className = `main-wrap ${collapsed ? 'sidebar-collapsed' : ''}`
  main.id = 'main-content'
  app.appendChild(main)

  on('sidebarCollapsed', (v) => {
    main.className = `main-wrap ${v ? 'sidebar-collapsed' : ''}`
  })
  // (v1.0.1083) หน้าต่างแคบบนคอม (769–1099px เช่น แบ่งครึ่งจอ/4 จอ) → ย่อเมนูข้างเหลือไอคอนอัตโนมัติ ให้เนื้อหากว้างขึ้น
  // กลับเป็นค่าที่ผู้ใช้ตั้งไว้เมื่อขยายหน้าต่าง (ไม่บันทึกทับค่าเดิม) · กด ▶ ขยายเองได้ตลอด
  const splitMq = window.matchMedia?.('(min-width: 769px) and (max-width: 1099px)')
  const applySplit = () => {
    if (splitMq.matches) { if (!getState('sidebarCollapsed')) setState('sidebarCollapsed', true); return }
    let pref = false
    try { pref = localStorage.getItem('lamom_sidebar') === 'true' } catch {}
    if (getState('sidebarCollapsed') !== pref) setState('sidebarCollapsed', pref)
  }
  if (splitMq) { if (splitMq.matches) applySplit(); splitMq.addEventListener?.('change', applySplit) }

  BottomNav(app)
  initRouter(main)
  askPendingLami()
  { const shared = takeShared(); if (shared) setTimeout(() => import('./utils/quickLead.js').then(m => m.openQuickLead({ pasteText: shared })).catch(() => {}), 700) }
  initAutoTableTools()  // เสริม sort+filter แบบ Excel ให้ทุกตารางอัตโนมัติ
  import('./utils/phoneInputs.js').then(m => m.initPhoneInputs()).catch(() => {}) // (v1.0.2151) ช่องเบอร์โทร → แป้นตัวเลขบนมือถือ
  import('./utils/smartFormUi.js').then(m => m.initSmartForm()).catch(() => {}) // (v1.0.3280) พิมพ์ชื่อลูกค้าในฟอร์มไหนก็เลือกจากรายชื่อเดิมได้
  import('./utils/costFill.js').then(m => m.initCostFill()).catch(() => {}) // (v1.0.3281) ปุ่ม ✏️ ใส่ต้นทุน ในหมายเหตุหน้ากำไร
  import('./utils/modalBack.js').then(m => m.initModalBack()).catch(() => {}) // (v1.0.2171) ปุ่มย้อนกลับปิดหน้าต่างบนมือถือ
  import('./core/tapGuard.js').then(m => m.initTapGuard(document, () => showToast('⏳ กำลังบันทึกอยู่ รอสักครู่', 'info'))).catch(() => {}) // (v1.0.2758) กันกดบันทึกซ้ำ
  import('./utils/netBanner.js').then(m => m.initNetBanner()).catch(() => {}) // (v1.0.2165) แถบไม่มีสัญญาณ
  import('./utils/callLogger.js').then(m => m.initCallLinkLogging()).catch(() => {}) // (v1.0.2215) โทรจากลิงก์ที่รู้รหัสลูกค้า → ถามผลโทร
  import('./utils/dayRoll.js').then(m => m.initDayRoll(refreshPage)).catch(() => {}) // (v1.0.2798) เปิดค้างข้ามวัน → วาดใหม่
  import('./utils/appUpdate.js').then(m => m.initAppUpdate()).catch(() => {}) // (v1.0.2188) แอปที่เปิดค้างไว้อัปเดตตัวเองเมื่อมีเวอร์ชันใหม่
  import('./utils/tapCard.js').then(m => m.initTapRows()).catch(() => {}) // (v1.0.2362) มือถือ: แตะการ์ดในตาราง = กดปุ่ม ดู
  import('./utils/sheetDrag.js').then(m => m.initSheetDrag()).catch(() => {}) // (v1.0.2366) มือถือ: ปัดหัวหน้าต่างลง = ปิด
  initHeaderActions()   // ปุ่มรองบนหัวหน้าที่เยอะเกิน รวมไว้ใต้ "⋯ เพิ่มเติม"
  initAutoLabels()     // ช่องกรอกที่ไม่มีป้าย ใส่ aria-label จาก placeholder/ป้ายข้างๆ (โปรแกรมอ่านจอ)
  initEmptyActions()   // หน้าว่างมีปุ่ม "+ เพิ่ม/สร้าง" ให้กดได้ทันที
  initKpiQuiet()       // แถวการ์ดตัวเลขที่เป็น 0 ทั้งแถว ย่อให้เล็กลง
  import('./utils/globalDrop.js').then(m => m.initGlobalDrop({ navigate, canOpen: canOpenPath })).catch(() => {}) // (v1.0.2712) ลากไฟล์มาวางที่ไหนก็ได้ → AI อ่าน
  initViewTabs({ navigate, canOpen: canOpenPath })  // หน้าที่รวมกันแล้ว: แท็บสลับมุมมองใต้หัวหน้า
  initIconTitles()     // ปุ่มไอคอนล้วน (✏️ 🗑 ◀ ▶) มีคำอธิบายไทยเวลาชี้
  // หัวข้อหน้าภาษาอังกฤษ → ชื่อไทยตามเมนู (เฉพาะตอนใช้ภาษาไทย)
  initThaiTitles(() => (getState('language') || 'th') === 'th' ? breadcrumbFor(NAV, window.location.pathname, 'th', { exact: true })[1] || '' : '')
  initDateInputs()     // ช่องวันที่/เวลา → DD/MM/YYYY + 24 ชม. (ไม่ขึ้นกับภาษาเครื่อง)
  initDateDisplay()    // วันที่ดิบ YYYY-MM-DD บนจอ → DD/MM/YYYY
  initChipRows()       // มือถือ: แถวปุ่มกรองที่ล้นหลายบรรทัด → เลื่อนแถวเดียว
  initScrollFade()     // มือถือ: ขอบแถวที่ปัดดูต่อได้จางลง
  initZeroSelect()     // แตะช่องตัวเลขที่เป็น 0 → เลือกไว้ให้พิมพ์ทับ

  // ✨ มีอะไรใหม่ — ครั้งเดียวต่อเครื่องหลังอัปเดตใหญ่ (รอให้หน้าแรกโหลดก่อน)
  setTimeout(() => {
    import('./utils/whatsNew.js').then(async m => {
      const { openQuickLead } = await import('./utils/quickLead.js')
      const { isProgramOwner } = await import('./core/hierarchy.js')
      let owner = false
      try { owner = isProgramOwner() } catch { owner = false }
      m.maybeShowWhatsNew({ navigate, openQuickLead, role: getState('role') || getState('user')?.role, owner })
    }).catch(() => {})
  }, 2500)

  // เจ้าของโปรแกรม: เช็ก Google Sheet ทุกชั่วโมง ถ้ามีแก้ไขเด้งปุ่มซิงก์ (ดู utils/sheetWatch.js)
  import('./utils/sheetWatch.js').then(m => m.initSheetWatch()).catch(() => {})
  // (v1.0.2016) ⏰ เตือนก่อนนัดของตัวเอง 10 นาที (นัดโทรที่ใส่เวลา / ทดลองขับ / นัดโชว์รูม) ระหว่างเปิดแอป
  import('./utils/apptAlarm.js').then(m => m.initApptAlarm({ getUser: () => getState('user'), navigate })).catch(() => {})

  // แปลคำศัพท์ที่ใช้ซ้ำทั่วระบบ (ปุ่ม/label/สถานะ) อัตโนมัติตามภาษาที่เลือก — ดู autoTranslate.js
  // สำหรับข้อจำกัด (ไม่ใช่การแปลเนื้อหาเฉพาะหน้าแบบ contextual เต็มรูปแบบ)
  const onLangChange = initAutoI18n(() => getState('language'))
  on('language', onLangChange)

  initSessionTimeout(logout)

}

on('user', (user) => {
  const hasShell = !!document.getElementById('main-content')
  if (user && !hasShell) {
    // Remove login page if present
    app.innerHTML = ''
    app.style.cssText = ''
    bootstrapShell()
  } else if (!user && hasShell) {
    // Logged out — back to login
    destroySessionTimeout()
    app.innerHTML = ''
    app.className = ''
    app.style.cssText = ''
    initRouter(app)
  }
})

// หลายหน้าต่างพร้อมกัน: ชื่อหน้าต่างตามหน้า + มืด/สว่าง/ภาษา/หน้าตา ตามกันทุกหน้าต่าง (utils/multiWindow.js)
initMultiWindow({ getState, setState, on, applyMode, applyUi, loadUi })

// พิมพ์ต่อเนื่องได้เสมอ: ถ้าหน้าวาดช่องที่กำลังพิมพ์ใหม่ เคอร์เซอร์จะกลับไปที่ช่องเดิมเอง
initFocusGuard()

document.addEventListener('keydown', (e) => {
  trapTab(e) // (v1.0.2343) Tab วนในป๊อปอัปบนสุด
  if (e.key === 'Escape') {
    // (v1.0.2324) ปิดเฉพาะหน้าต่างบนสุด ผ่านปุ่ม ✕ ของมันเอง (ให้หน้าที่รอคำตอบรู้ว่าถูกยกเลิก — เดิมลบทุกหน้าต่างทิ้งเฉยๆ
    // กล่องยืนยัน/กล่องถามค่าเลยค้างรอคำตอบตลอด และหน้าต่างซ้อนถูกปิดหมดในครั้งเดียว)
    const top = [...document.querySelectorAll('.modal-overlay')].pop()
    if (!top) return
    const x = top.querySelector('.modal-close-btn')
    if (x) x.click(); else top.remove()
  }
})

// PWA Service Worker Registration
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').then(() => {}).catch(err => {
      console.warn('[LAMOM ONE] SW registration failed:', err)
    })
  })
}
