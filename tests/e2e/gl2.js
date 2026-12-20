const { chromium } = require('playwright'); const fs = require('fs'); const T = __dirname;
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
  const seed = gcal => p.evaluate(g => { const P = (n, x) => ({ id: n, name: n, gender: x, at: 1 });
    sessionStorage.clear(); localStorage.clear(); localStorage.setItem('__signed', '0');
    localStorage.setItem('__store', JSON.stringify([['users/u1', Object.assign({ name: '정다슬', gender: 'F', theme: 'lime' }, g ? { gcal: g } : {})],
      ['users/u1/events/a', { date: '2026-12-20', start: '20:00', end: '22:00', place: '매헌', court: '3', capF: 2, capM: 2, mine: true, hosts: ['정다슬'], participants: [P('정다슬','F')] }]])); }, gcal);
  const sum = () => Object.fromEntries(Object.entries(G.cals).map(([k, v]) => [k, Object.values(v).map(e => e.summary)]));
  const login = async () => { await p.reload(); await p.waitForTimeout(600); await p.click('#lc-ban [data-login]'); await p.waitForTimeout(1800); };
  const st = async l => console.log(l, '| scopes:', await p.evaluate(() => (window.__scopes || []).length), '| tok:', await p.evaluate(() => !!sessionStorage.getItem('tc-gtok')), '| want:', await p.evaluate(() => localStorage.getItem('tc-gwant')), '| chip:', await p.isVisible('#gc-chip'), '|', JSON.stringify(sum()));
  // A. 연동 안 쓰는 사람: 평소 로그인
  await seed(null); await login(); await st('A no-gcal login');
  // B. 연동 쓰는 사람, 새 주소에서 첫 로그인(기기 기록 없음) → 평소 로그인 + 빨간 칩
  await seed({ on: true, calId: 'tennis@group', calName: '🎾테니스🎾', synced: {} }); await login(); await st('B first login new domain');
  // C. 로그아웃 후 다시 로그인 → 권한 같이 받고 바로 반영
  await p.evaluate(() => { localStorage.setItem('__signed', '0'); sessionStorage.clear(); }); await login(); await st('C relogin');
  console.log('errors:', errs); await b.close();
})();
