const { chromium } = require('playwright'); const fs = require('fs'); const T = __dirname;
let ok = 0, bad = 0; const chk = (c, m) => { if (c) { ok++; console.log('ok  ', m); } else { bad++; console.log('FAIL', m); } };
(async () => { const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
  for (const [g, f] of [['firestore', 'fake-fs3'], ['auth', 'fake-auth-g'], ['app', 'fake-app']]) await ctx.route(`**/firebase-${g}.js`, r => r.fulfill({ contentType: 'application/javascript', body: fs.readFileSync(`${T}/${f}.js`, 'utf8') }));
  await ctx.route('**/firebase-analytics.js', r => r.abort());
  await ctx.addInitScript(() => { window.__shared = []; navigator.share = async x => { window.__shared.push(x.text); }; });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto('http://localhost:8765/cal/index.html');
  await p.evaluate(() => { localStorage.clear(); localStorage.setItem('tc-guide', '1'); localStorage.setItem('tc-news-photo-1', '1'); localStorage.setItem('__uid', 'u1'); localStorage.setItem('__signed', '1');
    localStorage.setItem('__store', JSON.stringify([['users/u1', { name: '김하늘', gender: 'F', theme: 'lime' }],
      ['users/u1/events/e1', { date: '2026-12-28', start: '19:00', end: '21:00', place: '내곡', court: '7번', capF: 2, capM: 2, mine: true, hosts: ['김하늘'], participants: [{ id: 'a', name: '김하늘', gender: 'F', at: 1 }], paid: [] }]])); });
  // 주소에 // 가 겹친 채로 열어서 링크 만들기
  await p.goto('http://localhost:8765//cal/index.html'); await p.waitForTimeout(1200);
  chk(new URL(p.url()).pathname === '/cal/index.html', '열자마자 주소 고침 ' + p.url());
  await p.click('.seg [data-mode="list"]'); await p.click('[data-id="e1"] .court'); await p.waitForTimeout(300);
  await p.click('#dlg-view [data-call]'); await p.click('#cl-link'); await p.click('#ln-go'); await p.waitForTimeout(600);
  const url = ((await p.evaluate(() => window.__shared))[0].match(/http\S+\?j=[a-z0-9]+/) || [])[0];
  chk(url && !/\/\/cal/.test(url.replace('http://', '')), '링크에 // 없음 ' + url);
  const code = url.split('?j=')[1];
  // 로그인 안 한 사람이 // 주소로 들어와도 링크 화면
  await p.evaluate(() => { localStorage.setItem('__signed', '0'); });
  await p.goto('http://localhost:8765//cal/index.html?j=' + code); await p.waitForTimeout(1500);
  chk(!(await p.evaluate(() => document.getElementById('land').hidden)) && /Google로 로그인/.test(await p.textContent('#land-c')), '// 주소 링크도 미리보기 뜸');
  console.log('errors', errs); console.log(`\n${ok} ok, ${bad} fail`); await b.close(); })();
