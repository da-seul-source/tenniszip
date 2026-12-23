// 화면 회귀 확인: node vis.js <폴더>  → 주요 화면 스크린샷
const { chromium } = require('playwright'); const fs = require('fs'); const T = __dirname, O = process.argv[2]; fs.mkdirSync(O, { recursive: true });
const P = (n, g, i) => ({ id: 'p' + i, name: n, gender: g, at: i });
const DATA = [['users/u1', { name: '김하늘', gender: 'F', theme: 'lime', pays: [{ type: 'bank', value: '카카오뱅크 3333-01-2345678' }] }],
  ['users/u1/events/a', { date: '2026-12-20', start: '20:00', end: '22:00', place: '양재', court: '3번', gameType: '혼복', capF: 2, capM: 2, courtFee: 22000, ballPrice: 5000, mine: true, hosts: ['김하늘'], ballOwners: ['이준호'], participants: [P('김하늘','F',1), P('이준호','M',2), P('박서연','F',3)], paid: ['박서연'] }],
  ['users/u1/events/d', { date: '2026-12-11', start: '20:00', end: '22:00', place: '매헌', court: '5번', mine: false, host: '정유진', myDue: 6000, participants: [P('김하늘','F',1), P('정유진','F',2)] }]];
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
  for (const [g, f] of [['firestore', 'fake-fs3'], ['auth', 'fake-auth-g'], ['app', 'fake-app']]) await ctx.route(`**/firebase-${g}.js`, r => r.fulfill({ contentType: 'application/javascript', body: fs.readFileSync(`${T}/${f}.js`, 'utf8') }));
  await ctx.route('**/firebase-analytics.js', r => r.abort());
  await ctx.route('**/fonts.g*/**', r => r.abort());
  const p = await ctx.newPage(); await p.clock.setFixedTime(new Date('2026-12-18T15:00:00+09:00')); const errs = []; p.on('pageerror', e => errs.push(e.message));
  const shot = async n => { await p.waitForTimeout(350); await p.screenshot({ path: `${O}/${n}.png` }); };
  const close = () => p.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close()));
  await p.goto('http://localhost:8765/cal/index.html');
  await p.evaluate(() => { localStorage.clear(); sessionStorage.clear(); }); await p.reload(); await p.waitForTimeout(900);
  await shot('g1-start');
  await p.click('#fab'); await shot('g2-loginsheet'); await p.click('#lg-skip'); await shot('g3-prof-first');
  await p.fill('#p-name', '김하늘'); await p.click('#p-save'); await shot('g4-add'); await p.click('#ad-hand'); await shot('g4-form');
  await close(); await p.click('#mnBtn').then(() => p.click('.mn-me')); await shot('g5-prof'); await close(); await p.click('#btn-set'); await shot('g5-set'); await close();
  await p.click('#btn-guide'); await shot('g6-guide'); await p.click('[data-g="pay"]'); await shot('g7-guide-pay'); await close();
  await p.evaluate(d => { localStorage.clear(); localStorage.setItem('tc-guide', '1'); localStorage.setItem('tc-news-photo-1', '1'); localStorage.setItem('__signed', '1'); localStorage.setItem('__store', JSON.stringify(d)); }, DATA);
  await p.reload(); await p.waitForTimeout(1200); await shot('u1-cal');
  await p.click('.seg [data-mode="list"]'); await shot('u2-list');
  await p.click('[data-id="a"] .court'); await shot('u3-detail'); await close();
  await p.click('.seg [data-mode="pay"]'); await shot('u4-pay');
  await p.click('#mnBtn').then(() => p.click('.mn-me')); await shot('u5-prof'); await close(); await p.click('#btn-set'); await shot('u5-set'); await close();
  await p.click('.seg [data-mode="cal"]'); await p.click('#fab'); await p.click('#ad-hand'); await shot('u6-form');
  await p.evaluate(() => { const b = document.querySelector('#dlg .sh-body'); b.scrollTop = b.scrollHeight; }); await shot('u7-form-bottom'); await close();
  for (const u of ['', 'privacy/', 'terms/']) { await p.goto('http://localhost:8765/' + u); await p.waitForTimeout(300); await p.screenshot({ path: `${O}/w-${u.replace('/', '') || 'hub'}.png`, fullPage: true }); }
  console.log('errors', errs); await b.close();
})();
