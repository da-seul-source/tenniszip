// 사진으로 넣기: 서울시 공공서비스예약 화면 (예약 내역 목록 1장 + 확인증 2장)
// node ocr-seoul.js <출력 폴더> <배율> <목록> <확인증 A면> <확인증 난지>   (OCR_NM 필요, 영문 모델 eng/4.0.0_best_int 도)
// 목록: 인재개발원 B면 10/25 13-15 2만원, 인재개발원 A면 9/5 15-17 2만원, 난지 9/6 무료 '예약취소'. 확인증: A면 9/5, 난지 (B코트주말4) 2/14 무료
// 한글 모델은 B면→'8 면', A면→'^ 면' 으로 읽어서 그 글자만 영문 모델로 다시 읽는다
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path'); const T = __dirname;
const O = process.argv[2] || '/tmp/ocr', SC = +(process.argv[3] || 1), IMG = process.argv[4], NM = process.env.OCR_NM;
fs.mkdirSync(O, { recursive: true });
const P = (n, g, i) => ({ id: 'p' + i, name: n, gender: g, at: i });
const DATA = [['users/u1', { name: '김하늘', gender: 'F', theme: 'lime' }],
  ['users/u1/events/a', { date: '2026-12-15', start: '20:00', end: '22:00', place: '내곡테니스장', court: '8번', gameType: '혼복', capF: 2, capM: 2, courtFee: 18000, ballPrice: 5000, mine: true, hosts: ['김하늘'], ballOwners: ['김하늘'], memo: '주차 2시간 무료', participants: [P('김하늘','F',1), P('이준호','M',2)] }],
  ['users/u1/events/b', { date: '2027-01-03', start: '10:00', end: '12:00', place: '내곡 테니스장', court: '4번', gameType: '여복', capF: 4, capM: 0, courtFee: 20000, ballPrice: 4000, memo: '3층 주차', mine: true, hosts: ['김하늘'], ballOwners: ['김하늘'], participants: [P('김하늘','F',1)] }]];
let ok = 0, fail = 0; const t = (c, m) => { if (c) ok++; else { fail++; console.log('FAIL', m); } };
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: SC });
  for (const [g, f] of [['firestore', 'fake-fs3'], ['auth', 'fake-auth-g'], ['app', 'fake-app']]) await ctx.route(`**/firebase-${g}.js`, r => r.fulfill({ contentType: 'application/javascript', body: fs.readFileSync(`${T}/${f}.js`, 'utf8') }));
  await ctx.route('**/firebase-analytics.js', r => r.abort()); await ctx.route('**/fonts.g*/**', r => r.abort());
  await ctx.route('https://cdn.jsdelivr.net/npm/**', r => {
    const u = new URL(r.request().url()).pathname.replace('/npm/', '');
    const f = path.join(NM, u.replace(/^(tesseract\.js(-core)?)@[^/]+/, '$1'));
    if (!fs.existsSync(f)) { console.log('no file', u); return r.abort(); }
    r.fulfill({ body: fs.readFileSync(f), contentType: f.endsWith('.js') ? 'application/javascript' : f.endsWith('.wasm') ? 'application/wasm' : 'application/octet-stream' });
  });
  const p = await ctx.newPage(); await p.clock.setFixedTime(new Date('2026-12-20T22:00:00+09:00')); const errs = []; p.on('pageerror', e => errs.push(e.message));
  const shot = async n => { await p.waitForTimeout(350); await p.screenshot({ path: `${O}/${n}.png` }); };
  const rows = () => p.$$eval('.oc-row', rs => rs.map(r => r.querySelector('.oc-main').innerText.replace(/\n/g, ' | ') + (r.querySelector('input').checked ? ' [v]' : ' [ ]')));
  await p.goto('http://localhost:8765/cal/index.html');
  await p.evaluate(d => { localStorage.clear(); localStorage.setItem('tc-guide', '1'); localStorage.setItem('tc-news-photo-1', '1'); localStorage.setItem('__signed', '1'); localStorage.setItem('__store', JSON.stringify(d)); }, DATA);
  await p.reload(); await p.waitForTimeout(1200);
  await p.click('#fab'); await p.setInputFiles('#f-ocr-file', process.argv.slice(4));
  await p.waitForSelector('.oc-row, .oc-fail', { timeout: 280000 }); await shot('seoul-list');
  const r = await rows(); console.log(r.join('\n'));
  t(r.length === 3, 'rows ' + r.length + ' (취소된 예약 빼고, 확인증은 목록과 같은 예약이라 하나로)');
  t(/인재개발원 B면 \| 10\/25 .*13:00–15:00 · 20,000원/.test(r[0]), 'B면 ' + r[0]);
  t(/인재개발원 A면 \| 9\/5 .*15:00–17:00 · 20,000원/.test(r[1]), 'A면 ' + r[1]);
  t(/난지물재생센터 B코트 \| 2\/14 .*15:00–17:00 · 무료/.test(r[2]), 'B코트·무료 ' + r[2]);
  t(!/9\/6/.test(r.join()), '취소된 9/6 빠짐');
  console.log('errors', errs, ok + ' ok, ' + fail + ' fail'); await b.close();
})();
