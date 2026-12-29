// เปิดทุกหน้า กดปุ่ม "เพิ่ม/สร้าง" → กรอกฟอร์มทุกช่อง → กดบันทึก → จด error / ไม่มีการเขียน / ข้อความเตือน
const { chromium } = require('playwright')
const fs = require('fs'), path = require('path')
const src = fs.readFileSync(path.resolve(__dirname, '../../src/core/router.js'), 'utf8')
let routes = [...new Set([...src.matchAll(/^  '(\/[^']*)'/gm)].map(m => m[1]))].filter(r => !r.includes(':') && r !== '/login')
if (process.argv[2]) routes = routes.filter(r => r.includes(process.argv[2]))
const ADD = /^\s*(?:[＋+➕]|เพิ่ม|สร้าง|บันทึก|ลง|ขอ|แจ้ง|นัด|ออก|เปิด(?:งาน|ใบ|เคส))/
;(async () => {
  const b = await chromium.launch(); const out = []
  const N = 4, chunks = Array.from({ length: N }, (_, i) => routes.filter((_, j) => j % N === i))
  await Promise.all(chunks.map(async list => {
    const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } })
    await ctx.addInitScript(() => { try { localStorage.setItem('lamom.whatsNewSeen', '2026-12-29-onestop') } catch {}; window.open = () => null; window.print = () => {}; globalThis.__WRITES = [] })
    const p = await ctx.newPage(); const errs = []
    p.on('pageerror', e => errs.push('PAGEERR ' + e.message.slice(0, 200)))
    p.on('console', m => { if (m.type() === 'error' && !/favicon|Failed to load resource|net::|worker|fetch/i.test(m.text())) errs.push('CONSOLE ' + m.text().slice(0, 200)) })
    p.on('dialog', d => d.accept().catch(() => {}))
    await p.goto('http://localhost:5198/'); await p.waitForTimeout(4000)
    for (const r of list) {
      const go = async () => { await p.evaluate(r => { document.querySelectorAll('.modal-overlay').forEach(m => m.remove()); history.pushState({}, '', r); dispatchEvent(new PopStateEvent('popstate')) }, r); await p.waitForTimeout(1300) }
      try {
        await go()
        const labels = await p.evaluate(re => { re = new RegExp(re); return [...document.querySelectorAll('#main-content button')].filter(b => b.offsetParent && !b.disabled && re.test(b.textContent) && !/ลบ|delete|ออกจากระบบ|ล้าง|reset|รีเซ็ต|ส่ง(?:ทันที|ทั้งหมด|ข้อความ|ไลน์|LINE|SMS)|Excel|PDF|พิมพ์|ดาวน์โหลด|export|นำเข้า|import/i.test(b.textContent)).map(b => b.textContent.trim().slice(0, 40)) }, ADD.source)
        for (const lab of [...new Set(labels)].slice(0, 3)) {
          errs.length = 0
          await go()
          await p.evaluate(() => { globalThis.__WRITES = []; document.querySelectorAll('.toast-msg').forEach(t => t.remove()) })
          const clicked = await p.evaluate(lab => { const bt = [...document.querySelectorAll('#main-content button')].find(b => b.offsetParent && b.textContent.trim().slice(0, 40) === lab); if (!bt) return false; bt.click(); return true }, lab)
          if (!clicked) continue
          await p.waitForTimeout(700)
          const hasModal = await p.evaluate(() => !!document.querySelector('.modal-overlay .modal'))
          let res = { lab, modal: hasModal }
          if (hasModal) {
            res.filled = await p.evaluate(() => {
              const m = [...document.querySelectorAll('.modal-overlay .modal')].pop(); let n = 0
              const today = new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10)
              for (const el of m.querySelectorAll('input, select, textarea')) {
                if (!el.offsetParent || el.disabled || el.readOnly) continue
                const t = (el.type || '').toLowerCase(), nm = (el.id + ' ' + el.name + ' ' + (el.placeholder || '')).toLowerCase()
                const set = v => { el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); n++ }
                if (el.tagName === 'SELECT') { if (el.options.length > 1 && !el.value) { el.selectedIndex = 1; el.dispatchEvent(new Event('change', { bubbles: true })); n++ } continue }
                if (t === 'checkbox' || t === 'radio' || t === 'file' || t === 'hidden' || t === 'color' || t === 'range') continue
                if (el.value) continue
                if (t === 'date') set(today); else if (t === 'time') set('10:30'); else if (t === 'month') set(today.slice(0, 7)); else if (t === 'datetime-local') set(today + 'T10:30')
                else if (t === 'number') set('1200'); else if (t === 'tel' || /phone|tel|เบอร์/.test(nm)) set('0812345678'); else if (t === 'email' || /email/.test(nm)) set('test@example.com')
                else if (/vin|ตัวถัง/.test(nm)) set('LVTDB24B5RD000123')
                else if (/plate|ทะเบียน/.test(nm)) set('1กข 1234')
                else if (/tax|ภาษี|เลขประจำตัว|idcard|บัตร/.test(nm)) set('1234567890121')
                else set('ทดสอบ ฟอร์ม')
              }
              return n
            })
            await p.waitForTimeout(300)
            const saved = await p.evaluate(() => {
              const m = [...document.querySelectorAll('.modal-overlay .modal')].pop()
              const bs = [...m.querySelectorAll('.modal-footer button, button.btn-primary, button.btn-success, .modal-body button.btn')].filter(b => b.offsetParent && !b.disabled && !/ยกเลิก|^ปิด|cancel|ลบ|พูดแทนพิมพ์|เพิ่มประวัติ|✕/i.test(b.textContent))
              const bt = bs.find(b => /บันทึก|สร้าง|ยืนยัน|เพิ่ม|ส่ง|ตกลง|ขอ|ลง|เปิด|ล็อค|นัด/.test(b.textContent)) || bs.pop()
              if (!bt) return null; const t = bt.textContent.trim().slice(0, 30); bt.click(); return t
            })
            res.saveBtn = saved
            await p.waitForTimeout(1500)
            Object.assign(res, await p.evaluate(() => ({
              writes: (globalThis.__WRITES || []).map(w => w.op + ':' + w.col).slice(0, 5),
              toasts: [...document.querySelectorAll('.toast-msg')].map(t => t.textContent.slice(0, 120)),
              stillOpen: !!document.querySelector('.modal-overlay .modal'),
            })))
          } else {
            res.url = p.url().replace('http://localhost:5198', '')
          }
          res.errs = [...new Set(errs)].slice(0, 3)
          out.push({ r, ...res })
        }
      } catch (e) { out.push({ r, fatal: e.message.slice(0, 150) }) }
    }
    await ctx.close()
  }))
  fs.writeFileSync('/tmp/formfuzz.json', JSON.stringify(out, null, 1)); console.log('pages', routes.length, 'entries', out.length); await b.close()
})()
