// 사진으로 넣기: 표 모양 예약 내역 캡처 5장 (한 장씩 따로 넣는다)
// node ocr-oly.js <출력 폴더> <배율> <올림픽 세로(사진 보기 화면째)> <서울시 목록 가로> <올림픽 가로> <올림픽 결제내역 세로> <결제내역 가로>
// (OCR_NM 필요. 예약번호가 보여서 사진은 저장소에 안 넣음. 올림픽의 '올'을 '몰'로 읽는 건 읽은 그대로 둔다)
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
  const one = async img => {
    const p = await ctx.newPage(); await p.clock.setFixedTime(new Date('2026-12-22T12:00:00+09:00')); p.on('pageerror', e => errs.push(e.message));
    await p.goto('http://localhost:8765/cal/index.html');
    await p.evaluate(d => { localStorage.clear(); localStorage.setItem('tc-guide', '1'); localStorage.setItem('tc-news-photo-1', '1'); localStorage.setItem('__signed', '1'); localStorage.setItem('__store', JSON.stringify(d)); }, DATA);
    await p.reload(); await p.waitForTimeout(1200);
    await p.click('#fab'); await p.setInputFiles('#f-ocr-file', img);
    await p.waitForSelector('.oc-row, .oc-fail', { timeout: 280000 });
    const r = await p.$$eval('.oc-row', rs => rs.map(r => r.querySelector('.oc-main').innerText.replace(/\n/g, ' | ')));
    console.log(r.join('\n')); await p.close(); return r;
  };
  const errs = [], [A, B, C, D, E] = process.argv.slice(4), O17 = /^[올몰볼]림픽 17번 \| 3\/17 \(화\) 08:00–09:00 · 10,000원/, O2 = /^[올몰볼]림픽 2번 \| 3\/19 \(목\) 13:00–14:00 · 10,000원/, O4 = /^올림픽 4번 \| 12\/28 \(월\) 12:00–13:00 · 10,000원/;
  let r = await one(A);
  t(r.length === 2 && O17.test(r[0]) && O2.test(r[1]), "세로 사진 보기 화면: 검은 띠 잘라 키워 읽기, '이전 변경내역' 3번 코트 빼기 " + r.join(' / '));
  r = await one(B);
  t(r.length === 4, 'rows ' + r.length + ' (예약취소 1건 빼고 4건)');
  t(r.some(x => /^마루공원 2면 \|/.test(x)), "마루공원 2면 ('21'로 읽지 않음) " + r[1]);
  t(r.some(x => /^월드컵공원 B면 \| 7\/31/.test(x)), "월드컵공원 7/31 (제목 속 '6월15일' 아님) " + r[2]);
  r = await one(C);
  t(r.length === 2 && O17.test(r[0]) && O2.test(r[1]), "가로 표: 금액이 날짜 속 '026.031'이 아니고, 2번 코트 3/19 " + r.join(' / '));
  r = await one(D);
  t(r.length === 1 && O4.test(r[0]), "결제내역 세로: 사용일자 12/28, 표 머리 '내용' 안 붙음 " + r[0]);
  r = await one(E);
  t(r.length === 1 && O4.test(r[0]), '결제내역 가로 ' + r[0]);
  console.log('errors', errs, ok + ' ok, ' + fail + ' fail'); await b.close();
})();
