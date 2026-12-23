// 공유 일정 전체 흐름: 링크 만들기 → 다른 사람 로그인·처음 설정·참여·동명이인 → 정산 표시 → 나가기 → 넘기기
const { chromium } = require('playwright'); const fs = require('fs'); const T = __dirname;
const P = (n, g, i) => ({ id: 'p' + i, name: n, gender: g, at: i });
let ok = 0, bad = 0; const chk = (c, m) => { if (c) { ok++; console.log('ok  ', m); } else { bad++; console.log('FAIL', m); } };
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
  for (const [g, f] of [['firestore', 'fake-fs3'], ['auth', 'fake-auth-g'], ['app', 'fake-app']]) await ctx.route(`**/firebase-${g}.js`, r => r.fulfill({ contentType: 'application/javascript', body: fs.readFileSync(`${T}/${f}.js`, 'utf8') }));
  await ctx.route('**/firebase-analytics.js', r => r.abort());
  await ctx.addInitScript(() => { window.__shared = []; navigator.share = async x => { window.__shared.push(x.text); }; });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  const W = ms => p.waitForTimeout(ms || 500);
  const dump = () => p.evaluate(() => Object.fromEntries(window.__dump()));
  const as = async (uid, signed, url) => { await p.evaluate(([u, s]) => { localStorage.setItem('__uid', u); localStorage.setItem('__signed', s ? '1' : '0'); }, [uid, signed]); await p.goto(url || 'http://localhost:8765/cal/index.html'); await W(1200); };
  await p.goto('http://localhost:8765/cal/index.html');
  await p.evaluate(() => { localStorage.clear(); localStorage.setItem('tc-guide', '1'); localStorage.setItem('tc-news-photo-1', '1');
    localStorage.setItem('__store', JSON.stringify([['users/u1', { name: '김하늘', gender: 'F', theme: 'lime' }],
      ['users/u1/events/e1', { date: '2026-12-28', start: '19:00', end: '21:00', place: '내곡', court: '7번', gameType: '혼복', capF: 2, capM: 2, courtFee: 18000, ballPrice: 5000, mine: true, hosts: ['김하늘'], ballOwners: ['김하늘'], participants: [{ id: 'a', name: '김하늘', gender: 'F', at: 1 }, { id: 'b', name: '박민준', gender: 'M', at: 2 }, { id: 'c', name: '최유나', gender: 'F', at: 3 }], paid: [], memo: '주차 B2' }]])); });

  await as('u1', true);
  await p.click('.seg [data-mode="list"]'); await p.click('[data-id="e1"] .court'); await W(300);
  await p.click('#dlg-view [data-call]'); await p.click('#cl-link'); await p.click('#ln-go'); await W(600);
  const code = ((await p.evaluate(() => window.__shared))[0].match(/\?j=([a-z0-9]+)/) || [])[1];
  // 동명이인 '아니요' → 박민준 2
  await as('u2', true, 'http://localhost:8765/cal/?j=' + code);
  await p.click('[data-jg="M"]'); await p.fill('#j-name', '박민준'); await p.click('#j-next'); await W(400);
  await p.click('#j-yes'); await W(700); await p.click('#j-notme'); await W(900);
  let D = await dump();
  chk(D['courts/e1'].participants.some(x => x.name === '박민준 2' && x.uid === 'u2') && D['courts/e1'].participants.some(x => x.name === '박민준' && !x.uid), 'B: 아니요 → 박민준 2 로 따로 들어감');
  chk(D['courts/e1'].unames.u2 === '박민준 2', 'B: 계정별 이름 기억');
  await W(300);
  const ppl = await p.$$eval('#dlg-view .v-ppl .pp:not(.add)', e => e.map(x => x.textContent));
  chk(ppl.includes('박민준남') && ppl.includes('박민준 2남') && !ppl.some(x => /다른/.test(x)), 'B 화면: 저장된 이름 그대로 (박민준, 박민준 2) ' + ppl.join(','));
  // B 가 정산 보냄 → 저장은 '박민준 2' 로
  await p.click('#dlg-view [data-vmypay]'); await W(400);
  D = await dump(); chk((D['courts/e1'].sent || []).join() === '박민준 2', 'B: 보냄은 저장 이름(박민준 2)으로');
  // B 가 수정 저장해도 이름이 섞이지 않음
  await p.click('#v-edit'); await W(300); await p.click('#f-submit'); await W(500);
  D = await dump(); const names = D['courts/e1'].participants.map(x => x.name).sort().join();
  chk(names === '김하늘,박민준,박민준 2,최유나', 'B: 저장 뒤 참석자 이름 그대로 ' + names);
  chk((D['courts/e1'].hosts || []).join() === '김하늘', 'B: 예약자 그대로');
  // A 가 B(박민준 2)를 빼면 → B 에게 빠졌어요 안내
  await as('u1', true);
  await p.click('.seg [data-mode="list"]'); await p.click('[data-id="e1"] .court'); await W(300);
  await p.click('#v-edit'); await W(300);
  await p.evaluate(() => { const r = [...document.querySelectorAll('#f-people .person')].find(e => e.textContent.startsWith('박민준 2')); r.querySelector('.rm').click(); });
  await p.click('#f-submit'); await W(500);
  D = await dump(); chk(D['courts/e1'].members.join() === 'u1' && !D['courts/e1'].participants.some(x => x.name === '박민준 2'), 'A: 박민준 2 빼면 members 에서도 빠짐');
  await as('u2', true);
  chk(await p.isVisible('#sh-ban') && /일정에서 빠졌어요/.test(await p.textContent('#sh-ban')), 'B: "…일정에서 빠졌어요" 안내');
  await as('u2', true); chk(!(await p.isVisible('#sh-ban')), 'B: 안내는 한 번만');
  // 게스트가 초대 링크 보내기 → 로그인 권하기
  await p.evaluate(() => { localStorage.setItem('tc-local-ok', '1'); localStorage.setItem('tc-local', JSON.stringify({ profile: { name: '이수아', gender: 'F' }, events: { g1: { date: '2026-12-29', place: '양재', participants: [{ id: 'x', name: '이수아', gender: 'F', at: 1 }], hosts: ['이수아'], mine: true } } })); });
  await as('u9', false);
  await p.click('.seg [data-mode="list"]'); await p.click('[data-id="g1"] .court'); await W(300);
  await p.click('#dlg-view [data-call]'); await W(300);
  chk(await p.isVisible('#dlg-login'), '게스트: 링크 보내려면 로그인 권하기');
  // 탈퇴: 주최자인 공유 일정은 먼저 들어온 사람에게 넘기고, 혼자면 지움
  await p.evaluate(() => { localStorage.removeItem('tc-local'); localStorage.removeItem('tc-local-ok'); window.__upd('courts/e1', { members: ['u1', 'u3', 'u4'], unames: { u1: '김하늘', u3: '이수아', u4: '정우진' } });
    const s = JSON.parse(localStorage.getItem('__store')); s.push(['courts/solo', { date: '2026-12-30', place: '혼자', owner: 'u1', members: ['u1'], participants: [], hosts: [] }]); s.push(['courts/other', { date: '2026-12-31', place: '남의', owner: 'u4', members: ['u4', 'u1'], participants: [{ id: 'q', name: '김하늘', uid: 'u1' }], hosts: [] }]); localStorage.setItem('__store', JSON.stringify(s)); });
  await as('u1', true);
  await p.click('#mnBtn').then(() => p.click('.mn-me')); await W(300); await p.click('#p-del'); await W(300); await p.click('#del-go'); await W(1500);
  D = await dump();
  chk(D['courts/e1'] && D['courts/e1'].owner === 'u3' && D['courts/e1'].members.join() === 'u3,u4', '탈퇴: 주최자 → 먼저 들어온 이수아에게');
  chk(!D['courts/solo'], '탈퇴: 혼자인 공유 일정은 지움');
  chk(D['courts/other'] && D['courts/other'].members.join() === 'u4' && !D['courts/other'].participants.length, '탈퇴: 남이 주최한 일정에서는 나가기');
  chk(!D['users/u1'], '탈퇴: 프로필 지움');
  console.log('errors', errs); console.log(`\n${ok} ok, ${bad} fail`); await b.close();
})();
