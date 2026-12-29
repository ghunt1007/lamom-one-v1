// เปิดทุกหน้า กดปุ่มบนหัวหน้า + แท็บ แล้วจด error (ข้อมูลปลอม fbstub)
const { chromium } = require('playwright')
const fs = require('fs'), path = require('path')
const src = fs.readFileSync(path.resolve(__dirname, '../../src/core/router.js'), 'utf8')
const routes = [...new Set([...src.matchAll(/^  '(\/[^']*)'/gm)].map(m => m[1]))].filter(r => !r.includes(':') && r !== '/login')
;(async () => {
  const b = await chromium.launch(); const out = []
  const N = 4, chunks = Array.from({ length: N }, (_, i) => routes.filter((_, j) => j % N === i))
  await Promise.all(chunks.map(async list => {
    const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } })
    await ctx.addInitScript(() => { try { localStorage.setItem('lamom.whatsNewSeen', '2026-12-29-onestop') } catch {}; window.open = () => null; window.print = () => {} })
    const p = await ctx.newPage(); const errs = []
    p.on('pageerror', e => errs.push(e.message.slice(0, 200)))
    p.on('dialog', d => d.dismiss().catch(() => {}))
    await p.goto('http://localhost:5198/'); await p.waitForTimeout(4000)
    for (const r of list) {
      errs.length = 0
      try {
        await p.evaluate(r => { document.querySelectorAll('.modal-overlay').forEach(m => m.remove()); history.pushState({}, '', r); dispatchEvent(new PopStateEvent('popstate')) }, r)
        await p.waitForTimeout(1400)
        const n = await p.evaluate(() => { const bs = [...document.querySelectorAll('#main-content .page-header button, #main-content [role=tab], #main-content .tab-btn')].filter(b => b.offsetParent && !b.disabled && !/ลบ|delete|ออกจากระบบ|ล้าง|reset|รีเซ็ต/i.test(b.textContent)); bs.forEach((b, i) => b.setAttribute('data-fz', i)); return bs.length })
        for (let i = 0; i < Math.min(n, 8); i++) {
          const before = p.url()
          await p.click(`[data-fz="${i}"]`, { timeout: 1500 }).catch(() => {})
          await p.waitForTimeout(500)
          await p.evaluate(() => document.querySelectorAll('.modal-overlay').forEach(m => m.remove()))
          if (p.url() !== before) { await p.evaluate(r => { history.pushState({}, '', r); dispatchEvent(new PopStateEvent('popstate')) }, r); await p.waitForTimeout(900)
            await p.evaluate(() => { const bs = [...document.querySelectorAll('#main-content .page-header button, #main-content [role=tab], #main-content .tab-btn')].filter(b => b.offsetParent && !b.disabled && !/ลบ|delete|ออกจากระบบ|ล้าง|reset|รีเซ็ต/i.test(b.textContent)); bs.forEach((b, i) => b.setAttribute('data-fz', i)) }) }
        }
      } catch (e) { errs.push('fuzz ' + e.message.slice(0, 100)) }
      if (errs.length) out.push({ r, errs: [...new Set(errs)].slice(0, 3) })
    }
    await ctx.close()
  }))
  fs.writeFileSync('/tmp/clickfuzz.json', JSON.stringify(out, null, 1)); console.log('pages', routes.length, 'with errors', out.length); await b.close()
})()
