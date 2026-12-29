// ถามคำถามผ่านแผง LAMI จริง (fbstub) → /tmp/lpask.out
const { chromium } = require('playwright'); const fs = require('fs')
const qs = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'))
;(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } })
  await ctx.addInitScript(() => { try { localStorage.setItem('lamom.whatsNewSeen', '2026-12-29-onestop') } catch {} })
  const p = await ctx.newPage(); const out = []
  p.on('dialog', d => d.dismiss().catch(() => {}))
  await p.goto('http://localhost:5198/'); await p.waitForTimeout(4000)
  for (const q of qs) {
    const a = await p.evaluate(async q => {
      document.getElementById('lami-panel')?.remove(); document.getElementById('lami-panel-bg')?.remove()
      const m = await import('/src/utils/lamiPanel.js'); m.openLamiPanel()
      const el = document.getElementById('lami-panel'); el.querySelector('#lp-input').value = q; el.querySelector('#lp-send').click()
      for (let i = 0; i < 60; i++) { await new Promise(r => setTimeout(r, 250)); if (!el.querySelector('.lp-wait')) break }
      await new Promise(r => setTimeout(r, 300))
      return [...el.querySelectorAll('.lp-a')].map(x => x.innerText).join('\n---\n').slice(0, 600)
    }, q).catch(e => 'ERR ' + e.message)
    out.push(`### ${q}\n${a}\n`)
  }
  fs.writeFileSync('/tmp/lpask.out', out.join('\n')); await b.close()
})()
