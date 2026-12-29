// มือถือ: เปิดฟอร์ม "เพิ่ม/สร้าง" ทุกหน้าที่จอแคบ แล้วดูว่าหน้าต่างล้นจอ / ปุ่มบันทึกมองไม่เห็น / ปุ่มเล็กเกินกดไหม
const { chromium, devices } = require('playwright')
const fs = require('fs'), path = require('path')
const src = fs.readFileSync(path.resolve(__dirname, '../../src/core/router.js'), 'utf8')
let routes = [...new Set([...src.matchAll(/^  '(\/[^']*)'/gm)].map(m => m[1]))].filter(r => !r.includes(':') && r !== '/login')
if (process.argv[2]) routes = routes.filter(r => r.includes(process.argv[2]))
const ADD = /^\s*(?:[＋+➕]|เพิ่ม|สร้าง|บันทึก|ลง|ขอ|แจ้ง|นัด|ออก|เปิด(?:งาน|ใบ|เคส))/
;(async () => {
  const b = await chromium.launch(); const out = []
  const N = 4, chunks = Array.from({ length: N }, (_, i) => routes.filter((_, j) => j % N === i))
  await Promise.all(chunks.map(async list => {
    const ctx = await b.newContext({ ...devices['Galaxy S9+'], viewport: { width: 360, height: 740 } })
    await ctx.addInitScript(() => { try { localStorage.setItem('lamom.whatsNewSeen', '2026-12-29-onestop') } catch {}; window.open = () => null; window.print = () => {} })
    const p = await ctx.newPage()
    p.on('dialog', d => d.dismiss().catch(() => {}))
    await p.goto('http://localhost:5198/'); await p.waitForTimeout(4000)
    for (const r of list) {
      const go = async () => { await p.evaluate(r => { document.querySelectorAll('.modal-overlay').forEach(m => m.remove()); history.pushState({}, '', r); dispatchEvent(new PopStateEvent('popstate')) }, r); await p.waitForTimeout(1300) }
      try {
        await go()
        const labels = await p.evaluate(re => { re = new RegExp(re); return [...document.querySelectorAll('#main-content button, .m-fab, .fab')].filter(b => b.offsetParent && !b.disabled && re.test(b.textContent) && !/ลบ|Excel|PDF|พิมพ์|ส่ง(?:ทันที|ทั้งหมด)/i.test(b.textContent)).map(b => b.textContent.trim().slice(0, 40)) }, ADD.source)
        for (const lab of [...new Set(labels)].slice(0, 2)) {
          await go()
          const ok = await p.evaluate(lab => { const bt = [...document.querySelectorAll('#main-content button, .m-fab, .fab')].find(b => b.offsetParent && b.textContent.trim().slice(0, 40) === lab); if (!bt) return false; bt.click(); return true }, lab)
          if (!ok) continue
          await p.waitForTimeout(700)
          const res = await p.evaluate(() => {
            const m = [...document.querySelectorAll('.modal-overlay .modal')].pop(); if (!m) return null
            const cw = document.documentElement.clientWidth, vh = window.innerHeight
            const scrollAnc = el => { for (let e = el.parentElement; e && e !== m; e = e.parentElement) { if (/(auto|scroll|hidden|clip)/.test(getComputedStyle(e).overflowX)) return true } return false }
            const mr = m.getBoundingClientRect()
            const bad = [...m.querySelectorAll('*')].filter(e => { const rc = e.getBoundingClientRect(); return rc.width > 0 && (rc.right > Math.min(cw, mr.right) + 1 || rc.left < Math.max(0, mr.left) - 1) && !scrollAnc(e) }).slice(0, 3).map(e => `${e.tagName}#${e.id || ''}.${String(e.className || '').split(' ')[0]} "${(e.textContent || e.value || '').trim().slice(0, 24)}" r=${Math.round(e.getBoundingClientRect().right)}`)
            const foot = [...m.querySelectorAll('.modal-footer button')].filter(b => b.offsetParent)
            const small = foot.filter(b => b.getBoundingClientRect().height < 36).map(b => b.textContent.trim().slice(0, 16) + ':' + Math.round(b.getBoundingClientRect().height))
            const hidden = foot.filter(b => { const rc = b.getBoundingClientRect(); return rc.bottom > vh + 1 || rc.right > cw + 1 }).map(b => b.textContent.trim().slice(0, 16))
            const tinyFont = [...m.querySelectorAll('input:not([type=checkbox]):not([type=radio]),select,textarea')].filter(e => e.offsetParent && parseFloat(getComputedStyle(e).fontSize) < 16).length
            return { modalW: Math.round(mr.width), over: mr.right > cw + 1 || mr.left < -1, bad, small, hidden, tinyFont }
          })
          if (res) globalThis.__opened = (globalThis.__opened || 0) + 1
          if (res && (res.over || res.bad.length || res.small.length || res.hidden.length)) out.push({ r, lab, ...res })
        }
      } catch (e) { out.push({ r, fatal: e.message.slice(0, 120) }) }
    }
    await ctx.close()
  }))
  fs.writeFileSync('/tmp/modalsweep.json', JSON.stringify(out, null, 1)); console.log('pages', routes.length, 'opened', globalThis.__opened, 'issues', out.length); await b.close()
})()
