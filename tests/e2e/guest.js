const { chromium } = require('playwright'); const fs = require('fs'); const T = __dirname, O = T + '/../out/guest'; fs.mkdirSync(O, { recursive: true });
require('fs').mkdirSync(__dirname + '/../out', { recursive: true });
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  for (const [g, f] of [['firestore', 'fake-fs3'], ['auth', 'fake-auth-g'], ['app', 'fake-app']]) await ctx.route(`**/firebase-${g}.js`, r => r.fulfill({ contentType: 'application/javascript', body: fs.readFileSync(`${T}/${f}.js`, 'utf8') }));
  await ctx.route('**/firebase-analytics.js', r => r.abort());
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => d.accept());
  const st = () => p.evaluate(() => ({ ready: document.body.classList.contains('ready'), guest: document.body.classList.contains('guest'), ban: !document.getElementById('lc-ban').hidden, login: !document.getElementById('lc-ban').hidden, prof: !document.getElementById('btn-prof').hidden,
    open: [...document.querySelectorAll('dialog[open]')].map(d => d.id), local: (JSON.parse(localStorage.getItem('tc-local') || 'null') || { events: {} }), store: JSON.parse(localStorage.getItem('__store') || '[]').map(x => x[0]) }));
  await p.goto('http://localhost:8765/cal/index.html');
  await p.evaluate(() => { localStorage.clear(); sessionStorage.clear(); localStorage.setItem('tc-guide', '1'); localStorage.setItem('tc-news-photo-1', '1'); });
  await p.reload(); await p.waitForTimeout(1000);
  let s = await st(); console.log('1 guest start', s.ready, s.guest, s.ban, s.login, s.prof, s.open);
  await p.screenshot({ path: O + '/1-start.png' });
  await p.click('#fab'); await p.waitForTimeout(300); s = await st(); console.log('2 fab ->', s.open);
  await p.screenshot({ path: O + '/2-login-sheet.png' });
  await p.click('#lg-skip'); await p.waitForTimeout(300); s = await st(); console.log('3 skip ->', s.open);
  await p.fill('#p-name', '김하늘'); await p.click('#p-save'); await p.waitForTimeout(400); s = await st(); console.log('4 profile saved ->', s.open, 'local profile', !!s.local.profile, 'prof btn', s.prof);
  await p.click('#ad-hand'); await p.waitForTimeout(200);
  await p.fill('#f-place', '양재'); await p.fill('#f-court', '3번'); await p.fill('#f-date', '2026-12-20'); await p.fill('#f-start', '20:00'); await p.fill('#f-end', '22:00');
  await p.fill('#f-person', '이준호'); await p.click('#f-add').catch(()=>{});
  await p.click('#f-submit'); await p.waitForTimeout(500); s = await st(); console.log('5 saved local events', Object.keys(s.local.events).length, 'server docs', s.store.length);
  await p.screenshot({ path: O + '/3-guest-cal.png' });
  await p.reload(); await p.waitForTimeout(1000); s = await st(); console.log('6 after reload count', await p.evaluate(() => document.getElementById('view').textContent.includes('양재')), s.guest);
  await p.click('#fab'); await p.waitForTimeout(300); s = await st(); console.log('7 fab again ->', s.open);
  await p.keyboard.press('Escape'); await p.waitForTimeout(200); await p.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close()));
  // login with local data -> move prompt (existing account with profile)
  await p.evaluate(() => localStorage.setItem('__store', JSON.stringify([['users/u1', { name: '정다슬', gender: 'F', theme: 'sky' }]])));
  await p.reload(); await p.waitForTimeout(800);
  await p.click('#lc-ban [data-login]'); await p.waitForTimeout(1200); s = await st(); console.log('8 login ->', s.guest, s.ban, s.open);
  await p.screenshot({ path: O + '/4-move.png' });
  await p.click('#mv-go'); await p.waitForTimeout(800); s = await st();
  const srv = await p.evaluate(() => JSON.parse(localStorage.getItem('__store')).filter(x => x[0].includes('/events/')).map(x => [x[1].place, x[1].participants.map(q => q.name)]));
  console.log('9 moved: server events', JSON.stringify(srv), 'local left', Object.keys(s.local.events).length, s.open);
  // logout -> guest, empty
  await p.evaluate(() => document.getElementById('btn-prof').click()); await p.waitForTimeout(200); await p.click('#p-logout'); await p.waitForTimeout(600); s = await st(); console.log('10 logout ->', s.guest, s.ban, s.prof);
  await p.setViewportSize({ width: 360, height: 800 }); console.log('width360', await p.evaluate(() => document.documentElement.scrollWidth));
  await p.screenshot({ path: O + '/5-logged-out.png' });
  console.log('errors', errs);
  await b.close();
})();
