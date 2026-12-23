// 친구: 추천에서 요청 → 상대 수락 → 삭제, 친구 링크로 바로 친구, 처음 온 사람, 만료 링크, 이름 바꾸기
const { chromium } = require('playwright'); const fs = require('fs'); const T = __dirname, SHOT = process.env.SHOT;
let ok = 0, bad = 0; const chk = (c, m) => { if (c) { ok++; console.log('ok  ', m); } else { bad++; console.log('FAIL', m); } };
const P = (n, g, u, i) => ({ id: 'p' + i, name: n, gender: g, at: i, uid: u });
const court = (date, us) => ({ date, start: '19:00', end: '21:00', place: '내곡', court: '7번', gameType: '혼복', capF: 2, capM: 2, hosts: ['김하늘'], owner: 'u1', members: us.map(x => x[2]), unames: Object.fromEntries(us.map(x => [x[2], x[0]])), participants: us.map((x, i) => P(...x, i)) });
const A = ['김하늘', 'F', 'u1'], B = ['박민준', 'M', 'u2'], C = ['최유나', 'F', 'u3'];
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: SHOT ? 2 : 1 });
  for (const [g, f] of [['firestore', 'fake-fs3'], ['auth', 'fake-auth-g'], ['app', 'fake-app']]) await ctx.route(`**/firebase-${g}.js`, r => r.fulfill({ contentType: 'application/javascript', body: fs.readFileSync(`${T}/${f}.js`, 'utf8') }));
  await ctx.route('**/firebase-analytics.js', r => r.abort());
  await ctx.addInitScript(() => { window.__shared = []; navigator.share = async x => { window.__shared.push(x.text); }; });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => d.accept());
  await p.clock.setFixedTime(new Date('2026-12-23T12:00:00+09:00'));
  const W = ms => p.waitForTimeout(ms || 400), txt = s => p.textContent(s), shot = n => SHOT ? p.screenshot({ path: `${SHOT}/${n}.png` }) : 0;
  const dump = () => p.evaluate(() => Object.fromEntries(window.__dump()));
  const U = 'http://localhost:8765/cal/index.html';
  const as = async (uid, signed, url) => { await p.evaluate(([u, s]) => { localStorage.setItem('__uid', u); localStorage.setItem('__signed', s ? '1' : '0'); }, [uid, signed]); await p.goto(url || U); await W(1200); };
  const me = async () => { await p.click('#mnBtn'); await W(300); await shot('menu-' + (await p.evaluate(() => localStorage.getItem('__uid')))); await p.click('.mn-me'); await W(400); };
  const PIC = 'https://lh3.googleusercontent.com/a/test=s96-c', IMG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
  await ctx.route('https://lh3.googleusercontent.com/**', r => r.fulfill({ contentType: 'image/png', body: IMG }));
  await p.goto(U);
  await p.evaluate(s => { localStorage.clear(); ['tc-guide', 'tc-news-photo-1'].forEach(k => localStorage.setItem(k, '1')); localStorage.setItem('__store', s); }, JSON.stringify([
    ['users/u1', { name: '김하늘', gender: 'F', theme: 'lime' }], ['users/u2', { name: '박민준', gender: 'M', theme: 'lime' }], ['users/u3', { name: '최유나', gender: 'F', theme: 'lime' }],
    ['courts/c1', court('2026-12-01', [A, B])], ['courts/c2', court('2026-12-08', [A, B])], ['courts/c3', court('2026-12-28', [A, B, C])]]));
  // ① A: 추천에서 요청·숨기기
  await as('u1', true);
  chk(!(await p.$('#mnBtn.new')), 'A: 요청이 없으면 점 없음');
  await me();
  chk((await txt('#p-title')) === '내 정보', '창 이름은 내 정보');
  chk(await p.isHidden('#p-frn'), 'A: 새 요청이 없으면 숫자 없음');
  await p.click('[data-pt=fr]'); await W();
  chk(/박민준남2번 같이 쳤어요/.test(await txt('#fr-rec')) && /최유나여같은 일정에 있어요/.test(await txt('#fr-rec')), 'A: 추천 (같이 친 횟수) ' + await txt('#fr-rec'));
  await p.click('#fr-rec [data-u=u2] [data-fk=ask]'); await W();
  let D = await dump();
  chk(D['friends/u1_u2'] && D['friends/u1_u2'].ok === false && D['friends/u1_u2'].to === 'u2', 'A: 요청 저장');
  chk(/보낸 요청1박민준남수락을 기다려요/.test(await txt('#fr-out')) && !/박민준/.test(await txt('#fr-list')) && !/박민준/.test(await txt('#fr-rec')), 'A: 보낸 요청에만 보임 ' + await txt('#fr-out'));
  await p.click('#fr-out [data-fk=cancel]'); await W(); chk(!(await dump())['friends/u1_u2'] && /박민준/.test(await txt('#fr-rec')) && await p.isHidden('#fr-out'), 'A: 요청 취소');
  await p.click('#fr-rec [data-u=u2] [data-fk=ask]'); await W();
  await p.click('#fr-rec [data-u=u3] [data-fk=hide]'); await W();
  chk(!/최유나/.test(await txt('#fr-rec')) && (await dump())['users/u1'].frHide.join() === 'u3', 'A: 숨기면 추천에서 빠짐');
  // ② A: 친구 링크
  await p.click('#fr-link'); await W();
  const text = (await p.evaluate(() => window.__shared))[0] || '', code = (text.match(/\?f=([a-z0-9]+)/) || [])[1];
  chk(/김하늘님이 테니스 친구/.test(text) && !!code, 'A: 링크 문구');
  D = await dump();
  chk(D['friendInvites/' + code].by === 'u1' && D['friendInvites/' + code].exp - new Date('2026-12-23T12:00:00+09:00') === 24 * 3600e3, 'A: 24시간 링크');
  await p.click('[data-pt=base]'); chk(await p.isVisible('#p-name') && await p.isHidden('#fr-link'), '기본 정보 탭으로');
  await as('u1', true, 'http://localhost:8765/cal/?f=' + code);
  chk(/내가 만든 친구 링크/.test(await txt('#land')), 'A: 내 링크를 내가 열면 안내');
  // ③ B: 받은 요청 수락
  await p.evaluate(() => sessionStorage.clear()); await as('u2', true);
  chk(!!(await p.$('#mnBtn.new')), 'B: 메뉴에 빨간 점');
  await me(); chk(await p.isVisible('#p-frn') && (await txt('#p-frn')) === '1', 'B: 새 요청 1'); await shot('prof');
  await p.click('[data-pt=fr]'); await W(); chk(/김하늘여친구 요청을 보냈어요 · 2번 같이 쳤어요/.test(await txt('#fr-in')), 'B: 받은 요청에 보임'); await shot('list');
  await p.click('#fr-in [data-fk=yes]'); await W();
  chk((await dump())['friends/u1_u2'].ok === true && /김하늘/.test(await txt('#fr-list')) && await p.isHidden('#fr-in'), 'B: 수락하면 친구');
  chk(!(await p.$('#mnBtn.new')), 'B: 점 사라짐');
  chk(await p.isHidden('#p-frn'), 'B: 숫자도 사라짐'); await p.click('[data-pt=base]'); await p.fill('#p-name', '박민서'); await p.click('#p-save'); await W(700);
  chk((await dump())['friends/u1_u2'].names.u2 === '박민서', 'B: 이름을 바꾸면 친구 목록 속 이름도');
  // 수락됐다는 소식: ☰ 점 → 이름 옆 점 → 친구 탭 숫자 → 사진 위 점, 보고 나면 사라짐. 캘린더에는 아무것도 안 뜬다
  await as('u1', true); chk(!!(await p.$('#mnBtn.new')), 'A: 수락되면 ☰ 에 점'); await shot('dot1');
  await p.click('#mnBtn'); await W(); chk(!!(await p.$('.mn-me i')), 'A: 이름 옆 점'); await shot('dot2'); await p.click('.mn-me'); await W();
  chk((await txt('#p-frn')) === '1' && await p.isVisible('#p-frn'), 'A: 친구 탭 숫자'); await shot('dot3'); await p.click('[data-pt=fr]'); await W(700);
  chk((await p.$$('#fr-list .new[data-u=u2]')).length === 1 && !(await p.$('#mnBtn.new')) && await p.isHidden('#p-frn') && (await dump())['friends/u1_u2'].news === '', 'A: 새 친구에 점, 나머지 표시는 사라짐'); await shot('dot4');
  await p.click('#p-x'); await W(); await me(); await p.click('[data-pt=fr]'); await W(); chk(!(await p.$('#fr-list .new')), 'A: 다시 열면 점 없음');
  await as('u2', true, 'http://localhost:8765/cal/?f=' + code);
  chk(/이미 친구예요/.test(await txt('#land')), 'B: 이미 친구면 안내');
  // ④ C: 로그인 안 한 채 링크 → 친구
  await p.evaluate(() => sessionStorage.clear()); await as('u3', false, 'http://localhost:8765/cal/?f=' + code);
  chk(/김하늘님과친구를 맺을까요/.test(await txt('#land')) && await p.isVisible('#j-login'), 'C: 미리보기와 로그인');
  await p.click('#j-login'); await W(900); await shot('land');
  await p.click('#j-fr'); await W(700);
  D = await dump();
  chk(D['friends/u1_u3'].ok === true && D['friends/u1_u3'].names.u3 === '최유나' && await p.isHidden('#land'), 'C: 바로 친구');
  // ⑤ 처음 온 사람
  await p.evaluate(() => localStorage.setItem('__dn', '이 수아')); await p.evaluate(u => localStorage.setItem('__photo', u), PIC); await as('u4', false, 'http://localhost:8765/cal/?f=' + code);
  await p.click('#j-login'); await W(900); chk(/처음 오셨네요/.test(await txt('#land')), 'D: 처음이면 이름·성별');
  await p.click('[data-jg=F]'); await p.click('#j-next'); await W(600); await p.click('#j-fr'); await W(700);
  chk((await dump())['friends/u1_u4'].names.u4 === '이수아', 'D: 친구 맺기까지');
  chk((await dump())['friends/u1_u4'].news === 'u1', 'D: 링크 보낸 사람에게 소식');
  // ⑥ 만료, 삭제
  await p.evaluate(c => window.__upd('friendInvites/' + c, { exp: 1 }), code);
  await p.evaluate(() => sessionStorage.clear()); await p.evaluate(() => window.__del('friends/u1_u3')); await as('u3', true, 'http://localhost:8765/cal/?f=' + code);
  chk(/만료/.test(await txt('#land')), 'C: 만료된 링크'); await p.click('[data-jend]');
  await as('u1', true); await me(); await p.click('[data-pt=fr]'); await W(); chk((await p.$$('#fr-list [data-u]')).length === 2, 'A: 2명');
  chk((await p.$$('#fr-list [data-u=u4] img')).length === 1 && (await p.$$('#fr-list [data-u=u2] img')).length === 0, 'A: 구글 사진이 있으면 사진, 없으면 공');
  chk((await dump())['friends/u1_u2'].photos.u1 === PIC, 'A: 내 사진이 바뀌면 친구 쪽도'); await shot('mine'); await p.click('#fr-list [data-u=u2]'); await W(); await shot('one');
  chk(/박민서남2번 같이 쳤어요 · 최근 12월 8일/.test(await txt('#dlg-f1')), 'A: 친구 창 ' + await txt('#dlg-f1'));
  await p.click('#dlg-f1 [data-fk=del]'); await W();
  chk(!(await dump())['friends/u1_u2'] && !/박민서/.test(await txt('#fr-list')) && await p.isHidden('#dlg-f1'), 'A: 삭제');
  // ⑦ 친구가 많으면 두 줄 + 전체 보기에서 찾기
  chk(!(await p.$('#fr-all')), '적으면 전체 보기 없음');
  await p.evaluate(() => {
    const st = JSON.parse(localStorage.getItem('__store'));
    for (let i = 0; i < 20; i++) { const u = 'v' + (10 + i); st.push(['friends/u1_' + u, { uids: ['u1', u], by: 'u1', to: u, ok: true, at: 1, names: { u1: '김하늘', [u]: '친구' + i }, genders: { u1: 'F', [u]: 'M' } }]); }
    localStorage.setItem('__store', JSON.stringify(st));
  });
  await as('u1', true); await me(); await p.click('[data-pt=fr]'); await W(700);
  chk((await p.$$('.fr-grid > button')).length === 8 && await p.isVisible('#fr-link'), '두 줄(추가 포함 8칸)');
  await p.click('#fr-all'); await W(); chk((await p.$$('#fa-list button')).length === 21, '전체 보기 ' + (await p.$$('#fa-list button')).length);
  await p.fill('#fa-q', '친구 7'); chk((await p.$$('#fa-list button')).length === 1, '이름으로 찾기');
  await p.click('#fa-list button'); await W(); await p.click('#dlg-f1 [data-fk=del]'); await W(700);
  chk(await p.isHidden('#dlg-f1') && /이름에 맞는 친구가 없어요/.test(await txt('#fa-list')), '전체 보기에서 삭제');
  await p.goBack(); await W(); chk(await p.isHidden('#dlg-fa') && await p.isHidden('#dlg-prof'), '폰 뒤로: 창도 같이 닫힘');
  await b.close(); console.log('errors', JSON.stringify(errs)); console.log(`${ok} ok, ${bad} fail`);
})();
