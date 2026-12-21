const { chromium } = require('playwright'); const fs = require('fs'); const T = __dirname;
require('fs').mkdirSync(__dirname + '/../out', { recursive: true });
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  for (const [g, f] of [['firestore', 'fake-fs3'], ['auth', 'fake-auth-g'], ['app', 'fake-app']]) await ctx.route(`**/firebase-${g}.js`, r => r.fulfill({ contentType: 'application/javascript', body: fs.readFileSync(`${T}/${f}.js`, 'utf8') }));
  await ctx.route('**/firebase-analytics.js', r => r.abort());
  // 가짜 구글 캘린더
  const G = { cals: { primary: {}, 'tennis@group': {} }, log: [] };
  await ctx.route('https://www.googleapis.com/calendar/v3/**', async r => {
    const req = r.request(), u = new URL(req.url()), m = req.method(), path = decodeURIComponent(u.pathname.replace('/calendar/v3/', ''));
    const auth = req.headers()['authorization'];
    G.log.push(m + ' ' + path);
    if (G.expire && auth === 'Bearer ' + G.expire) return r.fulfill({ status: 401, body: '{}' });
    if (path === 'users/me/calendarList') return r.fulfill({ json: { items: [{ id: 'primary@x', summary: 'da@gmail.com', primary: true }, { id: 'tennis@group', summary: '🎾테니스🎾' }] } });
    let mm = path.match(/^calendars\/([^/]+)\/events(?:\/(.+))?$/);
    if (mm) { const cal = G.cals[mm[1] === 'primary@x' ? 'primary' : mm[1]]; if (!cal) return r.fulfill({ status: 404, json: { error: { message: 'cal' } } });
      const body = req.postDataJSON && req.postData() ? req.postDataJSON() : null;
      if (m === 'PUT') { if (!cal[mm[2]]) return r.fulfill({ status: 404, json: { error: { message: 'nf' } } }); cal[mm[2]] = body; return r.fulfill({ json: body }); }
      if (m === 'POST') { cal[body.id] = body; return r.fulfill({ json: body }); }
      if (m === 'DELETE') { if (!cal[mm[2]]) return r.fulfill({ status: 410, body: '' }); delete cal[mm[2]]; return r.fulfill({ status: 204, body: '' }); }
    }
    return r.fulfill({ status: 400, json: { error: { message: 'unhandled ' + m + ' ' + path } } });
  });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => d.accept());
  await p.goto('http://localhost:8765/cal/index.html');
  await p.evaluate(() => { const P = (n, g) => ({ id: n, name: n, gender: g, at: 1 });
    sessionStorage.clear(); localStorage.setItem('__signed', '1'); localStorage.setItem('tc-news-photo-1', '1');
    localStorage.setItem('__store', JSON.stringify([['users/u1', { name: '정다슬', gender: 'F', theme: 'lime' }],
      ['users/u1/events/a', { date: '2026-12-20', start: '20:00', end: '22:00', place: '매헌', court: '3', capF: 2, capM: 2, mine: true, hosts: ['정다슬'], courtFee: 22000, participants: [P('정다슬','F'), P('김지훈','M')], memo: '주차 B2' }],
      ['users/u1/events/b', { date: '2026-12-22', place: '내곡', kind: 'club', clubTag: '교류전', host: '테니스클럽', participants: [P('정다슬','F')] }]])); });
  await p.reload(); await p.waitForTimeout(1000);
  const cal = () => JSON.parse(JSON.stringify(G.cals));
  const sum = c => Object.fromEntries(Object.entries(c).map(([k, v]) => [k, Object.values(v).map(e => e.summary + ' | ' + (e.start.dateTime || e.start.date) + '~' + (e.end.dateTime || e.end.date))]));
  console.log('1 chip hidden before connect:', await p.isHidden('#gc-chip'));
  await p.click('#mnBtn').then(() => p.click('.mn-me')); await p.waitForTimeout(300);
  await p.locator('#dlg-prof .sheet').screenshot({ path: T + '/../out/gc-before.png' });
  await p.click('#gc-btn'); await p.waitForTimeout(1500);
  console.log('2 scopes:', await p.evaluate(() => window.__scopes.slice(-2)));
  console.log('2 after connect (expect empty):', sum(cal()), '|', await p.textContent('#gc-state'), '|', await p.$eval('#gc-cal', s => [...s.options].map(o => o.textContent + (o.selected ? '*' : '')).join(', ')));
  await p.locator('#dlg-prof .sheet').screenshot({ path: T + '/../out/gc-pick.png' });
  await p.selectOption('#gc-cal', 'primary@x'); await p.waitForTimeout(1500);
  console.log('2b after pick primary:', sum(cal()));
  console.log('  state:', await p.textContent('#gc-state'), '| select:', await p.$eval('#gc-cal', s => [...s.options].map(o => o.textContent + (o.selected ? '*' : '')).join(', ')));
  await p.locator('#dlg-prof .sheet').screenshot({ path: T + '/../out/gc-after.png' });
  console.log('  synced in profile:', await p.evaluate(() => Object.keys(window.__dump().find(x => x[0] === 'users/u1')[1].gcal.synced)));
  // 캘린더 바꾸기 → 기본에서 지우고 테니스에 넣기
  await p.selectOption('#gc-cal', 'tennis@group'); await p.waitForTimeout(1500);
  console.log('3 after switch:', sum(cal()));
  await p.click('#p-x');
  // 다른 기기에서 고친 것처럼: 장소 변경 + b 삭제 + 새 일정
  await p.evaluate(() => { window.__upd('users/u1/events/a', { place: '양재', end: '23:00' }); window.__del('users/u1/events/b'); });
  await p.waitForTimeout(1500);
  console.log('4 after edit/delete:', sum(cal()));
  // 토큰 만료 → 칩 표시 → 누르면 반영
  await p.evaluate(() => { const t = JSON.parse(localStorage.getItem('tc-gtok')); t.exp = Date.now() - 1; localStorage.setItem('tc-gtok', JSON.stringify(t)); });
  await p.reload(); await p.waitForTimeout(1000);
  await p.evaluate(() => window.__upd('users/u1/events/a', { court: '5' })); await p.waitForTimeout(1500);
  await p.screenshot({ path: T + '/../out/chip-red.png', clip: { x: 0, y: 0, width: 390, height: 60 } }); await p.click('#mnBtn').then(() => p.click('.mn-me')); await p.waitForTimeout(300); await p.locator('.gc-row').first().screenshot({ path: T + '/../out/chip-set.png' }); await p.click('#p-x'); await p.waitForTimeout(200);
  console.log('5 chip visible:', await p.isVisible('#gc-chip'), await p.textContent('#gc-chip'));
  await p.screenshot({ path: T + '/../out/gc-chip.png', clip: { x: 0, y: 0, width: 390, height: 120 } });
  await p.evaluate(() => { window.__slow = true; }); await p.click('#gc-chip'); await p.waitForTimeout(150); console.log('during:', await p.textContent('#gc-chip'), await p.isDisabled('#gc-chip')); await p.screenshot({ path: T + '/../out/chip-busy.png', clip: { x: 0, y: 0, width: 390, height: 60 } }); await p.waitForTimeout(2500);
  console.log('5 after chip:', sum(cal()), 'chip hidden:', await p.isHidden('#gc-chip'));
  console.log('desc:', Object.values(G.cals['tennis@group'])[0].description);
  console.log('errors', errs); await b.close();
})();
