// 사람 구하기: 글 올리기 → 친구에게만 보임 → 신청 → 캘린더 (대기) → 수락·대기·거절 → 띠 알림 → 취소·글 내리기·삭제 정리, 필터
const { chromium } = require('playwright'); const fs = require('fs'); const T = __dirname, SHOT = process.env.SHOT;
let ok = 0, bad = 0; const chk = (c, m) => { if (c) { ok++; console.log('ok  ', m); } else { bad++; console.log('FAIL', m); } };
const P = (id, name, gender, uid) => Object.assign({ id, name, gender, at: 1 }, uid ? { uid } : {});
const fr = (a, b) => { const u = [a, b].sort((x, y) => x[0] < y[0] ? -1 : 1); return ['friends/' + u[0][0] + '_' + u[1][0], { uids: [u[0][0], u[1][0]], by: a[0], to: b[0], ok: true, at: 1, names: { [a[0]]: a[1], [b[0]]: b[1] }, genders: { [a[0]]: a[2], [b[0]]: b[2] }, photos: {} }]; };
const A = ['u1', '김하늘', 'F'], B = ['u2', '박민준', 'M'], C = ['u3', '최유나', 'F'], D = ['u4', '정우진', 'M'], X = ['u5', '이수아', 'F'];
const EV = { date: '2026-12-27', start: '20:00', end: '22:00', place: '양재', court: '3번', gameType: '혼복', capF: 2, capM: 2, hosts: ['김하늘'], courtFee: 24000, memo: '비밀 메모', participants: [P('p1', '김하늘', 'F'), P('p2', '강태오', 'M')] };
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: SHOT ? 2 : 1 });
  for (const [g, f] of [['firestore', 'fake-fs3'], ['auth', 'fake-auth-g'], ['app', 'fake-app']]) await ctx.route(`**/firebase-${g}.js`, r => r.fulfill({ contentType: 'application/javascript', body: fs.readFileSync(`${T}/${f}.js`, 'utf8') }));
  await ctx.route('**/firebase-analytics.js', r => r.abort());
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => d.accept());
  p.setDefaultTimeout(5000);
  const at = t => p.clock.setFixedTime(new Date('2026-12-23T' + t + ':00+09:00'));
  await at('14:00');
  const W = ms => p.waitForTimeout(ms || 400), txt = s => p.textContent(s), shot = n => SHOT ? p.screenshot({ path: `${SHOT}/${n}.png` }) : 0;
  const dump = () => p.evaluate(() => Object.fromEntries(window.__dump()));
  const U = 'http://localhost:8765/cal/index.html', R = 'http://localhost:8765/cal/?go=rec';
  const as = async (u, url) => { await p.evaluate(u => { localStorage.setItem('__uid', u); localStorage.setItem('__signed', '1'); sessionStorage.clear(); }, u); await p.goto('about:blank'); await p.goto(url || U); await W(1700); };
  const evOpen = async id => { await p.click('[data-mode=list]'); await p.click(`article[data-id="${id}"] .court`); await W(); };
  await p.goto(U);
  await p.evaluate(s => { localStorage.clear(); ['tc-guide', 'tc-news-photo-1'].forEach(k => localStorage.setItem(k, '1')); localStorage.setItem('__store', s); }, JSON.stringify([
    ...[A, B, C, D, X].map(x => ['users/' + x[0], { name: x[1], gender: x[2], theme: 'lime' }]), ['users/u1/events/e1', EV], fr(A, B), fr(A, C), fr(A, D)]));
  // ① A: 사람 부르기 → 모집 글 올리기
  await as('u1'); await evOpen('e1');
  await p.click('[data-call]'); await W(); await shot('call');
  chk(/모집 게시글 올리기내 친구들만 볼 수 있어요/.test(await txt('#cl-post')) && /링크 보내기카톡으로 직접 초대/.test(await txt('#cl-link')), 'A: 두 가지로 부르기');
  await p.click('#cl-post'); await W(700); await p.fill('#rp-say', '구력 2년 이상이면 좋아요'); await shot('write');
  chk(/여자−1명\+남자−1명\+/.test(await txt('#rp-seats')) && (await txt('#rp-who')) === '내 친구 3명만 볼 수 있어요' && /1인 6,000원/.test(await txt('#rp-hero')), 'A: 쓰는 창 ' + await txt('#rp-hero'));
  await p.click('#rp-go'); await W(1500);
  chk((await txt('#toast')) === '게시판에 올렸어요', 'A: 한 줄 안내');
  // 토스트는 열려 있는 모달보다 위에. 토스트가 뜬 뒤에 모달이 열려도 위에
  // (모달 밑의 것은 눌리지 않아서 elementFromPoint 로는 모른다 → 찍어서 토스트 왼쪽 안쪽 색을 본다)
  const top = async () => {
    const r = await p.evaluate(() => { document.querySelectorAll('dialog[open] .sheet').forEach(x => { x.style.minHeight = '88vh'; }); const r = document.getElementById('toast').getBoundingClientRect(); return { x: r.x + 8, y: r.y + r.height / 2, width: 2, height: 2 }; });
    const b64 = (await p.screenshot({ clip: r })).toString('base64');
    const c = await p.evaluate(async b => { const i = new Image(); i.src = 'data:image/png;base64,' + b; await i.decode(); const c = document.createElement('canvas').getContext('2d'); c.drawImage(i, 0, 0); return [...c.getImageData(0, 0, 1, 1).data].slice(0, 3); }, b64);
    return c.join() === '31,35,41' || c.join();
  };
  if (process.env.SHOT) await shot('toast');
  chk(await p.isVisible('#dlg-view') && (await top()) === true, '토스트가 모달 위에 ' + await top());
  await p.click('[data-call]'); await W(200); chk((await top()) === true, '토스트 뒤에 열린 모달보다도 위에'); await W(2300); chk(await p.isHidden('#toast'), '토스트는 저절로 사라짐'); await p.click('#cl-x');
  let Z = await dump(), post = Z['posts/e1'];
  chk(Z['courts/e1'] && Z['courts/e1'].owner === 'u1' && !Z['users/u1/events/e1'] && Z['users/u1/notes/e1'].memo === '비밀 메모', 'A: 공유 일정으로 옮겨짐, 메모는 나만');
  chk(post.to.join() === 'u2,u3,u4' && post.scope === 'friends' && !/강태오|비밀/.test(JSON.stringify(post)) && post.people[1].n === '강○○', 'A: 친구만, 다른 사람 이름은 가림');
  chk(/구하는 중/.test(await txt('#v-tags')), 'A: 구하는 중 표시'); await shot('ev-posted');
  // ② 친구가 아닌 사람에게는 안 보임, 친구에게는 보임
  await as('u5', R); chk(/아직 친구가 올린 글이 없어요/.test(await txt('#view')) && await p.isVisible('[data-rk=invite]'), '친구 아닌 사람: 안 보임'); await shot('empty');
  await p.click('[data-rt=my]'); chk(/아직 올린 글이 없어요/.test(await txt('#view')), '내 현황 빈 화면'); await shot('empty2');
  await as('u3', R);
  chk((await txt('#brand-t')) === '사람 구하기' && await p.isHidden('#fab') && await p.isHidden('#btn-set') && await p.isHidden('.rc-flt').catch(() => true), 'C: 사람 구하기 화면'); await shot('feed');
  chk(/양재 3번혼복.*20:00 – 22:00.*1인 6,000원.*여 1명 구해요남 1명 구해요.*구력 2년 이상이면 좋아요.*김하늘/.test(await txt('#view')) && !(await p.$('.rc-q')), 'C: 카드 ' + await txt('#view'));
  await p.click('[data-post]'); await W(); await shot('rv');
  chk(/김하늘여강○○남여 빈자리남 빈자리/.test(await txt('#rv-body')) && /수락되면 참석이 확정돼요/.test(await txt('#rv-foot')), 'C: 글 창 ' + await txt('#rv-body'));
  await at('14:10'); await p.click('[data-rv=ask]'); await W(700); await shot('rv-wait');
  chk(/수락을 기다리는 중이에요신청 취소/.test(await txt('#rv-foot')) && (await dump())['asks/e1_u3'].st === 'wait', 'C: 신청');
  await p.click('#rv-x'); chk(/수락 대기/.test(await txt('#view')), 'C: 카드에 수락 대기');
  await p.click('[data-rt=my]'); chk(/내가 신청한 글1양재 3번혼복수락 대기12\/27 \(일\) · 20:00 – 22:001인 6,000원김하늘여강○○남여 1명 구해요남 1명 구해요김하늘올린 사람/.test(await txt('#view')), 'C: 내 현황 ' + await txt('#view'));
  // 메뉴로 캘린더에 오가기
  await p.click('#mnBtn'); await W(); await shot('menu'); await p.click('.mn a[data-s=cal]'); await W();
  chk((await txt('#brand-t')) === '테니스 캘린더' && await p.isVisible('#fab'), 'C: 메뉴로 캘린더');
  chk(/\(대기\) 20시양재 3번/.test(await txt('.ec.wt')), 'C: 달력에 (대기)'); await shot('cal-wait');
  await p.click('[data-mode=list]'); chk(/수락 대기/.test(await txt('article[data-wait]')), 'C: 다가오는 일정에 수락 대기'); await shot('list-wait');
  await p.click('[data-mode=pay]'); chk(!/양재/.test(await txt('#view')), 'C: 정산에는 없음');
  await p.click('[data-mode=list]'); await p.click('article[data-wait]'); await W(); chk(await p.isVisible('[data-rv=cancel]'), 'C: 대기 일정을 누르면 신청한 글');
  // ③ D·B 도 신청 (정원 제한 없음)
  for (const [u, t] of [['u4', '14:31'], ['u2', '14:48']]) { await at(t); await as(u, R); await p.click('[data-post]'); await W(); await p.click('[data-rv=ask]'); await W(700); }
  // ④ A: 띠 알림, ☰ 점, 신청 카드
  await as('u1');
  chk(/박민준님 외 2명이 신청했어요12월 27일 \(일\) 양재 3번/.test(await txt('#rq-ban')) && await p.isVisible('#rq-ban'), 'A: 신청 띠 ' + await txt('#rq-ban')); await shot('ban');
  chk(!!(await p.$('#mnBtn.new')), 'A: ☰ 에 점'); await p.click('#mnBtn'); await W(); chk(!!(await p.$('.mn a[data-s=rec] u')), 'A: 사람 구하기에 점'); await shot('menu-dot'); await p.click('.mn a[data-s=rec]'); await W(700);
  chk((await txt('#rc-n')) === '3' && await p.isHidden('#rq-ban'), 'A: 내 현황 숫자'); await p.click('[data-rt=my]'); chk(/신청 3/.test(await txt('#view')), 'A: 내가 올린 글 신청 3'); await shot('my');
  await p.click('[data-post]'); await W(); chk(/신청 3/.test(await txt('#rv-body')) && await p.isVisible('[data-rv=down]'), 'A: 내 글 창'); await shot('my-rv');
  await p.goBack(); await W(); chk((await txt('#brand-t')) === '테니스 캘린더' && await p.isHidden('#dlg-rv'), 'A: 폰 뒤로 = 캘린더');
  await p.click('#rq-ban .go'); await W(); await shot('ev-asks');
  const names = await p.$$eval('#v-body .rc-ap .fr-nm', l => l.map(x => x.textContent));
  chk(names.join('|') === '최유나여오후 2:10|정우진남오후 2:31|박민준남오후 2:48' && /같이 치고 싶어요/.test(await txt('#v-body .rc-ap')), 'A: 먼저 신청한 순 ' + names.join('|'));
  chk(await p.isHidden('#rq-ban'), 'A: 본 띠는 사라짐');
  await p.click('#v-body [data-u=u4] [data-ap=yes]'); await W(1700); Z = await dump();
  chk(Z['courts/e1'].members.join() === 'u1,u4' && Z['courts/e1'].participants.some(x => x.uid === 'u4' && x.name === '정우진') && Z['asks/e1_u4'].st === 'yes', 'A: 수락하면 일정에 들어옴');
  chk(Z['asks/e1_u2'].st === 'full' && Z['asks/e1_u3'].st === 'wait' && Z['posts/e1'].got === 1 && Z['posts/e1'].left.M === 0, 'A: 남자 자리가 차면 남은 남자는 대기');
  chk(/박민준남오후 2:48같이 치고 싶어요대기/.test(await txt('#v-body .rc-ap.off')) && await p.isHidden('#sh-ban'), 'A: 대기 카드'); await shot('ev-full');
  // ⑤ D: 수락 띠, 캘린더에 일정
  await as('u4'); chk(/김하늘님이 수락했어요12월 27일 \(일\) 양재 3번/.test(await txt('#ok-ban')) && await p.isVisible('#ok-ban') && !(await p.$('.ec.wt')) && /20시양재 3번/.test(await txt('.cal')), 'D: 수락 띠와 일정'); await shot('ok-ban');
  await p.click('#ok-ban .go'); await W(); chk(await p.isVisible('#dlg-view') && await p.isVisible('#dlg-view [data-link]') && (await dump())['asks/e1_u4'].seen, 'D: 보기 = 일정, 참석자는 링크만');
  await as('u4'); chk(await p.isHidden('#ok-ban'), 'D: 다시 열면 띠 없음'); await as('u4', R + '&x=1'); await p.click('[data-rt=my]'); chk(/✓ 수락됐어요/.test(await txt('#view')), 'D: 내 현황');
  // ⑥ C 가 보는 1/2, B 는 자리가 참
  await as('u3', R); chk(/1\/2명/.test(await txt('.rc-q')) && !/남 1명/.test(await txt('#view')), 'C: 2명 중 1명'); await shot('feed2');
  await as('u2', R); await p.click('[data-rt=my]'); chk(/이번엔 자리가 찼어요/.test(await txt('#view')), 'B: 자리가 찼어요'); await p.click('#mnBtn'); await p.click('.mn a[data-s=cal]'); await W(); chk(!(await p.$('.ec.wt')), 'B: 캘린더에서 사라짐');
  // ⑦ D 가 나가면 B 가 다시 대기에서 살아남
  await as('u4'); await evOpen('e1'); await p.click('#v-edit'); await W(); await p.click('#f-del').catch(() => {}); await W(200); await p.click('#f-del').catch(() => {}); await W(700);
  Z = await dump(); chk(Z['courts/e1'].members.join() === 'u1' && !Z['asks/e1_u4'], 'D: 나가면 신청도 정리');
  await as('u1'); Z = await dump(); chk(Z['asks/e1_u2'].st === 'wait' && Z['posts/e1'].left.M === 1 && Z['posts/e1'].got === 0, 'A: 자리가 비면 대기하던 신청이 살아남');
  // ⑧ 거절, 글 고치기
  await evOpen('e1'); await p.click('#v-body [data-u=u2] [data-ap=no]'); await W(1200); chk((await dump())['asks/e1_u2'].st === 'no' && !(await p.$('#v-body [data-u=u2]')), 'A: 거절');
  await p.click('[data-call]'); chk(/올린 모집 게시글 보기/.test(await txt('#cl-post'))); await p.click('#cl-post'); await W(); await p.click('[data-rv=edit]'); await W(); await p.fill('#rp-say', '편하게 오세요'); await p.click('#rp-go'); await W(1000);
  chk((await dump())['posts/e1'].say === '편하게 오세요', 'A: 글 고치기');
  // 새 친구, 시간 바꾸기 → 글도 따라감
  await p.evaluate(([k, v]) => { const s = JSON.parse(localStorage.getItem('__store')); s.push([k, v]); s.find(x => x[0] === 'courts/e1')[1].start = '19:00'; localStorage.setItem('__store', JSON.stringify(s)); }, fr(A, X));
  await as('u1'); Z = await dump(); chk(Z['posts/e1'].to.includes('u5') && Z['posts/e1'].ev.start === '19:00' && Z['asks/e1_u3'].ev.start === '19:00', 'A: 친구·시간이 바뀌면 글과 신청도');
  // ⑨ C 취소, X 신청 → 글 내리기
  await as('u3'); await p.click('.ec.wt'); await W(); await p.click('[data-rv=cancel]'); await W(700); chk(!(await dump())['asks/e1_u3'] && !(await p.$('.ec.wt')), 'C: 신청 취소하면 캘린더에서도');
  await as('u5', R); await p.click('[data-post]'); await W(); await p.click('[data-rv=ask]'); await W(600);
  await as('u1', R); await p.click('[data-rt=my]'); await p.click('[data-post]'); await W(); await p.click('[data-rv=down]'); await W(900); Z = await dump();
  chk(!Z['posts/e1'] && Z['asks/e1_u5'].st === 'no' && Z['courts/e1'] && /아직 올린 글이 없어요/.test(await txt('#view')), 'A: 글 내리기 (일정은 그대로)');
  await as('u5'); chk(!(await p.$('.ec.wt')), 'X: 내려가면 대기도 사라짐');
  // 다시 올리면 지난 신청은 비우고, 일정을 지우면 글도 사라짐
  await as('u1'); await evOpen('e1'); await p.click('[data-call]'); await p.click('#cl-post'); await W(700); await p.click('#rp-go'); await W(1500); Z = await dump(); chk(Z['posts/e1'] && !Z['asks/e1_u5'], 'A: 다시 올리면 새로 신청 받음');
  await p.click('#v-edit'); await W(); await p.click('#f-del'); await p.click('#f-del'); await W(1500); Z = await dump(); chk(!Z['courts/e1'] && !Z['posts/e1'], 'A: 일정을 지우면 글도');
  // 몇 명 구할지 고르기: 빈자리 3개 중 여 1명만 → 남자는 신청 못 하고, 구하면 더 안 받음. 고치기로 늘리면 다시 구함
  await p.evaluate(ev => { const s = JSON.parse(localStorage.getItem('__store')); s.push(['users/u1/events/e2', Object.assign({}, ev, { capF: 3, capM: 2 })]); localStorage.setItem('__store', JSON.stringify(s)); }, EV);
  await as('u1'); await evOpen('e2'); await p.click('[data-call]'); await p.click('#cl-post'); await W(700);
  chk(await p.isDisabled('[data-want=F1]') && /여자−2명/.test(await txt('#rp-seats')), '고르기: 처음엔 빈자리 모두, 그보다 많이는 못 함');
  await p.click('[data-want=M-1]'); await p.click('[data-want=F-1]'); await shot('want'); await p.click('[data-want=F-1]'); chk(await p.isDisabled('#rp-go'), '고르기: 0명이면 못 올림'); await p.click('[data-want=F1]'); await p.click('#rp-go'); await W(1500);
  Z = (await dump())['posts/e2']; chk(Z.left.F === 1 && Z.left.M === 0 && Z.left.want.F === 1, '고르기: 여 1명만 구함');
  await as('u4', R); chk(/여 1명 구해요/.test(await txt('#view')) && !/남 1명 구해요/.test(await txt('#view')), '고르기: 친구에게도 여 1명만'); await p.click('[data-post]'); await W(); chk(/여자 자리만 남았어요/.test(await txt('#rv-foot')), '고르기: 남자는 신청 못 함');
  for (const u of ['u3', 'u5']) { await as(u, R); await p.click('[data-post]'); await W(); await p.click('[data-rv=ask]'); await W(600); }
  await p.click('#rv-x'); await p.click('[data-rt=my]'); await W(); await shot('my-asked');
  await as('u1'); await evOpen('e2'); await p.click('#v-body [data-u=u3] [data-ap=yes]'); await W(1700); Z = await dump();
  chk(Z['posts/e2'].left.F === 0 && Z['posts/e2'].got === 1 && Z['asks/e2_u5'].st === 'full' && !/구하는 중/.test(await txt('#v-tags')), '고르기: 1명 구하면 빈자리가 있어도 그만');
  await p.click('[data-call]'); await p.click('#cl-post'); await W(); await p.click('[data-rv=edit]'); await W(); await p.click('[data-want=F1]'); await p.click('#rp-go'); await W(1500); Z = await dump();
  chk(Z['posts/e2'].left.F === 1 && Z['posts/e2'].left.want.F === 2 && Z['posts/e2'].got === 1 && Z['asks/e2_u5'].st === 'wait', '고르기: 늘리면 대기하던 사람이 살아남'); await as('u1', R); await p.click('[data-rt=my]'); await W(); await shot('my-mine');
  await as('u1'); await p.evaluate(() => { const s = JSON.parse(localStorage.getItem('__store')).filter(x => !/e2/.test(x[0])); localStorage.setItem('__store', JSON.stringify(s)); });
  // ⑩ 필터: 글이 6개 이상일 때만
  await p.evaluate(f => { const s = JSON.parse(localStorage.getItem('__store')); const day = ['26', '27', '28', '29', '30', '31'];
    day.forEach((d, i) => s.push(['posts/q' + i, { by: 'u1', from: '김하늘', gender: 'F', photo: '', to: ['u3'], scope: 'friends', at: 1, date: '2026-12-' + d, ev: { date: '2026-12-' + d, start: '10:00', end: '12:00', place: '내곡', court: i + '번', type: '혼복', per: 5000 }, left: { F: i === 2 ? 0 : 1, M: 1, A: 0 }, got: i, people: [{ u: 'u1', n: '김○○', g: 'F' }], say: '' }]));
    s.push(['users/u3/events/z', { date: '2026-12-29', start: '11:00', end: '13:00', place: '매헌', participants: [], hosts: [] }]); localStorage.setItem('__store', JSON.stringify(s)); });
  await as('u3', R); const n = async k => { await p.click(`[data-rf=${k}]`); return (await p.$$('[data-post]')).length; }; await shot('filter');
  chk((await n('all')) === 6 && (await n('end')) === 2 && (await n('day')) === 4 && (await n('can')) === 4, '필터: 전체·주말·평일·내가 갈 수 있는');
  // ⑪ 지난 글·신청은 저절로 정리, 로그인 전
  await p.click('[data-rf=all]'); await p.click('[data-post=q0]'); await W(); await p.click('[data-rv=ask]'); await W(600);
  await p.clock.setFixedTime(new Date('2026-12-28T09:00:00+09:00')); await as('u3', R); chk((await p.$$('[data-post]')).length === 4 && !(await dump())['asks/q0_u3'], '지난 글은 안 보이고 지난 신청은 지움');
  await p.evaluate(() => { localStorage.setItem('__signed', '0'); }); await p.goto(R); await W(900); chk(/로그인하면/.test(await txt('#view')), '로그인 전 안내');
  await b.close(); console.log('errors', JSON.stringify(errs)); console.log(`${ok} ok, ${bad} fail`);
})().catch(e => { console.log('ERR', e.message.slice(0, 400)); console.log(`${ok} ok, ${bad + 1} fail`); process.exit(1); });
