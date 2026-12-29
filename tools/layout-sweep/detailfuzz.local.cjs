// เปิดรายการแรกของแต่ละหน้า (หน้าต่างรายละเอียด) แล้วกดปุ่มในหน้าต่างทีละปุ่ม → จด error
const { chromium } = require('playwright')
const fs = require('fs'), path = require('path')
const src = fs.readFileSync(path.resolve(__dirname, '../../src/core/router.js'), 'utf8')
let routes = [...new Set([...src.matchAll(/^  '(\/[^']*)'/gm)].map(m => m[1]))].filter(r => !r.includes(':') && r !== '/login')
if (process.argv[2]) routes = routes.filter(r => r.includes(process.argv[2]))
const SKIP = /ลบ|delete|ออกจากระบบ|ล้าง|reset|รีเซ็ต|Excel|PDF|พิมพ์|ดาวน์โหลด|export|นำเข้า|import|คัดลอก|copy|แชร์|share|ส่ง(?:LINE|ไลน์|SMS|อีเมล)|โทร|✕|ปิด|ยกเลิก/i
const OPENERS = ['td.sg-rn', 'tr[data-id]', '[data-id].card', '.card[data-id]', '[data-cid]', '[data-open]', '.list-item[data-id]', '.m-card', 'tbody tr', '.clickable-row', '[data-id]']
;(async () => {
  const b = await chromium.launch(); const out = []; let opened = 0
  const N = 4, chunks = Array.from({ length: N }, (_, i) => routes.filter((_, j) => j % N === i))
  await Promise.all(chunks.map(async list => {
    const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } })
    await ctx.addInitScript(() => { try { localStorage.setItem('lamom.whatsNewSeen', '2026-12-29-onestop') } catch {}; window.open = () => null; window.print = () => {}; globalThis.__WRITES = []; try { navigator.clipboard.writeText = async () => {} } catch {} })
    const p = await ctx.newPage(); const errs = []
    p.on('pageerror', e => errs.push('PAGEERR ' + e.message.slice(0, 200)))
    p.on('console', m => { if (m.type() === 'error' && !/favicon|Failed to load resource|net::|worker|fetch|ERR_|CORS|ai-proxy|\[modal\]/i.test(m.text())) errs.push('CONSOLE ' + m.text().slice(0, 200)) })
    p.on('dialog', d => d.dismiss().catch(() => {}))
    await p.goto('http://localhost:5198/'); await p.waitForTimeout(4000)
    for (const r of list) {
      const go = async () => { await p.evaluate(r => { document.querySelectorAll('.modal-overlay').forEach(m => m.remove()); history.pushState({}, '', r); dispatchEvent(new PopStateEvent('popstate')) }, r); await p.waitForTimeout(1300) }
      const open = async () => p.evaluate(sels => {
        for (const s of sels) {
          const el = [...document.querySelectorAll('#main-content ' + s)].find(e => e.offsetParent && !e.closest('.page-header,thead') && !e.matches('button,input,select,a'))
          if (!el) continue
          el.click()
          if (document.querySelector('.modal-overlay .modal')) return s
        }
        return ''
      }, OPENERS)
      try {
        await go()
        const how = await open(); await p.waitForTimeout(600)
        const has = await p.evaluate(() => !!document.querySelector('.modal-overlay .modal'))
        if (!has) continue
        opened++; out.push({ r, how, openedOnly: true })
        const labels = await p.evaluate(skip => { skip = new RegExp(skip, 'i'); const m = [...document.querySelectorAll('.modal-overlay .modal')].pop(); return [...m.querySelectorAll('button')].filter(b => b.offsetParent && !b.disabled && !skip.test(b.textContent + ' ' + (b.title || '') + ' ' + (b.getAttribute('aria-label') || ''))).map(b => (b.textContent.trim() || b.title || '').slice(0, 30)).filter(Boolean) }, SKIP.source)
        for (const lab of [...new Set(labels)].slice(0, 10)) {
          errs.length = 0
          await go(); await open(); await p.waitForTimeout(500)
          await p.evaluate(lab => { const m = [...document.querySelectorAll('.modal-overlay .modal')].pop(); const bt = m && [...m.querySelectorAll('button')].find(b => b.offsetParent && (b.textContent.trim() || b.title || '').slice(0, 30) === lab); bt && bt.click() }, lab)
          await p.waitForTimeout(900)
          if (errs.length) out.push({ r, how, lab, errs: [...new Set(errs)].slice(0, 3) })
        }
      } catch (e) { out.push({ r, fatal: e.message.slice(0, 150) }) }
    }
    await ctx.close()
  }))
  fs.writeFileSync('/tmp/detailfuzz.json', JSON.stringify(out, null, 1)); console.log('pages', routes.length, 'opened', opened, 'errors', out.filter(o => !o.openedOnly).length); await b.close()
})()
