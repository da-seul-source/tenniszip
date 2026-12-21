// 테마 색: 설정에서 고르면 바로 바뀌고, 저장하면 남는다
const { chromium } = require('playwright'); const fs = require('fs'); const T = __dirname, O = process.argv[2] || T + '/../out/th'; fs.mkdirSync(O, { recursive: true });
const SHOTS = (process.argv[3] || '').split(',').filter(Boolean);
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  for (const [g, f] of [['firestore', 'fake-fs3'], ['auth', 'fake-auth-g'], ['app', 'fake-app']]) await ctx.route(`**/firebase-${g}.js`, r => r.fulfill({ contentType: 'application/javascript', body: fs.readFileSync(`${T}/${f}.js`, 'utf8') }));
  await ctx.route('**/firebase-analytics.js', r => r.abort());
  const p = await ctx.newPage(); const errs = []; let ok = 0, fail = 0; p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => d.accept());
  const chk = (n, c) => { c ? ok++ : fail++; console.log((c ? 'ok ' : 'FAIL ') + n); };
  await p.goto('http://localhost:8765/cal/index.html');
  await p.evaluate(() => { localStorage.clear(); sessionStorage.clear(); localStorage.setItem('tc-guide', '1'); localStorage.setItem('tc-news-photo-1', '1');
    localStorage.setItem('__store', JSON.stringify([['users/u1', { name: '김하늘', gender: 'F', theme: 'lime' }],
      ['users/u1/events/e1', { date: '2026-12-23', start: '20:00', end: '22:00', place: '양재', court: '3번', participants: [{ name: '김하늘', g: 'F' }, { name: '최유나', g: 'F' }] }],
      ['users/u1/events/e3', { date: '2026-12-10', start: '19:00', end: '21:00', place: '반포', participants: [{ name: '김하늘', g: 'F' }] }],
      ['users/u1/events/e2', { date: '2026-12-27', start: '08:00', end: '10:00', place: '올림픽공원', participants: [{ name: '김하늘', g: 'F' }, { name: '박민준', g: 'M' }, { name: '이수아', g: 'F' }, { name: '정우진', g: 'M' }] }]])); });
  await p.reload(); await p.waitForTimeout(800);
  await p.click('#lc-ban [data-login]').catch(() => {}); await p.waitForTimeout(1200);
  await p.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close())); await p.waitForTimeout(200);
  await p.click('#mnBtn').then(() => p.click('.mn-me')); await p.waitForTimeout(300);
  const keys = await p.evaluate(() => [...document.querySelectorAll('#p-themes [data-th]')].map(b => b.dataset.th));
  chk('테마 14개 ' + keys.join(','), keys.length === 14);
  await p.evaluate(() => document.getElementById('p-th').scrollIntoView({ block: 'center' }));
  if (SHOTS.length) await p.screenshot({ path: O + '/0-setting.png' });
  await p.click('#p-themes [data-th="coral"]'); await p.waitForTimeout(200);
  const acc = await p.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--accent').trim());
  chk('누르면 바로 바뀜 ' + acc, acc.toUpperCase() === '#FFC9BF');
  if (SHOTS.length) await p.screenshot({ path: O + '/0-setting-coral.png' });
  await p.click('#p-save'); await p.waitForTimeout(600);
  const sv = await p.evaluate(() => JSON.parse(localStorage.getItem('__store')).find(x => x[0] === 'users/u1')[1].theme);
  chk('저장 ' + sv, sv === 'coral');
  await p.reload(); await p.waitForTimeout(1500);
  await p.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close()));
  const acc2 = await p.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--accent').trim());
  chk('새로고침 뒤에도 코랄 ' + acc2, acc2.toUpperCase() === '#FFC9BF');
  for (const k of SHOTS) {
    await p.click('#mnBtn').then(() => p.click('.mn-me')); await p.waitForTimeout(300); await p.click('#p-themes [data-th="' + k + '"]');
    await p.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close())); await p.waitForTimeout(200);
    await p.evaluate(() => scrollTo(0, 0));
    await p.screenshot({ path: O + '/cal-' + k + '.png' });
  }
  console.log(ok + ' ok, ' + fail + ' fail'); console.log('errors', errs);
  await b.close();
})();
