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
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto('http://localhost:8765/cal/index.html');
  await p.evaluate(() => { const P = (n, g) => ({ id: n, name: n, gender: g, at: 1 });
    sessionStorage.clear(); localStorage.clear(); localStorage.setItem('__signed', '1'); localStorage.setItem('tc-guide','1');localStorage.setItem('tc-news-photo-1','1');
    localStorage.setItem('__store', JSON.stringify([['users/u1', { name: '김하늘', gender: 'F', theme: 'lime', gcal: { on: true, calId: 'tennis@group', calName: '🎾', synced: {} } }],
      ['users/u1/events/a', { date: '2026-12-20', start: '20:00', end: '22:00', place: '양재', court: '3', participants: [P('김하늘','F')] }],
      ['users/u1/events/b', { date: '2026-12-22', start: '20:00', end: '22:00', place: '내곡', court: '1', participants: [P('김하늘','F')] }],
      ['users/u2', { name: '다른사람' }]])); });
  // 구글 연결된 상태로 시작 (토큰 있음) → 먼저 구글에 2개 들어가게
  await p.evaluate(() => sessionStorage.setItem('tc-gtok', JSON.stringify({ t: 'tokX', exp: Date.now() + 3e6, u: 'u1' })));
  await p.reload(); await p.waitForTimeout(2000);
  console.log('google before:', Object.keys(G.cals['tennis@group']).length);
  await p.click('#mnBtn').then(() => p.click('.mn-me')); await p.waitForTimeout(300);
  console.log('del link visible:', await p.isVisible('#p-del'));
  await p.click('#p-del'); await p.waitForTimeout(300);
  console.log('dialog:', await p.isVisible('#dlg-del'), 'n=', await p.textContent('#del-n'), 'gc note:', await p.isVisible('#del-gc'));
  await p.locator('#dlg-del .sheet').screenshot({ path: T + '/../out/del-dlg.png' });
  await p.click('#del-go'); await p.waitForTimeout(2000);
  console.log('err:', await p.isVisible('#del-err'), await p.textContent('#del-err'), await p.textContent('#del-go'));
  console.log('store after:', JSON.stringify(await p.evaluate(() => window.__dump().map(x => x[0]))));
  console.log('auth deleted:', await p.evaluate(() => window.__deleted), '| toast:', await p.textContent('#toast'));
  console.log('google after:', Object.keys(G.cals['tennis@group']).length, '| google calls:', G.log.filter(x => x.startsWith('DELETE')).length);
  await p.screenshot({ path: T + '/../out/del-after.png' });
  console.log('errors:', errs); await b.close();
})();
