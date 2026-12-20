// 일정 복사: 상세 [복사] → 코트·시간·비용은 그대로, 참석자는 나만, 날짜는 다음 주 같은 요일, 새 일정으로 등록
const { chromium } = require('playwright'); const fs = require('fs'); const T = __dirname, O = process.argv[2] || '/tmp/cp', SC = +(process.argv[3] || 1);
const P = (n, g, i) => ({ id: 'p' + i, name: n, gender: g, at: i });
const DATA = [['users/u1', { name: '김하늘', gender: 'F', theme: 'lime' }],
  ['users/u1/events/a', { date: '2026-12-20', start: '20:00', end: '22:00', place: '양재', court: '3번', gameType: '혼복', capF: 2, capM: 2, courtFee: 22000, ballPrice: 5000, mine: true, hosts: ['김하늘'], ballOwners: ['김하늘'], memo: '지하 주차', participants: [P('김하늘','F',1), P('이준호','M',2), P('박서연','F',3)], paid: ['박서연'], myPaid: true }],
  ['users/u1/events/d', { date: '2026-12-11', start: '19:00', end: '21:00', place: '매헌', court: '5번', mine: false, hosts: ['정유진'], host: '정유진', myDue: 6000, participants: [P('김하늘','F',1), P('정유진','F',2)] }]];
let ok = 0, fail = 0; const t = (c, m) => { if (c) ok++; else { fail++; console.log('FAIL', m); } };
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: SC });
  for (const [g, f] of [['firestore', 'fake-fs3'], ['auth', 'fake-auth-g'], ['app', 'fake-app']]) await ctx.route(`**/firebase-${g}.js`, r => r.fulfill({ contentType: 'application/javascript', body: fs.readFileSync(`${T}/${f}.js`, 'utf8') }));
  await ctx.route('**/firebase-analytics.js', r => r.abort()); await ctx.route('**/fonts.g*/**', r => r.abort());
  const p = await ctx.newPage(); await p.clock.setFixedTime(new Date('2026-12-18T15:00:00+09:00')); const errs = []; p.on('pageerror', e => errs.push(e.message));
  const shot = async n => { await p.waitForTimeout(350); await p.screenshot({ path: `${O}/${n}.png` }); };
  await p.goto('http://localhost:8765/cal/index.html');
  await p.evaluate(d => { localStorage.clear(); localStorage.setItem('tc-guide', '1'); localStorage.setItem('tc-news-share-1', '1'); localStorage.setItem('__signed', '1'); localStorage.setItem('__store', JSON.stringify(d)); }, DATA);
  await p.reload(); await p.waitForTimeout(1200);
  await p.click('.seg [data-mode="list"]'); await p.click('[data-id="a"] .court'); await shot('1-detail');
  await p.click('[data-copy]'); await shot('2-copy-top');
  const v = await p.evaluate(() => { const el = id => document.getElementById(id); return { t: el('f-title').textContent, place: el('f-place').value, court: el('f-court').value, date: el('f-date').value, s: el('f-start').value, fee: el('f-fee').value, bp: el('f-bprice').value, memo: el('f-memo').value, people: [...document.querySelectorAll('#f-people .person:not(.open)')].map(x => x.firstChild.textContent), cap: [el('f-capf').textContent, el('f-capm').textContent], type: (document.querySelector('#f-types [aria-pressed=true]') || {}).textContent, del: el('f-del').hidden, paid: el('f-mypaid').checked }; });
  t(v.t === '일정 복사' && v.place === '양재' && v.court === '3번' && v.date === '2026-12-27' && v.s === '20:00' && v.fee === '22000' && v.bp === '5000' && v.memo === '지하 주차', JSON.stringify(v));
  t(v.people.join() === '김하늘' && v.cap.join() === '2,2' && v.type === '혼복' && v.del && !v.paid, JSON.stringify(v));
  await p.evaluate(() => { const b = document.querySelector('#dlg .sh-body'); b.scrollTop = b.scrollHeight; }); await shot('3-copy-bottom');
  await p.click('#f-submit'); await p.waitForTimeout(600);
  const all = await p.evaluate(() => [...document.querySelectorAll('[data-id]')].map(x => x.dataset.id));
  t(all.length === 2 && all.indexOf('a') >= 0, 'new event listed ' + all);
  // 남 코트 복사: 예약자는 '다른 사람' 칸으로
  await p.click('.seg [data-mode="cal"]'); await p.click('[data-ev="d"]'); await p.click('[data-copy]');
  const w = await p.evaluate(() => { const el = id => document.getElementById(id); return { other: !el('f-host-text').hidden, ht: el('f-host-text').value, due: el('f-due').value, date: el('f-date').value }; });
  t(w.other && w.ht === '정유진' && w.due === '6000' && w.date === '2026-12-18', JSON.stringify(w));
  console.log('errors', errs, ok + ' ok, ' + fail + ' fail'); await b.close();
})();
