// 사진으로 넣기: 동호회 앱 일정 상세 화면 (테니스장 줄 없이 '📍 성내천2 / 미정', 개설·캔볼 이름, 정산 '코트 20,800원 + 캔볼 5,000원'·사람별 금액)
// node ocr-club.js <출력 폴더> <배율> <사진>   (OCR_NM 필요. 사진엔 실명이 있어 저장소에 안 넣고, 이름도 환경변수로 받는다)
// OCR_CLUB3 = '세 번째 사진::내 이름::목록 줄 글::참석자 수' (이름 하나뿐인 칩 줄, 게스트 칸에 이름)
// OCR_CLUB2 = '두 번째 사진::내 이름::목록 줄에 있어야 할 글' (코트 없는 장소·쪽지 버튼·내 몫 칸)
// OCR_CLUB_HOST = 사진의 개설자 이름, OCR_CLUB_PEOPLE = 참석자 칸 이름들(띄어 씀), OCR_CLUB_OTHER = 정산에 있는 다른 참가자 이름, OCR_CLUB_DUE = 그 사람 금액(숫자)
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path'); const T = __dirname;
const O = process.argv[2] || '/tmp/ocr', SC = +(process.argv[3] || 1), IMG = process.argv[4], NM = process.env.OCR_NM;
const HOST = process.env.OCR_CLUB_HOST, OTHER = process.env.OCR_CLUB_OTHER, DUE = +process.env.OCR_CLUB_DUE;
fs.mkdirSync(O, { recursive: true });
let ok = 0, fail = 0; const t = (c, m) => { if (c) ok++; else { fail++; console.log('FAIL', m); } };
const won = n => n.toLocaleString('en-US') + '원';
(async () => {
  const b = await chromium.launch(); const errs = [];
  const run = async (me, img = IMG) => {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: SC });
    for (const [g, f] of [['firestore', 'fake-fs3'], ['auth', 'fake-auth-g'], ['app', 'fake-app']]) await ctx.route(`**/firebase-${g}.js`, r => r.fulfill({ contentType: 'application/javascript', body: fs.readFileSync(`${T}/${f}.js`, 'utf8') }));
    await ctx.route('**/firebase-analytics.js', r => r.abort()); await ctx.route('**/fonts.g*/**', r => r.abort());
    await ctx.route('https://cdn.jsdelivr.net/npm/**', r => {
      const u = new URL(r.request().url()).pathname.replace('/npm/', '');
      const f = path.join(NM, u.replace(/^(tesseract\.js(-core)?)@[^/]+/, '$1'));
      if (!fs.existsSync(f)) { console.log('no file', u); return r.abort(); }
      r.fulfill({ body: fs.readFileSync(f), contentType: f.endsWith('.js') ? 'application/javascript' : f.endsWith('.wasm') ? 'application/wasm' : 'application/octet-stream' });
    });
    const p = await ctx.newPage(); await p.clock.setFixedTime(new Date('2026-12-21T08:00:00+09:00')); p.on('pageerror', e => errs.push(e.message));
    await p.goto('http://localhost:8765/cal/index.html');
    await p.evaluate(d => { localStorage.clear(); localStorage.setItem('tc-guide', '1'); localStorage.setItem('tc-news-photo-1', '1'); localStorage.setItem('__signed', '1'); localStorage.setItem('__store', JSON.stringify(d)); }, [['users/u1', { name: me, gender: 'F', theme: 'lime' }]]);
    await p.reload(); await p.waitForTimeout(1200);
    await p.click('#fab'); await p.setInputFiles('#f-ocr-file', img);
    await p.waitForSelector('.oc-row, .oc-fail', { timeout: 280000 }); await p.waitForTimeout(300);
    const r = await p.$$eval('.oc-row', rs => rs.map(r => r.querySelector('.oc-main').innerText.replace(/\n/g, ' | ') + (r.querySelector('input').checked ? ' [v]' : ' [ ]')));
    console.log(r.join('\n'));
    await p.screenshot({ path: `${O}/club-${me === HOST ? 'mine' : 'theirs'}.png` });
    await p.click('#oc-go'); await p.waitForTimeout(800);
    const saved = await p.evaluate(() => { const s = JSON.parse(localStorage.getItem('__store') || '[]'); return (Array.isArray(s) ? s : Object.entries(s)).filter(([k]) => /\/events\//.test(k)).map(([, v]) => v); });
    await ctx.close(); return { r, saved };
  };
  // 1) 내가 개설자
  let { r, saved } = await run(HOST);
  t(r.length === 1, 'rows ' + r.length);
  t(/^성내천2 \| 12\/25 .*16:00–18:00 · 4명 · 20,800원 \[v\]$/.test(r[0]), "장소 / 코트 줄에서 장소, 코트 '미정'은 비움, 코트비는 '코트 20,800원' " + r[0]);
  t(saved.length === 1 && saved[0].mine === true && saved[0].courtFee === 20800 && saved[0].ballPrice === 5000 && saved[0].hosts[0] === HOST, '내 코트로 저장, 캔볼 5,000원 ' + JSON.stringify(saved[0] && { mine: saved[0].mine, fee: saved[0].courtFee, ball: saved[0].ballPrice }));
  const PEOPLE = (process.env.OCR_CLUB_PEOPLE || '').split(' ').filter(Boolean);
  t(saved[0] && JSON.stringify(saved[0].participants.map(p => p.name)) === JSON.stringify(PEOPLE), '참석자 칸 이름 ' + JSON.stringify(saved[0] && saved[0].participants.map(p => p.name)));
  // 2) 남이 개설 (나는 정산에 있는 다른 참가자)
  ({ r, saved } = await run(OTHER));
  t(r.length === 1 && r[0].includes(HOST + ' 코트 · 내 몫 ' + won(DUE)), '남 코트, 내 몫 ' + r[0]);
  t(saved.length === 1 && saved[0].mine === false && saved[0].hosts[0] === HOST && saved[0].myDue === DUE && saved[0].courtFee === 0, '남 코트로 저장 ' + JSON.stringify(saved[0] && { mine: saved[0].mine, hosts: saved[0].hosts, myDue: saved[0].myDue }));
  // 3) 두 번째 캡처: 코트 없이 '📍 매헌7', 개설자 옆 [쪽지] 버튼, 정산의 '내 몫' 칸. OCR_CLUB2 = '사진::내 이름::목록 줄에 있어야 할 글'
  if (process.env.OCR_CLUB2) { const [img2, me2, want] = process.env.OCR_CLUB2.split('::');
    ({ r, saved } = await run(me2, img2));
    t(r.length === 1 && r[0].includes(want), '두 번째 캡처 ' + r[0]);
    t(saved.length === 1 && saved[0].mine === false && saved[0].participants.length === 4, '남 코트, 참석자 4명 ' + JSON.stringify(saved[0] && { mine: saved[0].mine, n: saved[0].participants.length })); }
  // 4) 세 번째 캡처: 이름 하나만 있는 칩 줄은 글자로 아예 안 읽히고, 게스트 칸에 이름을 적어 둔 상태. OCR_CLUB3 = '사진::내 이름::목록 줄에 있어야 할 글::참석자 수'
  if (process.env.OCR_CLUB3) { const [img3, me3, want3, n3] = process.env.OCR_CLUB3.split('::');
    ({ r, saved } = await run(me3, img3));
    t(r.length === 1 && r[0].includes(want3), '세 번째 캡처 ' + r[0]);
    t(saved.length === 1 && saved[0].participants.length === +n3, '참석자 ' + n3 + '명 ' + JSON.stringify(saved[0] && saved[0].participants.map(p => p.name).length)); }
  console.log('errors', errs, ok + ' ok, ' + fail + ' fail'); await b.close();
})();
