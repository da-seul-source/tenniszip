const { chromium } = require('playwright'); const fs = require('fs'); const T = __dirname;
const OLD = fs.readFileSync(require('path').resolve(__dirname, '../../cal/index.html'), 'utf8'), NEW = OLD + '\n<!-- v2 -->\n';
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext();
  for (const [g, f] of [['firestore', 'fake-fs3'], ['auth', 'fake-auth-g'], ['app', 'fake-app']]) await ctx.route(`**/firebase-${g}.js`, r => r.fulfill({ contentType: 'application/javascript', body: fs.readFileSync(`${T}/${f}.js`, 'utf8') }));
  await ctx.route('**/firebase-analytics.js', r => r.abort());
  await ctx.route('http://x.test/shared/**', r => { const f = require('path').resolve(__dirname, '../..') + new URL(r.request().url()).pathname; r.fulfill({ contentType: f.endsWith('.css') ? 'text/css' : 'application/javascript', body: fs.readFileSync(f, 'utf8') }); });
  let serverNew = false;
  // 문서(화면)는 계속 예전 것(캐시가 안 바뀐 상황), fetch 확인은 새 것
  await ctx.route('http://x.test/cal/', r => r.fulfill({ contentType: 'text/html', body: r.request().resourceType() === 'document' ? OLD : (serverNew ? NEW : OLD) }));
  const p = await ctx.newPage(); let loads = 0; p.on('load', () => loads++);
  await p.goto('http://x.test/cal/'); await p.evaluate(() => { localStorage.setItem('__signed', '1'); localStorage.setItem('__store', JSON.stringify([['users/u1', { name: '김하늘', gender: 'F' }]])); });
  await p.reload(); await p.waitForTimeout(3500); loads = 0;
  serverNew = true;
  await p.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await p.waitForTimeout(2500);
  console.log('after new version (expect 1):', loads);
  await p.waitForTimeout(3000);
  await p.evaluate(() => sessionStorage.setItem('tc-reload', '0'));   // 60초 지난 셈
  await p.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await p.waitForTimeout(2500);
  console.log('stale cache, same version again (expect 1):', loads);
  await b.close();
})();
