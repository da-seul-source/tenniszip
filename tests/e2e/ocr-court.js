// 사진으로 넣기: 코트 표시 8 과 B 구분 (픽셀로 다시 읽기). 화면은 테스트가 직접 만든다
// node ocr-court.js <출력 폴더> <배율>   (OCR_NM 필요, 영문 모델 eng/4.0.0_best_int 도)
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path'); const T = __dirname;
const O = process.argv[2] || '/tmp/ocr', SC = +(process.argv[3] || 1), IMG = '/tmp/ocr-court.png', NM = process.env.OCR_NM;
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
  // 서울시 공공예약 제목 꼴로 8면·B면·8코트·B코트·8번코트를 섞은 화면을 만들어 읽힌다
  { const g = await b.newPage({ viewport: { width: 402, height: 874 }, deviceScaleFactor: 3 });
    await g.setContent(`<body style="font-family:'Noto Sans CJK KR',sans-serif;margin:30px;color:#222">` + [['7월 월드컵공원 테니스장 8면 (평일야간)','2026.07.31 (19:00 ~ 21:00)','10,400원'],['마루공원 테니스장 B면 (조명)','2026.06.30 (20:00 ~ 22:00)','10,000원'],['난우공원 테니스장 8코트 (평일주간)','2026.08.03 (15:00 ~ 17:00)','8,000원'],['선우공원테니스장 B코트 평일주간','2026.08.04 (19:00 ~ 21:00)','9,000원'],['장충 테니스장 8번코트 (평일야간)','2026.08.05 (19:00 ~ 21:00)','12,000원']].map(([a,d,m])=>`<div style="font-size:21px;margin:18px 0 6px">${a}</div><div style="color:#666;font-size:17px">${d}</div><div style="color:#666;font-size:17px">이용요금 ${m}</div><hr>`).join('') + '</body>');
    await g.screenshot({ path: IMG }); await g.close(); }
  const p = await ctx.newPage(); await p.clock.setFixedTime(new Date('2026-12-20T22:00:00+09:00')); const errs = []; p.on('pageerror', e => errs.push(e.message));
  const shot = async n => { await p.waitForTimeout(350); await p.screenshot({ path: `${O}/${n}.png` }); };
  const rows = () => p.$$eval('.oc-row', rs => rs.map(r => r.querySelector('.oc-main').innerText.replace(/\n/g, ' | ') + (r.querySelector('input').checked ? ' [v]' : ' [ ]')));
  await p.goto('http://localhost:8765/cal/index.html');
  await p.evaluate(d => { localStorage.clear(); localStorage.setItem('tc-guide', '1'); localStorage.setItem('tc-news-photo-1', '1'); localStorage.setItem('__signed', '1'); localStorage.setItem('__store', JSON.stringify(d)); }, DATA);
  await p.reload(); await p.waitForTimeout(1200);
  await p.click('#fab'); await p.setInputFiles('#f-ocr-file', IMG);
  await p.waitForSelector('.oc-row', { timeout: 280000 });
  const r = await rows(); console.log(r.join('\n'));
  t(/^월드컵공원 8면 \|/.test(r[0]), '진짜 8면은 8면 ' + r[0]);
  t(/^마루공원 B면 \|/.test(r[1]), 'B면은 B면 (한글 모델은 8로 읽음) ' + r[1]);
  t(/^난우공원 8번 \|/.test(r[2]), '8코트 → 8번 ' + r[2]);
  t(/^선우공원 B코트 \|/.test(r[3]), "B를 못 읽고 빈칸만 남아도 B코트 " + r[3]);
  t(/^장충 8번 \|/.test(r[4]), '8번코트 ' + r[4]);
  console.log('errors', errs, ok + ' ok, ' + fail + ' fail'); await b.close();
})();
