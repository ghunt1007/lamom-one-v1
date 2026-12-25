const { chromium } = require('playwright')
;(async () => {
  const b = await chromium.launch(); const p = await (await b.newContext({ viewport: { width: 390, height: 800 } })).newPage(); const errs = []
  p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => d.dismiss())
  await p.goto('http://localhost:5198/'); await p.waitForTimeout(3500)
  await p.evaluate(r => { history.pushState({}, '', r); dispatchEvent(new PopStateEvent('popstate')) }, process.argv[2]); await p.waitForTimeout(2500)
  console.log((await p.evaluate(() => document.querySelector('#main-content')?.innerText || '')).slice(0, 500))
  console.log('ERRS', errs)
  await b.close()
})()
