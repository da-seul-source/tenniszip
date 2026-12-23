/* 내 정보 페이지(뒤로 가기, 대진표에서 열기)와 캘린더 설정(톱니): 나눠 저장해도 서로의 칸을 안 지우는지 */
const { chromium } = require('playwright'); const fs = require('fs'); const T = __dirname;
let ok = 0, bad = 0; const chk = (c, m) => { c ? ok++ : (bad++, console.log('FAIL', m)); };
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
  for (const [g, f] of [['firestore', 'fake-fs3'], ['auth', 'fake-auth-g'], ['app', 'fake-app']]) await ctx.route(`**/firebase-${g}.js`, r => r.fulfill({ contentType: 'application/javascript', body: fs.readFileSync(`${T}/${f}.js`, 'utf8') }));
  await ctx.route('**/firebase-analytics.js', r => r.abort());
  const p = await ctx.newPage(), errs = []; p.on('pageerror', e => errs.push(e.message));
  const U = 'http://localhost:8765/cal/index.html', W = ms => p.waitForTimeout(ms || 400);
  const me = () => p.evaluate(() => Object.fromEntries(window.__dump())['users/u1']);
  const open = async () => { await p.click('#mnBtn'); await p.click('.mn-me'); await W(); };
  const acc = () => p.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--accent').trim());
  await p.goto(U);
  await p.evaluate(() => {
    localStorage.clear(); ['tc-guide', 'tc-news-photo-1'].forEach(k => localStorage.setItem(k, '1')); localStorage.setItem('__signed', '1'); localStorage.setItem('__uid', 'u1');
    localStorage.setItem('__store', JSON.stringify([['users/u1', { name: '김하늘', gender: 'F', theme: 'lime', weekStart: 1, bank: '카카오뱅크 3333', toss: 'sky' }]]));
  });
  await p.goto(U); await W(1200);
  // ① 내 정보: 화면 전체, 닫기 세 가지
  await open();
  const box = await p.evaluate(() => { const r = document.querySelector('#dlg-prof').getBoundingClientRect(); return [r.x, r.y, r.width, r.height].join(); });
  chk(box === '0,0,390,844', '화면 전체 ' + box);
  chk(await p.isHidden('#pays-list') && await p.isHidden('#gc-btn'), '내 정보에는 정산·구글 캘린더 없음');
  const lime = await acc(); await p.click('#p-themes [data-th="coral"]'); chk(await acc() !== lime, '테마 미리보기');
  await p.goBack(); await W(); chk(await p.isHidden('#dlg-prof') && await acc() === lime && /\/cal\//.test(p.url()), '폰 뒤로: 닫히고 색도 원래대로');
  await open(); await p.click('#p-x'); await W(); chk(await p.isHidden('#dlg-prof') && !(await p.evaluate(() => history.state)), '‹ 뒤로');
  await open(); await p.keyboard.press('Escape'); await W(); chk(await p.isHidden('#dlg-prof') && !(await p.evaluate(() => history.state)), 'Esc');
  // ② 이름만 저장: 예전 정산 칸·요일은 그대로
  await open(); await p.fill('#p-name', '김하느'); await p.click('#p-save'); await W(700);
  let D = await me(); chk(D.name === '김하느' && D.bank === '카카오뱅크 3333' && D.toss === 'sky' && D.weekStart === 1, '내 정보 저장이 정산을 안 지움 ' + JSON.stringify(D));
  // ③ 캘린더 설정
  await p.click('#btn-set'); await W();
  chk((await p.$$('#dlg-cal .payset')).length === 2 && await p.isVisible('#p-week') && await p.isVisible('#gc-btn'), '정산·요일·구글 캘린더');
  await p.fill('#msg-pay', '보내 줘요'); await p.click('#p-week [data-pw="0"]'); await p.click('#c-save'); await W(700);
  D = await me(); chk(D.name === '김하느' && D.theme === 'lime' && D.weekStart === 0 && D.payMsg === '보내 줘요' && D.pays.length === 2 && await p.isHidden('#dlg-cal'), '캘린더 설정 저장 ' + JSON.stringify(D));
  // ④ 대진표 → 내 정보 → 대진표
  await p.goto('http://localhost:8765/bracket/'); await W(1500);
  await p.click('#mnBtn'); await p.click('.mn-me'); await p.waitForURL('**/cal/**'); await W(1500);
  chk(await p.isVisible('#dlg-prof.page') && await p.isVisible('#p-name'), '대진표에서도 같은 내 정보');
  await p.click('#p-x'); await W(1200); chk(/\/bracket\//.test(p.url()), '닫으면 대진표로 ' + p.url());
  // ⑤ 로그인 안 한 사람: 톱니 → 이름부터 → 이어서 캘린더 설정
  await p.evaluate(() => { localStorage.clear(); localStorage.setItem('tc-guide', '1'); localStorage.setItem('tc-news-photo-1', '1'); localStorage.setItem('__signed', '0'); });
  await p.goto(U); await W(1000); await p.click('#btn-set'); await W();
  chk(await p.isVisible('#dlg-prof') && await p.isHidden('#p-tabs'), '이름이 없으면 내 정보부터, 친구 탭 없음');
  await p.fill('#p-name', '박민준'); await p.click('#p-save'); await W();
  chk(await p.isVisible('#dlg-cal') && await p.isHidden('#gc-btn'), '이어서 캘린더 설정');
  await p.click('#p-week [data-pw="1"]'); await p.click('#c-save'); await W();
  const L = await p.evaluate(() => Object.keys(localStorage).map(k => localStorage[k]).find(v => /박민준/.test(v)) || '');
  chk(/"weekStart":1/.test(L), '이 기기에 저장');
  // ⑥ 처음 설정(정산까지 한 창)을 마친 뒤 내 정보를 열면 정산 칸은 없어야 한다
  await p.evaluate(() => { localStorage.clear(); localStorage.setItem('tc-guide', '1'); localStorage.setItem('tc-news-photo-1', '1'); localStorage.setItem('__signed', '0'); });
  await p.goto(U); await W(1000); await p.click('#fab'); await p.click('#lg-skip'); await W();
  chk(await p.isVisible('#prof-form #msg-pay') && await p.isHidden('#p-week'), '처음 설정에는 정산도 같이');
  await p.fill('#p-name', '정우진'); await p.click('#p-save'); await W(); await p.click('#ad-x'); await W(); await open();
  chk(await p.isHidden('#msg-pay') && await p.isVisible('#p-themes'), '그다음 내 정보에는 정산 없음');
  await b.close(); console.log('errors', JSON.stringify(errs)); console.log(`${ok} ok, ${bad} fail`);
})();
