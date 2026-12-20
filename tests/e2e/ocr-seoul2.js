// 사진으로 넣기: 서울시 공공서비스예약 화면 두 번째 묶음 (예약 내역 목록 2장 + 확인증 3장)
// node ocr-seoul2.js <출력 폴더> <배율> <목록1> <목록2> <확인증 월드컵> <확인증 계남> <확인증 마루>   (OCR_NM 필요)
// 제목에 '(평일 18~22시, 주말 18시~20시)' 운영 시간 안내가 있다 → 예약 시간으로 읽으면 안 됨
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
  t(r.length === 4, 'rows ' + r.length + " ('18시~20시' 안내 문구는 예약 아님, 취소 6/8 빠짐, 목록·확인증 같은 예약은 하나로)");
  t(/^계남 야외 \| 7\/28 .*20:00–22:00 · 19,000원/.test(r[0]), "계남테니스야외코트 → 계남 야외, 앞의 7월 뗌 " + r[0]);
  t(/^마루공원 2면 \| 6\/30 .*20:00–22:00 · 10,000원/.test(r[1]), '마루공원 2면 ' + r[1]);
  t(/^월드컵공원 B면 \| 7\/31 .*19:00–21:00 · 10,400원/.test(r[2]), "'7 월 월드컵' 이 '월월드컵' 아님 " + r[2]);
  t(/^난지물재생센터 \| 6\/3 .*15:00–17:00 · 무료/.test(r[3]), '난지 ' + r[3]);
  // 확인증 3장만: 계남 확인증의 '이용회차 (7월계남…' 줄에서 '(7 월'의 '월'이 계남에 붙어 '월계남'이 되던 것
  await p.setInputFiles('#f-ocr-file', process.argv.slice(6)); await p.waitForTimeout(500);
  await p.waitForSelector('.oc-row', { timeout: 280000 }); const r2 = await rows(); console.log(r2.join('\n'));
  t(r2.length === 3 && r2.every(x => !/^월(계남|월드컵|마루)/.test(x)) && r2.some(x => /^계남 야외 \| 7\/28/.test(x)), '확인증만 3장 ' + r2.join(' / '));
  console.log('errors', errs, ok + ' ok, ' + fail + ' fail'); await b.close();
})();
