// 처음 로그인한 사람이 '처음 설정' 창에서 바로 구글 캘린더를 연결해도 되는지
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
  let n = 0, f = 0; const ok = (t, v) => { v ? n++ : f++; if (!v) console.log('FAIL', t); };
  const start = async () => { await p.evaluate(() => { sessionStorage.clear(); localStorage.clear(); localStorage.setItem('__signed', '1');
    localStorage.setItem('__store', JSON.stringify([['users/u1/events/a', { date: '2099-12-20', start: '20:00', end: '22:00', place: '매헌', court: '3', capF: 2, capM: 2, mine: true, hosts: [], participants: [] }]])); });
    await p.reload(); await p.waitForTimeout(1200); };
  const prof = () => p.evaluate(() => (window.__dump().find(x => x[0] === 'users/u1') || [])[1]);
  await start();
  ok('처음 설정 창', (await p.textContent('#p-title')) === '처음 설정');
  await p.click('#gc-btn'); await p.waitForTimeout(800);
  ok('캘린더 고르기 나옴', /골라 주세요/.test(await p.textContent('#gc-state')));
  ok('오류 안내 없음', !/연결하지 못했어요/.test(await p.evaluate(() => document.body.innerText)));
  await p.selectOption('#gc-cal', 'tennis@group'); await p.waitForTimeout(800);
  ok('연결됨 표시', /연결됨/.test(await p.textContent('#gc-state')));
  ok('시작하기 전엔 아무것도 안 넣음', Object.keys(G.cals['tennis@group']).length === 0 && !(await prof()));
  await p.fill('#p-name', '김하늘'); await p.click('#p-save'); await p.waitForTimeout(2500);
  const a = await prof();
  ok('고른 캘린더 저장', a && a.name === '김하늘' && a.gcal && a.gcal.on && a.gcal.calId === 'tennis@group');
  ok('일정이 구글에 들어감', Object.keys(G.cals['tennis@group']).length === 1);
  // 고르다 끊으면 저장 안 됨
  G.cals['tennis@group'] = {}; await start();
  await p.click('#gc-btn'); await p.waitForTimeout(600); await p.selectOption('#gc-cal', 'tennis@group'); await p.waitForTimeout(600);
  p.on('dialog', d => d.accept()); await p.click('#gc-btn'); await p.waitForTimeout(300);
  await p.fill('#p-name', '김하늘'); await p.click('#p-save'); await p.waitForTimeout(1800);
  const c = await prof();
  ok('끊고 시작하면 연동 없음', c && !c.gcal && Object.keys(G.cals['tennis@group']).length === 0);
  console.log('errors', errs, n + ' ok, ' + f + ' fail'); await b.close();
})();
