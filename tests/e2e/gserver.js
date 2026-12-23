/* 서버로 구글 캘린더 연결 유지 (개발 사이트에서만 켜짐): dev.tenniszip.com 주소를 저장소 파일로 바꿔 끼워서 연다 */
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path'); const T = __dirname, ROOT = path.join(T, '../..');
let ok = 0, fail = 0; const t = (n, c, x) => { c ? ok++ : (fail++, console.log('FAIL', n, x === undefined ? '' : JSON.stringify(x))); };
const MIME = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.png': 'image/png' };
(async () => {
  const b = await chromium.launch(); const errs = [];
  const S = { saved: true, down: false, tokN: 0, calls: [], bad: null, consent: 'ok', auth: [] };
  const cal = {};
  async function open() {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
    await ctx.route('https://dev.tenniszip.com/**', r => {
      let f = decodeURIComponent(new URL(r.request().url()).pathname); if (f.endsWith('/')) f += 'index.html';
      const p = path.join(ROOT, f); return fs.existsSync(p) ? r.fulfill({ contentType: MIME[path.extname(p)] || 'application/octet-stream', body: fs.readFileSync(p) }) : r.fulfill({ status: 404, body: '' });
    });
    for (const [g, f] of [['firestore', 'fake-fs3'], ['auth', 'fake-auth-g'], ['app', 'fake-app']]) await ctx.route(`**/firebase-${g}.js`, r => r.fulfill({ contentType: 'application/javascript', body: fs.readFileSync(`${T}/${f}.js`, 'utf8') }));
    // 가짜 서버
    await ctx.route('https://asia-northeast3-tenniszip-dev.cloudfunctions.net/**', async r => {
      const q = r.request(), cors = { 'access-control-allow-origin': 'https://dev.tenniszip.com', 'access-control-allow-headers': '*' };
      if (q.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: cors });
      const name = new URL(q.url()).pathname.slice(1), err = (status, s, m) => r.fulfill({ status, headers: cors, json: { error: { status: s, message: m } } });
      S.calls.push(name); S.auth.push(q.headers().authorization); S.last = q.postDataJSON();
      if (S.down) return err(503, 'UNAVAILABLE', '잠깐');
      if (name === 'gcalToken') return S.saved ? r.fulfill({ headers: cors, json: { result: { token: 'srv' + ++S.tokN, sec: 3599 } } }) : err(400, 'FAILED_PRECONDITION', '다시 연결');
      if (name === 'gcalConnect') { S.saved = true; return r.fulfill({ headers: cors, json: { result: { token: 'srv' + ++S.tokN, sec: 3599 } } }); }
      if (name === 'gcalDisconnect') { S.saved = false; return r.fulfill({ headers: cors, json: { result: { ok: true } } }); }
    });
    // 가짜 구글 동의 화면: 바로 돌려보낸다
    await ctx.route('https://accounts.google.com/**', r => {
      const u = new URL(r.request().url()); S.consentQ = Object.fromEntries(u.searchParams);
      const back = u.searchParams.get('redirect_uri') + '?state=' + encodeURIComponent(S.badState ? 'p.zzz' : u.searchParams.get('state')) + (S.consent === 'ok' ? '&code=CODE' : '&error=access_denied');
      return r.fulfill({ contentType: 'text/html', body: `<script>location.replace(${JSON.stringify(back)})</script>` });
    });
    await ctx.route('https://www.googleapis.com/calendar/v3/**', r => {
      const q = r.request(), m = q.method(), p = decodeURIComponent(new URL(q.url()).pathname.replace('/calendar/v3/', '')), id = p.split('/events/')[1];
      if (S.bad && q.headers().authorization === 'Bearer ' + S.bad) return r.fulfill({ status: 401, body: '{}' });
      if (p === 'users/me/calendarList') return r.fulfill({ json: { items: [{ id: 'main', summary: '기본', primary: true }] } });
      if (m === 'PUT') { if (!cal[id]) return r.fulfill({ status: 404, json: {} }); cal[id] = q.postDataJSON(); return r.fulfill({ json: {} }); }
      if (m === 'POST') { const x = q.postDataJSON(); cal[x.id] = x; return r.fulfill({ json: {} }); }
      delete cal[id]; return r.fulfill({ status: 204, body: '' });
    });
    const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => d.accept());
    return p;
  }
  const D = n => { const d = new Date(Date.now() + n * 864e5); return d.toISOString().slice(0, 10); };
  async function start(gcal, evs) {
    for (const k in cal) delete cal[k]; S.calls = []; S.auth = [];
    const p = await open(); await p.goto('https://dev.tenniszip.com/cal/');
    await p.evaluate(([gcal, evs]) => { sessionStorage.clear(); localStorage.setItem('__signed', '1'); localStorage.setItem('tc-news-photo-1', '1');
      localStorage.setItem('__store', JSON.stringify([['users/u1', { name: '정다슬', gender: 'F', theme: 'lime', gcal }]].concat(evs)));
    }, [gcal, evs]);
    await p.reload(); await p.waitForTimeout(1500); return p;
  }
  const ev = (id, place) => ['users/u1/events/' + id, { date: D(3), start: '20:00', end: '22:00', place, capF: 2, capM: 2, mine: true, hosts: ['정다슬'], participants: [{ id: 'a', name: '정다슬', gender: 'F', at: 1 }] }];
  const ON = { on: true, calId: 'main', calName: '기본', synced: {} };
  const places = () => Object.values(cal).map(x => x.location).sort().join();

  // 1. 토큰이 없어도 아무것도 안 누르고 들어간다
  S.saved = true; let p = await start(ON, [ev('a', '매헌')]);
  t('자동으로 들어감', places() === '매헌', cal); t('칩 안 뜸', await p.isHidden('#gc-chip'));
  t('동의 창 안 뜸', !S.consentQ && !(await p.evaluate(() => window.__popups)));
  t('로그인 증명 보냄', S.auth[0] === 'Bearer id-u1', S.auth);
  // 2. 1시간 지난 뒤(구글이 401) 저장해도 조용히 새로 받아서 들어간다
  S.bad = 'srv' + S.tokN; const n0 = S.calls.length;
  await p.evaluate(() => window.__upd('users/u1/events/a', { place: '양재' })); await p.waitForTimeout(1800);
  t('만료 뒤에도 들어감', places() === '양재', cal); t('한 번만 새로 받음', S.calls.length === n0 + 1, S.calls); t('칩 안 뜸2', await p.isHidden('#gc-chip'));
  S.bad = null;
  // 3. 끄면 서버 열쇠도 지운다
  await p.click('#mnBtn'); await p.click('.mn-me'); await p.waitForTimeout(300);
  await p.click('#gc-btn'); await p.waitForTimeout(500);
  t('끄면 서버에서도 지움', S.calls.at(-1) === 'gcalDisconnect' && !S.saved, S.calls); t('끔 표시', (await p.textContent('#gc-btn')) === '연결');
  t('폰의 토큰도 지움', await p.evaluate(() => !localStorage.getItem('tc-gtok')));
  // 4. 다시 연결: 동의 창 → 코드 → 서버
  await p.click('#gc-btn'); await p.waitForTimeout(2500);
  t('코드를 서버로', S.calls.includes('gcalConnect') && S.saved, S.calls);
  t('오래 쓰는 열쇠 요청', S.consentQ && S.consentQ.access_type === 'offline' && S.consentQ.prompt === 'consent' && S.consentQ.redirect_uri === 'https://dev.tenniszip.com/cal/gcal.html', S.consentQ);
  t('연결됨', /연결됨/.test(await p.textContent('#gc-state')), await p.textContent('#gc-state'));
  t('코드 안 남김', await p.evaluate(() => !localStorage.getItem('tc-gcode')));
  // 4-2. 끌 때 서버가 안 되면 다음에 열 때 다시 지운다
  S.down = true; await p.click('#gc-btn'); await p.waitForTimeout(500); S.down = false;
  t('못 지움', S.saved); await p.reload(); await p.waitForTimeout(1500);
  t('다시 열면 지움', !S.saved && await p.evaluate(() => !localStorage.getItem('tc-goff')), S.calls);
  await p.context().close();

  // 5. 서버에 열쇠가 없으면(구글에서 끊음) 빨간 칩 → 눌러서 다시 연결
  S.saved = false; p = await start(ON, [ev('b', '내곡')]);
  t('칩 뜸', await p.isVisible('#gc-chip')); t('안 들어감', places() === '');
  await p.click('#gc-chip'); await p.waitForTimeout(2500);
  t('칩으로 다시 연결', places() === '내곡' && await p.isHidden('#gc-chip'), cal);
  await p.context().close();

  // 6. 동의 창에서 취소 → 오류 말 없이 그대로 / 남의 답(state 다름)은 안 받음
  S.saved = false; S.consent = 'no'; p = await start(ON, [ev('c', '목동')]);
  await p.click('#gc-chip'); await p.waitForTimeout(2000);
  t('취소하면 칩 그대로', await p.isVisible('#gc-chip') && !S.calls.includes('gcalConnect'), S.calls);
  S.consent = 'ok'; S.badState = true; await p.click('#gc-chip'); await p.waitForTimeout(6000);
  t('다른 요청의 코드는 안 받음', !S.calls.includes('gcalConnect'), S.calls); S.badState = false;
  await p.context().close();

  // 7. 서버가 잠깐 안 되면 빨간 칩 없이 기다린다
  S.saved = true; S.down = true; p = await start(ON, [ev('d', '잠실')]);
  t('서버 문제엔 칩 안 뜸', await p.isHidden('#gc-chip') && places() === ''); S.down = false;
  await p.evaluate(() => window.__upd('users/u1/events/d', { court: '2' })); await p.waitForTimeout(1800);
  t('되살아나면 들어감', places() === '잠실', cal);
  await p.context().close();

  // 8. 팝업이 막히면 페이지를 넘겨서 다녀온다
  S.saved = false; p = await start(ON, [ev('e', '반포')]);
  await p.evaluate(() => { window.open = () => null; }); await p.click('#gc-chip'); await p.waitForTimeout(3500);
  t('페이지로 다녀와도 연결', places() === '반포' && p.url() === 'https://dev.tenniszip.com/cal/', [cal, p.url(), S.calls]);
  // 9. 탈퇴: 서버 열쇠를 못 지우면 멈추고, 지우면 끝까지
  S.down = true; await p.click('#mnBtn'); await p.click('.mn-me'); await p.waitForTimeout(300);
  await p.evaluate(() => { document.getElementById('dlg-prof').close(); document.getElementById('dlg-del').showModal(); });
  await p.click('#del-go'); await p.waitForTimeout(1000);
  t('못 지우면 탈퇴 멈춤', !(await p.evaluate(() => window.__deleted)) && await p.isVisible('#del-err'));
  S.down = false; await p.click('#del-go'); await p.waitForTimeout(1500);
  t('탈퇴하면 서버 열쇠 삭제', await p.evaluate(() => window.__deleted) && !S.saved, S.calls);
  if (errs.length) { fail++; console.log('ERR', errs); }
  console.log(ok + ' ok, ' + fail + ' fail'); await b.close();
})();
