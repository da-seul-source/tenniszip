// 지난 일정은 기기에 적어 둔 걸 쓰고, 바뀐 달만 다시 읽는지 + 구글에서는 정말 지운 일정만 지우는지
const { chromium } = require('playwright'); const fs = require('fs'); const T = __dirname;
let ok = 0, bad = 0; const chk = (c, m) => { if (c) { ok++; console.log('ok  ', m); } else { bad++; console.log('FAIL', m); } };
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
  for (const [g, f] of [['firestore', 'fake-fs3'], ['auth', 'fake-auth-g'], ['app', 'fake-app']]) await ctx.route(`**/firebase-${g}.js`, r => r.fulfill({ contentType: 'application/javascript', body: fs.readFileSync(`${T}/${f}.js`, 'utf8') }));
  await ctx.route('**/firebase-analytics.js', r => r.abort());
  const dels = [];
  await ctx.route('https://www.googleapis.com/calendar/v3/**', r => { const q = r.request(); if (q.method() === 'DELETE') dels.push(Buffer.from(q.url().split('/tc').pop(), 'hex').toString()); return r.fulfill(q.method() === 'DELETE' ? { status: 204, body: '' } : { json: {} }); });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => d.accept());
  await p.clock.install({ time: new Date('2026-12-22T05:00:00Z') });
  const W = ms => p.waitForTimeout(ms || 500), URL = 'http://localhost:8765/cal/index.html';
  const open = async t => { if (t) await p.clock.setSystemTime(new Date(t)); await p.goto(URL); await p.clock.runFor(3000); await W(300); };
  const tick = async () => { await p.clock.runFor(2000); await W(200); };
  // 서버에서 읽은 내 일정: [조건, 건수]
  const reads = () => p.evaluate(() => window.__reads.splice(0).filter(r => /\/events/.test(r[0])).map(r => r[1] + ' ' + r[2]));
  const ev = id => p.evaluate(i => (window.__dump().find(x => x[0] === 'users/u1/events/' + i) || [])[1], id);
  const badge = () => p.$eval('#pay-badge', x => x.hidden ? 0 : +x.textContent);
  const E = (date, place, x) => Object.assign({ date, start: '19:00', end: '21:00', place, court: '1', gameType: '혼복', mine: false, host: '이수아', hosts: ['이수아'], myDue: 9000, myPaid: true, participants: [{ id: 'a', name: '김하늘', gender: 'F', at: 1 }], paid: [], memo: '' }, x);
  await p.goto(URL);
  await p.evaluate(d => { localStorage.clear(); localStorage.setItem('tc-guide', '1'); localStorage.setItem('tc-news-photo-1', '1'); localStorage.setItem('__signed', '1'); localStorage.setItem('__store', JSON.stringify(d)); },
    [['users/u1', { name: '김하늘', gender: 'F', theme: 'lime' }],
      ['users/u1/events/now', E('2026-12-24', '내곡')], ['users/u1/events/dec', E('2026-12-10', '매헌')],
      ['users/u1/events/nov1', E('2026-11-05', '양재', { myPaid: false })], ['users/u1/events/nov2', E('2026-11-20', '잠원')],
      ['users/u1/events/oct', E('2026-10-03', '반포')], ['users/u1/events/old', E('2025-03-03', '목동')]]);
  // ① 처음: 전부 한 번
  await open(); let r = await reads();
  chk(r.length === 2 && r.includes('date>=2026-12 2') && r.includes('date<2026-12 4'), '처음엔 지난 일정까지 한 번 다 읽음 ' + r.join(' / '));
  chk(await badge() === 1, '정산 숫자에 지난달 안 보낸 돈이 들어감');
  // ② 다시 열기: 이번 달부터만, 화면은 그대로
  await open(); r = await reads();
  chk(r.join() === 'date>=2026-12 2', '다시 열면 이번 달부터만 읽음 ' + r.join(' / '));
  chk(await badge() === 1, '다시 열어도 정산 숫자 그대로');
  await p.click('[data-nav="-1"]'); chk(/양재/.test(await p.textContent('#view')) && /잠원/.test(await p.textContent('#view')), '지난달로 넘기면 일정이 보임');
  await p.click('.seg [data-mode="list"]'); chk(/지난 일정 5개 보기/.test(await p.textContent('#view')), '목록의 지난 일정 개수가 맞음');
  chk((await reads()).length === 0, '넘겨도 더 읽지 않음');
  // ③ 정산 화면에서 지난 일정 고치기
  await p.click('.seg [data-mode="pay"]'); await p.click('[data-id="nov1"] [data-mypay]'); await tick();
  chk((await ev('nov1')).myPaid === true && await badge() === 0, '지난 일정도 보냄으로 바로 바뀜');
  chk((await reads()).join() === 'date<2026-12 4', '정산을 열면 지난 일정까지 서버와 맞춤');
  await open(); r = await reads();
  chk(r.join() === 'date>=2026-12 2' && await badge() === 0, '내가 고친 뒤 다시 열어도 다시 안 읽고 고친 값이 남음 ' + r.join(' / '));
  // ④ 다른 기기에서 지난 일정을 고치고 지움 (앱을 닫은 사이)
  const other = (id, fn) => p.evaluate(([i, f]) => { const s = JSON.parse(localStorage.getItem('__store')); const k = 'users/u1/events/' + i, m = new Map(s), d = m.get(k), u = m.get('users/u1'); const mo = d.date.slice(0, 7); u.evRev = u.evRev || {}; u.evRev[mo] = (u.evRev[mo] || 0) + 1; if (f) Object.assign(d, f); else m.delete(k); localStorage.setItem('__store', JSON.stringify([...m])); }, [id, fn]);
  await other('oct', { place: '장충' }); await other('nov2', null);
  await open(); r = await reads();
  chk(r.length === 3 && r.includes('date>=2026-10&date<2026-11 1') && r.includes('date>=2026-11&date<2026-12 1'), '다른 기기에서 바뀐 달만 다시 읽음 ' + r.join(' / '));
  await p.click('.seg [data-mode="list"]'); await p.click('[data-past]'); let t = await p.textContent('#view');
  chk(/장충/.test(t) && !/반포/.test(t) && !/잠원/.test(t) && /목동/.test(t), '고친 것·지운 것이 반영되고 나머지는 그대로');
  // ⑤ 켜 둔 사이 다른 기기에서 옛날 일정을 고침
  await p.evaluate(() => { window.__upd('users/u1/events/old', { place: '올림픽' }); window.__upd('users/u1', { 'evRev.2025-03': 1 }); }); await tick();
  chk(/올림픽/.test(await p.textContent('#view')), '켜 둔 사이 바뀐 옛날 일정도 반영'); 
  // 예전 버전 기기에서 고침 (달 번호를 안 올림): 정산을 열면 바로 맞는다
  await p.evaluate(() => window.__upd('users/u1/events/nov1', { myPaid: false })); await open(); await p.evaluate(() => { const k = '__store', m = new Map(JSON.parse(localStorage.getItem(k))); m.get('users/u1/events/nov1').myPaid = true; localStorage.setItem(k, JSON.stringify([...m])); });
  await open(); await p.click('.seg [data-mode="pay"]'); await tick();
  chk(await badge() === 0 && /보낼 돈이 없어요/.test(await p.textContent('#view')), '예전 버전 기기에서 고친 정산도 정산을 열면 맞음');
  await open(); await p.click('.seg [data-mode="list"]'); await p.click('[data-past]');
  // ⑥ 지난 일정 날짜를 이번 달로 옮기기, 지우기
  await p.evaluate(() => window.__reads.splice(0));
  await p.click('[data-id="oct"] .court'); await tick(); await p.click('#dlg-view [data-edit], #v-edit').catch(() => {}); await W(200);
  if (await p.isVisible('#f-date')) { await p.fill('#f-date', '2026-12-28'); await p.click('#form button[type="submit"]'); await tick(); }
  chk((await ev('oct')).date === '2026-12-28', '지난 일정을 앞으로 옮김');
  t = await p.textContent('#view'); chk((t.match(/장충/g) || []).length === 1, '옮긴 일정이 한 번만 보임');
  await open(); await p.click('.seg [data-mode="list"]'); await p.click('[data-past]'); t = await p.textContent('#view');
  chk((t.match(/장충/g) || []).length === 1, '다시 열어도 한 번만 보임');
  // ⑦ 구글: 날짜가 지나 안 읽는 달이 된 일정은 남기고, 정말 지운 것만 지운다
  await p.evaluate(() => { window.__upd('users/u1', { gcal: { on: true, calId: 'c@x', calName: 'c', synced: { dec: 'x', now: 'x', gone: 'x' } } }); localStorage.setItem('tc-gtok', JSON.stringify({ t: 'tok', exp: 4e12, u: 'u1' })); });
  await open('2027-02-20T05:00:00Z'); await tick(); await W(500);
  chk(dels.join() === 'gone', '구글에서 정말 지운 일정만 지움: ' + dels.join());
  r = await reads(); chk(r.includes('date>=2027-02 0') && r.length <= 4, '두 달 뒤: 새로 지난 달이 된 것까지 읽음 ' + r.join(' / '));
  await p.click('.seg [data-mode="list"]'); await p.click('[data-past]'); chk(/매헌/.test(await p.textContent('#view')), '지난 달이 된 일정도 그대로 보임');
  // ⑧ 적어 둔 게 잘못돼 안 보이는 일정: 구글에서 안 지우고, 다시 다 읽어서 고친다
  await p.evaluate(() => { const k = 'tc-past-u1', r = JSON.parse(localStorage.getItem(k)); r.at = Date.now(); delete r.ev.dec; localStorage.setItem(k, JSON.stringify(r)); window.__upd('users/u1', { 'gcal.synced': { dec: 'x' } }); });
  dels.length = 0; await open(); await tick(); await W(500);
  chk(!dels.length, '서버에 있는 일정은 구글에서 안 지움'); await p.click('.seg [data-mode="list"]'); await p.click('[data-past]');
  chk(/매헌/.test(await p.textContent('#view')), '빠졌던 일정이 다시 보임');
  // ⑨ 로그아웃하면 적어 둔 것도 지움
  await p.click('#mnBtn'); await p.click('.mn-me'); await tick(); await p.click('#p-logout'); await tick();
  chk(await p.evaluate(() => !localStorage.getItem('tc-past-u1')), '로그아웃하면 이 기기에 적어 둔 지난 일정도 지움');
  chk(!errs.length, 'errors ' + JSON.stringify(errs)); console.log(ok + ' ok, ' + bad + ' fail'); await b.close();
})().catch(e => { console.log('Error', e.message); process.exit(1); });
