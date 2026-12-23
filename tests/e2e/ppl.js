// 일정 상세: 참석자 추가(여러 명) · 빈자리 정산 '미정' · 경기 끝난 뒤엔 온 사람끼리 · 공유 일정에서 추가 · 정원 없는 일정
const { chromium } = require('playwright'); const fs = require('fs'); const T = __dirname, O = process.argv[2];
const P = (n, g, i) => ({ id: 'p' + i, name: n, gender: g, at: i });
const base = { date: '2026-12-26', start: '18:00', end: '21:00', place: '올림픽공원', gameType: '혼복', courtFee: 24000, mine: true };
const DATA = [['users/u1', { name: '김하늘', gender: 'F', theme: 'lime' }],
  ['users/u1/events/a', { ...base, court: '3,4,5번', capF: 6, capM: 6, hosts: ['김하늘', '박민준', '정우진'], participants: [P('김하늘', 'F', 1), P('최유나', 'F', 2), P('박민준', 'M', 3), P('정우진', 'M', 4), P('윤도현', 'M', 5)], paid: ['최유나'] }],
  ['users/u1/events/n', { ...base, place: '정원없음', court: '1번', hosts: ['김하늘'], participants: [P('김하늘', 'F', 1), P('최유나', 'F', 2)] }],
  ['courts/s', { ...base, place: '공유코트', court: '2번', capF: 2, capM: 2, kind: 'court', hosts: ['박민준'], owner: 'u2', members: ['u2', 'u1'], unames: { u1: '김하늘', u2: '박민준' }, participants: [{ ...P('박민준', 'M', 1), uid: 'u2' }, { ...P('김하늘', 'F', 2), uid: 'u1' }], paid: [], sent: [] }]];
