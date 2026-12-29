// เปิดทุกหน้า กดปุ่มในรายการ/การ์ด (แก้ไข อนุมัติ ฯลฯ) ปุ่มละครั้ง → ถ้ามีหน้าต่าง กดบันทึกโดยไม่แก้อะไร → จด error
const { chromium } = require('playwright')
const fs = require('fs'), path = require('path')
const src = fs.readFileSync(path.resolve(__dirname, '../../src/core/router.js'), 'utf8')
let routes = [...new Set([...src.matchAll(/^  '(\/[^']*)'/gm)].map(m => m[1]))].filter(r => !r.includes(':') && r !== '/login')
if (process.argv[2]) routes = routes.filter(r => r.includes(process.argv[2]))
const SKIP = /ลบ|delete|ออกจากระบบ|ล้าง|reset|รีเซ็ต|Excel|PDF|พิมพ์|ดาวน์โหลด|export|นำเข้า|import|คัดลอก|copy|แชร์|share/i
;(async () => {
  const b = await chromium.launch(); const out = []
  const N = 4, chunks = Array.from({ length: N }, (_, i) => routes.filter((_, j) => j % N === i))
  await Promise.all(chunks.map(async list => {
    const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } })
    await ctx.addInitScript(() => { try { localStorage.setItem('lamom.whatsNewSeen', '2026-12-29-onestop') } catch {}; window.open = () => null; window.print = () => {}; globalThis.__WRITES = []; navigator.clipboard && (navigator.clipboard.writeText = async () => {}) })
    const p = await ctx.newPage(); const errs = []
    p.on('pageerror', e => errs.push('PAGEERR ' + e.message.slice(0, 200)))
    p.on('console', m => { if (m.type() === 'error' && !/favicon|Failed to load resource|net::|worker|fetch|ERR_|CORS|ai-proxy/i.test(m.text())) errs.push('CONSOLE ' + m.text().slice(0, 200)) })
    p.on('dialog', d => d.dismiss().catch(() => {}))
    await p.goto('http://localhost:5198/'); await p.waitForTimeout(4000)
    for (const r of list) {
      const go = async () => { await p.evaluate(r => { document.querySelectorAll('.modal-overlay,.bottom-sheet,.sheet-overlay').forEach(m => m.remove()); history.pushState({}, '', r); dispatchEvent(new PopStateEvent('popstate')) }, r); await p.waitForTimeout(1300) }
      try {
        await go()
        const labels = await p.evaluate(skip => { skip = new RegExp(skip, 'i'); return [...document.querySelectorAll('#main-content button')].filter(b => b.offsetParent && !b.disabled && !b.closest('.page-header,[role=tablist],.tabs,.tab-bar') && !b.matches('[role=tab],.tab-btn') && !skip.test(b.textContent + ' ' + (b.title || ''))).map(b => (b.textContent.trim() || b.title || b.getAttribute('aria-label') || '').slice(0, 30)).filter(Boolean) }, SKIP.source)
        for (const lab of [...new Set(labels)].slice(0, 6)) {
          errs.length = 0
          await go()
          await p.evaluate(() => { globalThis.__WRITES = [] })
          const ok = await p.evaluate(lab => { const bt = [...document.querySelectorAll('#main-content button')].find(b => b.offsetParent && !b.closest('.page-header') && (b.textContent.trim() || b.title || b.getAttribute('aria-label') || '').slice(0, 30) === lab); if (!bt) return false; bt.click(); return true }, lab)
          if (!ok) continue
          await p.waitForTimeout(800)
          const res = { lab }
          res.modal = await p.evaluate(() => !!document.querySelector('.modal-overlay .modal'))
          if (res.modal) {
            res.saveBtn = await p.evaluate(() => {
              const m = [...document.querySelectorAll('.modal-overlay .modal')].pop()
              const bs = [...m.querySelectorAll('.modal-footer button')].filter(b => b.offsetParent && !b.disabled && !/ยกเลิก|^ปิด|cancel|ลบ|✕|ส่ง|LINE|SMS/i.test(b.textContent))
              const bt = bs.find(b => /บันทึก|ยืนยัน|ตกลง|อนุมัติ/.test(b.textContent)); if (!bt) return null; bt.click(); return bt.textContent.trim().slice(0, 30)
            })
            if (res.saveBtn) await p.waitForTimeout(1200)
            res.toasts = await p.evaluate(() => [...document.querySelectorAll('.toast-msg')].map(t => t.textContent.slice(0, 100)))
          }
          res.writes = await p.evaluate(() => (globalThis.__WRITES || []).map(w => w.op + ':' + w.col).slice(0, 4))
          res.errs = [...new Set(errs)].slice(0, 3)
          if (res.errs.length) out.push({ r, ...res })
        }
      } catch (e) { out.push({ r, fatal: e.message.slice(0, 150) }) }
    }
    await ctx.close()
  }))
  fs.writeFileSync('/tmp/rowfuzz.json', JSON.stringify(out, null, 1)); console.log('pages', routes.length, 'errors', out.length); await b.close()
})()
