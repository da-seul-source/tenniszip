// 달력 시작 요일(일요일 / 월요일) 설정
const { chromium } = require('playwright'); const fs = require('fs'); const T = __dirname, O = T + '/../out/wk'; fs.mkdirSync(O, { recursive: true });
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  for (const [g, f] of [['firestore', 'fake-fs3'], ['auth', 'fake-auth-g'], ['app', 'fake-app']]) await ctx.route(`**/firebase-${g}.js`, r => r.fulfill({ contentType: 'application/javascript', body: fs.readFileSync(`${T}/${f}.js`, 'utf8') }));
  await ctx.route('**/firebase-analytics.js', r => r.abort());
  const p = await ctx.newPage(); const errs = []; let ok = 0, fail = 0; p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => d.accept());
  const chk = (n, c) => { c ? ok++ : fail++; console.log((c ? 'ok ' : 'FAIL ') + n); };
  const dows = () => p.evaluate(() => [...document.querySelectorAll('.dow')].map(x => x.textContent).join(''));
  const firstDay = () => p.evaluate(() => document.querySelector('.grid [data-day]').dataset.day);
  await p.goto('http://localhost:8765/cal/index.html');
  await p.evaluate(() => { localStorage.clear(); sessionStorage.clear(); localStorage.setItem('tc-guide', '1'); localStorage.setItem('tc-news-photo-1', '1');
    localStorage.setItem('__store', JSON.stringify([['users/u1', { name: '정다슬', gender: 'F', theme: 'lime' }],
      ['users/u1/events/e1', { date: '2026-12-21', start: '20:00', end: '22:00', place: '양재', court: '3번', participants: [{ name: '정다슬', g: 'F' }, { name: '김하늘', g: 'F' }] }],
      ['users/u1/events/e2', { date: '2026-12-27', start: '08:00', end: '10:00', place: '올림픽공원', participants: [{ name: '정다슬', g: 'F' }] }]])); });
  await p.reload(); await p.waitForTimeout(800);
  await p.click('#lc-ban [data-login]').catch(() => {}); await p.waitForTimeout(1200);
  await p.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close())); await p.waitForTimeout(200);
  chk('기본 일–토 ' + await dows(), await dows() === '일월화수목금토');
  chk('12월 첫 칸 11/29(일) ' + await firstDay(), await firstDay() === '2026-11-29');
  await p.screenshot({ path: O + '/1-sun.png' });
  await p.click('#mnBtn').then(() => p.click('.mn-me')); await p.waitForTimeout(300);
  await p.evaluate(() => document.getElementById('p-wk').scrollIntoView({ block: 'center' }));
  await p.screenshot({ path: O + '/2-setting.png' });
  await p.click('#p-week [data-pw="1"]'); await p.waitForTimeout(200);
  await p.screenshot({ path: O + '/3-setting-mon.png' });
  await p.click('#p-x'); await p.waitForTimeout(300);
  chk('저장 안 하고 닫으면 그대로 ' + await dows(), await dows() === '일월화수목금토');
  await p.click('#mnBtn').then(() => p.click('.mn-me')); await p.waitForTimeout(300);
  await p.click('#p-week [data-pw="1"]'); await p.click('#p-save'); await p.waitForTimeout(600);
  chk('월–일 ' + await dows(), await dows() === '월화수목금토일');
  chk('12월 첫 칸 11/30(월) ' + await firstDay(), await firstDay() === '2026-11-30');
  const sv = await p.evaluate(() => JSON.parse(localStorage.getItem('__store')).find(x => x[0] === 'users/u1')[1].weekStart);
  chk('서버에 weekStart 1 저장 ' + sv, sv === 1);
  await p.screenshot({ path: O + '/4-mon.png' });
  // 3월 2026(1일이 일요일) → 월–일이면 앞에 6칸
  await p.reload(); await p.waitForTimeout(1500);
  await p.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close()));
  chk('새로고침 뒤에도 월–일 ' + await dows(), await dows() === '월화수목금토일');
  const cells = await p.evaluate(() => document.querySelectorAll('.grid [data-day]').length % 7);
  chk('칸 수 7의 배수', cells === 0);
  console.log(ok + ' ok, ' + fail + ' fail'); console.log('errors', errs);
  await b.close();
})();
