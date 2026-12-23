/* 키보드가 뜰 때 일정 등록 창: 아이폰은 크기 그대로(줄면 화면 위로 사라진다), 화면 자체가 줄어드는 안드로이드는 같이 줄기.
   크로미움에는 폰 키보드가 없어서 innerHeight·visualViewport 값만 바꿔 흉내 낸다 */
const { chromium } = require('playwright'); const fs = require('fs'); const T = __dirname;
let ok = 0, bad = 0; const chk = (c, m) => { c ? ok++ : (bad++, console.log('FAIL', m)); };
(async () => {
  const b = await chromium.launch(), errs = [];
  const run = async (ios, fn) => {
    const ctx = await b.newContext({ viewport: { width: 402, height: 874 } });
    for (const [g, f] of [['firestore', 'fake-fs3'], ['auth', 'fake-auth-g'], ['app', 'fake-app']]) await ctx.route(`**/firebase-${g}.js`, r => r.fulfill({ contentType: 'application/javascript', body: fs.readFileSync(`${T}/${f}.js`, 'utf8') }));
    await ctx.route('**/firebase-analytics.js', r => r.abort());
    await ctx.addInitScript(ios => {
      const sup = CSS.supports.bind(CSS); CSS.supports = (...a) => a[0] === '-webkit-touch-callout' ? ios : sup(...a);
      const s = { w: 402, inner: 874, vis: 874 }, get = (o, k, f) => Object.defineProperty(o, k, { configurable: true, get: f });
      get(window, 'innerWidth', () => s.w); get(window, 'innerHeight', () => s.inner); get(window.visualViewport, 'height', () => s.vis);
      window.__size = (inner, vis, w) => { s.inner = inner; s.vis = vis; s.w = w || 402; window.visualViewport.dispatchEvent(new Event('resize')); window.dispatchEvent(new Event('resize')); };
      ['tc-guide', 'tc-news-photo-1'].forEach(k => localStorage.setItem(k, '1')); localStorage.setItem('__signed', '1'); localStorage.setItem('__uid', 'u1');
      localStorage.setItem('__store', JSON.stringify([['users/u1', { name: '김하늘', gender: 'F' }]]));
    }, ios);
    const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message));
    await p.goto('http://localhost:8765/cal/index.html'); await p.waitForTimeout(1200);
    await p.click('#fab'); await p.waitForTimeout(300); await p.getByRole('button', { name: '직접 입력 테니스장' }).click(); await p.waitForTimeout(400);
    const box = () => p.evaluate(() => { const r = [...document.querySelectorAll('dialog[open]')].pop().getBoundingClientRect(); return { y: Math.round(r.y), h: Math.round(r.height) }; });
    const size = (...a) => p.evaluate(a => window.__size(...a), a);
    await fn(box, size); await ctx.close();
  };
  const same = (a, b) => a.y === b.y && a.h === b.h, J = JSON.stringify;
  await run(true, async (box, size) => {
    const a = await box(); chk(a.h > 600, '창이 열림 ' + J(a));
    await size(490, 490); let k = await box(); chk(same(a, k), '아이폰 홈 화면 앱: 키보드가 떠도 그대로 ' + J([a, k]));
    await size(874, 874); k = await box(); chk(same(a, k), '키보드를 닫아도 그대로 ' + J([a, k]));
    await size(874, 490); k = await box(); chk(same(a, k), '아이폰 사파리: 키보드가 떠도 그대로 ' + J([a, k]));
    await size(790, 790); k = await box(); chk(k.h === a.h - 84, '주소창이 펴지면 그만큼 줄기 ' + J([a, k]));
    await size(402, 402, 874); k = await box(); chk(k.h === 402 - 72, '가로로 돌리면 맞춰 줄기 ' + J(k));
  });
  await run(false, async (box, size) => {
    const a = await box(); await size(490, 490); const k = await box();
    chk(k.h === 490 - 72, '안드로이드에서 화면이 줄면 창도 줄기 ' + J([a, k]));
  });
  await b.close(); console.log('errors', J(errs)); console.log(`${ok} ok, ${bad} fail`);
})();