let ok = 0, fail = 0; const t = (c, m) => { if (c) ok++; else { fail++; console.log('FAIL', m); } };
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
  for (const [g, f] of [['firestore', 'fake-fs3'], ['auth', 'fake-auth-g'], ['app', 'fake-app']]) await ctx.route(`**/firebase-${g}.js`, r => r.fulfill({ contentType: 'application/javascript', body: fs.readFileSync(`${T}/${f}.js`, 'utf8') }));
  await ctx.route('**/firebase-analytics.js', r => r.abort()); await ctx.route('**/fonts.g*/**', r => r.abort());
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await ctx.addInitScript(() => { window.__shared = []; navigator.share = async x => { window.__shared.push(x.text); }; });
  const at = async iso => { await p.clock.setFixedTime(new Date(iso)); };
  const W = () => p.waitForTimeout(400);
  const shot = async n => { if (O) { fs.mkdirSync(O, { recursive: true }); await W(); await p.screenshot({ path: `${O}/${n}.png` }); } };
  const open = async id => { await p.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close())); await p.click('.seg [data-mode="list"]'); await p.click(`[data-id="${id}"] .court`); await W(); };
  const txt = s => p.$$eval('#dlg-view ' + s, e => e.map(x => x.textContent.replace(/\s+/g, ' ').trim()));
  const doc = k => p.evaluate(x => Object.fromEntries(window.__dump())[x], k);
  await at('2026-12-23T12:00:00+09:00');
  await p.goto('http://localhost:8765/cal/index.html');
  await p.evaluate(d => { localStorage.clear(); localStorage.setItem('tc-guide', '1'); localStorage.setItem('tc-news-photo-1', '1'); localStorage.setItem('__uid', 'u1'); localStorage.setItem('__signed', '1'); localStorage.setItem('__store', JSON.stringify(d)); }, DATA);
  await p.reload(); await p.waitForTimeout(1200);
  // 위쪽·참석자 줄
  await open('a'); await shot('1-detail');
  t((await txt('#v-when'))[0] === '12월 26일 (토)·18:00 – 21:00', 'when ' + await txt('#v-when'));
  t((await txt('#v-who'))[0] === '예약자나, 박민준, 정우진캔볼미정', 'who ' + await txt('#v-who'));
  t((await txt('.v-ppl .pp:not(.add)')).join() === '김하늘여,최유나여,박민준남,정우진남,윤도현남', 'chips ' + await txt('.v-ppl .pp'));
  t((await txt('.pp.add')).join() === '+ 추가여,+ 추가여,+ 추가여,+ 추가여,+ 추가남,+ 추가남,+ 추가남', '빈자리 수만큼 추가 버튼');
  // 정산: 12자리로 나눈 금액, 빈자리 미정
  t(/÷ 12명다 모이면 내가 받을 돈 18,000원/.test((await txt('.calc'))[0]), 'calc ' + (await txt('.calc'))[0]);
  t((await txt('.prow')).join('|') === '최유나6,000원받음|윤도현6,000원안 받음|빈자리 7명6,000원씩미정', 'rows ' + (await txt('.prow')).join('|'));
  await p.click('#dlg-view [data-share="pay"]'); await W();
  t(/6,000원/.test(await p.evaluate(() => window.__shared.pop())), '정산 요청 카톡도 같은 금액');
  // 여러 명 추가
  await p.click('#dlg-view .pp.add[data-add="M"]'); await W();
  t(await p.getAttribute('#pa-g [data-pg="M"]', 'aria-pressed') === 'true', '남 줄에서 누르면 남이 골라져 있음');
  await p.click('#pa-save'); t(await p.isVisible('#pa-err'), '빈 이름은 안내');
  await p.fill('#pa-name', '최유나'); await p.click('#pa-add'); t(/이미 있어요/.test(await p.textContent('#pa-err')), '같은 이름 막기');
  await p.fill('#pa-name', '강태오'); await p.press('#pa-name', 'Enter');
  await p.click('#pa-g [data-pg="F"]'); await p.fill('#pa-name', '이수아'); await p.click('#pa-add');
  await p.fill('#pa-name', '한지호'); await shot('2-add'); t(await p.textContent('#pa-save') === '3명 저장', '저장 버튼 인원'); await p.click('#pa-save'); await W();
  t(!(await p.isVisible('#dlg-ppl')) && await p.isVisible('#dlg-view'), '저장하면 상세로');
  t((await txt('.pp.add')).join() === '+ 추가여,+ 추가여,+ 추가남,+ 추가남', 'after add ' + await txt('.pp.add'));
  let d = await doc('users/u1/events/a');
  t(d.participants.length === 8 && d.participants.slice(5).map(x => x.name + x.gender).join() === '강태오M,이수아F,한지호F', '저장된 명단 ' + d.participants.map(x => x.name + x.gender));
  t(d.paid.join() === '최유나' && (await txt('.prow')).includes('빈자리 4명6,000원씩미정'), '금액·받음 그대로');
  t(/1인 6,000원/.test(await p.textContent('[data-id="a"]')), '목록 카드도 같은 금액');
  // 수정 → 저장·닫기 하면 다시 상세로, 바뀐 내용이 보인다. 지우면 안 돌아온다
  await p.click('#v-edit'); await W(); await p.fill('#f-court', '9번'); await p.click('#f-submit'); await W();
  t(await p.isVisible('#dlg-view') && (await txt('#v-title'))[0] === '올림픽공원 9번', '저장하면 상세로 ' + await txt('#v-title'));
  await p.click('#v-edit'); await W(); await p.fill('#f-court', '1번'); await p.click('#dlg [data-close]'); await W();
  t(await p.isVisible('#dlg-view') && (await txt('#v-title'))[0] === '올림픽공원 9번', '닫으면 상세로, 안 바뀜');
  // 정원 없는 일정: 지금 인원으로 나누고 추가 버튼 하나
  await open('n');
  t((await txt('.pp.add')).length === 1 && (await txt('.prow')).join() === '최유나12,000원안 받음', '정원 없음 ' + await txt('.prow'));
  await p.click('#dlg-view .pp.add'); await p.fill('#pa-name', '이수아'); await p.click('#pa-save'); await W();
  t((await txt('.prow')).join() === '최유나8,000원안 받음,이수아8,000원안 받음', '정원 없음 추가 ' + await txt('.prow'));
  await p.click('#v-edit'); await W(); await p.click('#f-del'); await p.click('#f-del'); await W();
  t(!(await p.isVisible('#dlg-view')) && !(await p.$('[data-id="n"]')), '지우면 상세로 안 돌아감');
  // 공유 일정: 참석자도 추가할 수 있고 저장 이름 그대로
  await open('s');
  t((await txt('.prow')).join() === '박민준에게6,000원안 보냄', '공유: 내 몫 ' + await txt('.prow'));
  await p.click('#dlg-view .pp.add[data-add="F"]'); await p.fill('#pa-name', '최유나'); await p.click('#pa-save'); await W();
  d = await doc('courts/s');
  t(d.participants.map(x => x.name).join() === '박민준,김하늘,최유나' && d.participants[1].uid === 'u1' && d.members.length === 2, '공유 명단 ' + d.participants.map(x => x.name));
  // 경기 시작 뒤·끝난 뒤·지난 날
  await at('2026-12-26T20:59:00+09:00'); await p.reload(); await p.waitForTimeout(1200); await open('a');
  t((await txt('.prow')).includes('빈자리 4명6,000원씩미정'), '끝나기 전엔 정원으로');
  await at('2026-12-26T21:00:00+09:00'); await p.reload(); await p.waitForTimeout(1200); await open('a');
  t((await txt('.prow')).join('|') === '최유나9,000원받음|이수아9,000원안 받음|한지호9,000원안 받음|윤도현9,000원안 받음|강태오9,000원안 받음', '끝나면 온 사람 8명으로 ' + await txt('.prow'));
  await at('2026-12-27T09:00:00+09:00'); await p.reload(); await p.waitForTimeout(1200);
  await p.click('.seg [data-mode="list"]'); await p.click('[data-past]'); await open('a');
  t((await txt('.pp.add')).length === 0 && /÷ 8명/.test((await txt('.calc'))[0]), '지난 일정: 추가 버튼 없음, 8명으로');
  console.log('errors', errs, ok + ' ok, ' + fail + ' fail'); await b.close();
})();
