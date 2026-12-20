// 대진표(/bracket/) 붙이기: 허브 카드, 캘린더 '대진표' 버튼 주소, 대진 화면이 테니스모음집 스타일로 뜨는지
const { chromium } = require('playwright'); const fs = require('fs'); const T = __dirname;
let ok = 0, fail = 0; const t = (c, m) => { c ? ok++ : (fail++, console.log('FAIL', m)); };
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
  // 캘린더는 가짜 Firebase, 대진은 Firebase 를 안 부르고 화면만 본다
  const FAKE = { firestore: 'fake-fs3', auth: 'fake-auth-g', app: 'fake-app' };
  await ctx.route('**/firebase-*.js', r => {
    const g = (r.request().url().match(/firebase-(\w+)\.js/) || [])[1];
    if (r.request().frame().url().includes('/bracket/') || !FAKE[g]) return r.abort();
    r.fulfill({ contentType: 'application/javascript', body: fs.readFileSync(`${T}/${FAKE[g]}.js`, 'utf8') });
  });
  await ctx.route('**/fonts.g*/**', r => r.abort());
  const p = await ctx.newPage(); await p.clock.setFixedTime(new Date('2026-12-18T15:00:00+09:00')); const errs = []; p.on('pageerror', e => errs.push(e.message));
  // 허브
  await p.goto('http://localhost:8765/'); await p.waitForTimeout(300);
  t(await p.locator('a.card[href="bracket/"]').count() === 1, '허브에 대진표 카드');
  // 캘린더 '대진표' 버튼이 같은 사이트의 /bracket/ 로
  await p.goto('http://localhost:8765/cal/index.html');
  const P = (n, g, i) => ({ id: 'p' + i, name: n, gender: g, at: i });
  await p.evaluate(d => { localStorage.clear(); localStorage.setItem('tc-guide', '1'); localStorage.setItem('tc-news-photo-1', '1'); localStorage.setItem('__signed', '1'); localStorage.setItem('__store', JSON.stringify(d)); },
    [['users/u1', { name: '김하늘', gender: 'F' }], ['users/u1/events/a', { date: '2026-12-20', start: '20:00', end: '22:00', place: '양재', court: '3번', gameType: '혼복', mine: true, participants: [P('김하늘', 'F', 1), P('박민준', 'M', 2)] }]]);
  await p.reload(); await p.waitForTimeout(1200); await p.click('.seg [data-mode="list"]'); await p.click('[data-id="a"] .court'); await p.waitForTimeout(400);
  const href = await p.getAttribute('#v-bracket', 'href');
  t(href && href.startsWith('http://localhost:8765/bracket/?new=1'), '대진표 버튼 주소 ' + href);
  // 대진 화면
  await p.goto('http://localhost:8765/bracket/'); await p.waitForTimeout(800);
  const st = await p.evaluate(() => ({ bg: getComputedStyle(document.body).backgroundColor, logo: document.querySelector('#logo circle')?.getAttribute('fill'), noticeH: getComputedStyle(document.getElementById('noticeH')).display }));
  t(st.bg === 'rgb(255, 255, 255)', '흰 바탕 ' + st.bg);
  t(st.logo === '#D5E36B', '테니스모음집 공 로고');
  t(st.noticeH === 'none', '공지 내용이 없으면 공지 제목도 숨김');
  t(!errs.some(e => !/fetch|import|Failed|firebase/i.test(e)), '화면 오류 ' + errs.join(' | '));
  console.log(ok + ' ok, ' + fail + ' fail'); await b.close();
})();
