// 사진으로 넣기: 예약 화면 캡처 → 찾은 예약 목록 → (줄에서 고치기) → 한 번에 등록
// node ocr.js <출력 폴더> <배율> <사진>   (tesseract.js·한글 인식 파일이 든 node_modules 를 OCR_NM 으로)
// 사진은 예약 앱 '다가오는 일정' 캡처(5건: 12/22 내곡 8번, 1/1 매헌 B코트, 1/3 내곡 4번, 1/4 내곡 8번, 1/8 매헌 3번) 기준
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
  await p.evaluate(d => { localStorage.clear(); localStorage.setItem('tc-guide', '1'); localStorage.setItem('tc-news-share-1', '1'); localStorage.setItem('__signed', '1'); localStorage.setItem('__store', JSON.stringify(d)); }, DATA);
  await p.reload(); await p.waitForTimeout(1200);
  await p.click('#fab'); await shot('1-add');
  t(await p.isVisible('#ad-photo') && await p.isVisible('#ad-hand'), 'choices visible');
  await p.setInputFiles('#f-ocr-file', IMG); await p.waitForTimeout(300); await shot('2-reading');
  await p.waitForSelector('.oc-row', { timeout: 120000 }); await shot('3-list');
  t(/예약 5건을 찾았어요/.test(await p.textContent('.oc-sum')), 'summary');
  await p.click('[data-ochand]'); await p.waitForTimeout(200);
  t(await p.evaluate(() => document.getElementById('dlg').open), 'hand form open');
  await p.click('#dlg [data-close]'); await p.waitForTimeout(300);
  t(await p.evaluate(() => document.getElementById('dlg-ocr').open) && (await p.$$('.oc-row')).length === 5, 'back to list');
  const r1 = await rows(); console.log(r1.join('\n'));
  t(r1.length === 5, 'rows ' + r1.length);
  t(!/확인 필요/.test(r1.join()), 'nothing needs check');
  t(/이미 있음/.test(r1[2]) && /\[ \]/.test(r1[2]), 'dup (띄어쓰기 달라도)');
  t(/\[v\]/.test(r1[0]) && /\[v\]/.test(r1[1]) && /\[v\]/.test(r1[3]) && /\[v\]/.test(r1[4]), 'others on');
  // 줄에서 고치기: 코트를 못 읽어 비어 있는 줄에 코트를 적고 완료
  await p.click('[data-ocopen="1"]'); await p.fill('#oc-court', 'B코트'); await shot('4-inline');
  await p.click('[data-ocdone="1"]'); await shot('5-inline-done');
  const r3 = await rows(); t(/B코트/.test(r3[1]) && /\[v\]/.test(r3[1]), 'inline fixed ' + r3[1]);
  // 테니스장을 지우면 확인 필요 + 체크 꺼짐
  await p.click('[data-ocopen="3"]'); await p.fill('#oc-place', ''); await p.click('[data-ocdone="3"]');
  const r4 = await rows(); t(/확인 필요/.test(r4[3]) && /\[ \]/.test(r4[3]), 'need ' + r4[3]);
  await p.click('[data-ocopen="3"]'); await p.fill('#oc-place', '내곡'); await p.click('[data-ocdone="3"]');
  // 시간이 이상하면 확인 필요: 시작이 종료보다 늦음 / 1시간 미만 / 4시간 초과
  for (const [st, en] of [['21:00', '19:00'], ['19:00', '19:30'], ['17:00', '21:30']]) {
    await p.click('[data-ocopen="3"]'); await p.fill('#oc-start', st); await p.fill('#oc-end', en); await p.click('[data-ocdone="3"]');
    const r = (await rows())[3]; t(/확인 필요/.test(r) && /\[ \]/.test(r), 'bad time ' + st + '-' + en + ' ' + r);
  }
  await shot('5b-bad-time');
  await p.click('[data-ocopen="3"]'); await p.fill('#oc-start', '19:00'); await p.fill('#oc-end', '21:00'); await p.click('[data-ocdone="3"]');
  t(/\[v\]/.test((await rows())[3]), 'time fixed');
  // 금액을 못 읽은 것처럼 비우면: 같은 테니스장 지난 코트비로 채우고 빨갛게. 새로 적으면 해제
  await p.click('[data-ocopen="0"]'); await p.fill('#oc-fee', ''); await p.click('[data-ocdone="0"]');
  let r0 = await p.$eval('.oc-row:nth-child(1) .oc-main span', e => e.innerHTML); t(/class="miss">20,000원/.test(r0), 'fee guessed ' + r0);
  await shot('5c-fee-guess');
  await p.click('[data-ocopen="0"]'); await p.click('[data-ocdone="0"]');
  r0 = await p.$eval('.oc-row:nth-child(1) .oc-main span', e => e.innerHTML); t(/class="miss">20,000원/.test(r0), 'fee still red ' + r0);
  await p.click('[data-ocopen="0"]'); await p.fill('#oc-fee', '18000'); await p.click('[data-ocdone="0"]');
  r0 = await p.$eval('.oc-row:nth-child(1) .oc-main span', e => e.innerHTML); t(!/miss/.test(r0) && /18,000원/.test(r0), 'fee typed ' + r0);
  await p.click('#oc-go'); await p.waitForTimeout(900); await shot('6-after-bulk');
  const st = await p.evaluate(() => JSON.parse(localStorage.getItem('__store')).filter(x => x[0].includes('/events/')).map(x => x[1]));
  console.log(st.map(e => [e.date, e.start, e.place, e.court, e.courtFee, e.gameType, e.capF + '/' + e.capM, e.ballPrice, e.hosts.join(), e.ballOwners.join(), e.participants.map(q => q.name).join()].join(' ')).join('\n'));
  t(st.length === 2 + 4, 'stored ' + st.length);
  t(st.filter(e => e.createdAt).every(e => !/테니스장/.test(e.place)) && st.some(e => e.place === '매헌시민의숲'), 'place without 테니스장 ' + st.map(e => e.place));
  const m1 = st.find(e => e.date === '2027-01-01'); t(m1 && m1.court === 'B코트' && m1.gameType === '여복' && m1.capF === 4 && m1.capM === 0 && m1.hosts.join() === '김하늘' && m1.ballOwners.join() === '김하늘', 'defaults ' + JSON.stringify(m1));
  const m2 = st.find(e => e.date === '2026-12-22'); t(m2 && m2.ballPrice === 4000 && m2.memo === '3층 주차', 'from latest same place ' + JSON.stringify(m2 && [m2.ballPrice, m2.memo]));
  console.log('errors', errs, ok + ' ok, ' + fail + ' fail'); await b.close();
})();
