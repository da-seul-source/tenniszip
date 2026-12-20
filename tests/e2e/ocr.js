// 사진으로 넣기: 예약 화면 캡처 → 찾은 예약 목록 → 하나씩(고쳐서) / 한 번에 등록
// node ocr.js <출력 폴더> <배율> <사진>   (tesseract.js·한글 인식 파일은 node_modules 에서: OCR_NM=/path/node_modules)
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path'); const T = __dirname;
const O = process.argv[2] || '/tmp/ocr', SC = +(process.argv[3] || 1), IMG = process.argv[4], NM = process.env.OCR_NM;
const P = (n, g, i) => ({ id: 'p' + i, name: n, gender: g, at: i });
const DATA = [['users/u1', { name: '김하늘', gender: 'F', theme: 'lime' }],
  ['users/u1/events/a', { date: '2026-12-15', start: '20:00', end: '22:00', place: '내곡테니스장', court: '8번', gameType: '혼복', capF: 2, capM: 2, courtFee: 18000, ballPrice: 5000, mine: true, hosts: ['김하늘'], ballOwners: ['김하늘'], memo: '주차 2시간 무료', participants: [P('김하늘','F',1), P('이준호','M',2)] }],
  ['users/u1/events/b', { date: '2027-01-03', start: '10:00', end: '12:00', place: '내곡테니스장', court: '4번', gameType: '여복', capF: 4, capM: 0, courtFee: 20000, mine: true, hosts: ['김하늘'], ballOwners: ['김하늘'], participants: [P('김하늘','F',1)] }]];
