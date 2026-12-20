// node tiny.local.cjs  -> count visible text < 11px per route at 375 (sales routes)
const { chromium } = require('playwright')
const routes = (process.env.R || '/crm/my-day /crm/customers /crm/bookings /crm/pipeline /crm/quotation /crm/followup /crm/test-drive /crm/command /finance/application /finance/loan-calc /dms/compare /crm/walkin /dashboard /crm/leads').split(' ')
;(async () => {
  const b = await chromium.launch()
  const ctx = await b.newContext({ viewport: { width: 375, height: 800 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true })
  await ctx.addInitScript(() => { try { localStorage.setItem('lamom.whatsNewSeen', '2026-12-20-docreader') } catch {} })
  const p = await ctx.newPage()
  await p.goto('http://localhost:5198/', { waitUntil: 'domcontentloaded' }); await p.waitForTimeout(4000)
  for (const r of routes) {
    await p.evaluate(r => { document.querySelectorAll('.modal-overlay').forEach(m => m.remove()); history.pushState({}, '', r); dispatchEvent(new PopStateEvent('popstate')) }, r)
    await p.waitForTimeout(1800)
    const res = await p.evaluate(() => {
      const out = {}; let n = 0
      const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
      while (w.nextNode()) {
        const t = w.currentNode; if (!t.textContent.trim()) continue
        const el = t.parentElement; const cs = getComputedStyle(el)
        if (cs.display === 'none' || cs.visibility === 'hidden' || !el.getClientRects().length) continue
        const fs = parseFloat(cs.fontSize)
        if (fs < 11) { n++; const k = fs.toFixed(1) + ' ' + (el.getAttribute('style') || '').match(/font-size:[^;]*/)?.[0] + ' .' + (el.className || '').toString().split(' ')[0]; out[k] = (out[k] || 0) + 1 }
      }
      return { n, top: Object.entries(out).sort((a, b) => b[1] - a[1]).slice(0, 6) }
    })
    console.log(r, res.n, JSON.stringify(res.top))
  }
  await b.close()
})()
