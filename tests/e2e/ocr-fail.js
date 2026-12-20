// 사진으로 넣기 실패 화면: ① 예약이 없는 사진 → 못 찾았어요 + 직접 입력 ② 인식 도구를 못 받음
// node ocr-fail.js <출력 폴더> <배율> <예약 없는 사진>   (OCR_NM 필요)
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path'); const T = __dirname;
const O = process.argv[2] || '/tmp/ocrf', SC = +(process.argv[3] || 1), IMG = process.argv[4], NM = process.env.OCR_NM;
fs.mkdirSync(O, { recursive: true });
let ok = 0, fail = 0; const t = (c, m) => { if (c) ok++; else { fail++; console.log('FAIL', m); } };
(async () => {
  const b = await chromium.launch(); const errs = [];
  async function page(cdnOk) {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: SC });
    for (const [g, f] of [['firestore', 'fake-fs3'], ['auth', 'fake-auth-g'], ['app', 'fake-app']]) await ctx.route(`**/firebase-${g}.js`, r => r.fulfill({ contentType: 'application/javascript', body: fs.readFileSync(`${T}/${f}.js`, 'utf8') }));
    await ctx.route('**/firebase-analytics.js', r => r.abort()); await ctx.route('**/fonts.g*/**', r => r.abort());
    await ctx.route('https://cdn.jsdelivr.net/npm/**', r => {
      if (!cdnOk) return r.abort();
      const u = new URL(r.request().url()).pathname.replace('/npm/', ''); const f = path.join(NM, u.replace(/^(tesseract\.js(-core)?)@[^/]+/, '$1'));
      r.fulfill({ body: fs.readFileSync(f), contentType: f.endsWith('.js') ? 'application/javascript' : f.endsWith('.wasm') ? 'application/wasm' : 'application/octet-stream' });
    });
    const p = await ctx.newPage(); await p.clock.setFixedTime(new Date('2026-12-20T22:00:00+09:00')); p.on('pageerror', e => errs.push(e.message));
    await p.goto('http://localhost:8765/cal/index.html');
    await p.evaluate(() => { localStorage.clear(); localStorage.setItem('tc-guide', '1'); localStorage.setItem('tc-news-share-1', '1'); localStorage.setItem('__signed', '1'); localStorage.setItem('__store', JSON.stringify([['users/u1', { name: '김하늘', gender: 'F', theme: 'lime' }]])); });
    await p.reload(); await p.waitForTimeout(1200); return p;
  }
  let p = await page(true);
  await p.click('#fab'); await p.waitForTimeout(300); await p.screenshot({ path: O + '/1-add-tip.png' });
  t(/테니스장·날짜·시간이 보이는 예약 화면을 올리면 한 번에 읽어서/.test(await p.textContent('#dlg-add')), 'tip');
  await p.setInputFiles('#f-ocr-file', IMG); await p.waitForSelector('.oc-fail', { timeout: 120000 }); await p.waitForTimeout(300);
  await p.screenshot({ path: O + '/2-none.png' });
  t(/못 찾았어요/.test(await p.textContent('#oc-body')) && await p.textContent('#oc-go') === '다른 사진 넣기' && await p.isVisible('#oc-hand') && !(await p.isVisible('#oc-again')), 'none');
  await p.click('#oc-hand'); await p.waitForTimeout(300); t(await p.evaluate(() => document.getElementById('dlg').open), 'hand from none');
  p = await page(false);
  await p.click('#fab'); await p.setInputFiles('#f-ocr-file', IMG); await p.waitForSelector('.oc-fail', { timeout: 60000 }); await p.waitForTimeout(300);
  await p.screenshot({ path: O + '/3-error.png' });
  t(/사진을 읽지 못했어요/.test(await p.textContent('#oc-body')) && await p.textContent('#oc-go') === '다시 시도', 'error');
  console.log('errors', errs, ok + ' ok, ' + fail + ' fail'); await b.close();
})();