let ok = 0, fail = 0; const t = (c, m) => { if (c) ok++; else { fail++; console.log('FAIL', m); } };
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: SC });
  for (const [g, f] of [['firestore', 'fake-fs3'], ['auth', 'fake-auth-g'], ['app', 'fake-app']]) await ctx.route(`**/firebase-${g}.js`, r => r.fulfill({ contentType: 'application/javascript', body: fs.readFileSync(`${T}/${f}.js`, 'utf8') }));
  await ctx.route('**/firebase-analytics.js', r => r.abort()); await ctx.route('**/fonts.g*/**', r => r.abort());
  await ctx.route('https://cdn.jsdelivr.net/npm/**', r => {
    const u = new URL(r.request().url()).pathname.replace('/npm/', '');
    const f = path.join(NM, u.replace(/^(tesseract\.js(-core)?)@[^/]+/, '$1'));
    if (!fs.existsSync(f)) { console.log('no file', u); return r.abort(); }
    r.fulfill({ body: fs.readFileSync(f), contentType: f.endsWith('.js') ? 'application/javascript' : f.endsWith('.wasm') ? 'application/wasm' : 'application/octet-stream', headers: { 'access-control-allow-origin': '*' } });
  });
  const p = await ctx.newPage(); await p.clock.setFixedTime(new Date('2026-12-20T22:00:00+09:00')); const errs = []; p.on('pageerror', e => errs.push(e.message));
  const shot = async n => { await p.waitForTimeout(350); await p.screenshot({ path: `${O}/${n}.png` }); };
  const rows = () => p.$$eval('.oc-row', rs => rs.map(r => r.querySelector('.oc-main').innerText.replace(/\n/g, ' | ') + (r.querySelector('input').checked ? ' [v]' : ' [ ]')));
  await p.goto('http://localhost:8765/cal/index.html');
  await p.evaluate(d => { localStorage.clear(); localStorage.setItem('tc-guide', '1'); localStorage.setItem('tc-news-share-1', '1'); localStorage.setItem('__signed', '1'); localStorage.setItem('__store', JSON.stringify(d)); }, DATA);
  await p.reload(); await p.waitForTimeout(1200);
  await p.click('#fab'); await shot('1-add');
  t(await p.isVisible('#ad-photo') && await p.isVisible('#ad-hand'), 'choices visible');
  await p.setInputFiles('#f-ocr-file', IMG); await p.waitForTimeout(300); await shot('2-reading');
  await p.waitForSelector('.oc-row', { timeout: 120000 }); await shot('3-list');
  const r1 = await rows(); console.log(r1.join('\n'));
  t(r1.length === 5, 'rows ' + r1.length);
  t(/확인 필요/.test(r1[1]) && /\[ \]/.test(r1[1]), 'B court needs check');
  t(/이미 있음/.test(r1[2]) && /\[ \]/.test(r1[2]), 'dup');
  t(/\[v\]/.test(r1[0]) && /\[v\]/.test(r1[3]) && /\[v\]/.test(r1[4]), 'others on');
  // 그 자리에서 고치기: 코트를 못 읽은 줄을 눌러 코트만 적고 완료
  await p.click('[data-ocopen="1"]'); await p.fill('#oc-court', 'B코트'); await shot('4-inline');
  await p.click('[data-ocdone="1"]'); await shot('5-inline-done');
  const r3 = await rows(); t(/B코트/.test(r3[1]) && /\[v\]/.test(r3[1]) && !/확인 필요/.test(r3[1]), 'inline fixed ' + r3[1]);
  // 더 고치기: 첫 줄을 열어 '참석자·유형까지 고치기' → 등록 모달
  await p.click('[data-ocopen="0"]'); await p.click('[data-ocfull="0"]'); await p.fill('#f-person', '이준호'); await p.click('#f-add'); await shot('6-full');
  const f = await p.evaluate(() => ({ t: document.getElementById('f-title').textContent, pl: document.getElementById('f-place').value, d: document.getElementById('f-date').value, s: document.getElementById('f-start').value, fee: document.getElementById('f-fee').value }));
  t(f.t === '사진에서 등록' && f.pl === '내곡테니스장' && f.d === '2026-12-22' && f.s === '20:00' && f.fee === '18000', JSON.stringify(f));
  await p.click('#f-submit'); await p.waitForTimeout(800); await shot('7-after-full');
  const r2 = await rows(); t(/등록됨/.test(r2[0]), 'done ' + r2[0]);
  await p.evaluate(() => { const b = document.querySelector('#dlg-ocr .sh-body'); b.scrollTop = b.scrollHeight; });
  await p.click('#oc-go'); await p.waitForTimeout(900); await shot('8-after-bulk');
  const st = await p.evaluate(() => JSON.parse(localStorage.getItem('__store')).filter(x => x[0].includes('/events/')).map(x => x[1]));
  console.log(st.map(e => [e.date, e.start, e.place, e.court, e.courtFee, e.gameType, e.capF + '/' + e.capM, e.ballPrice, e.participants.map(q => q.name).join()].join(' ')).join('\n'));
  t(st.length === 2 + 4, 'stored ' + st.length);
  const n8 = st.find(e => e.date === '2027-01-04'); t(n8 && n8.gameType === '여복' && n8.courtFee === 18000 && n8.participants.length === 1 && n8.capF === 4 && n8.capM === 0, 'base from latest same place ' + JSON.stringify(n8 && [n8.gameType, n8.courtFee, n8.capF, n8.capM]));
  const m3 = st.find(e => e.date === '2027-01-08'); t(m3 && m3.capF + m3.capM === 4 && m3.ballOwners.join() === '김하늘' && m3.hosts.join() === '김하늘', 'defaults ' + JSON.stringify(m3 && [m3.capF, m3.capM, m3.ballOwners, m3.hosts]));
  const mb = st.find(e => e.date === '2027-01-01'); t(mb && mb.court === 'B코트' && mb.capF === 2 && mb.capM === 2 && mb.ballOwners.join() === '김하늘', 'inline saved ' + JSON.stringify(mb && [mb.court, mb.capF, mb.capM]));
  const m1 = st.find(e => e.date === '2026-12-22'); t(m1 && m1.participants.length === 2 && m1.capF === 4, 'full form saved ' + JSON.stringify(m1 && [m1.participants.length, m1.capF, m1.capM]));
  console.log('errors', errs, ok + ' ok, ' + fail + ' fail'); await b.close();
})();
