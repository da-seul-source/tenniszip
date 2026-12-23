// 참여할 때 겹치는 내 일정 합치기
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
  const seed = async extra => { await p.evaluate(x => { const s = new Map(JSON.parse(localStorage.getItem('__store'))); for (const [k, v] of x) s.set(k, v); localStorage.setItem('__store', JSON.stringify([...s])); }, extra); };
  const OLD = { date: '2026-12-28', start: '19:30', end: '21:00', place: '내곡', court: '7번', mine: false, myDue: 7500, myPaid: true, memo: '주차 B2', participants: [{ id: 'z', name: '이수아', gender: 'F', at: 1 }], hosts: ['김하늘'] };
  await seed([['users/u2', { name: '이수아', gender: 'F', theme: 'lime' }], ['users/u2/events/x1', OLD], ['users/u2/events/x2', Object.assign({}, OLD, { date: '2026-12-29' })]]);
  await as('u2', true, 'http://localhost:8765/cal/?j=' + code);
  await p.click('#j-yes'); await W(1200);
  const txt = await p.textContent('#land-c').catch(() => '');
  chk(/이미 같은 시간에/.test(txt) && /주차 B2/.test(txt) && /7,500원 · ✓ 보냄/.test(txt) && /메모와 ✓ 보냄은/.test(txt), '겹치면 합치기 화면: ' + txt.replace(/\s+/g, ' ').slice(0, 160));
  await p.screenshot({ path: (fs.mkdirSync(T + '/../out', { recursive: true }), T + '/../out/merge-real.png') });
  await p.click('#j-merge'); await W(1000);
  let D = await dump();
  chk(!D['users/u2/events/x1'] && !!D['users/u2/events/x2'], '겹친 x1 만 지워짐 (x2 그대로)');
  chk(D['users/u2/notes/e1'] && D['users/u2/notes/e1'].memo === '주차 B2', '메모 옮김');
  chk((D['courts/e1'].sent || []).includes('이수아'), '보냄 옮김');
  chk(await p.isVisible('#dlg-view'), '합친 뒤 일정 열림');
  // 둘 다 두기
  await seed([['users/u3', { name: '정우진', gender: 'M', theme: 'lime' }], ['users/u3/events/y1', Object.assign({}, OLD, { start: '', end: '', memo: '' , myPaid: false})]]);
  await as('u3', true, 'http://localhost:8765/cal/?j=' + code);
  await p.click('#j-yes'); await W(1200);
  const t3 = await p.textContent('#land-c').catch(() => '');
  chk(/이미 같은 시간에/.test(t3) && !/옮겨요/.test(t3), '시간 없어도 장소 같으면 겹침, 옮길 것 없으면 줄 빠짐');
  await p.click('#j-keep'); await W(900);
  D = await dump(); chk(!!D['users/u3/events/y1'] && D['courts/e1'].members.includes('u3'), '둘 다 두기: 그대로 + 참여됨');
  // 안 겹침
  await seed([['users/u4', { name: '최민', gender: 'M', theme: 'lime' }], ['users/u4/events/z1', Object.assign({}, OLD, { start: '21:00', end: '22:00' })]]);
  await as('u4', true, 'http://localhost:8765/cal/?j=' + code);
  await p.click('#j-yes'); await W(1200);
  D = await dump(); chk(D['courts/e1'].members.includes('u4'), '참여됨');
  chk(await p.isHidden('#land') && !!D['users/u4/events/z1'], '21시 시작은 안 겹침 → 바로 캘린더');
  console.log('errors', errs); console.log(`\n${ok} ok, ${bad} fail`); await b.close();
})();
