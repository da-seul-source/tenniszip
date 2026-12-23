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
  // 홍길동: 연결 → 주최자가 삭제 → 같은 이름 새로 등록 → 다시 연결되면 안 됨
  await as('u2', true, 'http://localhost:8765/cal/?j=' + code);
  await p.fill('#j-name', '홍길동'); await p.click('[data-jg="M"]'); await p.click('#j-next'); await W(400);
  await p.click('#j-yes'); await W(900); await p.click('#dlg-view [data-vmypay]'); await W(400);
  let D = await dump(); chk(D['courts/e1'].participants.some(x => x.name === '홍길동' && x.uid === 'u2') && D['courts/e1'].sent.join() === '홍길동', '홍길동 연결 + 보냄');
  await as('u1', true);
  await p.click('.seg [data-mode="list"]'); await p.click('[data-id="e1"] .court'); await W(300); await p.click('#v-edit'); await W(300);
  await p.evaluate(() => [...document.querySelectorAll('#f-people .person')].find(e => e.textContent.startsWith('홍길동')).querySelector('.rm').click());
  await p.fill('#f-person', '홍길동'); await p.click('#f-add'); await p.click('#f-submit'); await W(600);
  D = await dump(); const h = D['courts/e1'].participants.filter(x => x.name === '홍길동');
  chk(h.length === 1 && !h[0].uid, '새 홍길동은 계정 연결 없음');
  chk(D['courts/e1'].members.join() === 'u1', '예전 홍길동 계정은 members 에서 빠짐');
  chk(!(D['courts/e1'].sent || []).length && !(D['courts/e1'].paid || []).includes('홍길동'), '예전 홍길동의 보냄 기록이 새 홍길동에게 안 따라옴');
  await as('u2', true); chk(!(await p.$('[data-id="e1"]')), '예전 홍길동 캘린더에서는 사라짐');
  console.log('errors', errs); console.log(`\n${ok} ok, ${bad} fail`); await b.close();
})();
