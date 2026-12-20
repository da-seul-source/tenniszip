// 새 기능 안내 팝업: 원래 쓰던 사람에게 한 번
const { chromium } = require('playwright'); const fs = require('fs'); const T = __dirname;
let ok = 0, bad = 0; const chk = (c, m) => { if (c) { ok++; console.log('ok  ', m); } else { bad++; console.log('FAIL', m); } };
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
  for (const [g, f] of [['firestore', 'fake-fs3'], ['auth', 'fake-auth-g'], ['app', 'fake-app']]) await ctx.route(`**/firebase-${g}.js`, r => r.fulfill({ contentType: 'application/javascript', body: fs.readFileSync(`${T}/${f}.js`, 'utf8') }));
  await ctx.route('**/firebase-analytics.js', r => r.abort());
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  const W = ms => p.waitForTimeout(ms || 500); const open = () => p.evaluate(() => document.getElementById('dlg-news').open);
  await p.goto('http://localhost:8765/cal/index.html');
  await p.evaluate(() => { localStorage.clear(); localStorage.setItem('tc-guide', '1'); localStorage.setItem('__uid', 'u1'); localStorage.setItem('__signed', '1');
    localStorage.setItem('__store', JSON.stringify([['users/u1', { name: '김하늘', gender: 'F', theme: 'lime' }]])); });
  await p.reload(); await W(1200);
  chk(await open(), '원래 쓰던 사람: 팝업 뜸');
  await p.click('#nw-guide'); await W(300);
  chk(!(await open()) && /사진으로 일정 넣기/.test(await p.textContent('#gd-title')), '사용법 보기 → 사진으로 일정 넣기 열림');
  await p.reload(); await W(1200); chk(!(await open()), '다시 열면 안 뜸');
  await p.evaluate(() => { localStorage.removeItem('tc-guide'); localStorage.removeItem('tc-news-photo-1'); }); await p.reload(); await W(1200);
  chk(!(await open()), '사용법도 안 보고 일정도 없는 처음 온 사람: 안 뜸');
  await p.evaluate(() => { const s = new Map(JSON.parse(localStorage.getItem('__store'))); s.set('users/u1/events/e1', { date: '2026-12-20', start: '20:00', end: '22:00', place: '양재', mine: true, participants: [] }); localStorage.setItem('__store', JSON.stringify([...s])); });
  await p.reload(); await W(1200);
  chk(await open(), '사용법은 안 봤어도 일정이 있으면 뜸');
  await p.click('#nw-ok'); await W(200); chk(!(await open()), '확인으로 닫힘');
  console.log('errors', errs); console.log(`\n${ok} ok, ${bad} fail`); await b.close();
})();
