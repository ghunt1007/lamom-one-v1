// LAMOM ONE Service Worker
// __SW_VERSION__ ถูกแทนด้วยเวอร์ชันจาก package.json ตอน build (scripts/stamp-sw.js)
// ทำให้ cache เก่าถูกล้างทุกครั้งที่ deploy เวอร์ชันใหม่ — ไม่สะสม hashed assets เก่าไม่จำกัด
const CACHE_NAME = 'lamom-one-__SW_VERSION__'
// (v1.0.2400) ไฟล์ /assets/ (ชื่อมี content-hash) เก็บใน cache แยกที่ไม่ล้างทุก deploy — เดิมล้างทั้งหมดทุกเวอร์ชัน
// คืนที่อัปเดตหลายรอบ มือถือต้องโหลดทุกหน้าใหม่หมด ทั้งที่ไฟล์ส่วนใหญ่ไม่เปลี่ยน (ชื่อเดิม = เนื้อเดิม) · จำกัดจำนวนไว้กันโต
const ASSET_CACHE = 'lamom-one-assets'
const SHARE_CACHE = 'lamom-share' // (v1.0.2693) ไฟล์ที่แชร์เข้ามา (หน้า 📥 อ่านแล้วลบทิ้ง)
const ASSET_MAX = 900
function putAsset(request, response) {
  caches.open(ASSET_CACHE).then(cache => cache.put(request, response).then(() => cache.keys()).then(keys => {
    if (keys.length > ASSET_MAX) return Promise.all(keys.slice(0, keys.length - ASSET_MAX).map(k => cache.delete(k)))
  })).catch(() => {})
}
const STATIC_ASSETS = [
  '/',
]

// Install — cache static assets
self.addEventListener('install', event => {
  self.skipWaiting()
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache => {
      return cache.addAll(STATIC_ASSETS).catch(() => {})
    })
  )
})

// Activate — clean old caches
self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(k => k !== CACHE_NAME && k !== ASSET_CACHE && k !== SHARE_CACHE).map(k => caches.delete(k)))
    ).then(() => self.clients.claim())
  )
})

// Fetch — network first, fallback cache (ยกเว้นไฟล์ build ที่มี content-hash ในชื่อ ดูด้านล่าง)
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url)

  // (v1.0.2693) แชร์จากแอปอื่น (POST /share): มีไฟล์ → เก็บไว้ชั่วคราวใน cache แล้วเปิดหน้า 📥 โยนเอกสารให้ AI
  // ข้อความล้วน → ส่งต่อเป็น GET /share?title=&text=&url= แบบเดิม (เพิ่มลีดจากข้อความ)
  if (event.request.method === 'POST' && url.origin === self.location.origin && url.pathname === '/share') {
    event.respondWith((async () => {
      try {
        const fd = await event.request.formData()
        const files = fd.getAll('files').filter(f => f && typeof f === 'object' && f.size > 0).slice(0, 100)
        if (files.length) {
          await caches.delete(SHARE_CACHE)
          const c = await caches.open(SHARE_CACHE)
          await Promise.all(files.map((f, i) => c.put(`/__shared/${i}`, new Response(f, { headers: { 'content-type': f.type || 'application/octet-stream', 'x-name': encodeURIComponent(f.name || `ไฟล์ ${i + 1}`), 'x-at': String(Date.now()) } }))))
          return Response.redirect(`/ai/doc-reader?shared=${files.length}`, 303)
        }
        const q = new URLSearchParams()
        for (const k of ['title', 'text', 'url']) { const v = fd.get(k); if (v) q.set(k, String(v)) }
        return Response.redirect(`/share?${q}`, 303)
      } catch { return Response.redirect('/', 303) }
    })())
    return
  }
  // Skip non-GET and external requests
  if (event.request.method !== 'GET') return
  if (!url.origin.includes(self.location.origin)) return
  // Skip Firebase API calls
  if (url.hostname.includes('firestore') || url.hostname.includes('firebase')) return

  // ไฟล์ที่ Vite build ออกมาใน /assets/ มี content-hash อยู่ในชื่อไฟล์เสมอ (เช่น Dashboard-VMp1tVm3.js) —
  // เนื้อไฟล์เปลี่ยนไม่ได้โดยไม่เปลี่ยนชื่อ (deploy ใหม่ = hash ใหม่ = URL ใหม่) จึง cache-first ได้ปลอดภัย
  // 100% ต่างจากเดิมที่ network-first ทุกไฟล์เหมือนกันหมด ทำให้แอป SPA 340+ หน้าที่โหลดแต่ละหน้าเป็น chunk
  // แยก (route-level code splitting) ต้องรอ network ทุกครั้งที่สลับหน้า แม้ไฟล์นั้นจะเคย cache ไว้แล้วก็ตาม
  // — ช้าเป็นพิเศษบนมือถือ/เน็ตช้าที่เจ้าของระบบเคยแจ้งปัญหาไว้ cache-first ทำให้สลับหน้าที่เคยเปิดแล้วโหลด
  // จาก cache ทันทีโดยไม่รอ network เลย ('/' และ HTML shell ยังคง network-first เหมือนเดิมเพื่อให้ได้
  // index.html เวอร์ชันล่าสุดเสมอหลัง deploy)
  if (url.pathname.startsWith('/assets/')) {
    event.respondWith(
      caches.match(event.request).then(cached => {
        if (cached) return cached
        return fetch(event.request).then(response => {
          if (response && response.status === 200) putAsset(event.request, response.clone())
          return response
        })
      })
    )
    return
  }

  event.respondWith(
    fetch(event.request)
      .then(response => {
        // Cache successful responses
        if (response && response.status === 200) {
          const clone = response.clone()
          caches.open(CACHE_NAME).then(cache => cache.put(event.request, clone))
        }
        return response
      })
      .catch(() => {
        // Offline fallback
        return caches.match(event.request).then(cached => {
          if (cached) return cached
          // Fallback for navigation requests
          if (event.request.mode === 'navigate') {
            return caches.match('/').then(root => root || new Response('Offline', { status: 503 }))
          }
          return new Response('Offline', { status: 503 })
        })
      })
  )
})

// Push Notification support
self.addEventListener('push', event => {
  const data = event.data?.json() || {}
  const options = {
    body: data.body || 'LAMOM ONE แจ้งเตือน',
    icon: '/favicon.svg',
    badge: '/favicon.svg',
    vibrate: [100, 50, 100],
    data: { url: data.url || '/' },
    actions: [
      { action: 'open', title: 'เปิดดู' },
      { action: 'dismiss', title: 'ปิด' }
    ]
  }
  event.waitUntil(
    self.registration.showNotification(data.title || 'LAMOM ONE', options)
  )
})

self.addEventListener('notificationclick', event => {
  event.notification.close()
  if (event.action === 'dismiss') return
  const url = event.notification.data?.url || '/'
  event.waitUntil(clients.openWindow(url))
})
