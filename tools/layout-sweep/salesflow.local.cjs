// ไล่งานขายจริงบนแอปจำลอง: ลูกค้าใหม่ → ใบเสนอ → ใบจอง แล้วพิมพ์สิ่งที่บันทึก (vite --config tools/layout-sweep/vite.config.js ต้องเปิดอยู่)
const { chromium } = require('playwright')
;(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } })
  await ctx.addInitScript(() => { try { localStorage.setItem('lamom.whatsNewSeen', '2026-12-29-onestop') } catch {}; window.open = () => null; globalThis.__WRITES = []; globalThis.__PERSIST = true })
  const p = await ctx.newPage(); const errs = []
  p.on('pageerror', e => errs.push('PAGEERR ' + e.message.slice(0, 200)))
  p.on('console', m => { if (m.type() === 'error' && !/favicon|Failed to load|net::|ai-proxy|fetch/i.test(m.text())) errs.push('CONSOLE ' + m.text().slice(0, 200)) })
  p.on('dialog', d => d.accept().catch(() => {}))
  await p.goto('http://localhost:5198/'); await p.waitForTimeout(4000)
  const go = async r => { await p.evaluate(r => { history.pushState({}, '', r); dispatchEvent(new PopStateEvent('popstate')) }, r); await p.waitForTimeout(1500) }
  const fill = async () => p.evaluate(() => {
    const m = [...document.querySelectorAll('.modal-overlay .modal')].pop(); if (!m) return 'nomodal'
    const done = []
    for (const el of m.querySelectorAll('input,select,textarea')) {
      if (!el.offsetParent || el.disabled || el.readOnly) continue
      const set = v => { el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })) }
      if (el.tagName === 'SELECT') { if (!el.value && el.options.length > 1) { set(el.options[1].value); done.push('sel:' + (el.id || el.name)) } continue }
      if (el.value) continue
      if (el.type === 'tel' || /phone|tel|เบอร์/i.test(el.id + el.name + el.placeholder)) { set('0899990001'); done.push('tel:' + el.id) }
      else if (el.type === 'number') { set('1000'); done.push('num:' + el.id) }
      else if (el.type === 'date') { set('2026-12-26'); done.push('date:' + el.id) }
      else if (el.type === 'text' || el.tagName === 'TEXTAREA') { if (/name|ชื่อ/i.test(el.id + el.name + el.placeholder)) { set('สมหญิงโฟลว์ ทดสอบ'); done.push('name:' + el.id) } }
      else if (el.type === 'checkbox' || el.type === 'radio' || el.type === 'file') {}
    }
    return done.join(',')
  })
  const save = async () => p.evaluate(() => { const m = [...document.querySelectorAll('.modal-overlay .modal')].pop(); const bt = m && [...m.querySelectorAll('.modal-footer .btn-primary, .btn-primary')].filter(b => b.offsetParent && !b.disabled).pop(); bt && bt.click(); return bt ? bt.textContent.trim().slice(0, 30) : 'nobtn' })
  const writes = () => p.evaluate(() => globalThis.__WRITES.map(w => `${w.op} ${w.col}/${w.id} ${JSON.stringify(w.data).slice(0, 160)}`))
  const modalErr = () => p.evaluate(() => [...document.querySelectorAll('.modal-overlay .input-error, .toast')].map(e => e.textContent.trim()).filter(Boolean).join(' | ').slice(0, 300))
  // 1 ลูกค้าใหม่
  await go('/crm/customers'); await p.click('#add-cust-btn'); await p.waitForTimeout(700)
  console.log('1 fill', await fill()); console.log('1 save', await save()); await p.waitForTimeout(1500)
  console.log('1 msg', await modalErr()); let w = await writes(); console.log(w.join('\n'))
  const cid = (w.find(x => / customers\//.test(x)) || '').match(/customers\/(\S+)/)?.[1]
  console.log('cid', cid)
  await p.evaluate(() => { globalThis.__WRITES.length = 0; document.querySelectorAll('.modal-overlay').forEach(m => m.remove()) })
  // 2 ใบเสนอ
  await go('/crm/customers?id=' + cid); await p.waitForTimeout(800)
  console.log('detail', await p.evaluate(() => document.querySelector('.modal-overlay .modal-title, .modal-overlay h3')?.textContent))
  console.log('qbtn', await p.evaluate(() => { const b = document.querySelector('.modal-overlay [data-q="wk-quote-btn"]'); if (!b) return 'none'; b.click(); return 'clicked ' + !!b.offsetParent })); await p.waitForTimeout(1500)
  console.log('2 title', await p.evaluate(() => [...document.querySelectorAll('.modal-overlay .modal')].pop()?.querySelector('.modal-title,h3')?.textContent))
  console.log('2 url', p.url())
  console.log('2 fill', await fill()); console.log('2 save', await save()); await p.waitForTimeout(1500)
  console.log('2 msg', await modalErr()); console.log((await writes()).join('\n'))
  await p.evaluate(() => { globalThis.__WRITES.length = 0; document.querySelectorAll('.modal-overlay').forEach(m => m.remove()) })
  await go('/crm/customers?id=' + cid); await p.waitForTimeout(800)
  console.log('bbtn', await p.evaluate(() => { const b = document.querySelector('.modal-overlay [data-q="wk-booking-btn"]'); if (!b) return 'none'; b.click(); return 'clicked' }))
  await p.waitForTimeout(1500)
  console.log('3 title', await p.evaluate(() => [...document.querySelectorAll('.modal-overlay .modal')].pop()?.querySelector('.modal-title,h3')?.textContent), p.url())
  console.log('3 fill', await fill()); console.log('3 save', await save()); await p.waitForTimeout(2000)
  console.log('3 msg', await modalErr()); console.log((await writes()).filter(x => !/audit_log/.test(x)).join('\n'))
  console.log('ERRS', errs.join('\n'))
  await b.close()
})()
