// 사진으로 넣기: 예약 앱 '다가오는 일정' 캡처 2장 (스크롤해서 두 번 찍음, 1/4·1/8 겹침)
// node ocr-two.js <출력 폴더> <배율> <위쪽> <아래쪽>   (OCR_NM 필요)
// 컬러 그대로 읽으면 아래쪽 사진에서 12:00 을 '122:00', 20:00 을 '20000' 으로 읽었다 → 흑백으로 읽어 8건
// 흑백이면 D-27 배지가 '노 에'·'깨'로 읽혀 이름 앞에 붙고, 내곡의 '내'를 '너'로 읽기도 한다 → 찌꺼기 버리기·한 글자 다시 읽기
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
  t(r.length === 8, 'rows ' + r.length + ' (두 장에 겹친 1/4·1/8 은 하나로)');
  t(r.some(x => /1\/17 .*12:00–14:00/.test(x)), "'122:00' → 12:00");
  t(r.some(x => /내곡 6번 \| 1\/22 .*20:00–22:00/.test(x)), "'20000' → 20:00");
  t(!/확인 필요/.test(r.join()), 'nothing needs check');
  t(r.every(x => /^(내곡|매헌시민의숲) /.test(x)), "테니스장 이름: 배지 찌꺼기(노에·깨) 안 붙고, '너곡' 아님");
  console.log('errors', errs, ok + ' ok, ' + fail + ' fail'); await b.close();
})();
