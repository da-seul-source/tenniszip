// 프로필 이름 바꾸면 공유 일정 속 내 이름도 바뀜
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
  await as('u2', true, 'http://localhost:8765/cal/?j=' + code);
  await p.fill('#j-name', '이수아'); await p.click('[data-jg="F"]'); await p.click('#j-next'); await W(400);
  await p.click('#j-yes'); await W(900); await p.click('#dlg-view [data-vmypay]'); await W(400);
  let D = await dump(); chk(D['courts/e1'].sent.join() === '이수아', '이수아 참여 + 보냄');
  const rename = async n => { await p.keyboard.press('Escape').catch(()=>{}); await p.goto('http://localhost:8765/cal/index.html'); await W(1200); await p.click('#mnBtn').then(() => p.click('.mn-me')); await W(300); await p.fill('#p-name', n); await p.click('#p-save'); await W(1200); };
  await rename('최유나');
  D = await dump(); let c = D['courts/e1'];
  chk(c.participants.some(x => x.uid === 'u2' && x.name === '최유나 2') && c.participants.some(x => !x.uid && x.name === '최유나'), '겹치면 최유나 2');
  chk(c.unames.u2 === '최유나 2' && c.sent.join() === '최유나 2', 'unames·보냄도 바뀜');
  await rename('정우진');
  D = await dump(); c = D['courts/e1'];
  chk(c.participants.some(x => x.uid === 'u2' && x.name === '정우진') && c.unames.u2 === '정우진' && c.sent.join() === '정우진', '다시 바꾸면 정우진');
  chk(c.participants.filter(x => x.name === '최유나').length === 1, '원래 최유나는 그대로');
  // 주최자 이름 바꾸기 → 예약자·볼도 바뀜
  await as('u1', true); await rename('김하나');
  D = await dump(); c = D['courts/e1'];
  chk(c.participants.some(x => x.uid === 'u1' && x.name === '김하나') && c.hosts.join() === '김하나' && c.ballOwners.join() === '김하나' && c.unames.u1 === '김하나', '주최자: 예약자·볼까지 김하나');
  await p.click('.seg [data-mode="list"]'); await p.click('[data-id="e1"] .court'); await W(300);
  const ppl = await p.$$eval('#dlg-view .v-ppl .pp:not(.add)', e => e.map(x => x.textContent));
  chk(ppl.some(x => x.startsWith('정우진')) && ppl.some(x => x.startsWith('김하나')), '화면: ' + ppl.join(','));
  console.log('errors', errs); console.log(`\n${ok} ok, ${bad} fail`); await b.close();
})();
