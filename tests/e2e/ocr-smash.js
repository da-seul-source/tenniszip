// 사진으로 넣기: 스매시 캡처 4장 (한 장씩): 결제 내역 목록 / 카카오 알림톡 2건 / 매치 상세 / 매치 결제하기
// node ocr-smash.js <출력 폴더> <배율> <결제 내역> <알림톡> <매치 상세> <매치 결제>   (OCR_NM 필요. 알림톡에 실명이 있어 사진은 저장소에 안 넣음)
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path'); const T = __dirname;
const O = process.argv[2] || '/tmp/ocr', SC = +(process.argv[3] || 1), IMG = process.argv[4], NM = process.env.OCR_NM;
fs.mkdirSync(O, { recursive: true });
const P = (n, g, i) => ({ id: 'p' + i, name: n, gender: g, at: i });
const DATA = [['users/u1', { name: '정다슬', gender: 'F', theme: 'lime' }],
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
  const errs = [], [A, B, C, D] = process.argv.slice(4);
  let r = await one(A);
  t(r.length === 1 && /^송테니스캠프 1번 \| 12\/23 \(수\) 21:00–23:00/.test(r[0]), "결제 내역: '21700~23:00' → 21:00, 테니스 캠프 " + r[0]);
  r = await one(B);
  t(r.length === 2, 'rows ' + r.length + ' (알림톡 2건)');
  t(/^송테니스캠프 1번 \| 12\/23 \(수\) 21:00–23:00 · 66,000원/.test(r[1] || ''), "'예약시간: 21:00:00' + '사용시간: 2시간', '결제금액: 66000' " + r[1]);
  t(/12\/20 \(일\) 12:00–15:00 · 145,500원/.test(r[0] || '') && !/송테니스/.test(r[0]), '위쪽 알림톡은 장소가 잘려 있어 다음 건 장소를 가져오지 않음 ' + r[0]);
  r = await one(C);
  t(r.length === 1 && /^장충 \| 12\/31 \(목\) 18:00–20:00 · 홍차차 코트 · 내 몫 4,700원/.test(r[0]), "매치 상세: '12. 31.(목)', 참가비 → 호스트 코트 내 몫 " + r[0]);
  r = await one(D);
  t(r.length === 1 && /12\/28 \(월\) 06:00–07:00 · 소셜매치 코트 · 내 몫 28,000원/.test(r[0]), '매치 결제: 보유 17,400원 말고 참가비 ' + r[0]);
  console.log('errors', errs, ok + ' ok, ' + fail + ' fail'); await b.close();
})();
